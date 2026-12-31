// Regeln der Codenames-Einstellungen: Teams, Chefs und Wörter auf einem Bildschirm.
// Kein Netzwerk: Patches landen im Halter aus test/engineHarness.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CODENAMES_WORDS } from '../constants/gameData';
import { createInitialGameState } from '../constants/gameSetup';
import { applyLegacyPatch } from '../lib/legacyPatch';
import { renderEngine } from '../test/engineHarness';
import CodenamesEngine from './CodenamesEngine';
import { MAX_WORD, currentTeams } from './codenamesLogic';

vi.mock('../lib/firestoreBridge', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../lib/firestoreBridge')>()),
    updateDoc: vi.fn(),
}));

const ABCD = ['Anna', 'Ben', 'Cem', 'Dana'];
const FULL = { teams: { red: ['a', 'b'], blue: ['c', 'd'] }, spymasters: { red: 'a', blue: 'c' } };
const CATALOG = CODENAMES_WORDS.map((word) => word.toUpperCase());
const open = (gameState: object = {}, uid?: string) =>
    renderEngine(CodenamesEngine, { names: ABCD, uid, gameState: { ...createInitialGameState('CODENAMES'), ...gameState } });
const tap = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const NEXT = 'Spiel starten';
const start = () => tap(NEXT);

beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    window.confirm = () => false;
});

describe('Teams', () => {
    const join = (team: 'Rot' | 'Blau', what: string) => tap(`${what}, Team ${team}`);
    const CHIEF = 'Chef werden', AGENT = 'Ermittler werden';
    /** Die Einteilung, wie sie beim Start ins Spiel geht. */
    const teamsOf = (game: ReturnType<typeof open>) => currentTeams(game.lobby().gameState, game.lobby().players);

    test('jeder teilt sich selbst ein, auch Mitspieler', async () => {
        const game = open({}, 'b');
        await join('Blau', AGENT);
        expect(teamsOf(game)).toEqual({ teams: { red: [], blue: ['b'] }, spymasters: { red: null, blue: null } });
        await join('Rot', AGENT);
        expect(teamsOf(game).teams).toEqual({ red: ['b'], blue: [] });
    });

    test('ein Chef pro Team: wer den Posten übernimmt, macht den alten zum Ermittler', async () => {
        const game = open(FULL, 'b');
        await join('Rot', CHIEF);
        expect(teamsOf(game)).toEqual({ teams: { red: ['a', 'b'], blue: ['c', 'd'] }, spymasters: { red: 'b', blue: 'c' } });
    });

    test('der Chef gibt den Posten ab, wenn er Ermittler wird oder das Team wechselt', async () => {
        const game = open(FULL);
        await join('Rot', AGENT);
        expect(teamsOf(game)).toEqual({ teams: { red: ['a', 'b'], blue: ['c', 'd'] }, spymasters: { red: null, blue: 'c' } });
        cleanup();
        const moved = open(FULL);
        await join('Blau', CHIEF);
        expect(teamsOf(moved)).toEqual({ teams: { red: ['b'], blue: ['a', 'c', 'd'] }, spymasters: { red: null, blue: 'a' } });
    });

    test('wer gegangen ist, fällt bei der nächsten Einteilung heraus', async () => {
        const game = open({ teams: { red: ['b', 'x'], blue: ['y'] }, spymasters: { red: 'x', blue: 'y' } });
        await join('Rot', AGENT);
        expect(teamsOf(game)).toEqual({ teams: { red: ['a', 'b'], blue: [] }, spymasters: { red: null, blue: null } });
    });

    test('jeder schreibt nur seinen eigenen Eintrag: gleichzeitig beigetreten sind beide drin', async () => {
        const ben = open({}, 'b');
        const before = ben.lobby();
        await join('Rot', AGENT);
        cleanup();
        const cem = open({}, 'c');
        await join('Rot', AGENT);
        const both = [ben.last()!, cem.last()!].reduce(applyLegacyPatch, before);
        expect(currentTeams(both.gameState, both.players).teams).toEqual({ red: ['b', 'c'], blue: [] });
    });

    test('nur der Host startet, und zwar direkt ins Spiel', async () => {
        open(FULL, 'b');
        expect(screen.queryByRole('button', { name: NEXT })).not.toBeInTheDocument();
        cleanup();
        const game = open(FULL);
        await start();
        expect(game.patches).toHaveLength(1);
        expect(game.lobby().gameState).toMatchObject({ ...FULL, phase: 'PLAYING' });
    });

    test('gestartet wird mit der Einteilung vom Bildschirm im Format des Spiels', async () => {
        const game = open(FULL);
        await join('Rot', AGENT);
        game.receive({ 'gameState.picks.b': { team: 'red', chief: true }, 'gameState.spymasters.red': 'b' });
        await start();
        expect(game.lobby().gameState).toMatchObject({ ...FULL, phase: 'PLAYING', spymasters: { red: 'b', blue: 'c' } });
    });

    test('ohne fertige Teams kein Start, der Grund steht dabei', async () => {
        const game = open({ teams: { red: ['a'], blue: ['c', 'd'] }, spymasters: { red: 'a', blue: 'c' } });
        expect(screen.getByRole('button', { name: NEXT })).toBeDisabled();
        expect(screen.getByRole('status')).toHaveTextContent('Noch in keinem Team: Ben');
        await start();
        expect(game.patches).toEqual([]);
        game.setPlayers(ABCD.slice(0, 3));
        expect(screen.getByRole('status')).toHaveTextContent('mindestens 4 Spieler');
    });

    test('auch Mitspieler sehen, wer noch in keinem Team ist', () => {
        open({ teams: { red: ['a'], blue: ['c'] } }, 'b');
        expect(screen.getByText('Noch in keinem Team: Ben, Dana')).toBeInTheDocument();
    });
});

describe.each(['TEAM_SETUP', 'BOARD_SETUP'])('Wörter und Start (Phase %s, die zweite kommt aus älteren App-Versionen)', (phase) => {
    const board = (state: object = {}, uid?: string) => open({ ...FULL, phase, ...state }, uid);
    const word = (name: string) => screen.getByRole('button', { name });
    const own = () => screen.getByPlaceholderText(/Eigenes Wort/);
    const words = (game: ReturnType<typeof open>) => {
        const { pinnedWords = [], customWords = [] } = game.lobby().gameState as { pinnedWords?: string[]; customWords?: string[] };
        return { pinnedWords, customWords };
    };
    type Card = { id: number; word: string; color: string; isRevealed: boolean };

    test('Wort suchen, anpinnen und wieder lösen', async () => {
        const game = board();
        await userEvent.type(screen.getByPlaceholderText(/suchen/), CATALOG[200].toLowerCase());
        await userEvent.click(word(CATALOG[200]));
        expect(game.last()).toEqual({ 'gameState.pinnedWords': [CATALOG[200]] });
        await userEvent.click(word(CATALOG[200]));
        expect(words(game).pinnedWords).toEqual([]);
    });

    test('eigenes Wort: groß geschrieben und gleich angepinnt, nichts doppelt, nichts Leeres', async () => {
        const game = board();
        await userEvent.type(own(), ' Zebrafink {Enter}');
        expect(words(game)).toEqual({ pinnedWords: ['ZEBRAFINK'], customWords: ['ZEBRAFINK'] });
        for (const again of ['zebrafink', CATALOG[0].toLowerCase(), '  ']) await userEvent.type(own(), `${again}{Enter}`);
        expect(game.patches).toHaveLength(1);
        await userEvent.click(word('ZEBRAFINK'));      // gelöst bleibt es im Katalog
        expect(words(game)).toEqual({ pinnedWords: [], customWords: ['ZEBRAFINK'] });
    });

    test('höchstens 25 angepinnt, weitere eigene Wörter kommen nur in den Katalog', async () => {
        const pinnedWords = CATALOG.slice(0, 25);
        const game = board({ pinnedWords });
        await userEvent.type(own(), 'Zebrafink{Enter}');
        expect(words(game)).toEqual({ pinnedWords, customWords: ['ZEBRAFINK'] });
        await userEvent.type(screen.getByPlaceholderText(/suchen/), 'zebrafink');
        await userEvent.click(word('ZEBRAFINK'));
        expect(words(game).pinnedWords).toEqual(pinnedWords);
    });

    test.each([[0, 'red', 'blue'], [0.9, 'blue', 'red']])('Start (Zufall %d): 25 verschiedene Karten, Team %s beginnt mit 9, das andere hat 8', async (random, first, second) => {
        vi.spyOn(Math, 'random').mockReturnValue(random);
        const pinnedWords = [...CATALOG.slice(-3), 'ZEBRAFINK'];
        const game = board({ pinnedWords, customWords: ['ZEBRAFINK'] });
        await start();
        const state = game.lobby().gameState as { board: Card[] };
        const count = (color: string) => state.board.filter((card) => card.color === color).length;
        expect(new Set(state.board.map((card) => card.word)).size).toBe(25);
        expect(state.board.map((card) => card.word)).toEqual(expect.arrayContaining(pinnedWords));
        expect(state.board.some((card) => card.isRevealed)).toBe(false);
        expect([first, second, 'neutral', 'black'].map(count)).toEqual([9, 8, 7, 1]);
        expect(state).toMatchObject({
            ...FULL, phase: 'PLAYING', startingTeam: first, turn: `${first.toUpperCase()}_SPYMASTER`, currentClue: null, winner: null,
        });
    });

    test('eigenes Wort löschen: weg aus Katalog und Spielfeld', async () => {
        const game = board({ pinnedWords: ['YODA', 'ZEBRAFINK'], customWords: ['YODA', 'ZEBRAFINK'] });
        await tap('Wort ZEBRAFINK löschen');
        expect(words(game)).toEqual({ pinnedWords: ['YODA'], customWords: ['YODA'] });
        expect(screen.queryByRole('button', { name: `Wort ${CATALOG[0]} löschen` })).not.toBeInTheDocument();
    });

    test('eigene Wörter passen auf die Karte', async () => {
        const game = board();
        await userEvent.type(own(), `${'x'.repeat(40)}{Enter}`);
        expect(words(game).customWords[0]).toHaveLength(MAX_WORD);
    });

    test('Wörter sind Knöpfe, die ihren Stand nennen, und lassen sich auch in der Liste der angepinnten lösen', async () => {
        const game = board({ pinnedWords: [CATALOG[0]] });
        expect(word(CATALOG[0])).toHaveAttribute('aria-pressed', 'true');
        expect(word(CATALOG[1])).toHaveAttribute('aria-pressed', 'false');
        await tap(`${CATALOG[0]} lösen`);
        expect(words(game).pinnedWords).toEqual([]);
    });

    test('Mitspieler sehen zu, können aber außer ihrem Team nichts ändern', async () => {
        const game = board({ pinnedWords: ['ZEBRAFINK'], customWords: ['ZEBRAFINK'] }, 'b');
        expect(word('ZEBRAFINK')).toBeInTheDocument();
        expect(own()).toBeDisabled();
        const teams = screen.getByRole('group', { name: 'Teams' });
        for (const each of screen.getAllByRole('button')) if (!teams.contains(each)) await userEvent.click(each);
        expect(game.patches).toEqual([]);
        expect(within(teams).getAllByRole('button').length).toBeGreaterThan(0);
    });
});
