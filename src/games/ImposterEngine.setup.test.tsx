// Regeln der Imposter-Einstellungen in beiden Modi: Sperren, Grenzen, was geschrieben wird.
// Kein Netzwerk: Patches landen im Halter aus test/engineHarness.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IMPOSTER_CATEGORIES } from '../constants/imposterCategories';
import { createInitialGameState } from '../constants/gameSetup';
import type { LobbyView } from '../lib/legacyPatch';
import { renderEngine } from '../test/engineHarness';
import type { RosterEntry } from '../utils/roster';
import ImposterEngine from './ImposterEngine';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

type Mode = 'MULTI' | 'SINGLE';
const ABC = ['Anna', 'Ben', 'Cem'];
const initial = createInitialGameState('IMPOSTER');

function open(mode: Mode, names = ABC, settings: object = {}, lobby: Partial<LobbyView> = {}, uid?: string) {
    return renderEngine(ImposterEngine, { names, uid, lobby, gameState: { ...initial, settings: { ...initial.settings, mode, ...settings } } });
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));
const start = () => button('Spiel starten');
const more = () => button('Anzahl Imposter erhöhen');
const fewer = () => button('Anzahl Imposter verringern');
const ownWord = () => screen.getByRole('textbox', { name: 'Eigenes Wort' });
const ownHint = () => screen.getByRole('textbox', { name: 'Hilfswort dazu' });
const addOwn = async (word: string, hint: string) => {
    await userEvent.type(ownWord(), word);
    await userEvent.type(ownHint(), `${hint}{Enter}`);
};
const hold = () => fireEvent.pointerDown(button(/gedrückt halten/));
const ALL = Object.keys(IMPOSTER_CATEGORIES);

/** Was der Start festlegt, für beide Modi in einer Form. */
function started(game: ReturnType<typeof open>) {
    const state = game.lobby().gameState as Record<string, never>;
    const round = (state.sd as { round?: { word: string | null; categoryName: string | null; imposterKeys: string[] } } | undefined)?.round;
    return round
        ? { phase: state.phase, word: round.word, category: round.categoryName, imposters: round.imposterKeys }
        : { phase: state.phase, word: state.word, category: state.categoryName, imposters: state.imposters as string[] };
}

beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    window.confirm = () => false;
});

describe.each<Mode>(['MULTI', 'SINGLE'])('Beide Modi: %s', (mode) => {
    test('Voreinstellung ist mit 3 Personen startklar, mit 2 gesperrt', () => {
        open(mode);
        expect(start()).toBeEnabled();
        cleanup();
        open(mode, ['Anna', 'Ben']);
        expect(start()).toBeDisabled();
        expect(screen.getByText(/mindestens 3/i)).toBeInTheDocument();
    });

    test('Kategorien lassen sich an- und abwählen, ohne Wörter ist der Start gesperrt', async () => {
        const game = open(mode, ABC, { selectedCategories: ['orte'] });
        await tap(/^Tiere/);
        expect(game.last()).toEqual({ 'gameState.settings.selectedCategories': ['orte', 'tiere'] });
        await tap(/^Orte/);
        await tap(/^Tiere/);
        expect(game.last()).toEqual({ 'gameState.settings.selectedCategories': [] });
        expect(start()).toBeDisabled();
        expect(screen.getByText(/wähle .*Kategorie/i)).toBeInTheDocument();
        await tap(/^Eigene Wörter/);          // gewählt, aber noch leer
        expect(start()).toBeDisabled();
        await addOwn('Zebra', 'Streifen');
        expect(start()).toBeEnabled();
    });

    test('zu Beginn sind alle Kategorien gewählt, abgeschaffte aus alten Lobbys zählen nicht', () => {
        open(mode);
        for (const { name } of Object.values(IMPOSTER_CATEGORIES)) expect(button(name)).toHaveAttribute('aria-pressed', 'true');
        cleanup();
        open(mode, ABC, { selectedCategories: ['berufe'] });
        expect(start()).toBeDisabled();
        expect(screen.getByText(/wähle .*Kategorie/i)).toBeInTheDocument();
    });

    test('Anzahl Imposter: von 1 bis alle außer einem', async () => {
        const game = open(mode);
        expect(fewer()).toBeDisabled();
        await userEvent.click(more());
        expect(game.last()).toEqual({ 'gameState.settings.imposterCount': 2 });
        expect(more()).toBeDisabled();
        await userEvent.click(fewer());
        expect(game.last()).toEqual({ 'gameState.settings.imposterCount': 1 });
    });

    test('Runden, in denen alle Imposter sind: zuerst aus, in Schritten von 5 Prozent bis 95', async () => {
        const game = open(mode);
        const row = () => screen.getByRole('group', { name: 'Zufällig sind alle Imposter' });
        expect(row()).toHaveTextContent('Aus');
        expect(button('Zufällig sind alle Imposter verringern')).toBeDisabled();
        await tap('Zufällig sind alle Imposter erhöhen');
        expect(game.last()).toEqual({ 'gameState.settings.allImposterChance': 5 });
        expect(row()).toHaveTextContent('5 %');
        cleanup();
        open(mode, ABC, { allImposterChance: 95 });
        expect(button('Zufällig sind alle Imposter erhöhen')).toBeDisabled();
    });

    test.each(['none', 'category', 'word'])('sind zufällig alle Imposter, sieht die Karte aus wie sonst (Hinweis: %s)', async (imposterHint) => {
        const card = async (allImposterChance: number) => {
            const game = open(mode, ABC, { allImposterChance, imposterHint, selectedCategories: ['tiere'] });
            await userEvent.click(start());
            hold();
            const round = started(game);
            const text = document.body.textContent;
            const used = game.lobby().usedImposterWords;
            cleanup();
            return { text, round, used };
        };
        const all = await card(50);
        expect(all.round).toMatchObject({ word: null });
        expect([...all.round.imposters].sort()).toEqual(['a', 'b', 'c']);
        expect(all.used).toEqual([]);
        // 0.99 mischt so, dass Anna der eine Imposter ist; das Wort bleibt das erste, damit der Hinweis gleich ist.
        vi.mocked(Math.random).mockReturnValue(0.99).mockReturnValueOnce(0.99).mockReturnValueOnce(0);
        const usual = await card(0);
        expect(usual.round.imposters).toEqual(['a']);
        expect(usual.round.word).not.toBeNull();
        expect(all.text).toContain(imposterHint === 'none' ? 'ImposterOhne Hilfswort' : 'Imposter');
        if (imposterHint === 'category') expect(all.text).toContain('ImposterKategorie: Tiere');
        if (imposterHint === 'word') expect(all.text).toContain(`ImposterHilfswort: ${IMPOSTER_CATEGORIES.tiere.words.Hund}`);
        expect(all.text).toBe(usual.text);
    });

    test('Der Imposter sieht zu Beginn das Hilfswort, umstellbar auf Kategorie oder Nichts', async () => {
        const game = open(mode);
        expect(button('Hilfswort')).toHaveAttribute('aria-pressed', 'true');
        expect(button('Hilfswort').closest('details')).toBeNull();
        await tap(/^Kategorie/);
        expect(game.last()).toEqual({ 'gameState.settings.imposterHint': 'category' });
        await tap(/^Nichts/);
        expect(game.last()).toEqual({ 'gameState.settings.imposterHint': 'none' });
    });

    test('mehr Imposter gespeichert als Leute da sind: einer bleibt unschuldig und kennt das Wort', async () => {
        const game = open(mode, ABC, { imposterCount: 5 });
        await userEvent.click(start());
        expect(started(game).imposters).toHaveLength(2);
        expect(started(game).word).not.toBeNull();
    });

    test('Start: so viele Imposter wie eingestellt, Wort und Kategorie passen zur Auswahl', async () => {
        const game = open(mode, [...ABC, 'Dana'], { imposterCount: 2, selectedCategories: ['tiere'] });
        await userEvent.click(start());
        const { imposters, word, category, phase } = started(game);
        expect(phase).toBe(mode === 'MULTI' ? 'ROLE_REVEAL' : 'SINGLE_RUNNING');
        expect(new Set(imposters).size).toBe(2);
        expect(Object.keys(IMPOSTER_CATEGORIES.tiere.words)).toContain(word);
        expect(category).toBe('Tiere');
    });

    test('schon gespielte Wörter kommen erst wieder, wenn alle durch sind', async () => {
        const words = { selectedCategories: ['custom'] };
        const game = open(mode, ABC, words, { customImposterWords: ['Zebra', 'Yak'], usedImposterWords: ['Zebra'] });
        await userEvent.click(start());
        expect(started(game)).toMatchObject({ word: 'Yak', category: 'Eigene Wörter' });
        cleanup();
        const again = open(mode, ABC, words, { customImposterWords: ['Zebra', 'Yak'], usedImposterWords: ['Zebra', 'Yak'] });
        await userEvent.click(start());
        expect(started(again).word).toBe('Zebra');
    });

    test('eigene Wörter: nur mit Hilfswort, ohne Leerzeichen am Rand, höchstens 40 Zeichen', async () => {
        const game = open(mode);
        await userEvent.type(ownWord(), '  Zebra {Enter}');
        expect(game.patches).toEqual([]);
        expect(button('Wort hinzufügen')).toBeDisabled();
        await userEvent.type(ownHint(), ' Streifen {Enter}');
        await addOwn('x'.repeat(45), 'y'.repeat(45));
        expect(game.lobby().customImposterWords).toEqual([{ word: 'Zebra', hint: 'Streifen' }, { word: 'x'.repeat(40), hint: 'y'.repeat(40) }]);
    });

    test('dasselbe eigene Wort noch einmal ändert sein Hilfswort, auch bei alten Wörtern ohne', async () => {
        const game = open(mode, ABC, {}, { customImposterWords: ['Zebra'] });
        await addOwn('Zebra', 'Streifen');
        expect(game.lobby().customImposterWords).toEqual([{ word: 'Zebra', hint: 'Streifen' }]);
        expect(screen.getByText('Streifen')).toBeInTheDocument();
    });

    test('geht jemand weg, bleibt trotzdem einer unschuldig, ohne Nachfrage', async () => {
        const game = open(mode, [...ABC, 'Dana'], { imposterCount: 3 });
        if (mode === 'MULTI') game.setPlayers(ABC); else await tap('Dana spielt nicht mit');
        const ask = vi.fn(() => false);
        window.confirm = ask;
        await userEvent.click(start());
        expect(ask).not.toHaveBeenCalled();
        expect(started(game).imposters).toHaveLength(2);
    });

    test('ein eigenes Wort wählt die Kachel „Eigene Wörter“ mit, abwählen geht danach weiterhin', async () => {
        const game = open(mode, ABC, { selectedCategories: ['orte'] });
        const size = Object.keys(IMPOSTER_CATEGORIES.orte.words).length;
        expect(button(/^Eigene Wörter/)).toHaveAttribute('aria-pressed', 'false');
        await addOwn('Zebra', 'Streifen');
        expect(button(/^Eigene Wörter/)).toHaveAttribute('aria-pressed', 'true');
        expect(game.lobby().gameState.settings).toMatchObject({ selectedCategories: ['orte', 'custom'] });
        expect(screen.getByText(`Kategorien (${size + 1} Wörter)`)).toBeInTheDocument();
        await tap(/^Eigene Wörter/);
        expect(screen.getByText(`Kategorien (${size} Wörter)`)).toBeInTheDocument();
        expect(screen.getByText(/zählen erst/)).toBeInTheDocument();
    });

    test('eigene Wörter löschen, das letzte sperrt den Start, wenn sonst nichts gewählt ist', async () => {
        const game = open(mode, ABC, { selectedCategories: ['custom'] }, { customImposterWords: ['Zebra', 'Yak'] });
        await tap('Wort Zebra löschen');
        expect(game.lobby().customImposterWords).toEqual([{ word: 'Yak', hint: 'Eigene Wörter' }]);
        expect(start()).toBeEnabled();
        await tap('Wort Yak löschen');
        expect(start()).toBeDisabled();
        expect(screen.getByText(/„Weitere Regeln“ eigene Wörter/)).toBeInTheDocument();
    });

    test('alle Kategorien auf einmal an und aus', async () => {
        const game = open(mode);
        await tap('Alle');
        expect(game.last()).toEqual({ 'gameState.settings.selectedCategories': [...ALL, 'custom'] });
        await tap('Keine');
        expect(game.last()).toEqual({ 'gameState.settings.selectedCategories': [] });
        expect(start()).toBeDisabled();
    });

    test('ein Tipp auf den schon gewählten Modus ändert nichts', async () => {
        const game = open(mode);
        const current = button(mode === 'MULTI' ? 'Jeder sein Handy' : 'Ein Handy');
        expect(current).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(current);
        expect(game.patches).toEqual([]);
    });
});

describe('Jeder sein Handy', () => {
    test('Start hält fest, wer mitspielt, und merkt sich das Wort', async () => {
        const game = open('MULTI');
        await userEvent.click(start());
        expect(game.lobby()).toMatchObject({ status: 'GAME_IN_PROGRESS', currentGame: 'IMPOSTER' });
        expect(game.lobby().gameState).toMatchObject({
            participants: [{ id: 'a', name: 'Anna' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Cem' }],
            starterId: 'a', votes: {}, votedOutId: null, summary: null, settings: { mode: 'MULTI', imposterCount: 1 },
        });
        expect(game.lobby().usedImposterWords).toEqual([game.lobby().gameState.word]);
    });

    test('Mitspieler können nichts verstellen und nicht starten', async () => {
        const game = open('MULTI', ABC, { imposterCount: 2 }, {}, 'b');
        expect(ownWord()).toBeDisabled();
        for (const each of screen.getAllByRole('button')) await userEvent.click(each);
        expect(game.patches).toEqual([]);
    });
});

describe('Ein Handy', () => {
    const roster = (game: ReturnType<typeof open>) => (game.lobby().gameState.sd as { roster: RosterEntry[] }).roster;
    const names = (game: ReturnType<typeof open>) => roster(game).map((r) => r.name);
    const guestField = () => screen.getByPlaceholderText(/Name ohne Account/);
    const addGuest = (name: string) => userEvent.type(guestField(), `${name}{Enter}`);

    test('Gäste ohne Handy zählen mit, bekommen aber keine Nutzer-ID', async () => {
        const game = open('SINGLE', ['Anna', 'Ben']);
        await addGuest('  Gustav ');
        expect(roster(game)[2]).toEqual({ key: expect.stringMatching(/^guest-/), name: 'Gustav', userId: null });
        expect(start()).toBeEnabled();
    });

    test('Gastnamen: höchstens 20 Zeichen, nicht leer; bei 20 Personen ist Schluss', async () => {
        const game = open('SINGLE', ['Anna']);
        await addGuest('   ');
        expect(game.patches).toEqual([]);
        await userEvent.clear(guestField());
        for (let i = 0; i < 20; i++) await addGuest(`G${i}`.padEnd(i ? 3 : 25, 'x'));
        expect(names(game)).toHaveLength(20);
        expect(names(game)[1]).toHaveLength(20);
    });

    test('Mitspieler herausnehmen, wieder aufnehmen und umsortieren', async () => {
        const game = open('SINGLE', [...ABC, 'Dana']);
        await userEvent.click(button('Ben spielt nicht mit'));
        expect(names(game)).toEqual(['Anna', 'Cem', 'Dana']);
        await tap('Ben');
        expect(roster(game)[3]).toEqual({ key: 'b', name: 'Ben', userId: 'b' });
        await userEvent.click(button('Ben nach oben'));
        await userEvent.click(button('Cem nach unten'));
        expect(names(game)).toEqual(['Anna', 'Ben', 'Cem', 'Dana']);
        expect(button('Dana nach unten')).toBeDisabled();
    });

    test('die Grenze der Imposter richtet sich nach der Liste, nicht nach der Lobby', async () => {
        open('SINGLE', ABC, { imposterCount: 2 });
        expect(more()).toBeDisabled();
        await addGuest('Gustav');
        expect(more()).toBeEnabled();
    });

    test('wer später in die Lobby kommt, spielt erst nach Antippen mit; wer geht, bleibt auf der Liste', async () => {
        const game = open('SINGLE');
        game.setPlayers(['Anna', 'Ben', 'Dana']);
        await tap('Dana');
        expect(names(game)).toEqual(['Anna', 'Ben', 'Cem', 'Dana']);
    });

    test('Start schreibt Liste und Runde, das Handy liegt bei der ersten Person', async () => {
        const game = open('SINGLE');
        await userEvent.click(start());
        expect(game.last()).toMatchObject({
            'gameState.phase': 'SINGLE_RUNNING', 'gameState.sd.step': 'REVEAL', 'gameState.sd.revealIndex': 0,
            'gameState.sd.revealStage': 'HANDOFF', 'gameState.sd.votedOutKey': null, 'gameState.sd.summary': null,
        });
        expect(names(game)).toEqual(ABC);
        expect(game.last()?.['gameState.sd.sessionUsed']).toEqual([started(game).word]);
        expect(screen.getByRole('heading', { name: 'Anna' })).toBeInTheDocument();
    });

    test('Mitspieler sehen die Einstellungen live, nach dem Start weder Einstellungen noch Karten', () => {
        const game = open('SINGLE', ABC, {}, {}, 'b');
        const roster = [{ key: 'g', name: 'Gustav', userId: null }];
        game.receive({ 'gameState.sd.roster': roster });
        expect(screen.getByText('Gustav')).toBeInTheDocument();
        expect(more()).toBeInTheDocument();
        const round = { word: 'Zoo', categoryName: null, imposterKeys: ['g'], startIndex: 0 };
        game.receive({ 'gameState.phase': 'SINGLE_RUNNING', 'gameState.sd.step': 'REVEAL', 'gameState.sd.round': round });
        expect(screen.queryByRole('button', { name: /starten|gedrückt halten/ })).not.toBeInTheDocument();
    });
});

test('Moduswechsel hin und zurück behält Kategorien, Anzahl, Hinweis und Mitspielerliste', async () => {
    const chosen = { selectedCategories: ['tiere'], imposterCount: 2, imposterHint: 'category' };
    const game = open('MULTI', ABC, chosen);
    await tap(/^Ein Handy/);
    expect(game.last()).toEqual({ 'gameState.settings.mode': 'SINGLE', 'gameState.sd.step': 'SETUP' });
    await userEvent.type(screen.getByPlaceholderText(/Name ohne Account/), 'Gustav{Enter}');
    await tap(/^Jeder sein Handy/);
    expect(game.lobby().gameState).toMatchObject({ phase: 'SETUP', settings: { ...chosen, mode: 'MULTI' } });
    expect(screen.queryByText('Gustav')).not.toBeInTheDocument();
    await tap(/^Ein Handy/);
    expect(screen.getByText('Gustav')).toBeInTheDocument();
    expect(game.lobby().gameState.settings).toMatchObject({ ...chosen, mode: 'SINGLE' });
});

test('Ein Handy: Mitspieler können auch per Tastatur nicht starten', async () => {
    const names = ['Anna', 'Ben', 'Cem'];
    const gameState = createInitialGameState('IMPOSTER') as { settings: object };
    const roster = names.map((n) => ({ key: n, name: n, userId: n[0].toLowerCase() }));
    const game = renderEngine(ImposterEngine, {
        names, uid: 'b', gameState: { ...gameState, settings: { ...gameState.settings, mode: 'SINGLE' }, sd: { step: 'SETUP', roster } },
    });
    expect(screen.queryByRole('button', { name: /starten/ })).not.toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(game.patches).toEqual([]);
});

test('Nächste Runde: ist jemand gegangen, bleibt trotzdem einer unschuldig', async () => {
    const settings = { ...(initial.settings as object), imposterCount: 3 };
    const game = renderEngine(ImposterEngine, {
        names: ABC, gameState: { phase: 'RESULT', settings, imposters: ['a', 'b', 'c'], word: 'Zoo', summary: {} },
    });
    await tap('Nächste Runde');
    expect(started(game)).toMatchObject({ phase: 'ROLE_REVEAL', imposters: expect.objectContaining({ length: 2 }) });
});

test('Ein Handy: Mitspieler können nichts verstellen', async () => {
    const game = open('SINGLE', ABC, { imposterCount: 2 }, { customImposterWords: ['Zebra'] }, 'b');
    for (const each of screen.getAllByRole('button')) await userEvent.click(each);
    expect(game.patches).toEqual([]);
});

test('Ein Handy: „Weitere Regeln“ bleiben beim Mitspieler offen, wenn der Host die Liste ändert', async () => {
    const game = open('SINGLE', ABC, {}, {}, 'b');
    const rules = () => screen.getByText('Weitere Regeln').closest('details');
    const before = rules();   // neu aufgebaut wäre es wieder zu
    game.receive({ 'gameState.sd.roster': [{ key: 'guest-1', name: 'Oma', userId: null }] });
    expect(screen.getByRole('button', { name: 'Oma spielt nicht mit' })).toBeInTheDocument();
    expect(rules()).toBe(before);
});
