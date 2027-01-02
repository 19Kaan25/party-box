import { afterEach, describe, expect, test, vi } from 'vitest';
import { buildWordPool, drawRound, imposterHint, maxImposters, type ImposterSettings } from './imposterWords';

const POOL = buildWordPool(['tiere'], []);
const draw = (settings: ImposterSettings, used: string[] = []) =>
    drawRound({ playerKeys: ['a', 'b', 'c', 'd'], settings, pool: POOL, used });

afterEach(() => vi.restoreAllMocks());

test('einer bleibt immer unschuldig, solange die Runde nicht zufällig allen den Imposter gibt', () => {
    expect([2, 3, 8].map(maxImposters)).toEqual([1, 2, 7]);
    expect(draw({ imposterCount: 9 }).imposterKeys).toHaveLength(3);
});

describe('Wortpool', () => {
    test('jedes Wort kommt mit Hilfswort und Kategorie, abgeschaffte Kategorien zählen nicht', () => {
        expect(POOL).toContainEqual({ word: 'Hund', hint: 'Leine', categoryName: 'Tiere' });
        expect(buildWordPool(['berufe', 'fahrzeuge', 'internet'], [])).toEqual([]);
    });

    test('eigene Wörter: mit Hilfswort, alte ohne zeigen „Eigene Wörter“', () => {
        expect(buildWordPool(['custom'], ['Zebra', { word: 'Yak', hint: 'Tibet' }])).toEqual([
            { word: 'Zebra', hint: 'Eigene Wörter', categoryName: 'Eigene Wörter' },
            { word: 'Yak', hint: 'Tibet', categoryName: 'Eigene Wörter' },
        ]);
        expect(buildWordPool(['tiere'], ['Zebra'])).toHaveLength(POOL.length);
    });
});

test('was der Imposter sieht, hängt an der Einstellung, ohne Einstellung das Hilfswort', () => {
    const round = { hint: 'Leine', categoryName: 'Tiere' };
    expect(imposterHint(undefined, round)).toEqual({ label: 'Dein Hilfswort', text: 'Leine' });
    expect(imposterHint('word', round)).toEqual({ label: 'Dein Hilfswort', text: 'Leine' });
    expect(imposterHint('category', round)).toEqual({ label: 'Kategorie', text: 'Tiere' });
    expect(imposterHint('none', round)).toEqual({ label: 'Hinweis', text: 'keiner' });
});

describe('Runden, in denen zufällig alle Imposter sind', () => {
    test('ohne Einstellung nie, sonst ungefähr so oft wie eingestellt', () => {
        const share = (settings: ImposterSettings) => Array.from({ length: 4000 }, () => draw(settings)).filter((r) => r.imposterKeys.length === 4).length / 4000;
        expect(share({})).toBe(0);
        expect(share({ allImposterChance: 0 })).toBe(0);
        expect(share({ allImposterChance: 25 })).toBeGreaterThan(0.2);
        expect(share({ allImposterChance: 25 })).toBeLessThan(0.3);
    });

    test('kein Geheimwort, aber Hilfswort und Kategorie: ohne sie verriete die Karte die Runde', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        const { word, ...rest } = POOL[0];
        expect(draw({ allImposterChance: 5 })).toMatchObject({ word: null, ...rest });
        expect(draw({ allImposterChance: 0 })).toMatchObject({ word, ...rest });
    });
});
