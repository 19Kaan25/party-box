import { expect, test } from 'vitest';
import { IMPOSTER_CATEGORIES } from './imposterCategories';

const categories = Object.entries(IMPOSTER_CATEGORIES);
const entries = categories.flatMap(([, c]) => Object.entries(c.words));

test('sechs Kategorien mit je mindestens 80 Wörtern', () => {
    expect(categories).toHaveLength(6);
    for (const [key, category] of categories) {
        expect(category.id).toBe(key);
        expect(Object.keys(category.words).length, category.name).toBeGreaterThanOrEqual(80);
    }
});

test('kein Wort steht in zwei Kategorien', () => {
    const words = entries.map(([word]) => word.toLowerCase());
    expect(words.filter((word, i) => words.indexOf(word) !== i)).toEqual([]);
});

test('jedes Hilfswort ist genau ein Wort und steckt nicht im Geheimwort oder umgekehrt', () => {
    const bad = entries.filter(([word, hint]) => {
        const [w, h] = [word.toLowerCase(), hint.toLowerCase()];
        return !/^\S+$/.test(hint) || w.includes(h) || h.includes(w);
    });
    expect(bad).toEqual([]);
});
