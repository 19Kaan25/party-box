import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { doc, setActiveLobby, setPatchObserver, updateDoc } from './firestoreBridge';
import { supabase } from './supabase';

vi.mock('./supabase', () => ({ supabase: { rpc: vi.fn() } }));

type Answer = { error: Error | null };
const ref = doc(null, 'lobbies', 'K7RM');
const rpc = vi.mocked(supabase.rpc as unknown as (...args: unknown[]) => Promise<Answer>);
let answers: ((a: Answer) => void)[];
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
    vi.useFakeTimers();
    answers = [];
    rpc.mockReset().mockImplementation(() => new Promise((resolve) => { answers.push(resolve); }));
    setActiveLobby({ id: 'uuid', code: 'K7RM' });
});
afterEach(async () => {
    await vi.runAllTimersAsync();
    setPatchObserver(null);
    vi.useRealTimers();
});

test('zwei schnelle Schreibvorgänge überholen sich nicht, angezeigt werden beide sofort', async () => {
    const shown = vi.fn(() => () => {});
    setPatchObserver(shown);
    const first = updateDoc(ref, { 'gameState.a': 1 });
    const second = updateDoc(ref, { 'gameState.a': 2 });
    await flush();
    expect(shown).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledTimes(1);
    answers[0]({ error: null });
    await first;
    await flush();
    expect(rpc).toHaveBeenLastCalledWith('legacy_apply_patch', { p_lobby: 'uuid', p_patch: { 'gameState.a': 2 } });
    answers[1]({ error: null });
    await second;
});

test('ein fehlgeschlagener Schreibvorgang hält den nächsten nicht auf', async () => {
    const first = updateDoc(ref, { 'gameState.a': 1 });
    const failed = expect(first).rejects.toThrow('kaputt');
    updateDoc(ref, { 'gameState.a': 2 });
    await flush();
    answers[0]({ error: new Error('kaputt') });
    await failed;
    await flush();
    expect(rpc).toHaveBeenCalledTimes(2);
});

test('ein hängender Schreibvorgang blockiert höchstens 3 Sekunden', async () => {
    updateDoc(ref, { 'gameState.a': 1 });
    updateDoc(ref, { 'gameState.a': 2 });
    await vi.advanceTimersByTimeAsync(2_900);
    expect(rpc).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(rpc).toHaveBeenCalledTimes(2);
});
