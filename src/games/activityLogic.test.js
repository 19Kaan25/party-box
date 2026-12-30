import { describe, expect, test } from 'vitest';
import {
    movesFor, applyMoves, drawFromDeck, pickWatchers, dealTeams, rankOf, typeAt, typeFor, nextTeam, traceMoves, assignTo, repeatTurn, settleReport, turnTime, withTime, averageTime, rankTeams,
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
    test('fremde Figur auf dem Zielfeld geht eins zurück', () => {
        expect(applyMoves({ red: 2, blue: 6, green: 9 }, [['red', 4]], GOAL, false)).toEqual({ red: 6, blue: 5, green: 9 });
    });
    test('Kette: Wer zurückrutscht, schiebt den Nächsten auch eins zurück', () => {
        const { pos, pushes } = traceMoves({ red: 2, blue: 5, green: 6 }, [['red', 4]], GOAL, false);
        expect(pos).toEqual({ red: 6, blue: 4, green: 5 });
        expect(pushes).toEqual([{ team: 'green', by: 'red', from: 6 }, { team: 'blue', by: 'green', from: 5 }]);
    });
    test('Kette endet am Start, dort dürfen mehrere stehen', () => {
        expect(applyMoves({ red: 0, blue: 1, green: 2, yellow: 0 }, [['red', 2]], GOAL, false)).toEqual({ red: 2, blue: 0, green: 1, yellow: 0 });
    });
    test('nicht auf dem Ziel, nicht im Drei-Spieler-Modus; über das Ziel hinaus zählt jedes Feld', () => {
        expect(applyMoves({ red: 23, blue: 25 }, [['red', 5]], GOAL, false)).toEqual({ red: 28, blue: 25 });
        expect(applyMoves({ red: 24, blue: 23 }, [['blue', 4], ['red', 2]], GOAL, false)).toEqual({ red: 26, blue: 27 });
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
    test('Startfeld: die für die Partie ausgeloste Art gilt, danach entscheidet das Feld', () => {
        expect(['DRAW', 'MIME', 'EXPLAIN'].map((t) => typeFor(0, t))).toEqual(['DRAW', 'MIME', 'EXPLAIN']);
        expect(typeFor(4, 'EXPLAIN')).toBe(typeAt(4));
        expect(typeFor(0, undefined)).toBe('DRAW');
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

test('assignTo: Antippen setzt ins gewählte Team, nochmal antippen nimmt wieder heraus', () => {
    const teams = { red: ['a'], blue: ['b'] };
    expect(assignTo(teams, ['b'], 'red')).toEqual({ red: ['a', 'b'], blue: [] });
    expect(assignTo(teams, ['c', 'd'], 'blue')).toEqual({ red: ['a'], blue: ['b', 'c', 'd'] });
    expect(assignTo(teams, ['a'], 'red')).toEqual({ red: [], blue: ['b'] });
});

describe('repeatTurn: Durchgang wiederholen', () => {
    const turn = { n: 5, team: 'red', actor: 'a', type: 'MIME', open: false, watchers: ['c'], guesser: null, stage: 'REVEAL', difficulty: 4, card: 7, skipsUsed: 2, result: { n: 5, kind: 'erraten' } };
    const entry = { n: 5, team: 'red', actor: 'a', type: 'MIME', open: false, watchers: ['c'], guesser: null, kind: 'erraten', before: { red: 1, blue: 6 } };
    const gs = { turn, positions: { red: 6, blue: 5 }, appliedN: 5, history: [{ ...entry, n: 4 }, entry], actorCount: { red: 3, blue: 2 } };

    test('nach der Auflösung: gleiche Person und Art, neuer Begriff, Figuren zurück', () => {
        const r = repeatTurn(gs);
        expect(r.turn).toMatchObject({ n: 6, team: 'red', actor: 'a', type: 'MIME', open: false, watchers: ['c'], stage: 'CHOOSE', card: null, result: null, repeat: true });
        expect(r.turn.skipsUsed).toBeUndefined();
        expect(r.positions).toEqual({ red: 1, blue: 6 });
        expect(r.history.map((e) => e.n)).toEqual([4]);
        expect(r.actorCount).toEqual({ red: 3, blue: 2 });
    });
    test('der nächste Zug ist schon dran, läuft aber noch nicht: er kommt danach, ohne dass jemand übersprungen wird', () => {
        const r = repeatTurn({ ...gs, turn: { ...turn, n: 6, team: 'blue', actor: 'c', stage: 'CHOOSE', result: null } });
        expect(r.turn).toMatchObject({ n: 7, team: 'red', actor: 'a', repeat: true });
        expect(r.actorCount).toEqual({ red: 3, blue: 1 });
        expect(r.positions).toEqual({ red: 1, blue: 6 });
    });
    test('hat der Host die Figur versetzt, gilt die Art des neuen Felds', () => {
        expect(repeatTurn({ ...gs, history: [{ ...entry, before: { red: 3, blue: 6 } }] }).turn.type).toBe('DRAW');
        expect(repeatTurn({ ...gs, positions: { red: 2, blue: 5 }, turn: { ...turn, stage: 'RUNNING', result: null } }).turn.type).toBe('EXPLAIN');
        expect(repeatTurn({ ...gs, startType: 'MIME', history: [{ ...entry, before: { red: 0 } }] }).turn.type).toBe('MIME');
    });
    test('die gemessene Zeit des zurückgenommenen Durchgangs zählt nicht mehr', () => {
        expect(repeatTurn({ ...gs, times: { red: { 3: 9000, 5: 12000 }, blue: { 4: 8000 } } }).times).toEqual({ red: { 3: 9000 }, blue: { 4: 8000 } });
    });
    test('mitten im Durchgang: dieser fängt neu an, die Figuren bleiben stehen', () => {
        const r = repeatTurn({ ...gs, turn: { ...turn, n: 6, team: 'blue', actor: 'c', stage: 'RUNNING', result: null } });
        expect(r.turn).toMatchObject({ n: 7, team: 'blue', actor: 'c', stage: 'CHOOSE' });
        expect(r.positions).toEqual({ red: 6, blue: 5 });
        expect(r.history).toHaveLength(2);
    });
    test('nichts zu wiederholen: vor dem ersten Durchgang, bei schon wiederholtem Durchgang, während ausgewertet wird', () => {
        expect(repeatTurn({ ...gs, history: [], appliedN: 0, turn: { ...turn, n: 1, stage: 'CHOOSE', result: null } })).toBeNull();
        expect(repeatTurn({ ...gs, history: [{ ...entry, n: 4 }], turn: { ...turn, n: 6, stage: 'CHOOSE', result: null } })).toBeNull();
        expect(repeatTurn({ ...gs, turn: { ...turn, stage: 'RUNNING' } })).toBeNull();
    });
});

describe('settleReport: die zwei betroffenen Teams klären eine Meldung', () => {
    const settle = (votes) => settleReport(votes, 'red', 'blue');
    test('erst wenn beide geantwortet haben, steht etwas fest', () => {
        expect(settle(undefined)).toBeNull();
        expect(settle({ red: 'OK' })).toBeNull();
        expect(settle({ blue: 'REPEAT' })).toBeNull();
    });
    test('gleiche Antwort gilt, verschiedene heißt wiederholen', () => {
        for (const v of ['VIOLATION', 'OK', 'REPEAT']) expect(settle({ red: v, blue: v })).toBe(v);
        expect(settle({ red: 'OK', blue: 'VIOLATION' })).toBe('REPEAT');
    });
    test('ein drittes Team zählt nicht mit', () => {
        expect(settle({ red: 'OK', green: 'VIOLATION' })).toBeNull();
        expect(settle({ red: 'OK', blue: 'OK', green: 'VIOLATION' })).toBe('OK');
    });
});

describe('Gleichstand über die Zeit', () => {
    test('turnTime: erraten zählt die gebrauchte Zeit, alles andere die volle, Abbruch gar nicht', () => {
        expect(['erraten', 'zeit', 'aufgegeben', 'regelverstoss', 'abgebrochen'].map((kind) => turnTime(kind, 12_000, 60_000))).toEqual([12_000, 60_000, 60_000, 60_000, null]);
    });
    test('withTime setzt oder entfernt einen Durchgang, ohne das Alte zu verändern', () => {
        const times = { red: { 1: 5000 } };
        expect(withTime(times, 'blue', 2, 7000)).toEqual({ red: { 1: 5000 }, blue: { 2: 7000 } });
        expect(withTime(times, 'red', 1, null)).toEqual({ red: {} });
        expect(withTime(undefined, 'red', 1, 5000)).toEqual({ red: { 1: 5000 } });
        expect(times).toEqual({ red: { 1: 5000 } });
    });
    const times = { red: { 1: 30_000, 3: 10_000 }, blue: { 2: 15_000 }, green: {} };
    test('averageTime: Schnitt pro Durchgang, ohne Durchgang null', () => {
        expect(['red', 'blue', 'green', 'yellow'].map((k) => averageTime(times, k))).toEqual([20_000, 15_000, null, null]);
    });
    test('rankTeams: mehr Felder schlägt alles, sonst teilt man sich den Platz oder der Schnellere gewinnt', () => {
        const order = ['red', 'blue', 'green'];
        expect(rankTeams(order, { red: 28, blue: 26, green: 26 }, times, false)).toEqual({ red: 1, blue: 2, green: 2 });
        expect(rankTeams(order, { red: 26, blue: 26, green: 26 }, times, false)).toEqual({ red: 1, blue: 1, green: 1 });
        expect(rankTeams(order, { red: 26, blue: 26, green: 26 }, times, true)).toEqual({ blue: 1, red: 2, green: 3 });
        expect(rankTeams(order, { red: 28, blue: 26, green: 5 }, times, true)).toEqual({ red: 1, blue: 2, green: 3 });
    });
});
