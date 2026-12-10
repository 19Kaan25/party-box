import { describe, expect, test } from 'vitest';
import {
    scoreTurn, applyDelta, nextSide, pickExplainer, totalCycles, isGameOver, buildDeck, turnEntries, currentNr,
} from './tabuLogic.js';

const OK = { r: 'OK' }, SKIP = { r: 'SKIP' }, TABU = { r: 'TABU' };
const std = { skipPenalty: 0, tabuPenalty: -1 };
const all = () => true;

describe('scoreTurn: Wertung im Teammodus', () => {
    test('Standard: Überspringen 0, Tabu -1', () => {
        expect(scoreTurn({ entries: [OK, SKIP, TABU, OK], side: 'red', cfg: std })).toEqual({ delta: { red: 1 }, explained: 2 });
    });
    test('streng: Überspringen kostet einen Punkt', () => {
        expect(scoreTurn({ entries: [OK, SKIP, TABU], side: 'red', cfg: { skipPenalty: -1, tabuPenalty: -1 } }).delta).toEqual({ red: -1 });
    });
    test('mild: keine Strafen', () => {
        expect(scoreTurn({ entries: [SKIP, TABU, OK], side: 'red', cfg: { skipPenalty: 0, tabuPenalty: 0 } }).delta).toEqual({ red: 1 });
    });
    test('offene letzte Karte verfällt ohne Klauen', () => {
        expect(scoreTurn({ entries: [OK, null], side: 'red', cfg: std }).delta).toEqual({ red: 1 });
    });
    test('offene letzte Karte kann geklaut werden', () => {
        expect(scoreTurn({ entries: [OK, null], side: 'red', cfg: std, steal: 'OK', stealSide: 'blue' }).delta).toEqual({ red: 1, blue: 1 });
        expect(scoreTurn({ entries: [OK, null], side: 'red', cfg: std, steal: 'MISS', stealSide: 'blue' }).delta).toEqual({ red: 1 });
    });
    test('Klauen greift nicht, wenn die letzte Karte in der Auswertung doch abgeschlossen wurde', () => {
        expect(scoreTurn({ entries: [OK, OK], side: 'red', cfg: std, steal: 'OK', stealSide: 'blue' }).delta).toEqual({ red: 2 });
    });
});

describe('scoreTurn: Jeder gegen jeden', () => {
    test('Erklärer und Ratender je +1, Strafen nur beim Erklärer', () => {
        expect(scoreTurn({ entries: [{ r: 'OK', g: 'b' }, { r: 'OK', g: 'c' }, TABU, { r: 'OK' }], side: 'a', solo: true, cfg: std }))
            .toEqual({ delta: { a: 2, b: 1, c: 1 }, explained: 3 });
    });
    test('zu Unrecht gebuzzert und auf Richtig gestellt: der Buzzer bekommt nichts', () => {
        expect(scoreTurn({ entries: [{ r: 'OK', by: 'b' }], side: 'a', solo: true, cfg: std }).delta).toEqual({ a: 1 });
    });
});

test('applyDelta addiert Punkte und legt neue Seiten an', () => {
    expect(applyDelta({ a: 3, b: 1 }, { a: -1, c: 2 })).toEqual({ a: 2, b: 1, c: 2 });
});

describe('nextSide: Reihenfolge der Seiten', () => {
    test('Umlauf endet erst nach der letzten Seite', () => {
        expect(nextSide(['r', 'b', 'g'], null, all)).toEqual({ side: 'r', wrapped: false });
        expect(nextSide(['r', 'b', 'g'], 'r', all)).toEqual({ side: 'b', wrapped: false });
        expect(nextSide(['r', 'b', 'g'], 'g', all)).toEqual({ side: 'r', wrapped: true });
    });
    test('Abwesende werden übersprungen', () => {
        expect(nextSide(['r', 'b', 'g'], 'b', (s) => s !== 'g')).toEqual({ side: 'r', wrapped: true });
        expect(nextSide(['r', 'b', 'g'], 'r', (s) => s === 'r')).toEqual({ side: 'r', wrapped: true });
    });
});

test('pickExplainer: Erklärer reihum unter den Anwesenden', () => {
    expect(pickExplainer(['x', 'y', 'z'], 0, all)).toBe('x');
    expect(pickExplainer(['x', 'y', 'z'], 4, all)).toBe('y');
    expect(pickExplainer(['x', 'y', 'z'], 1, (id) => id !== 'y')).toBe('z');
    expect(pickExplainer(['x'], 3, () => false)).toBeNull();
});

describe('Spielende', () => {
    test('Rundenzahl richtet sich nach dem größten Team', () => {
        expect(totalCycles(2, { r: ['a', 'b'], b: ['c', 'd', 'e'] })).toBe(6);
        expect(totalCycles(2, { a: ['a'], b: ['b'], c: ['c'] })).toBe(2);
    });
    test('Punktziel', () => {
        expect(isGameOver({ scores: { r: 29, b: 30 }, cfg: { endMode: 'SCORE', target: 30 } })).toBe(true);
        expect(isGameOver({ scores: { r: 29, b: 12 }, cfg: { endMode: 'SCORE', target: 30 } })).toBe(false);
    });
    test('feste Rundenzahl: erst nach vollen Umläufen', () => {
        expect(isGameOver({ scores: {}, cfg: { endMode: 'ROUNDS' }, cyclesDone: 5, cycles: 6 })).toBe(false);
        expect(isGameOver({ scores: {}, cfg: { endMode: 'ROUNDS' }, cyclesDone: 6, cycles: 6 })).toBe(true);
    });
});

test('buildDeck: ungesehene Karten zuerst, jede genau einmal', () => {
    const words = ['A', 'B', 'C', 'D', 'E'];
    const deck = buildDeck(words, new Set(['A', 'C']));
    expect([...deck].sort()).toEqual([0, 1, 2, 3, 4]);
    expect(new Set(deck.slice(0, 3).map((i) => words[i]))).toEqual(new Set(['B', 'D', 'E']));
});

describe('turnEntries und currentNr: Karten eines Zugs (Einträge tragen die Zugnummer)', () => {
    const t = (e, n = 7) => ({ ...e, n });
    test('offene Karte am Ende ist null', () => {
        expect(turnEntries({ 0: t(OK), 1: t(TABU) }, 3, 7)).toEqual([t(OK), t(TABU), null]);
        expect(turnEntries({ 0: t(OK), 1: t(TABU), 2: t(OK) }, 2, 7)).toEqual([t(OK), t(TABU), t(OK)]);
        expect(turnEntries({}, 0, 7)).toEqual([]);
    });
    test('auf „Zeit um" zurückgesetzt: bleibt in der Liste und zählt als offen', () => {
        expect(turnEntries({ 0: t(OK), 1: t({ r: null }) }, 2, 7)).toEqual([t(OK), null]);
    });
    test('currentNr zählt die Einträge des laufenden Zugs', () => {
        expect(currentNr({ 0: t(OK), 1: t(SKIP) }, 7)).toBe(2);
        expect(currentNr({}, 7)).toBe(0);
    });
    test('verspätete Korrektur aus dem vorigen Zug wird ignoriert', () => {
        expect(turnEntries({ 0: t(SKIP, 6) }, 0, 7)).toEqual([]);
        expect(currentNr({ 0: t(SKIP, 6) }, 7)).toBe(0);
    });
});
