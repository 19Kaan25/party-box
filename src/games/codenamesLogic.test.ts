import { describe, expect, test } from 'vitest';
import { applyLegacyPatch, type LegacyPatch, type LobbyView } from '../lib/legacyPatch';
import {
    buildBoard, clueProblem, currentTeams, joinPatch, marksOf, replay, startBlock, timeLeft, wordKey, type BoardCard, type Color, type Move, type TeamState,
} from './codenamesLogic';

const people = (ids: string) => [...ids].map((id) => ({ id, name: { a: 'Anna', b: 'Ben', c: 'Cem', d: 'Dana', e: 'Emil' }[id]! }));
const FULL: TeamState = { teams: { red: ['a', 'b'], blue: ['c', 'd'] }, spymasters: { red: 'a', blue: 'c' } };
/** Wendet Patches der Reihe nach an wie der Server. */
const after = (state: TeamState, ...patches: LegacyPatch[]) =>
    patches.reduce<LobbyView>((view, patch) => applyLegacyPatch(view, patch), { gameState: { ...state } } as unknown as LobbyView).gameState as TeamState;

describe('Einteilung', () => {
    test('zwei treten gleichzeitig bei: beide sind drin, egal wer zuerst ankommt', () => {
        const ben = joinPatch('b', 'red', false), cem = joinPatch('c', 'red', false);
        for (const order of [[ben, cem], [cem, ben]]) {
            expect(currentTeams(after({}, ...order), people('abcd')).teams).toEqual({ red: ['b', 'c'], blue: [] });
        }
    });

    test('zwei werden gleichzeitig Chef desselben Teams: einer ist es, der andere Ermittler', () => {
        const state = after({}, joinPatch('a', 'red', true), joinPatch('b', 'red', true));
        expect(currentTeams(state, people('abcd'))).toEqual({ teams: { red: ['a', 'b'], blue: [] }, spymasters: { red: 'b', blue: null } });
    });

    test('der alte Chef wird gleichzeitig Ermittler: der neue bleibt Chef', () => {
        const old = joinPatch('a', 'red', false), next = joinPatch('b', 'red', true);
        for (const order of [[old, next], [next, old]]) {
            expect(currentTeams(after(FULL, ...order), people('abcd')).spymasters).toEqual({ red: 'b', blue: 'c' });
        }
    });

    test('ein abgelöster Chef kommt nicht von selbst zurück, wenn der neue das Team wechselt', () => {
        const state = after({}, joinPatch('a', 'red', true), joinPatch('b', 'red', true), joinPatch('b', 'blue', false));
        expect(currentTeams(state, people('abcd'))).toEqual({ teams: { red: ['a'], blue: ['b'] }, spymasters: { red: null, blue: null } });
    });

    test('ohne eigenen Eintrag gilt die letzte Einteilung, weggegangene fallen heraus', () => {
        expect(currentTeams(FULL, people('abcd'))).toEqual(FULL);
        expect(currentTeams(FULL, people('bd'))).toEqual({ teams: { red: ['b'], blue: ['d'] }, spymasters: { red: null, blue: null } });
        expect(currentTeams(after(FULL, joinPatch('b', 'blue', false)), people('abcd')).teams).toEqual({ red: ['a'], blue: ['b', 'c', 'd'] });
    });
});

test.each<[string, TeamState, string, RegExp | null]>([
    ['zu dritt', FULL, 'abc', /mindestens 4 Spieler/],
    ['alle eingeteilt', FULL, 'abcd', null],
    ['ohne Teams', {}, 'abcd', /keinem Team: Anna, Ben, Cem, Dana/],
    ['einer fehlt', FULL, 'abcde', /keinem Team: Emil/],
    ['kein Chef in Blau', { ...FULL, spymasters: { red: 'a', blue: null } }, 'abcd', /Blau.*Chef/],
    ['Chef ist gegangen', { teams: { red: ['x', 'a', 'b'], blue: ['c', 'd'] }, spymasters: { red: 'x', blue: 'c' } }, 'abcd', /Rot.*Chef/],
    ['kein Ermittler in Blau', { teams: { red: ['a', 'b', 'd'], blue: ['c'] }, spymasters: { red: 'a', blue: 'c' } }, 'abcd', /Blau.*Ermittler/],
    ['Ermittler ist gegangen', { teams: { red: ['a', 'b', 'd'], blue: ['c', 'x'] }, spymasters: { red: 'a', blue: 'c' } }, 'abcd', /Blau.*Ermittler/],
])('Start: %s', (_name, state, ids, reason) => {
    const block = startBlock(people(ids), currentTeams(state, people(ids)));
    if (reason) expect(block).toMatch(reason);
    else expect(block).toBeNull();
});

/** 0–8 rot, 9–16 blau, 17–23 neutral, 24 schwarz. Rot beginnt. */
const BOARD: BoardCard[] = Array.from({ length: 25 }, (_, i) => ({
    word: `Wort${i}`, color: (i < 9 ? 'red' : i < 17 ? 'blue' : i < 24 ? 'neutral' : 'black') as Color,
}));
const game = (...moves: Move[]) => replay({ board: BOARD, startingTeam: 'red', startedAt: 1000, moves });
const clue = (turn: number, count: number | null = 2, at = 2000): Move => ({ type: 'clue', turn, word: 'Tier', count, by: 'a', at });
const reveal = (turn: number, card: number, by = 'b'): Move => ({ type: 'reveal', turn, card, by, at: 3000 });
const end = (turn: number): Move => ({ type: 'end', turn, by: 'b', at: 4000 });
const timeout = (turn: number): Move => ({ type: 'timeout', turn, at: 5000 });

describe('Spielverlauf aus der Zugliste', () => {
    test('am Anfang ist der Chef des beginnenden Teams dran', () => {
        expect(game()).toMatchObject({ turn: 1, team: 'red', clue: null, since: 1000, left: { red: 9, blue: 8 }, winner: null, clues: [] });
        expect(replay({ board: BOARD, startingTeam: 'blue' })).toMatchObject({ team: 'blue', winner: null });
    });

    test('nach dem Hinweis raten die Ermittler, einen Tipp mehr als die Zahl', () => {
        expect(game(clue(1))).toMatchObject({ team: 'red', clue: { word: 'Tier', count: 2, guesses: 3 }, since: 2000 });
        expect(game(clue(1), reveal(1, 0))).toMatchObject({ turn: 1, clue: { guesses: 2 }, left: { red: 8, blue: 8 } });
        expect(game(clue(1), reveal(1, 0), reveal(1, 1), reveal(1, 2))).toMatchObject({ turn: 2, team: 'blue', clue: null, since: 3000 });
    });

    test.each([0, null])('Hinweis mit %s: beliebig viele Tipps', (count) => {
        const many = Array.from({ length: 8 }, (_, i) => reveal(1, i));
        expect(game(clue(1, count), ...many)).toMatchObject({ turn: 1, clue: { guesses: Infinity }, winner: null });
    });

    test('neutrale und gegnerische Karte beenden den Zug', () => {
        for (const card of [17, 9]) expect(game(clue(1), reveal(1, card))).toMatchObject({ turn: 2, team: 'blue', clue: null });
        expect(game(clue(1), reveal(1, 9)).left).toEqual({ red: 9, blue: 7 });
    });

    test('Attentäter: das andere Team gewinnt', () => {
        expect(game(clue(1), reveal(1, 24))).toMatchObject({ winner: 'blue', reason: 'black' });
        expect(game(clue(1), end(1), clue(2), reveal(2, 24))).toMatchObject({ winner: 'red', reason: 'black' });
    });

    test('alle Karten gefunden, auch wenn der Gegner die letzte aufdeckt', () => {
        const red = Array.from({ length: 9 }, (_, i) => reveal(1, i));
        expect(game(clue(1, null), ...red)).toMatchObject({ winner: 'red', reason: 'words' });
        const blue = Array.from({ length: 7 }, (_, i) => reveal(2, 9 + i));
        expect(game(clue(1), end(1), clue(2, null), ...blue, end(2), clue(3), reveal(3, 16))).toMatchObject({ winner: 'blue', reason: 'words' });
    });

    test('nach dem Ende zählt nichts mehr', () => {
        const over = [clue(1), reveal(1, 24)];
        expect(game(...over, clue(2), reveal(2, 0))).toEqual(game(...over));
    });

    test('Zug beenden und Zeit um geben weiter, aber nur einmal', () => {
        for (const stop of [end, timeout]) {
            expect(game(clue(1), stop(1))).toMatchObject({ turn: 2, team: 'blue', clue: null });
            expect(game(clue(1), stop(1), stop(1))).toMatchObject({ turn: 2, team: 'blue' });
        }
    });

    test('ohne Hinweis geht kein Zug zu Ende und keine Karte auf', () => {
        for (const move of [timeout(1), end(1), reveal(1, 0)]) expect(game(move)).toEqual(game());
    });

    test('bisherige Hinweise zeigen, wie viele Karten dazu gefunden wurden', () => {
        expect(game(clue(1), reveal(1, 0), reveal(1, 9), clue(2, null)).clues).toEqual([
            { team: 'red', word: 'Tier', count: 2, found: 1 }, { team: 'blue', word: 'Tier', count: null, found: 0 },
        ]);
    });

    test('unbekannte Karten und fehlende Liste stören nicht', () => {
        expect(game(clue(1), reveal(1, 99))).toEqual(game(clue(1)));
        expect(replay({ board: BOARD, startingTeam: 'red' }).turn).toBe(1);
    });
});

describe('gleichzeitig getippt', () => {
    test('zwei richtige Karten zählen beide, egal welche zuerst ankommt', () => {
        const [x, y] = [reveal(1, 0, 'b'), reveal(1, 1, 'e')];
        for (const order of [[x, y], [y, x]]) expect(game(clue(1), ...order)).toMatchObject({ turn: 1, left: { red: 7 }, clue: { guesses: 1 } });
    });

    test('war der Zug schon vorbei, zählt die zweite Karte nicht', () => {
        const state = game(clue(1), reveal(1, 17, 'b'), reveal(1, 24, 'e'));
        expect(state).toMatchObject({ turn: 2, winner: null });
        expect(Object.keys(state.revealed)).toEqual(['17']);
        expect(game(clue(1), timeout(1), reveal(1, 24))).toMatchObject({ turn: 2, winner: null });
    });

    test('dieselbe Karte und derselbe Hinweis zählen nur einmal', () => {
        expect(game(clue(1), reveal(1, 0, 'b'), reveal(1, 0, 'e'))).toMatchObject({ clue: { guesses: 2 }, left: { red: 8 } });
        expect(game(clue(1), { ...clue(1, 5), word: 'Zoo' } as Move)).toEqual(game(clue(1)));
    });
});

test('Zeit: läuft für Chef und Ermittler getrennt, 0 = aus', () => {
    const setup = { chiefSeconds: 60, agentSeconds: 120 };
    expect(timeLeft(game(), setup, 11_000)).toBe(50);
    expect(timeLeft(game(clue(1)), setup, 12_000)).toBe(110);
    expect(timeLeft(game(clue(1)), setup, 999_000)).toBe(0);
    expect(timeLeft(game(), { agentSeconds: 120 }, 11_000)).toBeNull();
    expect(timeLeft(game(clue(1), reveal(1, 24)), setup, 11_000)).toBeNull();
});

test('Vorgemerkt: nur das eigene Team, nur dieser Zug', () => {
    const marks = { b: { turn: 1, cards: [3, 4] }, e: { turn: 1, cards: [3] }, c: { turn: 1, cards: [5] } };
    expect(marksOf(marks, 1, ['a', 'b', 'e'])).toEqual({ 3: ['b', 'e'], 4: ['b'] });
    expect(marksOf(marks, 2, ['a', 'b', 'e'])).toEqual({});
    expect(marksOf(undefined, 1, ['a'])).toEqual({});
});

test.each([
    ['', null], ['Tier', null], ['wort3', /steht auf dem Spielfeld/], [' WORT3 ', /steht auf dem Spielfeld/], ['Wort0', null],
] as const)('Hinweis „%s“', (word, problem) => {
    const text = clueProblem(word, BOARD, game(clue(1), reveal(1, 0)).revealed);
    if (problem) expect(text).toMatch(problem);
    else expect(text).toBeNull();
});

describe('Spielfeld', () => {
    const pool = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}${i}`);
    const from = (words: string[], name: string) => words.filter((w) => w.startsWith(name)).length;
    const words = (opts: Partial<Parameters<typeof buildBoard>[0]>) =>
        buildBoard({ pools: [pool('a', 100)], pinned: [], used: [], startingTeam: 'red', ...opts }).map((c) => c.word);

    test('25 verschiedene Karten: 9 für den Beginner, 8, 7 neutral, 1 Attentäter', () => {
        for (const startingTeam of ['red', 'blue'] as const) {
            const board = buildBoard({ pools: [pool('a', 100)], pinned: [], used: [], startingTeam });
            const count = (color: Color) => board.filter((c) => c.color === color).length;
            expect(new Set(board.map((c) => c.word)).size).toBe(25);
            expect([count(startingTeam), count(startingTeam === 'red' ? 'blue' : 'red'), count('neutral'), count('black')]).toEqual([9, 8, 7, 1]);
        }
    });

    test('mehrere Pakete kommen zu gleichen Teilen, auch wenn eins viel größer ist', () => {
        const mixed = words({ pools: [pool('a', 500), pool('b', 50)] });
        expect(Math.abs(from(mixed, 'a') - from(mixed, 'b'))).toBe(1);
        const small = words({ pools: [pool('a', 500), pool('b', 3)] });
        expect([from(small, 'a'), from(small, 'b')]).toEqual([22, 3]);
    });

    test('angepinnte sind sicher dabei und kommen nicht doppelt, auch in alter Großschreibung', () => {
        const got = words({ pools: [['Fuß', ...pool('a', 24)]], pinned: ['FUSS', 'Yoda'] });
        expect(got).toEqual(expect.arrayContaining(['FUSS', 'Yoda']));
        expect(new Set(got.map(wordKey)).size).toBe(25);
        expect(got).not.toContain('Fuß');
    });

    test('dasselbe Wort in zwei Paketen kommt nur einmal', () => {
        expect(new Set(words({ pools: [pool('a', 30), pool('a', 30)] })).size).toBe(25);
    });

    test('gespielte Wörter kommen erst wieder, wenn der Vorrat leer ist', () => {
        const used = pool('a', 70);
        expect(words({ used }).filter((w) => used.includes(w))).toEqual([]);
        const again = words({ used: pool('a', 90) });
        expect(again).toHaveLength(25);
        expect(again).toEqual(expect.arrayContaining(pool('a', 100).slice(90)));
    });
});
