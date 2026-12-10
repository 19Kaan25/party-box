import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ALPHABET, getRandomLetter, relativeTimeDe } from './helpers.js';

describe('relativeTimeDe', () => {
    const NOW = new Date('2026-12-11T12:00:00Z');
    const ago = (ms) => new Date(NOW.getTime() - ms).toISOString();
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
    ])('%s → %s', (iso, text) => {
        expect(relativeTimeDe(iso)).toBe(text);
    });
});

test('getRandomLetter liefert einen Großbuchstaben A–Z', () => {
    expect(ALPHABET).toHaveLength(26);
    for (let i = 0; i < 100; i++) expect(ALPHABET).toContain(getRandomLetter());
});
