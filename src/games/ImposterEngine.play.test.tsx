// Ablauf einer Imposter-Runde in beiden Modi: was wer sieht und was geschrieben wird.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LobbyView } from '../lib/legacyPatch';
import { renderEngine, toPlayers } from '../test/engineHarness';
import ImposterEngine from './ImposterEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

const NAMES = ['Anna', 'Ben', 'Cem', 'Dana'];
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));
const card = () => button(/gedrückt halten/);
const text = () => document.body.textContent ?? '';

/** Ben ist Imposter, das Wort ist Hund. Anna ist Host. */
const ROUND = {
    settings: { mode: 'MULTI', imposterCount: 1, selectedCategories: ['tiere'], imposterHint: 'word' },
    word: 'Hund', hint: 'Leine', categoryName: 'Tiere', imposters: ['b'], starterId: 'c', startTime: 1,
    participants: toPlayers(NAMES).map(({ id, name }) => ({ id, name })), votes: {}, seen: {},
};
const multi = (phase: string, uid = 'a', state: object = {}, lobby: Partial<LobbyView> = {}, names = NAMES) =>
    renderEngine(ImposterEngine, { names, uid, lobby, gameState: { ...ROUND, phase, ...state } });

beforeEach(() => { window.confirm = () => true; });

describe('Jeder sein Handy', () => {
    test('die Karte ist nur offen, solange der Finger draufliegt', () => {
        multi('ROLE_REVEAL', 'c');
        expect(text()).not.toContain('Hund');
        const closed = card();
        fireEvent.pointerDown(closed);
        expect(text()).toContain('HundDas ist das Geheimwort');
        fireEvent.pointerUp(closed);
        expect(text()).not.toContain('Hund');
    });

    test.each(['ROLE_REVEAL', 'DISCUSSION'])('%s: zugedeckt sieht das Handy des Imposters aus wie jedes andere, offen steht dort sein Hilfswort', (phase) => {
        multi(phase, 'c');
        const innocent = text();
        cleanup();
        multi(phase, 'b');
        expect(text()).toBe(innocent);
        fireEvent.pointerDown(card());
        expect(text()).toContain('ImposterHilfswort: Leine');
        expect(text()).not.toContain('Hund');
    });

    test('Karten haben dieselben Farben, egal welche Rolle', () => {
        const classes = (uid: string) => {
            multi('ROLE_REVEAL', uid);
            fireEvent.pointerDown(card());
            const list = [...document.querySelectorAll('[class]')].map((el) => el.getAttribute('class'));
            cleanup();
            return list;
        };
        expect(classes('b')).toEqual(classes('c'));
    });

    test('wer geschaut hat, zählt beim Host mit', () => {
        const game = multi('ROLE_REVEAL', 'a', { seen: { b: true } });
        expect(screen.getByText('1 von 4 haben geschaut')).toBeInTheDocument();
        fireEvent.pointerDown(card());
        expect(game.last()).toEqual({ 'gameState.seen.a': true });
        expect(screen.getByText('2 von 4 haben geschaut')).toBeInTheDocument();
        fireEvent.pointerUp(button(/Hund/));
        fireEvent.pointerDown(card());
        expect(game.patches).toHaveLength(1);
    });

    test.each(['ROLE_REVEAL', 'DISCUSSION'])('%s: „Neu austeilen“ fragt nach und gibt ein anderes Wort', async (phase) => {
        const game = multi(phase, 'a', { seen: { a: true } }, { usedImposterWords: ['Hund'] });
        window.confirm = () => false;
        await tap('Neu austeilen');
        expect(game.patches).toEqual([]);
        window.confirm = () => true;
        await tap('Neu austeilen');
        const state = game.lobby().gameState;
        expect(state).toMatchObject({ phase: 'ROLE_REVEAL', votes: {}, seen: {}, wordShown: false });
        expect(state.word).not.toBe('Hund');
        expect(state.hint).toBeTruthy();
        cleanup();
        multi(phase, 'c');
        expect(screen.queryByRole('button', { name: 'Neu austeilen' })).not.toBeInTheDocument();
    });

    test('doppelt getippt wird nur einmal ausgeteilt, solange der Server noch nicht geantwortet hat', () => {
        const updateLobbyStatus = vi.fn(() => new Promise<void>(() => {}));
        const lobby: LobbyView = {
            id: 'K4ZP', hostId: 'a', status: 'GAME_IN_PROGRESS', currentGame: 'IMPOSTER', settings: {}, players: toPlayers(NAMES),
            usedImposterWords: [], customImposterWords: [], gameState: { ...ROUND, phase: 'RESULT', summary: {} },
        };
        render(<ImposterEngine lobby={lobby} user={{ uid: 'a' }} isHost db={{}} updateLobbyStatus={updateLobbyStatus} leaveLobby={vi.fn()} />);
        fireEvent.click(button('Nächste Runde'));
        fireEvent.click(button('Nächste Runde'));
        expect(updateLobbyStatus).toHaveBeenCalledTimes(1);
    });

    test('geht jemand mitten in der Runde, steht das da', () => {
        multi('DISCUSSION', 'c', {}, {}, ['Anna', 'Cem', 'Dana']);
        expect(screen.getByText(/Ben ist nicht mehr dabei/)).toBeInTheDocument();
    });

    test('wer erst während der Runde zurückkommt, sieht kein Wort und stimmt nicht mit ab', () => {
        const participants = ROUND.participants.filter((p) => p.id !== 'd');
        multi('DISCUSSION', 'd', { participants });
        expect(screen.getByText(/ab der nächsten Runde/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /gedrückt halten/ })).not.toBeInTheDocument();
        cleanup();
        multi('VOTING', 'd', { participants });
        expect(screen.queryByRole('button', { name: 'Anna' })).not.toBeInTheDocument();
        cleanup();
        multi('VOTING', 'a', { participants });
        expect(screen.queryByRole('button', { name: 'Dana' })).not.toBeInTheDocument();
        expect(button('Auswerten (0/3)')).toBeDisabled();
    });

    test('Abstimmung: alle sehen, wer noch fehlt, aber nicht, wer wen gewählt hat', async () => {
        const game = multi('VOTING', 'c', { votes: { a: 'b' } });
        expect(screen.getByText('Es fehlen noch: Ben, Cem, Dana')).toBeInTheDocument();
        await tap('Ben');
        expect(game.last()).toEqual({ 'gameState.votes.c': 'b' });
        expect(button('Ben')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByText('Es fehlen noch: Ben, Dana')).toBeInTheDocument();
        game.receive({ 'gameState.votes.b': 'a', 'gameState.votes.d': 'b' });
        expect(screen.getByText('Alle haben abgestimmt')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Auswerten/ })).not.toBeInTheDocument();
    });

    test('Raten: erst das Wort für alle aufdecken, dann richtig oder falsch', async () => {
        const game = multi('VOTING', 'a', { votes: { a: 'b', c: 'b', d: 'b', b: 'a' } });
        await tap('Auswerten (4/4)');
        expect(game.lobby().gameState.phase).toBe('GUESS');
        expect(text()).not.toContain('Hund');
        expect(screen.queryByRole('button', { name: 'Richtig' })).not.toBeInTheDocument();
        await tap('Wort aufdecken');
        expect(game.last()).toEqual({ 'gameState.wordShown': true });
        expect(text()).toContain('Hund');
        await tap('Richtig');
        expect(game.lobby().gameState).toMatchObject({ phase: 'RESULT', summary: { votedOutId: 'b', caught: true, guessedCorrect: true } });
        expect(screen.getByRole('heading', { name: 'Imposter gefunden' })).toBeInTheDocument();
    });

    test('Ergebnis zeigt Wort, Hilfswort und wer wen gewählt hat; Punkte nur, wenn es welche gibt', () => {
        const summary = { votedOutId: 'b', caught: true, guessedCorrect: false, entries: [] };
        multi('RESULT', 'c', { votes: { a: 'b', b: 'a' }, summary });
        expect(text()).toContain('Hund');
        expect(text()).toContain('Leine');
        const votes = screen.getByRole('list', { name: 'Stimmen' });
        expect(within(votes).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['AnnaBen', 'BenAnna']);
        expect(text()).not.toMatch(/Punkte|Scoring/);
        cleanup();
        multi('RESULT', 'c', { summary: { ...summary, entries: [{ id: 'a', name: 'Anna', points: 2 }] } }, { settings: { globalLeaderboard: true } });
        expect(screen.getByText('+2')).toBeInTheDocument();
    });

    test('mehrere Imposter: gefunden ist nur der Gewählte', () => {
        multi('RESULT', 'c', { imposters: ['b', 'd'], summary: { votedOutId: 'b', caught: true, entries: [] } });
        expect(screen.getByRole('heading', { name: '1 von 2 Impostern gefunden' })).toBeInTheDocument();
        cleanup();
        multi('RESULT', 'c', { summary: { votedOutId: 'a', caught: false, entries: [] } });
        expect(screen.getByRole('heading', { name: 'Imposter entkommen' })).toBeInTheDocument();
    });
});

test('Ein Handy: eine ganze Runde, zwei Schritte pro Person', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const game = renderEngine(ImposterEngine, { names: NAMES, gameState: { phase: 'SETUP', settings: { ...ROUND.settings, mode: 'SINGLE' } } });
    await tap('Spiel starten');
    const { round } = game.lobby().gameState.sd as { round: { word: string; hint: string; imposterKeys: string[] } };
    for (const [i, name] of NAMES.entries()) {
        expect(screen.getByRole('heading', { name })).toBeInTheDocument();
        const next = button(i < 3 ? `Weitergeben an ${NAMES[i + 1]}` : 'Alle haben geschaut');
        expect(next).toBeDisabled();
        fireEvent.pointerDown(card());
        expect(text()).toContain(round.imposterKeys.includes(name[0].toLowerCase()) ? round.hint : round.word);
        fireEvent.pointerUp(screen.getByRole('button', { name: /Geheimwort|Hilfswort/ }));
        await userEvent.click(next);
    }
    expect(text()).not.toContain(round.word);
    await tap('Abstimmung öffnen');
    const imposter = NAMES.find((n) => round.imposterKeys.includes(n[0].toLowerCase()))!;
    await tap(imposter);
    await tap('Auflösen');
    expect(text()).not.toContain(round.word);
    await tap('Wort aufdecken');
    expect(text()).toContain(round.word);
    await tap('Falsch');
    expect(screen.getByRole('heading', { name: 'Imposter gefunden' })).toBeInTheDocument();
    await tap('Nächste Runde');
    expect(screen.getByRole('heading', { name: 'Anna' })).toBeInTheDocument();
    await tap('Neu austeilen');
    const again = game.lobby().gameState.sd as { round: { word: string }; sessionUsed: string[] };
    expect(again.sessionUsed).toHaveLength(3);
    expect(new Set(again.sessionUsed).size).toBe(3);
});
