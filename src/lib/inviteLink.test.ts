import { expect, test } from 'vitest';
import { codeFromUrl, inviteUrl } from './inviteLink';

test('Der Einladungslink trägt den Code, und der Startbildschirm liest ihn wieder aus', () => {
    const url = inviteUrl('K7RM', 'https://example.org');
    expect(url).toBe('https://example.org/?lobby=K7RM');
    expect(codeFromUrl(new URL(url).search)).toBe('K7RM');
});

test('Codes werden groß geschrieben, Unsinn wird ignoriert', () => {
    expect(codeFromUrl('?lobby=k7rm')).toBe('K7RM');
    expect(codeFromUrl('?lobby=<b>x</b>')).toBe('');
    expect(codeFromUrl('?lobby=K7RMX')).toBe('');
    expect(codeFromUrl('')).toBe('');
});
