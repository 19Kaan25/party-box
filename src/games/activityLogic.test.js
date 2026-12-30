import { describe, expect, test } from 'vitest';
import {
    movesFor, applyMoves, drawFromDeck, pickWatchers, dealTeams, rankOf, typeAt, typeFor, nextTeam,
    OPEN_OWN, OPEN_OTHER, OPEN_ACTOR, WATCHER_BONUS,
} from './activityLogic.js';

const GOAL = 25;
const base = { three: false, open: false, team: 'red', difficulty: 4 };

describe('movesFor: wer wie weit zieht', () => {
    test('normaler Versuch: eigenes Team zieht die Stufe, Zeitablauf zieht nichts', () => {
        expect(movesFor(base, { kind: 'erraten' })).toEqual([['red', 4]]);
        expect(movesFor(base, { kind: 'zeit' })).toEqual([]);
    });
    test('offene Runde', () => {
        expect(movesFor({ ...base, open: true }, { kind: 'erraten', winner: 'red' })).toEqual([['red', OPEN_OWN]]);
        expect(movesFor({ ...base, open: true }, { kind: 'erraten', winner: 'blue' })).toEqual([['blue', OPEN_OTHER], ['red', OPEN_ACTOR]]);
    });
    test('Drei-Spieler-Modus: Rater Stufe, Darsteller Stufe - 1, Aufpasser-Bonus', () => {
        const three = { ...base, three: true, difficulty: 3, watcherTeams: ['green'] };
        expect(movesFor(three, { kind: 'erraten', winner: 'blue' })).toEqual([['blue', 3], ['red', 2]]);
        expect(movesFor(three, { kind: 'zeit' })).toEqual([['green', WATCHER_BONUS]]);
        expect(movesFor(three, { kind: 'aufgegeben' })).toEqual([]);
    });
});

describe('applyMoves: Rückschicken', () => {
    test('fremde Figur auf dem Zielfeld geht eins zurück, ohne Kette', () => {
        expect(applyMoves({ red: 2, blue: 6, green: 5 }, [['red', 4]], GOAL, false)).toEqual({ red: 6, blue: 5, green: 5 });
    });
    test('nicht auf dem Ziel, nicht im Drei-Spieler-Modus; Ziel wird gedeckelt', () => {
        expect(applyMoves({ red: 23, blue: 25 }, [['red', 5]], GOAL, false)).toEqual({ red: 25, blue: 25 });
        expect(applyMoves({ red: 2, blue: 6 }, [['red', 4]], GOAL, true)).toEqual({ red: 6, blue: 6 });
    });
    test('von Feld 1 zurück auf Start ist erlaubt', () => {
        expect(applyMoves({ red: 0, blue: 1 }, [['red', 1]], GOAL, false)).toEqual({ red: 1, blue: 0 });
    });
});

describe('drawFromDeck: Kartenstapel', () => {
    test('jede Karte genau einmal, dann neu gemischt ohne sofortige Wiederholung', () => {
        let deck = null;
        const seen = new Set();
        for (let i = 0; i < 5; i++) { const r = drawFromDeck(deck, 5); deck = r.deck; seen.add(r.index); }
        expect(seen.size).toBe(5);
        for (let k = 0; k < 50; k++) {
            const last = deck.order[4];
            expect(drawFromDeck({ ...deck, ptr: 5 }, 5).index).not.toBe(last);
        }
    });
    test('gemiedene (schon gesehene) Karten kommen erst, wenn nichts anderes übrig ist', () => {
        const r = drawFromDeck(undefined, 5, Math.random, (x) => x !== 3);
        expect(r.index).toBe(3);
        expect(new Set(r.deck.order).size).toBe(5);
        const rest = new Set();
        let d = r.deck;
        for (let i = 0; i < 4; i++) { const n = drawFromDeck(d, 5, Math.random, () => true); d = n.deck; rest.add(n.index); }
        expect(rest.size).toBe(4);
        expect(rest.has(3)).toBe(false);
    });
});

describe('pickWatchers: Aufpasser', () => {
    const teams = { red: ['a', 'b'], blue: ['c', 'd'], green: ['e', 'f'] };
    const ctx = { teams, present: () => true, watchCount: {}, teamWatchCount: {}, actorTeam: 'red', three: false, open: false, type: 'DRAW' };
    test('Modi OPPONENTS, ONE_PLAYER, ONE_TEAM', () => {
        expect(pickWatchers({ ...ctx, mode: 'OPPONENTS' }).watchers.sort()).toEqual(['c', 'd', 'e', 'f']);
        expect(pickWatchers({ ...ctx, mode: 'ONE_PLAYER' }).watchers).toHaveLength(1);
        expect(pickWatchers({ ...ctx, mode: 'ONE_TEAM', teamWatchCount: { blue: 1 } }).watchers.join()).toBe('e,f');
    });
    test('offene Runde: nur beim Erklären ein Aufpasser', () => {
        expect(pickWatchers({ ...ctx, mode: 'OPPONENTS', open: true }).watchers).toEqual([]);
        expect(pickWatchers({ ...ctx, mode: 'OPPONENTS', open: true, type: 'EXPLAIN' }).watchers).toHaveLength(1);
    });
    test('Drei-Spieler-Modus: Erklären hat Rater und Aufpasser, Pantomime keinen Aufpasser', () => {
        const t3 = { red: ['a'], blue: ['b'], green: ['c'] };
        expect(pickWatchers({ ...ctx, teams: t3, three: true, mode: 'ONE_PLAYER', type: 'EXPLAIN', watchCount: { b: 1 } }))
            .toEqual({ watchers: ['c'], guesser: 'b' });
        expect(pickWatchers({ ...ctx, teams: t3, three: true, mode: 'ONE_PLAYER', type: 'MIME' }).watchers).toEqual([]);
    });
});

test('dealTeams verteilt alle Spieler', () => {
    const dealt = dealTeams(['1', '2', '3', '4', '5'], 2);
    expect(dealt.red.length + dealt.blue.length).toBe(5);
});

test('rankOf: Gleichstand teilt sich den Platz', () => {
    expect(rankOf(5, [7, 5, 5, 2])).toBe(2);
    expect(rankOf(10, [10, 10, 4])).toBe(1);
    expect(rankOf(4, [10, 10, 4])).toBe(3);
});

describe('Aufgabentyp je Feld', () => {
    test('typeAt wiederholt Zeichnen, Pantomime, Erklären', () => {
        expect([0, 1, 2, 3].map(typeAt)).toEqual(['DRAW', 'MIME', 'EXPLAIN', 'DRAW']);
    });
    test('Startfeld: alle drei Typen kommen vor, danach entscheidet das Feld', () => {
        expect(new Set(Array.from({ length: 60 }, () => typeFor(0))).size).toBe(3);
        expect(typeFor(4)).toBe(typeAt(4));
    });
});

test('nextTeam: reihum, überspringt Teams ohne Anwesende, allein bleibt dasselbe Team dran', () => {
    const order = ['red', 'blue', 'green'];
    expect(nextTeam(order, 'red', () => true)).toBe('blue');
    expect(nextTeam(order, 'green', () => true)).toBe('red');
    expect(nextTeam(order, 'red', (k) => k !== 'blue')).toBe('green');
    expect(nextTeam(order, undefined, () => true)).toBe('red');
    expect(nextTeam(order, 'red', (k) => k === 'red')).toBe('red');
    expect(nextTeam(order, 'red', () => false)).toBeNull();
});
