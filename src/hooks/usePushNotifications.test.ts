import { expect, test } from 'vitest';
import { pushStatus } from './usePushNotifications';

const base = { supported: true, permission: 'default' as const, saveFailed: false, iosBrowser: false };
test.each([
    [{}, 'ask'],
    [{ permission: 'granted' as const }, 'on'],
    // Erlaubt, aber nicht beim Server angemeldet: es käme nichts an.
    [{ permission: 'granted' as const, saveFailed: true }, 'ask'],
    [{ permission: 'denied' as const }, 'blocked'],
    [{ supported: false, iosBrowser: true }, 'install'],
    [{ supported: false }, 'unsupported'],
])('pushStatus(%j) ist %s', (change, expected) => {
    expect(pushStatus({ ...base, ...change })).toBe(expected);
});
