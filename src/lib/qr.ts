import { decodeQR } from 'qr/decode.js';

/** Text des QR-Codes im Bild, oder null, wenn keiner lesbar ist. */
export function readQr(image: { width: number; height: number; data: Uint8ClampedArray }): string | null {
    try {
        return decodeQR(image);
    } catch {
        return null;   // der Normalfall, solange die Kamera noch sucht
    }
}
