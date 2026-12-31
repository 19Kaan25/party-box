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
