// Regeln der Codenames-Einstellungen: Teams, Chefs und Wörter auf einem Bildschirm.
// Kein Netzwerk: Patches landen im Halter aus test/engineHarness.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WORD_PACKS } from '../constants/codenamesWords';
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
const CATALOG = WORD_PACKS[0].words;
const wordsOf = (id: string) => WORD_PACKS.find((pack) => pack.id === id)!.words;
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
    type Card = { word: string; color: string };

    test('Wort suchen, anpinnen und wieder lösen', async () => {
        const game = board();
        await userEvent.type(screen.getByPlaceholderText(/suchen/), CATALOG[200].toLowerCase());
        await userEvent.click(word(CATALOG[200]));
        expect(game.last()).toEqual({ 'gameState.pinnedWords': [CATALOG[200]] });
        await userEvent.click(word(CATALOG[200]));
        expect(words(game).pinnedWords).toEqual([]);
    });

    test('eigenes Wort: beginnt groß und ist gleich angepinnt, nichts doppelt, nichts Leeres', async () => {
        const game = board();
        await userEvent.type(own(), ' zebrafink {Enter}');
        expect(words(game)).toEqual({ pinnedWords: ['Zebrafink'], customWords: ['Zebrafink'] });
        for (const again of ['ZEBRAFINK', CATALOG[0].toLowerCase(), '  ']) await userEvent.type(own(), `${again}{Enter}`);
        expect(game.patches).toHaveLength(1);
        await userEvent.click(word('Zebrafink'));      // gelöst bleibt es im Katalog
        expect(words(game)).toEqual({ pinnedWords: [], customWords: ['Zebrafink'] });
    });

    test('höchstens 25 angepinnt, weitere eigene Wörter kommen nur in den Katalog', async () => {
        const pinnedWords = CATALOG.slice(0, 25);
        const game = board({ pinnedWords });
        await userEvent.type(own(), 'Zebrafink{Enter}');
        expect(words(game)).toEqual({ pinnedWords, customWords: ['Zebrafink'] });
        await userEvent.type(screen.getByPlaceholderText(/suchen/), 'zebrafink');
        await userEvent.click(word('Zebrafink'));
        expect(words(game).pinnedWords).toEqual(pinnedWords);
    });

    test.each([[0, 'red', 'blue'], [0.9, 'blue', 'red']])('Start (Zufall %d): 25 verschiedene Karten, Team %s beginnt mit 9, das andere hat 8', async (random, first, second) => {
        vi.spyOn(Math, 'random').mockReturnValue(random);
        const pinnedWords = [...CATALOG.slice(-3), 'Zebrafink'];
        const game = board({ pinnedWords, customWords: ['Zebrafink'] });
        await start();
        const state = game.lobby().gameState as { board: Card[] };
        const count = (color: string) => state.board.filter((card) => card.color === color).length;
        expect(new Set(state.board.map((card) => card.word)).size).toBe(25);
        expect(state.board.map((card) => card.word)).toEqual(expect.arrayContaining(pinnedWords));
        expect([first, second, 'neutral', 'black'].map(count)).toEqual([9, 8, 7, 1]);
        expect(state).toMatchObject({
            ...FULL, phase: 'PLAYING', startingTeam: first, startedAt: expect.any(Number), moves: [], marks: {}, usedWords: state.board.map((card) => card.word),
        });
    });

    test('eigenes Wort löschen: weg aus Katalog und Spielfeld', async () => {
        const game = board({ pinnedWords: ['Yogi', 'Zebrafink'], customWords: ['Yogi', 'Zebrafink'] });
        await tap('Wort Zebrafink löschen');
        expect(words(game)).toEqual({ pinnedWords: ['Yogi'], customWords: ['Yogi'] });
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
        const game = board({ pinnedWords: ['Zebrafink'], customWords: ['Zebrafink'] }, 'b');
        expect(word('Zebrafink')).toBeInTheDocument();
        expect(own()).toBeDisabled();
        const teams = screen.getByRole('group', { name: 'Teams' });
        for (const each of screen.getAllByRole('button')) if (!teams.contains(each)) await userEvent.click(each);
        expect(game.patches).toEqual([]);
        expect(within(teams).getAllByRole('button').length).toBeGreaterThan(0);
    });

    test('Wortpakete: Klassisch ist voreingestellt, mehrere mischen sich, ohne Paket kein Start', async () => {
        const game = board();
        expect(word('Klassisch')).toHaveAttribute('aria-pressed', 'true');
        await tap('Marvel');
        expect(game.last()).toEqual({ 'gameState.setup.packs': ['KLASSISCH', 'MARVEL'] });
        await tap('Klassisch');
        await start();
        const cards = (game.lobby().gameState as { board: Card[] }).board;
        expect(cards.filter((card) => !wordsOf('MARVEL').includes(card.word))).toEqual([]);
        cleanup();
        board({ setup: { packs: [] } });
        expect(screen.getByRole('button', { name: NEXT })).toBeDisabled();
        expect(screen.getByRole('status')).toHaveTextContent('Wortpaket');
    });

    test('Zeit ist voreingestellt aus und für Chef und Ermittler getrennt wählbar', async () => {
        const game = board();
        const time = (title: string) => within(screen.getByRole('group', { name: title }));
        expect(time('Zeit für den Chef').getByRole('button', { name: 'Aus' })).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(time('Zeit für die Ermittler').getByRole('button', { name: '120 s' }));
        expect(game.lobby().gameState.setup).toEqual({ agentSeconds: 120 });
    });

    test('Expertenhinweise (0 und ∞) sind voreingestellt aus', async () => {
        const game = board();
        const experts = within(screen.getByRole('group', { name: 'Expertenhinweise' }));
        expect(experts.getByRole('button', { name: 'Aus' })).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(experts.getByRole('button', { name: 'An' }));
        expect(game.lobby().gameState.setup).toEqual({ expertClues: true });
    });

    test('schon gespielte Wörter kommen nicht gleich wieder und werden weiter gesammelt', async () => {
        const usedWords = CATALOG.slice(0, 200);
        const game = board({ usedWords });
        await start();
        const state = game.lobby().gameState as { board: Card[]; usedWords: string[] };
        const fresh = state.board.map((card) => card.word);
        expect(fresh.filter((each) => usedWords.includes(each))).toEqual([]);
        expect(state.usedWords).toEqual([...usedWords, ...fresh]);
    });
});
