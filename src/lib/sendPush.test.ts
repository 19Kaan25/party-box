import { afterEach, expect, test, vi } from 'vitest';

vi.mock('./supabase', () => ({
    supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } },
}));
import { sendPush } from './sendPush';

const answer = (init: Partial<Response>) => vi.stubGlobal('fetch', vi.fn(async () => init));
afterEach(() => vi.unstubAllGlobals());

test.each([
    [{ sent: 2, failed: 0 }, 'sent'],
    [{ sent: 1, failed: 1 }, 'sent'],
    [{ sent: 0, failed: 0 }, 'no_device'],
    [{ sent: 0, failed: 1 }, 'failed'],
])('%j ergibt %s', async (body, expected) => {
    answer({ ok: true, json: async () => body });
    expect(await sendPush('invite', 'u')).toBe(expected);
});

test('eine HTML-Seite mit Status 200 ist kein Erfolg (Firebase kennt /api nicht)', async () => {
    answer({ ok: true, json: async () => { throw new SyntaxError('<!doctype html>'); } });
    expect(await sendPush('invite', 'u')).toBe('failed');
});

test('Fehlerstatus und Netzwerkfehler werfen nicht', async () => {
    answer({ ok: false, json: async () => ({ error: 'x' }) });
    expect(await sendPush('invite', 'u')).toBe('failed');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    expect(await sendPush('invite', 'u')).toBe('failed');
});
