// Regeln der Codenames-Einstellungen: Teams und Chefs, dann das Spielfeld.
// Kein Netzwerk: Patches landen im Halter aus test/engineHarness.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CODENAMES_WORDS } from '../constants/gameData';
import { createInitialGameState } from '../constants/gameSetup';
import { buttonNear, renderEngine } from '../test/engineHarness';
import CodenamesEngine from './CodenamesEngine';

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
/** Weiter von den Teams zum Spielfeld und von dort ins Spiel. */
const NEXT = /^(Spielfeld generieren|Spiel starten|Weiter.*)$/;
const generate = () => tap(NEXT);

beforeEach(() => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    window.confirm = () => false;
});

describe('Teams', () => {
    /** Knopf eines Teams: per Name, solange die Knöpfe ihr Team nicht nennen über die Reihenfolge Rot, Blau. */
    const join = (team: 'Rot' | 'Blau', what: RegExp) => {
        const all = screen.getAllByRole('button', { name: what });
        return userEvent.click(all.find((b) => b.getAttribute('aria-label')?.includes(team)) ?? all[team === 'Rot' ? 0 : all.length - 1]);
    };
    const CHIEF = /Chef werden/, AGENT = /Ermittler beitreten/;

    test('jeder teilt sich selbst ein, auch Mitspieler', async () => {
        const game = open({}, 'b');
        await join('Blau', AGENT);
        expect(game.last()).toEqual({ 'gameState.teams': { red: [], blue: ['b'] }, 'gameState.spymasters': { red: null, blue: null } });
        await join('Rot', AGENT);
        expect(game.lobby().gameState.teams).toEqual({ red: ['b'], blue: [] });
    });

    test('ein Chef pro Team: wer den Posten übernimmt, macht den alten zum Ermittler', async () => {
        const game = open(FULL, 'b');
        await join('Rot', CHIEF);
        expect(game.lobby().gameState).toMatchObject({ teams: { red: ['a', 'b'], blue: ['c', 'd'] }, spymasters: { red: 'b', blue: 'c' } });
    });

    test('der Chef gibt den Posten ab, wenn er Ermittler wird oder das Team wechselt', async () => {
        const game = open(FULL);
        await join('Rot', AGENT);
        expect(game.lobby().gameState).toMatchObject({ teams: { red: ['b', 'a'] }, spymasters: { red: null, blue: 'c' } });
        cleanup();
        const moved = open(FULL);
        await join('Blau', CHIEF);
        expect(moved.lobby().gameState).toMatchObject({ teams: { red: ['b'], blue: ['c', 'd', 'a'] }, spymasters: { red: null, blue: 'a' } });
    });

    test('wer gegangen ist, fällt bei der nächsten Einteilung heraus', async () => {
        const game = open({ teams: { red: ['b', 'x'], blue: ['y'] }, spymasters: { red: 'x', blue: 'y' } });
        await join('Rot', AGENT);
        expect(game.lobby().gameState).toMatchObject({ teams: { red: ['b', 'a'], blue: [] }, spymasters: { red: null, blue: null } });
    });

    test('nur der Host geht weiter zum Spielfeld', async () => {
        open(FULL, 'b');
        expect(screen.queryByRole('button', { name: NEXT })).not.toBeInTheDocument();
        cleanup();
        const game = open(FULL);
        await generate();
        expect(game.last()).toEqual({ 'gameState.phase': 'BOARD_SETUP', 'gameState.pinnedWords': [], 'gameState.customWords': [] });
    });

    test('Wörter bleiben, wenn man vom Spielfeld kurz zu den Teams zurückgeht', async () => {
        const game = open({ ...FULL, pinnedWords: ['ZEBRAFINK'], customWords: ['ZEBRAFINK'] });
        await generate();
        expect(game.lobby().gameState).toMatchObject({ ...FULL, phase: 'BOARD_SETUP', pinnedWords: ['ZEBRAFINK'], customWords: ['ZEBRAFINK'] });
    });
});

describe('Spielfeld', () => {
    const board = (state: object = {}, uid?: string) => open({ ...FULL, phase: 'BOARD_SETUP', ...state }, uid);
    const own = () => screen.getByPlaceholderText(/Eigenes Wort/);
    const words = (game: ReturnType<typeof open>) => {
        const { pinnedWords = [], customWords = [] } = game.lobby().gameState as { pinnedWords?: string[]; customWords?: string[] };
        return { pinnedWords, customWords };
    };
    type Card = { id: number; word: string; color: string; isRevealed: boolean };

    test('Wort suchen, anpinnen und wieder lösen', async () => {
        const game = board();
        await userEvent.type(screen.getByPlaceholderText(/suchen/), CATALOG[200].toLowerCase());
        await userEvent.click(buttonNear(CATALOG[200]));
        expect(game.last()).toEqual({ 'gameState.pinnedWords': [CATALOG[200]] });
        await userEvent.click(buttonNear(CATALOG[200]));
        expect(words(game).pinnedWords).toEqual([]);
    });

    test('eigenes Wort: groß geschrieben und gleich angepinnt, nichts doppelt, nichts Leeres', async () => {
        const game = board();
        await userEvent.type(own(), ' Zebrafink {Enter}');
        expect(words(game)).toEqual({ pinnedWords: ['ZEBRAFINK'], customWords: ['ZEBRAFINK'] });
        for (const again of ['zebrafink', CATALOG[0].toLowerCase(), '  ']) await userEvent.type(own(), `${again}{Enter}`);
        expect(game.patches).toHaveLength(1);
        await userEvent.click(buttonNear('ZEBRAFINK'));      // gelöst bleibt es im Katalog
        expect(words(game)).toEqual({ pinnedWords: [], customWords: ['ZEBRAFINK'] });
    });

    test('höchstens 25 angepinnt, weitere eigene Wörter kommen nur in den Katalog', async () => {
        const pinnedWords = CATALOG.slice(0, 25);
        const game = board({ pinnedWords });
        await userEvent.type(own(), 'Zebrafink{Enter}');
        expect(words(game)).toEqual({ pinnedWords, customWords: ['ZEBRAFINK'] });
        await userEvent.type(screen.getByPlaceholderText(/suchen/), 'zebrafink');
        await userEvent.click(buttonNear('ZEBRAFINK'));
        expect(words(game).pinnedWords).toEqual(pinnedWords);
    });

    test.each([[0, 'red', 'blue'], [0.9, 'blue', 'red']])('Start (Zufall %d): 25 verschiedene Karten, Team %s beginnt mit 9, das andere hat 8', async (random, first, second) => {
        vi.spyOn(Math, 'random').mockReturnValue(random);
        const pinnedWords = [...CATALOG.slice(-3), 'ZEBRAFINK'];
        const game = board({ pinnedWords, customWords: ['ZEBRAFINK'] });
        await generate();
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

    test('Abbrechen führt zurück in die Lobby', async () => {
        const game = board();
        await tap('Abbrechen');
        expect(game.last()).toEqual({ status: 'LOBBY_WAITING', gameState: {} });
    });

    test('Mitspieler sehen zu, können aber nichts ändern', async () => {
        const game = board({ pinnedWords: ['ZEBRAFINK'], customWords: ['ZEBRAFINK'] }, 'b');
        expect(screen.getByText('ZEBRAFINK')).toBeInTheDocument();
        expect(own()).toBeDisabled();
        for (const each of screen.getAllByRole('button')) await userEvent.click(each);
        expect(game.patches).toEqual([]);
    });
});
