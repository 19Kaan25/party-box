import { afterEach, describe, expect, test, vi } from 'vitest';
import { IMPOSTER_CATEGORIES } from '../constants/gameData';
import { drawRound, maxImposters } from './imposterWords';

const POOL = IMPOSTER_CATEGORIES.tiere.words as string[];
const draw = (settings: object, used: string[] = []) =>
    drawRound({ playerKeys: ['a', 'b', 'c', 'd'], settings: { selectedCategories: ['tiere'], ...settings }, pool: POOL, used });

afterEach(() => vi.restoreAllMocks());

test('einer bleibt immer unschuldig, solange die Runde nicht zufällig allen den Imposter gibt', () => {
    expect([2, 3, 8].map(maxImposters)).toEqual([1, 2, 7]);
    expect(draw({ imposterCount: 9 }).imposterKeys).toHaveLength(3);
});

describe('Runden, in denen zufällig alle Imposter sind', () => {
    test('ohne Einstellung nie, sonst ungefähr so oft wie eingestellt', () => {
        const share = (settings: object) => Array.from({ length: 4000 }, () => draw(settings)).filter((r) => r.imposterKeys.length === 4).length / 4000;
        expect(share({})).toBe(0);
        expect(share({ allImposterChance: 0 })).toBe(0);
        expect(share({ allImposterChance: 25 })).toBeGreaterThan(0.2);
        expect(share({ allImposterChance: 25 })).toBeLessThan(0.3);
    });

    test('kein Geheimwort, aber eine Kategorie: ohne sie verriete der Hinweis auf der Karte die Runde', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        expect(draw({ allImposterChance: 5 })).toMatchObject({ word: null, categoryName: 'Tiere' });
        expect(draw({ allImposterChance: 0 })).toMatchObject({ word: POOL[0], categoryName: 'Tiere' });
    });
});
