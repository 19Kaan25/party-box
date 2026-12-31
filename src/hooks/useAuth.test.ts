import { describe, expect, test } from 'vitest';
import { avatarUrl, EMAIL_RE, formatHandle, isStaleSession, USERNAME_RE } from './useAuth';

describe('formatHandle', () => {
    test('Name und Code ergeben Kaan#1234', () => {
        expect(formatHandle({ username: 'Kaan', discriminator: '1234' })).toBe('Kaan#1234');
    });
    test.each([null, undefined, { username: 'Kaan', discriminator: null }, { username: null, discriminator: '1234' }])(
        'ohne vollständigen Handle null (%j)',
        (profile) => expect(formatHandle(profile)).toBeNull(),
    );
});

describe('isStaleSession: verwaiste Sitzung erkennen', () => {
    test.each([
        [{ code: 'user_not_found' }, true],
        [{ code: '23503' }, true],
        [{ message: 'sub claim in JWT does not exist' }, true],
        [{ code: '23505', message: 'duplicate key' }, false],
        [null, false],
    ])('%j → %s', (err, expected) => expect(isStaleSession(err)).toBe(expected));
});

test('USERNAME_RE: 3–20 Zeichen, Buchstaben, Ziffern und _', () => {
    expect(USERNAME_RE.test('Kaan_25')).toBe(true);
    expect(USERNAME_RE.test('ab')).toBe(false);
    expect(USERNAME_RE.test('a'.repeat(21))).toBe(false);
    expect(USERNAME_RE.test('Kä an')).toBe(false);
});

test.each([['kaan@example.org', true], ['kaan@example', false], ['kaan', false], ['ka an@example.org', false], ['', false]])(
    'EMAIL_RE: %j → %s', (email, ok) => expect(EMAIL_RE.test(email)).toBe(ok));

describe('avatarUrl', () => {
    test('ohne Pfad null, damit die Initialen erscheinen', () => {
        expect(avatarUrl(null)).toBeNull();
    });
    test('mit Pfad eine öffentliche URL samt Cache-Buster aus updated_at', () => {
        const url = avatarUrl('u1/avatar.webp', '2026-12-11T10:00:00Z');
        expect(url).toContain('/storage/v1/object/public/avatars/u1/avatar.webp');
        expect(url).toMatch(/\?v=\d+$/);
    });
});
