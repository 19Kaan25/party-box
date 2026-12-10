import { expect, test } from 'vitest';
import { CODENAMES_WORDS } from './gameData.js';

test('Codenames-Wörter sind gültig und ohne Dopplungen', () => {
    const seen = new Map();
    const duplicates = [];
    for (const word of CODENAMES_WORDS) {
        expect(typeof word === 'string' && word.trim().length > 0, `ungültiger Eintrag: ${JSON.stringify(word)}`).toBe(true);
        // Groß-/Kleinschreibung, Unicode-Schreibweise und ß/ss sollen keine scheinbaren Unterschiede erzeugen.
        const key = word.trim().normalize('NFC').toLocaleLowerCase('de-DE').replaceAll('ß', 'ss');
        if (seen.has(key)) duplicates.push(`${seen.get(key)} / ${word}`);
        else seen.set(key, word);
    }
    expect(duplicates).toEqual([]);
});
