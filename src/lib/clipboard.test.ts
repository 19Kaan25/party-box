import { afterEach, expect, test, vi } from 'vitest';
import { copyText } from './clipboard';

const setClipboard = (value: unknown) => Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
afterEach(() => { setClipboard(undefined); Reflect.deleteProperty(document, 'execCommand'); });

test('nimmt die Zwischenablage des Browsers', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard({ writeText });
    expect(await copyText('Kaan#1234')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('Kaan#1234');
});

test('ohne HTTPS gibt es die nicht: kopiert über ein markiertes Feld und räumt es weg', async () => {
    setClipboard(undefined);
    let marked = '';
    document.execCommand = vi.fn(() => { marked = (document.activeElement as HTMLTextAreaElement).value; return true; });
    expect(await copyText('K7RM')).toBe(true);
    expect(marked).toBe('K7RM');
    expect(document.querySelector('textarea')).toBeNull();
});

test('sagt, wenn beides nicht geht', async () => {
    setClipboard({ writeText: vi.fn().mockRejectedValue(new Error('nein')) });
    document.execCommand = vi.fn(() => false);
    expect(await copyText('K7RM')).toBe(false);
});
