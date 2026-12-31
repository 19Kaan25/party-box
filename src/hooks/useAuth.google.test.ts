import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import useAuth from './useAuth';

const fake = vi.hoisted(() => ({
    session: null as unknown,
    profile: null as unknown,
    onAuth: (() => {}) as (event: string, session: unknown) => void,
    rpc: vi.fn(),
    linkIdentity: vi.fn(),
    signInWithOAuth: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
    supabase: {
        rpc: fake.rpc,
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fake.profile }) }) }) }),
        storage: { from: () => ({ getPublicUrl: () => ({ data: null }) }) },
        auth: {
            getSession: async () => ({ data: { session: fake.session } }),
            getUser: async () => ({ error: null }),
            onAuthStateChange: (callback: typeof fake.onAuth) => {
                fake.onAuth = callback;
                return { data: { subscription: { unsubscribe: () => {} } } };
            },
            linkIdentity: fake.linkIdentity,
            signInWithOAuth: fake.signInWithOAuth,
        },
    },
}));

const guest = { user: { id: 'gast', is_anonymous: true } };
const google = { user: { id: 'konto', is_anonymous: false, identities: [{ provider: 'google', identity_data: { name: 'Jörg Maier' } }] } };
const profile = (username: string | null) => ({ id: 'x', display_name: 'Spieler', username, discriminator: username && '4711' });
const redirect = { provider: 'google', options: { redirectTo: window.location.origin } };

async function start() {
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));
    return result;
}

beforeEach(() => {
    vi.stubEnv('VITE_GOOGLE_LOGIN', 'true');
    localStorage.clear();
    window.history.replaceState(null, '', '/');
    fake.session = guest;
    fake.profile = profile(null);
    fake.rpc.mockReset().mockResolvedValue({ data: 'token-1', error: null });
    fake.linkIdentity.mockReset().mockResolvedValue({ error: null });
    fake.signInWithOAuth.mockReset().mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

test('ohne VITE_GOOGLE_LOGIN gibt es kein Anmelden mit Google', async () => {
    vi.stubEnv('VITE_GOOGLE_LOGIN', '');
    expect((await start()).current.loginWithGoogle).toBeUndefined();
});

test('der Gast wird mit Google verknüpft und behält so seine auth.uid', async () => {
    const result = await start();
    await act(() => result.current.loginWithGoogle!());
    expect(fake.linkIdentity).toHaveBeenCalledWith(redirect);
    expect(fake.signInWithOAuth).not.toHaveBeenCalled();
    // Öffnet das iPhone Google in einem Fenster darüber, läuft diese Seite weiter.
    expect(result.current.authActionLoading).toBe(false);
});

test('bestehender Google-Account: Der Platz ist vorgemerkt, bevor es noch einmal zu Google geht', async () => {
    window.history.replaceState(null, '', '/?error=server_error&error_code=identity_already_exists#error=server_error');
    fake.signInWithOAuth.mockImplementation(async () => {
        expect(localStorage.getItem('partybox-google-handoff')).toBe('token-1');
        return { error: null };
    });
    await start();
    await waitFor(() => expect(fake.signInWithOAuth).toHaveBeenCalledExactlyOnceWith(redirect));
    expect(fake.rpc).toHaveBeenCalledWith('begin_lobby_handoff');
    expect(window.location.href).toBe(`${window.location.origin}/`);
});

test('nach der Rückkehr zieht der Platz um, bevor die neue Identität gilt', async () => {
    localStorage.setItem('partybox-google-handoff', 'token-1');
    fake.session = google;
    let finish: (result: { error: null }) => void = () => {};
    fake.rpc.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const { result } = renderHook(() => useAuth());
    // Supabase meldet dieselbe Sitzung mehrfach. Keine Meldung darf den Umzug überholen.
    await act(async () => { fake.onAuth('INITIAL_SESSION', google); fake.onAuth('SIGNED_IN', google); });
    expect(fake.rpc).toHaveBeenCalledExactlyOnceWith('finish_lobby_handoff', { p_token: 'token-1' });
    expect(result.current.user).toBeNull();
    await act(async () => finish({ error: null }));
    await waitFor(() => expect(result.current.user?.uid).toBe('konto'));
    expect(localStorage.getItem('partybox-google-handoff')).toBeNull();
});

test.each([
    ['error=invalid_request&error_code=email_exists', /gibt es schon einen Account/],
    ['error=server_error&error_code=unexpected_failure', /hat nicht geklappt/],
    ['error=access_denied', null],                               // bei Google abgebrochen
    ['error=access_denied&error_code=otp_expired', null],        // abgelaufener Passwort-Link
])('Rückkehr mit %s', async (query, message) => {
    window.history.replaceState(null, '', `/?${query}`);
    const result = await start();
    if (message) expect(result.current.error).toMatch(message);
    else expect(result.current.error).toBeNull();
    expect(fake.signInWithOAuth).not.toHaveBeenCalled();
});

test('ein neuer Google-Account wählt noch seinen Benutzernamen', async () => {
    fake.session = google;
    const result = await start();
    expect(result.current.needsUsername).toBe(true);
    expect(result.current.googleName).toBe('Jörg');
});

test.each([['mit Benutzernamen', google, 'Joerg'], ['als Gast', guest, null]])('%s fragt nichts nach', async (_, session, username) => {
    fake.session = session;
    fake.profile = profile(username);
    expect((await start()).current.needsUsername).toBe(false);
});
