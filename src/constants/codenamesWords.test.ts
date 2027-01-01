import { describe, expect, test } from 'vitest';
import { DEFAULT_PACKS, WORD_PACKS } from './codenamesWords';

// Groß-/Kleinschreibung, Unicode-Schreibweise und ß/ss sollen keine scheinbaren Unterschiede erzeugen.
const key = (word: string) => word.normalize('NFC').toLocaleLowerCase('de-DE').replaceAll('ß', 'ss');

describe.each(WORD_PACKS)('Wortpaket $label', ({ id, words }) => {
    test('genug Wörter für mehrere Partien ohne Wiederholung', () => {
        expect(words.length).toBeGreaterThanOrEqual(id === 'KLASSISCH' ? 450 : 100);
    });

    test('ohne Dopplungen', () => {
        const seen = new Set<string>();
        expect(words.filter((word) => seen.has(key(word)) || !seen.add(key(word)))).toEqual([]);
    });

    test('passt auf die Karte: Einzelwörter bis 11 Buchstaben, höchstens 16 Zeichen', () => {
        expect(words.filter((word) => !word || word !== word.trim() || word.length > 16 || word.split(/[\s-]/).some((part) => part.length > 11))).toEqual([]);
    });

    test('beginnt groß', () => {
        expect(words.filter((word) => !/^\p{Lu}/u.test(word))).toEqual([]);
    });
});

test('die voreingestellten Pakete gibt es', () => {
    expect(WORD_PACKS.map((pack) => pack.id)).toEqual(expect.arrayContaining(DEFAULT_PACKS));
});
