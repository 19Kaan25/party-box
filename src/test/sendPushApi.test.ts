// Liegt nicht neben api/send-push.js: Vercel würde jede Datei in api/ als eigene Funktion ausliefern.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const { sendNotification } = vi.hoisted(() => ({ sendNotification: vi.fn() }));
vi.mock('web-push', () => ({ default: { setVapidDetails: vi.fn(), sendNotification } }));

import handler from '../../api/send-push.js';

const TO = 'b0000000-0000-4000-8000-000000000002';
const sub = { endpoint: 'https://push.example/1', p256dh: 'p', auth: 'a' };
const fetchMock = vi.fn();
let rows: unknown[];
let subs: unknown[];

async function call(body: unknown, headers: Record<string, string> = { authorization: 'Bearer t' }) {
    const res = {
        statusCode: 0, body: undefined as unknown,
        setHeader: vi.fn(),
        status(code: number) { this.statusCode = code; return this; },
        json(data: unknown) { this.body = data; return this; },
        end() { return this; },
    };
    await handler({ method: 'POST', headers, body }, res);
    return res;
}

beforeEach(() => {
    for (const key of ['SUPABASE_SERVICE_ROLE_KEY', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY']) vi.stubEnv(key, 'x');
    vi.stubEnv('SUPABASE_URL', 'https://db.example');
    rows = [{ lobbies: { code: 'K7RM' } }];
    subs = [sub];
    sendNotification.mockReset().mockResolvedValue({});
    fetchMock.mockReset().mockImplementation(async (url: string) => {
        const data = url.includes('/auth/v1/user') ? { id: 'a0000000-0000-4000-8000-000000000001' }
            : url.includes('/profiles') ? [{ username: 'Anna' }]
            : url.includes('/push_subscriptions') ? subs : rows;
        return { ok: true, json: async () => data, text: async () => '' };
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const urls = () => fetchMock.mock.calls.map(([url]) => String(url));

test('eine Einladung nennt den Namen des Einladenden und den Lobby-Code', async () => {
    const res = await call({ kind: 'invite', toUserId: TO });
    expect(res.body).toEqual({ sent: 1, failed: 0, removed: 0 });
    const payload = JSON.parse(sendNotification.mock.calls[0][1]);
    expect(payload.title).toBe('Anna lädt dich ein');
    expect(payload.body).toContain('K7RM');
    expect(sendNotification.mock.calls[0][2]).toMatchObject({ urgency: 'high' });
});

test.each([
    ['invite', '/lobby_invites'], ['friend_request', '/friendships'], ['join_request', '/lobby_join_requests'],
])('%s braucht eine frische Zeile in %s', async (kind, table) => {
    rows = [];
    const res = await call({ kind, toUserId: TO });
    expect(res.statusCode).toBe(403);
    expect(sendNotification).not.toHaveBeenCalled();
    expect(urls().some((u) => u.includes(table) && u.includes('created_at=gte.'))).toBe(true);
});

test.each([
    { kind: 'werbung', toUserId: TO },
    { kind: 'invite', toUserId: `${TO}&select=*` },
    {},
])('lehnt ungültige Angaben ab: %j', async (body) => {
    expect((await call(body)).statusCode).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
});

test('ohne Token kein Versand', async () => {
    expect((await call({ kind: 'invite', toUserId: TO }, {})).statusCode).toBe(401);
});

test('ein abgelehnter Versand wird gezählt und protokolliert, ohne die Geräteadresse', async () => {
    sendNotification.mockRejectedValue(Object.assign(new Error('nein'), { statusCode: 403, body: 'BadJwtToken' }));
    const res = await call({ kind: 'invite', toUserId: TO });
    expect(res.body).toEqual({ sent: 0, failed: 1, removed: 0 });
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain('BadJwtToken');
    expect(logged).not.toContain(sub.endpoint);
});

test('tote Abos werden aufgeräumt', async () => {
    sendNotification.mockRejectedValue(Object.assign(new Error('weg'), { statusCode: 410 }));
    expect((await call({ kind: 'invite', toUserId: TO })).body).toEqual({ sent: 0, failed: 0, removed: 1 });
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
});
