/**
 * Werwolf — Ablauf von Nacht und Tag, ohne React. Beide Modi (ein Handy, jeder sein Handy) nutzen
 * dieselben Funktionen: Zustand rein, neuer Zustand raus. `winner` ist gesetzt, sobald jemand gewonnen hat.
 */
export type Role = 'WERWOLF' | 'DORFBEWOHNER' | 'SEHERIN' | 'HEXE' | 'AMOR' | 'JAEGER' | 'KLEINES_MAEDCHEN';
export type Winner = 'DORF' | 'WERWOLFE' | 'LIEBESPAAR' | 'UNENTSCHIEDEN';
export type Step = 'AMOR' | 'LOVERS_MEET' | 'SEHERIN' | 'WERWOLF' | 'HEXE' | 'DAWN' | 'DAY_DEATHS' | 'DAY_VOTE';

export interface PlayerState { role: Role; alive: boolean; inLove: boolean; deathReason: string | null }
export interface Death { key: string; reason: string }
export interface Rules { witchSelfHeal: boolean; amorFirstNightOnly: boolean }
export interface Game {
    playerState: Record<string, PlayerState>;
    dayNumber: number;
    isDay: boolean;
    stepIndex: number;
    witchState: { healUsed: boolean; poisonUsed: boolean };
    wolfVictim: string | null;
    poisonVictim: string | null;
    healed: boolean;
    seerTarget: string | null;
    recentDeaths: Death[];
    /** Toter Jäger, dessen Schuss noch aussteht: blockiert alles Weitere, auch die Siegprüfung. */
    pendingHunter: string | null;
    firstVictimKey: string | null;
    winner: Winner | null;
}

export const DEFAULT_RULES: Rules = { witchSelfHeal: true, amorFirstNightOnly: true };

export type RoleCounts = Partial<Record<Role, number>>;

/** Erzähler und drei Mitspieler. */
export const MIN_PEOPLE = 4;

export const totalRoles = (counts: RoleCounts) => Object.values(counts).reduce((sum, n) => sum + n, 0);

/** Sonderrollen gibt es nur einmal: Tränke, Seherinnen-Blick und Jäger-Schuss kennt der Spielstand je nur einfach. */
export const roleMax = (role: Role) => (role === 'WERWOLF' || role === 'DORFBEWOHNER' ? Infinity : 1);

/** Früher gespeicherte doppelte Sonderrollen werden zu Dorfbewohnern, die Gesamtzahl bleibt. */
export function capRoles(counts: RoleCounts): RoleCounts {
    const capped = Object.fromEntries(Object.entries(counts).map(([role, n]) => [role, Math.min(n, roleMax(role as Role))])) as RoleCounts;
    return { ...capped, DORFBEWOHNER: (counts.DORFBEWOHNER ?? 0) + totalRoles(counts) - totalRoles(capped) };
}

/** Rollenvorschlag für n Mitspieler ohne Erzähler, ab 3. */
export function suggestRoles(n: number): RoleCounts {
    const special = {
        WERWOLF: Math.max(1, Math.floor(n / 4)),
        SEHERIN: 1, HEXE: n >= 5 ? 1 : 0, AMOR: n >= 6 ? 1 : 0, JAEGER: n >= 7 ? 1 : 0, KLEINES_MAEDCHEN: n >= 8 ? 1 : 0,
    };
    return { ...special, DORFBEWOHNER: n - totalRoles(special) };
}

/** Was zum Start noch fehlt, null = es kann losgehen. `people` zählt den Erzähler mit. */
export function setupBlock({ people, hasNarrator, roleCounts }: { people: number; hasNarrator: boolean; roleCounts: RoleCounts }): string | null {
    const total = totalRoles(roleCounts);
    if (people < MIN_PEOPLE) return 'Mit Erzähler braucht ihr mindestens 4 Personen (1 Erzähler + 3 Mitspieler).';
    if (!hasNarrator) return 'Bestimme einen Erzähler.';
    if (total !== people - 1) return `Verteile genau ${people - 1} Rollen (aktuell ${total}).`;
    if (!roleCounts.WERWOLF) return 'Ohne Werwolf gibt es nichts zu jagen.';
    // Gleichstand reicht den Wölfen schon zum Sieg (checkWinner).
    return roleCounts.WERWOLF >= total - roleCounts.WERWOLF ? 'Zu viele Werwölfe: Es müssen weniger sein als alle anderen zusammen.' : null;
}

export const newGame = (playerState: Record<string, PlayerState>): Game => ({
    playerState, dayNumber: 1, isDay: false, stepIndex: 0,
    witchState: { healUsed: false, poisonUsed: false },
    wolfVictim: null, poisonVictim: null, healed: false, seerTarget: null,
    recentDeaths: [], pendingHunter: null, firstVictimKey: null, winner: null,
});

/** Tötet Spieler und zieht das Liebespaar automatisch mit. */
function killPlayers(playerState: Game['playerState'], kills: Death[]) {
    const next = { ...playerState };
    const dead: Death[] = [];
    const queue = [...kills];
    while (queue.length > 0) {
        const { key, reason } = queue.shift()!;
        if (!next[key]?.alive) continue;
        next[key] = { ...next[key], alive: false, deathReason: reason };
        dead.push({ key, reason });
        if (next[key].inLove) {
            Object.keys(next).forEach((other) => {
                if (next[other].inLove && next[other].alive) queue.push({ key: other, reason: 'Liebeskummer' });
            });
        }
    }
    return { playerState: next, dead };
}

export function checkWinner(playerState: Game['playerState']): Winner | null {
    const alive = Object.values(playerState).filter((s) => s.alive);
    if (alive.length === 0) return 'UNENTSCHIEDEN';
    if (alive.every((s) => s.inLove)) return 'LIEBESPAAR';
    const wolves = alive.filter((s) => s.role === 'WERWOLF').length;
    if (wolves === 0) return 'DORF';
    if (wolves >= alive.length - wolves) return 'WERWOLFE';
    return null;
}

const settle = (game: Game): Game => (game.pendingHunter ? game : { ...game, winner: checkWinner(game.playerState) });

function kill(game: Game, kills: Death[], earlier: Death[] = []): Game {
    const { playerState, dead } = killPlayers(game.playerState, kills);
    return settle({
        ...game,
        playerState,
        recentDeaths: [...earlier, ...dead],
        firstVictimKey: game.firstVictimKey || (dead[0]?.key ?? null),
        pendingHunter: dead.find((d) => playerState[d.key].role === 'JAEGER')?.key ?? null,
    });
}

/** Schrittfolge der aktuellen Nacht. Tote Rollen fallen automatisch raus. */
export function buildNightSteps(game: Game, rules: Rules): Step[] {
    const alive = new Set(Object.values(game.playerState).filter((s) => s.alive).map((s) => s.role));
    const steps: Step[] = [];
    if (alive.has('AMOR') && (game.dayNumber === 1 || !rules.amorFirstNightOnly)) steps.push('AMOR', 'LOVERS_MEET');
    if (alive.has('SEHERIN')) steps.push('SEHERIN');
    if (alive.has('WERWOLF')) steps.push('WERWOLF');
    if (alive.has('HEXE')) steps.push('HEXE');
    return steps;
}

/** DAWN fängt eine Nacht ohne wache Rollen ab, damit der Bildschirm nie leer ist. */
export const currentStep = (game: Game, rules: Rules): Step => (game.isDay
    ? (game.stepIndex === 0 ? 'DAY_DEATHS' : 'DAY_VOTE')
    : buildNightSteps(game, rules)[game.stepIndex] ?? 'DAWN');

/** Weiter; nach dem letzten Schritt der Nacht wird es Morgen, und erst dann sterben die Opfer. */
export function nextStep(game: Game, rules: Rules): Game {
    if (game.isDay || game.stepIndex + 1 < buildNightSteps(game, rules).length) return { ...game, stepIndex: game.stepIndex + 1 };
    const kills: Death[] = [];
    if (game.wolfVictim && !game.healed) kills.push({ key: game.wolfVictim, reason: 'Wolf' });
    if (game.poisonVictim) kills.push({ key: game.poisonVictim, reason: 'Hexe' });
    return kill({ ...game, isDay: true, stepIndex: 0, wolfVictim: null, poisonVictim: null, healed: false, seerTarget: null }, kills);
}

export const chooseLovers = (game: Game, lovers: string[], rules: Rules): Game => nextStep({
    ...game,
    playerState: Object.fromEntries(Object.entries(game.playerState).map(([k, s]) => [k, { ...s, inLove: lovers.includes(k) }])),
}, rules);

export const chooseVictim = (game: Game, key: string | null, rules: Rules): Game => nextStep({ ...game, wolfVictim: key }, rules);

export const heal = (game: Game): Game => ({ ...game, healed: true, witchState: { ...game.witchState, healUsed: true } });

export const poison = (game: Game, key: string): Game => ({ ...game, poisonVictim: key, witchState: { ...game.witchState, poisonUsed: true } });

/** null = das Dorf konnte sich nicht einigen. Danach beginnt die nächste Nacht. */
export const vote = (game: Game, key: string | null): Game => kill(
    { ...game, isDay: false, dayNumber: game.dayNumber + 1, stepIndex: 0 },
    key ? [{ key, reason: 'Voting' }] : [],
);

export const hunterShot = (game: Game, key: string | null): Game => kill(
    { ...game, pendingHunter: null }, key ? [{ key, reason: 'Jäger' }] : [], game.recentDeaths,
);

/** Für Verklicker: Zustand direkt setzen. Löst bewusst weder Jäger noch Liebeskummer aus. */
export const correct = (game: Game, key: string, change: Partial<Pick<PlayerState, 'alive' | 'inLove'>>): Game => {
    const next = { ...game.playerState[key], ...change };
    return settle({ ...game, playerState: { ...game.playerState, [key]: { ...next, deathReason: next.alive ? null : next.deathReason ?? 'Korrektur' } } });
};
