import { describe, expect, test } from 'vitest';
import { newGuestKey, seedRoster } from './roster.js';

describe('seedRoster', () => {
    test('gespeicherte Liste hat Vorrang, fehlende userId wird null (Gast)', () => {
        expect(seedRoster([{ key: 'g1', name: 'Gast' }], [{ id: 'u1', name: 'Anna' }]))
            .toEqual([{ key: 'g1', name: 'Gast', userId: null }]);
    });
    test('sonst alle Lobby-Mitglieder in Beitrittsreihenfolge', () => {
        expect(seedRoster([], [{ id: 'u1', name: 'Anna' }, { id: 'u2', name: 'Ben' }])).toEqual([
            { key: 'u1', name: 'Anna', userId: 'u1' },
            { key: 'u2', name: 'Ben', userId: 'u2' },
        ]);
    });
    test('ohne Mitglieder eine leere Liste', () => {
        expect(seedRoster(null, undefined)).toEqual([]);
    });
});

test('newGuestKey ist eindeutig und als Gast erkennbar', () => {
    const a = newGuestKey(), b = newGuestKey();
    expect(a).toMatch(/^guest-/);
    expect(a).not.toBe(b);
});
