import { shuffled } from './activityLogic';

/** Wer schreibt für wen: { Schreiber: Ziel }. */
export type Assignments = Record<string, string>;

/** Gibt `writer` ein neues Ziel. Wer es vorher hatte, bekommt das alte, niemand schreibt danach für sich selbst. */
export function swapTarget(assignments: Assignments, writer: string, target: string): Assignments {
    const old = assignments[writer];
    const other = Object.keys(assignments).find((id) => assignments[id] === target);
    if (!other || other === writer) return assignments;
    // Der einfache Tausch gäbe `other` sich selbst: Dann rücken drei Personen im Kreis weiter.
    if (old === other) return { ...assignments, [writer]: target, [other]: assignments[target], [target]: other };
    return { ...assignments, [writer]: target, [other]: old };
}

export const MIN_PLAYERS = 2;

/**
 * Verteilt die Begriffe aus dem Pool: je Person einer, den sie nicht selbst geschrieben hat.
 * Geht das nicht für alle (zwei schreiben genau dasselbe), bekommen die übrigen irgendeinen freien.
 */
export function dealWords(inputs: Record<string, string[]>, playerIds: string[], random = Math.random): Record<string, string> {
    const pool: string[] = shuffled(Object.values(inputs).flat(), random);
    const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    const holder = new Map<number, string>(); // Platz im Pool -> Person
    // Ist ein passender Begriff schon vergeben, weicht die andere Person aus, wenn sie kann.
    const place = (id: string, tried: Set<number>): boolean => pool.some((word, i) => {
        if (tried.has(i) || inputs[id]?.some((own) => same(own, word))) return false;
        tried.add(i);
        const other = holder.get(i);
        if (other !== undefined && !place(other, tried)) return false;
        holder.set(i, id);
        return true;
    });
    playerIds.forEach((id) => place(id, new Set()));

    const dealt = new Map([...holder].map(([i, id]) => [id, pool[i]]));
    const free = pool.filter((_, i) => !holder.has(i));
    return Object.fromEntries(playerIds.map((id) => [id, dealt.get(id) ?? free.pop() ?? 'Ein Niemand']));
}
