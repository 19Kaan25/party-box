// Spielbildschirm von Codenames: wer was sieht und tun darf. Die Regeln selbst prüft codenamesLogic.test.ts.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { updateDoc } from '../lib/firestoreBridge';
import { isSyncedMoment } from '../lib/legacyPatch';
import { renderEngine } from '../test/engineHarness';
import CodenamesEngine from './CodenamesEngine';
import type { Move } from './codenamesLogic';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

// Anna (Host) und Ben, Emil sind Rot, Cem und Dana Blau. Chefs: Anna und Cem. Rot beginnt.
const NAMES = ['Anna', 'Ben', 'Cem', 'Dana', 'Emil'];
const NOW = 1_800_000_000_000;
// 0–8 rot, 9–16 blau, 17–23 neutral, 24 schwarz
const BOARD = Array.from({ length: 25 }, (_, i) => ({ word: `Wort${i}`, color: i < 9 ? 'red' : i < 17 ? 'blue' : i < 24 ? 'neutral' : 'black' }));
const clue: Move = { type: 'clue', turn: 1, word: 'Tier', count: 2, by: 'a', at: NOW };
const reveal = (card: number, turn = 1): Move => ({ type: 'reveal', turn, card, by: 'b', at: NOW });
const open = (uid: string, moves: Move[] = [], state: object = {}, names = NAMES, lobby = {}) => renderEngine(CodenamesEngine, {
    names, uid, lobby,
    gameState: {
        phase: 'PLAYING', board: BOARD, startingTeam: 'red', startedAt: NOW, moves,
        teams: { red: ['a', 'b', 'e'], blue: ['c', 'd'] }, spymasters: { red: 'a', blue: 'c' }, ...state,
    },
});
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const tap = (name: string | RegExp) => userEvent.click(button(name));
const movesOf = (game: ReturnType<typeof open>) => (game.lobby().gameState.moves as Move[]);

beforeEach(() => { vi.spyOn(Date, 'now').mockReturnValue(NOW); });
afterEach(() => { vi.restoreAllMocks(); });

test.each([
    ['a', /Chef.*Team Rot/, /Gib deinem Team einen Hinweis/],
    ['b', /Ermittler.*Team Rot/, /Anna überlegt/],
    ['d', /Ermittler.*Team Blau/, /Anna überlegt/],
])('Kopfzeile von %s: eigene Rolle und wer dran ist', (uid, role, turn) => {
    open(uid);
    expect(screen.getByText(role)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(turn);
    expect(screen.getByLabelText('Team Rot: noch 9 Karten')).toBeInTheDocument();
    expect(screen.getByLabelText('Team Blau: noch 8 Karten')).toBeInTheDocument();
});

test('wer später dazukommt, schaut nur zu', () => {
    open('f', [clue], {}, [...NAMES, 'Fina']);
    expect(screen.getByText('Du schaust zu')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zug beenden' })).not.toBeInTheDocument();
});

test('nur Chefs sehen die Farben, Ermittler erst nach dem Aufdecken', () => {
    open('c');
    expect(button('Wort24, Attentäter')).toBeInTheDocument();
    expect(button('Wort9, blau')).toBeInTheDocument();
    cleanup();
    open('b', [clue, reveal(0)]);
    expect(button('Wort0, rot, aufgedeckt')).toBeInTheDocument();
    expect(button('Wort24')).toBeInTheDocument();
});

describe('Hinweis', () => {
    const word = () => screen.getByRole('textbox', { name: 'Dein Hinweis' });

    test('Enter sendet Wort und Zahl', async () => {
        const game = open('a');
        await tap('Anzahl erhöhen');
        await userEvent.type(word(), ' Tier {Enter}');
        expect(movesOf(game)).toEqual([{ type: 'clue', turn: 1, word: 'Tier', count: 2, by: 'a', at: NOW }]);
        expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('Ben und Emil raten');
    });

    test('ohne Expertenhinweise geht die Zahl von 1 bis 9', async () => {
        open('a');
        expect(button('Anzahl verringern')).toBeDisabled();
        for (let i = 0; i < 8; i++) await tap('Anzahl erhöhen');
        expect(screen.getByText('9', { selector: 'form *' })).toBeInTheDocument();
        expect(button('Anzahl erhöhen')).toBeDisabled();
    });

    test('mit Expertenhinweisen gehen auch 0 und ∞', async () => {
        const setup = { expertClues: true };
        const zero = open('a', [], { setup });
        await tap('Anzahl verringern');
        await userEvent.type(word(), 'Tier{Enter}');
        expect(movesOf(zero)[0]).toMatchObject({ count: 0 });
        cleanup();
        const all = open('a', [], { setup });
        for (let i = 0; i < 9; i++) await tap('Anzahl erhöhen');
        expect(screen.getByText('∞')).toBeInTheDocument();
        await userEvent.type(word(), 'Tier{Enter}');
        expect(movesOf(all)[0]).toMatchObject({ count: null });
    });

    test('ein Wort vom Spielfeld und ein leeres gehen nicht', async () => {
        const game = open('a');
        await userEvent.type(word(), '  {Enter}');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        await userEvent.type(word(), 'wort3{Enter}');
        expect(screen.getByRole('alert')).toHaveTextContent('„Wort3“ steht auf dem Spielfeld.');
        expect(movesOf(game)).toEqual([]);
    });

    test('bisherige Hinweise beider Teams stehen da', () => {
        open('b', [clue, reveal(0), reveal(17), { ...clue, turn: 2, word: 'Auto', count: null }]);
        const list = within(screen.getByRole('region', { name: 'Bisherige Hinweise' }));
        expect(list.getByText(/Tier/).closest('li')).toHaveTextContent('Tier 21 gefunden');
        expect(list.getByText(/Auto/).closest('li')).toHaveTextContent('Auto ∞0 gefunden');
    });
});

describe('Raten', () => {
    test('antippen deckt noch nichts auf, erst der zweite Schritt', async () => {
        const game = open('b', [clue]);
        expect(button('Karte antippen')).toBeDisabled();
        await tap('Wort0');
        expect(movesOf(game)).toHaveLength(1);
        await tap('„Wort0“ aufdecken');
        expect(movesOf(game).at(-1)).toEqual({ type: 'reveal', turn: 1, card: 0, by: 'b', at: NOW });
        expect(button('Karte antippen')).toBeDisabled();
        expect(screen.getByRole('status')).toHaveTextContent('noch 2 Karten');
    });

    test('eine Karte ist Pflicht: „Zug beenden“ geht erst nach dem Aufdecken, in jedem Zug neu', () => {
        const game = open('b', [clue]);
        expect(button('Zug beenden')).toBeDisabled();
        expect(screen.getByRole('status')).toHaveTextContent('Ratet: noch 3 Karten, mindestens eine');
        game.receive({ 'gameState.moves': [clue, reveal(0)] });
        expect(button('Zug beenden')).toBeEnabled();
        expect(screen.getByRole('status')).not.toHaveTextContent('mindestens');
        game.receive({ 'gameState.moves': [clue, reveal(0), reveal(17), { ...clue, turn: 2 }, reveal(18, 2), { ...clue, turn: 3 }] });
        expect(button('Zug beenden')).toBeDisabled();
    });

    test('springt der Host für fehlende Ermittler ein, muss er keine Karte für sie aufdecken', () => {
        open('a', [clue, reveal(17), { ...clue, turn: 2 }], {}, ['Anna', 'Ben', 'Cem', 'Emil']);
        expect(button('Zug beenden')).toBeEnabled();
    });

    test('ohne Hinweis und für alle anderen geht nichts', async () => {
        for (const [uid, moves] of [['b', []], ['a', [clue]], ['c', [clue]], ['d', [clue]]] as const) {
            const game = open(uid, [...moves]);
            await userEvent.click(screen.getByRole('button', { name: /^Wort0/ }));
            expect(screen.queryByRole('button', { name: /aufdecken|Zug beenden|vormerken/ })).not.toBeInTheDocument();
            expect(game.patches).toEqual([]);
            cleanup();
        }
    });

    test('die Auswahl verfällt, wenn jemand anders die Karte aufdeckt oder der Zug endet', async () => {
        const game = open('b', [clue]);
        await tap('Wort0');
        game.receive({ 'gameState.moves': [clue, reveal(0)] });
        expect(button('Karte antippen')).toBeDisabled();
        await tap('Zug beenden');
        expect(movesOf(game).at(-1)).toEqual({ type: 'end', turn: 1, by: 'b', at: NOW });
        expect(screen.getByRole('status')).toHaveTextContent('Cem überlegt');
    });
});

describe('Vormerken', () => {
    test('der Knopf an der Karte merkt für diesen Zug vor und wieder ab', async () => {
        const game = open('b', [clue]);
        await tap('Wort3 vormerken');
        await tap('Wort4 vormerken');
        expect(game.last()).toEqual({ 'gameState.marks.b': { turn: 1, cards: [3, 4] } });
        expect(button('Wort3 vormerken')).toHaveAttribute('aria-pressed', 'true');
        await tap('Wort3 vormerken');
        expect(game.last()).toEqual({ 'gameState.marks.b': { turn: 1, cards: [4] } });
        expect(movesOf(game)).toHaveLength(1);
    });

    test('das eigene Team sieht, wer vorgemerkt hat, das andere nicht, und nach dem Zug ist es weg', () => {
        const marks = { b: { turn: 1, cards: [3] } };
        for (const uid of ['a', 'e']) {
            open(uid, [clue], { marks });
            expect(screen.getByText('Vorgemerkt von Ben')).toBeInTheDocument();
            cleanup();
        }
        open('d', [clue], { marks });
        expect(screen.queryByText(/Vorgemerkt/)).not.toBeInTheDocument();
        cleanup();
        open('e', [clue, reveal(17)], { marks });
        expect(screen.queryByText(/Vorgemerkt/)).not.toBeInTheDocument();
    });
});

describe('Zeit', () => {
    const setup = { chiefSeconds: 60, agentSeconds: 60 };
    const later = (seconds: number) => {
        vi.mocked(Date.now).mockReturnValue(NOW + seconds * 1000);
        act(() => { vi.advanceTimersByTime(300); });
    };
    beforeEach(() => { vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }); });
    afterEach(() => { vi.useRealTimers(); });

    test('ohne Einstellung gibt es keine Uhr', () => {
        open('b', [clue]);
        expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    });

    test('läuft die Zeit der Ermittler ab, endet der Zug genau einmal', () => {
        const game = open('b', [clue], { setup });
        later(50);
        expect(screen.getByRole('timer')).toHaveTextContent('0:10');
        later(60);
        later(61);
        expect(movesOf(game).slice(1)).toEqual([{ type: 'timeout', turn: 1, at: NOW + 60_000 }]);
        expect(screen.getByRole('status')).toHaveTextContent('Cem überlegt');
    });

    test('ohne Netz wird das Ende mit Abstand neu gemeldet, nicht in Dauerschleife', async () => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
        const game = open('b', [clue], { setup });
        vi.mocked(updateDoc).mockClear().mockRejectedValueOnce(new Error('offline'));
        let t = NOW + 60_000;
        vi.mocked(Date.now).mockImplementation(() => t++);
        // Einzeln, sonst rendert React die Ticks erst am Ende gemeinsam.
        const twoSeconds = async () => { for (let i = 0; i < 8; i++) await act(() => vi.advanceTimersByTimeAsync(250)); };
        await twoSeconds();
        expect(updateDoc).toHaveBeenCalledTimes(1);
        await twoSeconds();
        expect(updateDoc).toHaveBeenCalledTimes(2);
        expect(movesOf(game)).toHaveLength(2);
    });

    test('beim Chef läuft sie nur ab, der Zug geht weiter', () => {
        const game = open('a', [], { setup });
        later(70);
        expect(screen.getByRole('timer')).toHaveTextContent('0:00');
        expect(game.patches).toEqual([]);
        expect(screen.getByRole('textbox', { name: 'Dein Hinweis' })).toBeInTheDocument();
    });
});

test('Aktionen zeigt erst der Server an: Wer zu spät aufdeckt, sieht sonst kurz die Auflösung', async () => {
    const game = open('b', [clue]);
    await tap('Wort24');
    await tap('„Wort24“ aufdecken');
    expect(isSyncedMoment(game.last()!)).toBe(true);
});

test('geht das Senden schief, steht das da und der Hinweis bleibt im Feld', async () => {
    open('a');
    vi.mocked(updateDoc).mockRejectedValueOnce(new Error('offline'));
    await userEvent.type(screen.getByRole('textbox', { name: 'Dein Hinweis' }), 'Tier{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Nicht gesendet');
    expect(screen.getByRole('textbox', { name: 'Dein Hinweis' })).toHaveValue('Tier');
    await tap('Senden');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('wer sich erst nach dem Start zum Chef macht, ändert die laufende Partie nicht', async () => {
    const game = open('a', [], { phase: 'TEAM_SETUP' });
    await tap('Spiel starten');
    game.receive({ 'gameState.picks.b': { team: 'red', chief: true }, 'gameState.spymasters.red': 'b' });
    expect(screen.getByText('Chef, Team Rot')).toBeInTheDocument();
});

test('fehlen alle Zuständigen, übernimmt der Host den Zug', async () => {
    const game = open('a', [clue, reveal(17)], {}, ['Anna', 'Ben', 'Emil']);
    expect(screen.getByText(/nicht mehr im Spiel/)).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Dein Hinweis' }), 'Auto{Enter}');
    expect(movesOf(game).at(-1)).toMatchObject({ type: 'clue', turn: 2, word: 'Auto' });
});

test('eine Partie aus der alten App-Version beginnt mit ihrem Spielfeld von vorn', () => {
    open('a', undefined, { moves: undefined, startedAt: undefined, turn: 'BLUE_OPERATIVE', phase: 'REVIEW' });
    expect(screen.getByRole('status')).toHaveTextContent('Gib deinem Team einen Hinweis');
});

describe('Ende', () => {
    const lost = [clue, reveal(24)];
    const settings = { settings: { globalLeaderboard: true } };

    test('Sieger, Grund und alle Farben', () => {
        open('b', lost);
        expect(screen.getByRole('heading', { name: 'Team Blau gewinnt!' })).toBeInTheDocument();
        expect(screen.getByText('Team Rot hat den Attentäter aufgedeckt.')).toBeInTheDocument();
        expect(screen.getByLabelText('Wort9, blau')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: /Nochmal/ })).not.toBeInTheDocument();
    });

    test('„Nochmal“ verbucht die Punkte und behält die Teams', async () => {
        const game = open('a', lost, { usedWords: ['Wort1'] }, NAMES, settings);
        await tap('Nochmal');
        expect(game.lobby().players.map((p) => p.globalScore)).toEqual([0, 0, 5, 5, 0]);
        expect(game.lobby().gameState).toMatchObject({ phase: 'TEAM_SETUP', spymasters: { red: 'a', blue: 'c' }, usedWords: ['Wort1'] });
        expect(game.lobby().gameState.board).toBeUndefined();
    });

    test('zurück zur Lobby verbucht die Punkte nur mit Rangliste', async () => {
        for (const [lobby, points] of [[settings, 5], [{}, 0]] as const) {
            const game = open('a', lost, {}, NAMES, lobby);
            await tap('Zurück zur Lobby');
            expect(game.lobby().status).toBe('LOBBY_WAITING');
            expect(game.lobby().players[2].globalScore).toBe(points);
            cleanup();
        }
    });
});
