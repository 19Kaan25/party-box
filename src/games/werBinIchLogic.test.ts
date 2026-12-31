import { describe, expect, it } from 'vitest';
import { dealWords, swapTarget } from './werBinIchLogic';

/** Alle Zuweisungen, bei denen jeder für genau eine andere Person schreibt. */
function fairOnes(ids: string[], rest = ids): Record<string, string>[] {
    const [writer, ...others] = ids;
    if (!writer) return [{}];
    return rest.filter((t) => t !== writer)
        .flatMap((t) => fairOnes(others, rest.filter((r) => r !== t)).map((map) => ({ [writer]: t, ...map })));
}

describe('swapTarget', () => {
    it.each([2, 3, 4, 5])('%i Spieler: nach jeder möglichen Änderung schreibt niemand für sich selbst', (count) => {
        const ids = ['a', 'b', 'c', 'd', 'e'].slice(0, count);
        const all = fairOnes(ids);
        expect(all.length).toBeGreaterThan(0);
        for (const map of all) for (const writer of ids) for (const target of ids.filter((id) => id !== writer)) {
            const next = swapTarget(map, writer, target);
            expect(next[writer]).toBe(target);
            expect(Object.values(next).sort()).toEqual(ids);
            expect(Object.entries(next).filter(([w, t]) => w === t)).toEqual([]);
        }
    });
});

describe('dealWords', () => {
    /** Reproduzierbarer Zufall, damit viele Verteilungen geprüft werden. */
    const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const RUNS = Array.from({ length: 300 }, (_, i) => seeded(i + 1));

    it.each([2, 3, 4, 8])('%i Spieler: niemand bekommt seinen eigenen Begriff, keiner kommt doppelt', (count) => {
        const ids = Array.from({ length: count }, (_, i) => `p${i}`);
        const inputs = Object.fromEntries(ids.map((id) => [id, [`${id}-1`, `${id}-2`]]));
        for (const random of RUNS) {
            const dealt = dealWords(inputs, ids, random);
            expect(Object.keys(dealt)).toEqual(ids);
            expect(new Set(Object.values(dealt)).size).toBe(count);
            for (const id of ids) expect(inputs[id]).not.toContain(dealt[id]);
        }
    });

    it('auch nicht, wenn jemand anderes denselben Begriff geschrieben hat', () => {
        const inputs = { a: ['Batman', 'Elsa'], b: [' batman', 'Yoda'] };
        for (const random of RUNS) expect(dealWords(inputs, ['a', 'b'], random)).toEqual({ a: 'Yoda', b: 'Elsa' });
    });

    it('geht es nicht anders, bekommt trotzdem jeder einen der Begriffe', () => {
        const same = { a: ['Batman', 'Elsa'], b: ['Batman', 'Elsa'] };
        for (const random of RUNS) for (const word of Object.values(dealWords(same, ['a', 'b'], random))) expect(same.a).toContain(word);
        expect(dealWords({ a: ['Yoda'] }, ['a', 'b'], RUNS[0])).toEqual({ a: 'Ein Niemand', b: 'Yoda' });
    });

    it('der Zufall entscheidet, wer was bekommt', () => {
        const inputs = { a: ['A1', 'A2'], b: ['B1', 'B2'], c: ['C1', 'C2'] };
        expect(new Set(RUNS.map((random) => dealWords(inputs, ['a', 'b', 'c'], random).a))).toEqual(new Set(['B1', 'B2', 'C1', 'C2']));
    });
});
