import { describe, expect, it } from 'vitest';
import { swapTarget } from './werBinIchLogic';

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
