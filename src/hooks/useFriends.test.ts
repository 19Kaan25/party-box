import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const { rpc, sendPush, state } = vi.hoisted(() => ({
    rpc: vi.fn(), sendPush: vi.fn(), state: { onStatus: null as ((status: string) => void) | null },
}));
vi.mock('../lib/sendPush', () => ({ sendPush }));
vi.mock('../lib/supabase', () => {
    const channel = { on: () => channel, subscribe: (cb: (status: string) => void) => { state.onStatus = cb; return channel; } };
    return { supabase: { rpc, channel: () => channel, removeChannel: vi.fn() } };
});
import useFriends, { answeredInvite, isFresh, type LobbyInvite } from './useFriends';

const loads = () => rpc.mock.calls.filter(([name]) => name === 'list_my_invites').length;
const setup = async () => {
    const hook = renderHook(() => useFriends({ id: 'me' }, 'lobby-1', false));
    await waitFor(() => expect(loads()).toBe(1));
    return hook;
};

beforeEach(() => {
    rpc.mockReset().mockImplementation(async (name: string) => ({ data: name.startsWith('list') ? [] : { other: 'x' }, error: null }));
    sendPush.mockReset().mockResolvedValue('sent');
});
afterEach(() => vi.restoreAllMocks());

test('lädt nach jedem Verbindungsaufbau und beim Zurückkommen nach', async () => {
    await setup();
    await act(async () => state.onStatus!('SUBSCRIBED'));
    expect(loads()).toBe(2);
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(loads()).toBe(3);
});

test('jede Einladung löst eine Mitteilung aus und merkt sich das Ergebnis', async () => {
    sendPush.mockResolvedValue('no_device');
    const { result } = await setup();
    await act(async () => { await result.current.inviteToLobby('ben'); });
    expect(sendPush).toHaveBeenCalledWith('invite', 'ben');
    expect(result.current.invited.ben.push).toBe('no_device');
});

test('lädt beim Öffnen der Freundesliste und sobald jemand die Lobby betritt oder verlässt', async () => {
    const { rerender } = renderHook(({ open, ids }) => useFriends({ id: 'me' }, 'lobby-1', open, ids),
        { initialProps: { open: false, ids: ['me', 'ben'] } });
    await waitFor(() => expect(loads()).toBe(1));
    await act(async () => rerender({ open: true, ids: ['me', 'ben'] }));
    expect(loads()).toBe(2);
    await act(async () => rerender({ open: true, ids: ['me', 'ben'] }));
    expect(loads()).toBe(2);
    await act(async () => rerender({ open: true, ids: ['me'] }));
    expect(loads()).toBe(3);
});

test('wer beigetreten ist und wieder geht, lässt sich sofort neu einladen', async () => {
    const { result, rerender } = renderHook(({ ids }) => useFriends({ id: 'me' }, 'lobby-1', false, ids), { initialProps: { ids: ['me'] } });
    await act(async () => { await result.current.inviteToLobby('ben'); });
    expect(result.current.invited.ben).toBeDefined();
    rerender({ ids: ['me', 'ben'] });
    rerender({ ids: ['me'] });
    expect(result.current.invited.ben).toBeUndefined();
});

test('zeichnet nach der Sperre neu, damit der Knopf von selbst wieder frei wird', async () => {
    const { result } = await setup();
    vi.useFakeTimers();
    try {
        await act(async () => { await result.current.inviteToLobby('ben'); });
        const before = result.current.invited;
        await act(async () => { vi.advanceTimersByTime(10_000); });
        expect(result.current.invited).not.toBe(before);
        expect(isFresh(result.current.invited.ben)).toBe(false);
    } finally {
        vi.useRealTimers();
    }
});

test('eine gescheiterte Einladung verschickt nichts', async () => {
    const { result } = await setup();
    rpc.mockResolvedValue({ data: null, error: { message: 'ALREADY_IN_LOBBY' } });
    await act(async () => { await result.current.inviteToLobby('ben'); });
    expect(sendPush).not.toHaveBeenCalled();
    expect(result.current.inviteErrors.ben).toMatch(/schon in der Lobby/);
});

test('Freundschaftsanfragen gehen an die gefundene Person', async () => {
    const { result } = await setup();
    await act(async () => { await result.current.sendRequest('Ben#2222'); });
    expect(sendPush).toHaveBeenCalledWith('friend_request', 'x');
});

const invite = { id: 'i1', from_user: 'ben' } as LobbyInvite;
test('answeredInvite: nur die Antwort auf eine eigene Anfrage der letzten 10 Minuten', () => {
    const now = 1_000_000_000;
    expect(answeredInvite([invite], { ben: { at: now - 60_000, push: null } }, now)).toBe(invite);
    expect(answeredInvite([invite], { ben: { at: now - 11 * 60_000, push: null } }, now)).toBeUndefined();
    expect(answeredInvite([invite], { anna: { at: now, push: null } }, now)).toBeUndefined();
});
