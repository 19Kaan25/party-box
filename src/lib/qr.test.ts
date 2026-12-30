import { expect, test } from 'vitest';
import encodeQR from 'qr';
import { readQr } from './qr';

/** Malt den Code wie ein Kamerabild: 6 Pixel je Kästchen, heller Rand. */
function photo(text: string) {
    const cells = encodeQR(text, 'raw', { border: 4 });
    const size = cells.length * 6;
    const data = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (cells[Math.floor(y / 6)][Math.floor(x / 6)]) data.fill(20, (y * size + x) * 4, (y * size + x) * 4 + 3);
    }
    return { width: size, height: size, data };
}

test('liest einen selbst erzeugten Code zurück', () => {
    expect(readQr(photo('PartyBox Kaan#1234'))).toBe('PartyBox Kaan#1234');
});

test('ein Bild ohne Code ist null statt Fehler', () => {
    expect(readQr({ width: 60, height: 60, data: new Uint8ClampedArray(60 * 60 * 4).fill(200) })).toBeNull();
});
