import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ALPHABET, getRandomLetter, relativeTimeDe, shuffleArray } from './helpers';

describe('relativeTimeDe', () => {
    const NOW = new Date('2026-12-11T12:00:00Z');
    const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
    const MIN = 60_000, STD = 60 * MIN, TAG = 24 * STD;

    beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); });
    afterEach(() => { vi.useRealTimers(); });

    test.each([
        [null, 'unbekannt'],
        ['kein Datum', 'unbekannt'],
        [ago(30_000), 'gerade eben'],
        [ago(5 * MIN), 'vor 5 Min.'],
        [ago(3 * STD), 'vor 3 Std.'],
        [ago(TAG), 'vor 1 Tag'],
        [ago(4 * TAG), 'vor 4 Tagen'],
        [ago(45 * TAG), 'vor längerer Zeit'],
    ] as const)('%s → %s', (iso, text) => {
        expect(relativeTimeDe(iso)).toBe(text);
    });
});

test('getRandomLetter liefert einen Großbuchstaben A–Z', () => {
    expect(ALPHABET).toHaveLength(26);
    for (let i = 0; i < 100; i++) expect(ALPHABET).toContain(getRandomLetter());
});

test('shuffleArray mischt eine Kopie und behält alle Elemente', () => {
    const input = [1, 2, 3, 4, 5];
    const out = shuffleArray(input);
    expect(out).not.toBe(input);
    expect([...out].sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5]);
});
