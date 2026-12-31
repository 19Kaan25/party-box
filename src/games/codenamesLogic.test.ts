import { describe, expect, test } from 'vitest';
import { applyLegacyPatch, type LegacyPatch, type LobbyView } from '../lib/legacyPatch';
import { currentTeams, joinPatch, startBlock, type TeamState } from './codenamesLogic';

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
