import { describe, expect, test } from 'vitest';
import { applyLegacyPatch, isSyncedMoment, type LegacyPatch, type LobbyView } from './legacyPatch';

const arrayUnion = (...values: unknown[]) => ({ __op: 'arrayUnion', values });

const player = (id: string, globalScore: number) => ({
    id, name: id, isHost: false, globalScore, photoURL: null, username: null, discriminator: null,
});

const lobby = (): LobbyView => ({
    id: 'K4ZP',
    hostId: 'a',
    customImposterWords: [],
    status: 'GAME_IN_PROGRESS',
    currentGame: 'IMPOSTER',
    settings: { rounds: 3, timer: 60 },
    players: [player('a', 5), player('b', 2)],
    usedImposterWords: ['Apfel'],
    gameState: { phase: 'VOTING', votes: { a: 'b' } },
});

describe('isSyncedMoment: gemeinsame Momente werden nicht optimistisch gezeigt', () => {
    test.each([
        [{ status: 'LOBBY' }],
        [{ currentGame: 'TABU' }],
        [{ gameState: { phase: 'SETUP' } }],
        [{ 'gameState.phase': 'RESULT', 'gameState.votes.a': 'b' }],
        [{ 'gameState.moves': arrayUnion({ type: 'end', turn: 1 }) }],
    ] as LegacyPatch[][])('%j ist ein gemeinsamer Moment', (patch) => {
        expect(isSyncedMoment(patch)).toBe(true);
    });

    test('ein einzelner Wert in gameState ist keiner', () => {
        expect(isSyncedMoment({ 'gameState.votes.a': 'b' })).toBe(false);
        expect(isSyncedMoment({ settings: { rounds: 5 } })).toBe(false);
    });
});

describe('applyLegacyPatch', () => {
    test('ohne Ansicht bleibt es bei null', () => {
        expect(applyLegacyPatch(null, { status: 'LOBBY' })).toBeNull();
    });

    test('verändert die übergebene Ansicht nicht', () => {
        const view = lobby();
        const before = structuredClone(view);
        applyLegacyPatch(view, { 'gameState.votes.b': 'a', settings: { rounds: 5 } });
        expect(view).toEqual(before);
    });

    test('Punkt-Pfad setzt tief und legt Zwischenobjekte an', () => {
        const next = applyLegacyPatch(lobby(), { 'gameState.turn.results.0': { r: 'OK' } });
        expect(next.gameState.turn).toEqual({ results: { 0: { r: 'OK' } } });
        expect(next.gameState.votes).toEqual({ a: 'b' });
    });

    test('settings werden zusammengeführt, nicht ersetzt', () => {
        expect(applyLegacyPatch(lobby(), { settings: { rounds: 5 } }).settings).toEqual({ rounds: 5, timer: 60 });
    });

    test('arrayUnion hängt an, ohne Doppelte, und ist idempotent', () => {
        const once = applyLegacyPatch(lobby(), { usedImposterWords: arrayUnion('Birne', 'Apfel') });
        expect(once.usedImposterWords).toEqual(['Apfel', 'Birne']);
        const twice = applyLegacyPatch(once, { usedImposterWords: arrayUnion('Birne', 'Apfel') });
        expect(twice.usedImposterWords).toEqual(['Apfel', 'Birne']);
    });

    test('arrayUnion auf einen Punkt-Pfad ohne Liste beginnt eine neue', () => {
        const next = applyLegacyPatch(lobby(), { 'gameState.ready': arrayUnion('a') });
        expect(next.gameState.ready).toEqual(['a']);
    });

    test('kompletter gameState läuft vor seinen Unterpfaden, egal in welcher Reihenfolge sie im Patch stehen', () => {
        const next = applyLegacyPatch(lobby(), { 'gameState.round': 2, gameState: { phase: 'SETUP' } });
        expect(next.gameState).toEqual({ phase: 'SETUP', round: 2 });
    });

    test('players ändert nur globalScore und nie unter 0', () => {
        const next = applyLegacyPatch(lobby(), { players: [{ id: 'a', globalScore: -3, name: 'X' }, { id: 'zz', globalScore: 9 }] });
        expect(next.players).toEqual([player('a', 0), player('b', 2)]);
    });

    test('unbekannte Keys werden wie auf dem Server ignoriert', () => {
        const view = lobby();
        expect(applyLegacyPatch(view, { hostId: 'b' })).toEqual(view);
    });

    test('zurück in die Lobby beendet die Partie und verwirft gameState-Keys desselben Patches', () => {
        const next = applyLegacyPatch(lobby(), { status: 'LOBBY', 'gameState.phase': 'RESULT' });
        expect(next).toMatchObject({ status: 'LOBBY', gameState: {}, currentGame: null });
    });
});
