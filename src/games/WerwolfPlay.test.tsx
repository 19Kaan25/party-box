// Was die Handys während und nach einer Partie zeigen, in beiden Modi. Kein Netzwerk.
import { describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderEngine } from '../test/engineHarness';
import WerwolfEngine from './WerwolfEngine';
import { announced, closeBallot, newGame, nextStep, openBallot, vote, type Game, type Role } from './werwolfLogic';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

const NAMES = ['Anna', 'Ben', 'Cem', 'Dana', 'Emil', 'Fina'];
const RULES = { witchSelfHeal: true };
const start = (roles: Record<string, Role>): Game =>
    newGame(Object.fromEntries(Object.entries(roles).map(([k, role]) => [k, { role, alive: true, inLove: false, deathReason: null }])));
/** Anna erzählt, Ben ist der Wolf. */
const GAME = start({ b: 'WERWOLF', c: 'JAEGER', d: 'SEHERIN', e: 'DORFBEWOHNER', f: 'DORFBEWOHNER' });
const morning = (victim: string) => nextStep({ ...GAME, stepIndex: 1, wolfVictim: victim });
const day = (game: Game): Game => ({ ...game, isDay: true, stepIndex: 1 });

const play = (uid: string, game: Game, extra: object = {}, settings: object = {}) => renderEngine(WerwolfEngine, {
    names: NAMES, uid, lobby: { settings: { ...settings } },
    gameState: { phase: 'PLAYING', settings: { mode: 'MULTI' }, narrator: 'a', setupNarratorId: 'a', setupRoleCounts: { WERWOLF: 1, DORFBEWOHNER: 4 }, game, ...extra },
});
const card = () => screen.getByRole('button', { name: /^Deine Rolle/ });

test('die eigene Rolle ist nur zu sehen, solange man die Karte gedrückt hält', () => {
    play('b', GAME);
    expect(screen.queryByText('Werwolf')).not.toBeInTheDocument();
    const el = card();
    fireEvent.pointerDown(el);
    expect(screen.getByText('Werwolf')).toBeInTheDocument();
    expect(el).toHaveAccessibleName(/Werwolf/);   // auch für Vorleseprogramme
    fireEvent.pointerUp(el);
    expect(screen.queryByText('Werwolf')).not.toBeInTheDocument();
    fireEvent.keyDown(el, { key: ' ' });
    expect(screen.getByText('Werwolf')).toBeInTheDocument();
    fireEvent.keyUp(el, { key: ' ' });
    expect(screen.queryByText('Werwolf')).not.toBeInTheDocument();
});

test('das Liebespaar erfährt auf der Karte, wer es ist und wie es gewinnt', () => {
    const inLove = { ...GAME, playerState: { ...GAME.playerState, e: { ...GAME.playerState.e, inLove: true }, f: { ...GAME.playerState.f, inLove: true } } };
    play('e', inLove);
    expect(screen.queryByText(/Verliebt/)).not.toBeInTheDocument();
    fireEvent.pointerDown(card());
    expect(screen.getByText(/Verliebt in Fina/)).toBeInTheDocument();
    expect(screen.getByText(/Ihr gewinnt zusammen/)).toBeInTheDocument();
});

test('das Opfer erfährt erst nach der Ansage, dass es tot ist', () => {
    const game = play('e', morning('e'));
    expect(screen.queryByText('Du bist tot.')).not.toBeInTheDocument();
    game.receive({ 'gameState.game': announced(morning('e')) });
    expect(screen.getByText('Du bist tot.')).toBeInTheDocument();
    expect(screen.getByText('Du wurdest nachts gefressen.')).toBeInTheDocument();
});

test('auch die anderen sehen Tote erst nach der Ansage', () => {
    const game = play('d', morning('e'));
    expect(screen.getByText('Emil')).not.toHaveClass('line-through');
    game.receive({ 'gameState.game': announced(morning('e')) });
    expect(screen.getByText('Emil')).toHaveClass('line-through');
});

test('der Jäger schießt auf seinem Handy erst nach der Ansage', async () => {
    const game = play('c', morning('c'));
    expect(screen.queryByText(/Letzter Schuss/)).not.toBeInTheDocument();
    game.receive({ 'gameState.game': announced(morning('c')) });
    expect(screen.getByText(/Letzter Schuss/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Emil' }));
    await userEvent.click(screen.getByRole('button', { name: 'Abschießen' }));
    expect((game.lobby().gameState.game as Game)).toMatchObject({ pendingHunter: null, news: true, recentDeaths: [{ key: 'e' }] });
});

test('das Ergebnis erscheint erst, wenn der Erzähler es nach der Ansage zeigt', async () => {
    const game = play('a', day(GAME));
    await userEvent.click(screen.getByRole('button', { name: 'Ben' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ben hängen' }));
    expect(game.lobby().gameState).toMatchObject({ phase: 'PLAYING', game: { winner: 'DORF' } });
    await userEvent.click(screen.getByRole('button', { name: 'Ergebnis zeigen' }));
    expect(game.lobby().gameState.phase).toBe('FINAL_RESULTS');
});

test('auf einem Handy geht es genauso: Ansage, dann Ergebnis', async () => {
    const roster = NAMES.map((name) => ({ key: name[0].toLowerCase(), name, userId: null }));
    const game = renderEngine(WerwolfEngine, {
        names: NAMES,
        gameState: { phase: 'SINGLE_RUNNING', settings: { mode: 'SINGLE' }, sd: { step: 'PLAY', roster, narratorKey: 'a', roleCounts: {}, game: day(GAME) } },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Ben' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ben hängen' }));
    expect(game.lobby().gameState.sd).toMatchObject({ step: 'PLAY' });
    await userEvent.click(screen.getByRole('button', { name: 'Ergebnis zeigen' }));
    expect(game.lobby().gameState.sd).toMatchObject({ step: 'RESULT' });
    expect(screen.getByText('Das Dorf gewinnt!')).toBeInTheDocument();
});

test('beim Herumgeben verrät die Farbe der Karte nicht, wer Werwolf ist', async () => {
    const roster = NAMES.map((name) => ({ key: name[0].toLowerCase(), name, userId: null }));
    const looks = [0, 3].map((revealIndex) => {
        document.body.innerHTML = '';
        renderEngine(WerwolfEngine, {
            names: NAMES,
            gameState: { phase: 'SINGLE_RUNNING', settings: { mode: 'SINGLE' }, sd: { step: 'REVEAL', revealIndex, revealStage: 'SHOWN', roster, narratorKey: 'a', roleCounts: {}, game: GAME } },
        });
        return screen.getByRole('heading', { level: 3 }).className + screen.getByTestId('role-card').className;
    });
    expect(looks[0]).toBe(looks[1]);
});

test('Punkte: Sieger 5, Erzähler 2', async () => {
    const game = play('a', { ...vote(day(GAME), 'b'), over: true }, { phase: 'FINAL_RESULTS' }, { globalLeaderboard: true });
    await userEvent.click(screen.getByRole('button', { name: /zurück zur Lobby/i }));
    expect(game.last()).toMatchObject({ status: 'LOBBY_WAITING' });
    expect(game.lobby().players.map((p) => p.globalScore)).toEqual([2, 0, 5, 5, 5, 5]);
});

test('Noch eine Runde: Punkte werden verteilt, Erzähler, Rollen und Regeln bleiben', async () => {
    const rules = { witchSelfHeal: false };
    const game = play('a', { ...vote(day(GAME), 'b'), over: true }, { phase: 'FINAL_RESULTS', setupRules: rules }, { globalLeaderboard: true });
    await userEvent.click(screen.getByRole('button', { name: 'Noch eine Runde' }));
    expect(game.lobby()).toMatchObject({ status: 'GAME_IN_PROGRESS', gameState: { phase: 'SETUP', setupNarratorId: 'a', setupRoleCounts: { WERWOLF: 1, DORFBEWOHNER: 4 }, setupRules: rules } });
    expect(game.lobby().gameState.game).toBeUndefined();
    expect(game.lobby().players.map((p) => p.globalScore)).toEqual([2, 0, 5, 5, 5, 5]);
});

test('Sonderregeln gelten auch bei „Jeder sein Handy“', () => {
    const witch = { ...start({ b: 'WERWOLF', c: 'HEXE', d: 'DORFBEWOHNER', e: 'DORFBEWOHNER', f: 'DORFBEWOHNER' }), stepIndex: 1, wolfVictim: 'c' };
    play('a', witch, { setupRules: { witchSelfHeal: false } });
    expect(screen.queryByRole('button', { name: 'Cem retten' })).not.toBeInTheDocument();
});

test('der Günstling sieht auf der Karte die Werwölfe, sie ihn aber nicht', () => {
    const game = start({ b: 'WERWOLF', c: 'GUENSTLING', d: 'DORFBEWOHNER', e: 'DORFBEWOHNER', f: 'DORFBEWOHNER' });
    play('c', game);
    fireEvent.pointerDown(card());
    expect(screen.getByText('Werwolf: Ben')).toBeInTheDocument();
    cleanup();
    play('b', game);
    const el = card();
    fireEvent.pointerDown(el);
    expect(el).not.toHaveTextContent('Cem');
});

describe('Abstimmung am Handy', () => {
    const PHONE = { setupRules: { ...RULES, phoneVote: true } };
    const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
    /** Stimme von einem anderen Handy. */
    const from = (game: ReturnType<typeof play>, uid: string, key: string | null) => {
        const { ballot } = game.lobby().gameState.game as Game;
        game.receive({ [`gameState.votes.${uid}`]: { ballot: ballot!.id, key } });
    };

    test('Standard ist in echt: kein Knopf zum Öffnen', () => {
        play('a', day(GAME));
        expect(screen.queryByRole('button', { name: /Handy/ })).not.toBeInTheDocument();
    });

    test('Erzähler öffnet, sieht nur, wer fehlt, wertet aus und bestätigt das Hängen', async () => {
        const game = play('a', day(GAME), PHONE);
        await click('Abstimmung am Handy öffnen');
        expect(screen.getByText(/0 von 5/)).toBeInTheDocument();
        from(game, 'c', 'b'); from(game, 'd', 'b'); from(game, 'b', 'e'); from(game, 'e', null);
        expect(screen.getByText(/4 von 5/)).toBeInTheDocument();
        expect(screen.getByText(/Es fehlt noch: Fina/)).toBeInTheDocument();
        await click('Auswerten');
        expect(screen.getByText('Die meisten Stimmen hat Ben.')).toBeInTheDocument();
        await click('Ben hängen');
        expect(game.lobby().gameState.game).toMatchObject({ winner: 'DORF', news: true });
    });

    test('Gleichstand: eine Stichwahl, danach hängt niemand', async () => {
        const game = play('a', day(GAME), PHONE);
        await click('Abstimmung am Handy öffnen');
        from(game, 'c', 'b'); from(game, 'b', 'c');
        await click('Auswerten');
        await click('Stichwahl öffnen');
        expect((game.lobby().gameState.game as Game).ballot).toMatchObject({ options: ['b', 'c'], runoff: true, votes: null });
        from(game, 'c', 'b'); from(game, 'b', 'c');
        await click('Auswerten');
        expect(screen.queryByRole('button', { name: 'Stichwahl öffnen' })).not.toBeInTheDocument();
        await click('Niemand wird gehängt');
        expect(game.lobby().gameState.game).toMatchObject({ isDay: false, dayNumber: 2 });
    });

    test('streikt ein Handy, bricht der Erzähler ab und tippt das Ergebnis selbst an', async () => {
        const game = play('a', day(GAME), PHONE);
        await click('Abstimmung am Handy öffnen');
        await click('Abbrechen');
        await click('Emil');
        await click('Emil hängen');
        expect(game.lobby().gameState.game).toMatchObject({ recentDeaths: [{ key: 'e' }] });
    });

    test('Mitspieler wählen, ändern, enthalten sich; erst danach sieht man, wer wen gewählt hat', async () => {
        const open = openBallot(day(GAME));
        const game = play('c', open, PHONE);
        expect(screen.queryByRole('button', { name: 'Cem' })).not.toBeInTheDocument();   // nicht sich selbst
        await click('Ben');
        expect(game.last()).toEqual({ 'gameState.votes.c': { ballot: open.ballot!.id, key: 'b' } });
        expect(screen.getByRole('button', { name: 'Ben' })).toHaveAttribute('aria-pressed', 'true');
        await click('Enthaltung');
        expect(game.last()).toEqual({ 'gameState.votes.c': { ballot: open.ballot!.id, key: null } });
        from(game, 'd', 'b');
        expect(screen.queryByText(/Dana: Ben/)).not.toBeInTheDocument();
        const votes = game.lobby().gameState.votes as Parameters<typeof closeBallot>[1];
        game.receive({ 'gameState.game': closeBallot(open, votes) });
        expect(screen.getByText('Dana: Ben')).toBeInTheDocument();
        expect(screen.getByText('Cem: Enthaltung')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Ben' })).not.toBeInTheDocument();
    });

    test('wer tot ist, stimmt nicht mit', () => {
        const dead = structuredClone(day(GAME));
        dead.playerState.c.alive = false;
        play('c', openBallot(dead), PHONE);
        expect(screen.queryByRole('button', { name: 'Enthaltung' })).not.toBeInTheDocument();
    });
});

test('die eigene Karte passt zu den Sonderregeln', () => {
    play('d', GAME, { setupRules: { ...RULES, seerExactRole: true } });
    const el = card();
    fireEvent.pointerDown(el);
    expect(el).toHaveTextContent(/genaue Rolle/);
    expect(el).not.toHaveTextContent(/Daumen/);
});
