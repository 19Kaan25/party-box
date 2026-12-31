/**
 * Werwolf — Ablauf von Nacht und Tag, ohne React. Beide Modi (ein Handy, jeder sein Handy) nutzen
 * dieselben Funktionen: Zustand rein, neuer Zustand raus. `winner` ist gesetzt, sobald jemand gewonnen hat,
 * das Ergebnis erscheint aber erst mit `over`: Vorher sagt der Erzähler die letzten Toten an und kann noch zurück.
 *
 * Tag: 0 = Morgen, 1 = Abstimmung, 2 = nach der Abstimmung.
 */
export type Role = 'WERWOLF' | 'DORFBEWOHNER' | 'SEHERIN' | 'HEXE' | 'AMOR' | 'JAEGER' | 'KLEINES_MAEDCHEN'
    | 'LEIBWAECHTER' | 'DORFAELTESTER' | 'DORFDEPP' | 'RABE' | 'GUENSTLING' | 'GERBER';
export type Winner = 'DORF' | 'WERWOLFE' | 'LIEBESPAAR' | 'GERBER' | 'UNENTSCHIEDEN';
export type Step = 'AMOR' | 'LOVERS_MEET' | 'GUENSTLING' | 'LEIBWAECHTER' | 'SEHERIN' | 'WERWOLF' | 'HEXE' | 'RABE' | 'DAWN' | 'DAY_DEATHS' | 'DAY_VOTE';

export interface PlayerState { role: Role; alive: boolean; inLove: boolean; deathReason: string | null;
    /** Aufgedeckter Dorfdepp: lebt, stimmt aber nicht mehr ab. */
    noVote?: boolean;
}
export interface Death { key: string; reason: string }
export interface Rules {
    witchSelfHeal: boolean;
    /** Retten und Vergiften nicht in derselben Nacht. */
    witchOnePotion?: boolean;
    /** Die Seherin sieht die Rolle selbst statt nur „Werwolf oder nicht“. */
    seerExactRole?: boolean;
    /** Abstimmung am Handy statt in echt, nur bei „Jeder sein Handy“. */
    phoneVote?: boolean;
}
/** Abstimmung am Handy. Solange `votes` null ist, läuft sie, danach steht hier das Ergebnis. */
export interface Ballot { id: string; options: string[]; runoff: boolean; votes: Record<string, string | null> | null }
/** Was die Handys schreiben, außerhalb von `Game`, damit sich Stimmen und Erzähler nicht überschreiben. null = Enthaltung. */
export type Votes = Record<string, { ballot: string; key: string | null }>;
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
    /** Schutz des Leibwächters in dieser und in der letzten Nacht. */
    guarded: string | null;
    lastGuarded: string | null;
    /** Vom Raben markiert, gilt für die nächste Abstimmung. */
    raven: string | null;
    /** Der Dorfälteste hat den ersten Angriff schon überlebt. */
    elderHit: boolean;
    /** Wer heute Nacht nur knapp überlebt hat und warum. Weiß nur der Erzähler. */
    saved: { key: string; by: 'LEIBWAECHTER' | 'DORFAELTESTER' | 'HEXE' } | null;
    /** Dorfdepp, der gerade gehängt werden sollte. */
    spared: string | null;
    ballot: Ballot | null;
    /** Die Toten der letzten Ansage. */
    recentDeaths: Death[];
    /** Es ist etwas passiert, das der Erzähler noch nicht angesagt hat. Solange wissen die Handys nichts davon. */
    news: boolean;
    /** Letzter Schritt der Nacht: Wer dort wach war, schläft erst am Morgen ein. */
    lastStep: Step | null;
    /** Toter Jäger, dessen Schuss noch aussteht: blockiert alles Weitere, auch die Siegprüfung. */
    pendingHunter: string | null;
    firstVictimKey: string | null;
    winner: Winner | null;
    over: boolean;
}

export const DEFAULT_RULES: Rules = { witchSelfHeal: true };

const WINNERS: Record<Winner, { title: string; sub: string; color: string }> = {
    DORF: { title: 'Das Dorf gewinnt!', sub: 'Kein Werwolf lebt mehr.', color: 'text-blue-400' },
    WERWOLFE: { title: 'Die Werwölfe gewinnen!', sub: 'Das Dorf kann nicht mehr gewinnen.', color: 'text-red-400' },
    LIEBESPAAR: { title: 'Das Liebespaar gewinnt!', sub: 'Nur die beiden sind übrig.', color: 'text-rose-400' },
    GERBER: { title: 'Der Gerber gewinnt!', sub: 'Vom Dorf gehängt zu werden, war genau der Plan.', color: 'text-orange-300' },
    UNENTSCHIEDEN: { title: 'Niemand gewinnt', sub: 'Es sind alle tot.', color: 'text-slate-300' },
};

/** Überschrift und Satz zum Ergebnis. War von Anfang an nur ein Werwolf dabei, steht er in der Einzahl. */
export const winnerInfo = (winner: Winner, playerState: Record<string, PlayerState>) => ({
    ...WINNERS[winner],
    ...(winner === 'WERWOLFE' && Object.values(playerState).filter((s) => s.role === 'WERWOLF').length === 1 && { title: 'Der Werwolf gewinnt!' }),
});

/** Todesursachen in Worten, passend hinter einen Namen. */
export const REASONS: Record<string, string> = {
    Wolf: 'nachts gefressen', Hexe: 'von der Hexe vergiftet', Voting: 'vom Dorf gehängt',
    Liebeskummer: 'vom Liebeskummer dahingerafft', Jäger: 'vom Jäger erschossen',
};

export type RoleCounts = Partial<Record<Role, number>>;

/** Erzähler und vier Mitspieler: zu dritt gewinnt ein Wolf schon mit dem ersten Opfer. */
export const MIN_PEOPLE = 5;

export const totalRoles = (counts: RoleCounts) => Object.values(counts).reduce((sum, n) => sum + n, 0);

/** Sonderrollen gibt es nur einmal: Tränke, Seherinnen-Blick und Jäger-Schuss kennt der Spielstand je nur einfach. */
export const roleMax = (role: Role) => (role === 'WERWOLF' || role === 'DORFBEWOHNER' ? Infinity : 1);

/** Früher gespeicherte doppelte Sonderrollen werden zu Dorfbewohnern, die Gesamtzahl bleibt. */
export function capRoles(counts: RoleCounts): RoleCounts {
    const capped = Object.fromEntries(Object.entries(counts).map(([role, n]) => [role, Math.min(n, roleMax(role as Role))])) as RoleCounts;
    return { ...capped, DORFBEWOHNER: (counts.DORFBEWOHNER ?? 0) + totalRoles(counts) - totalRoles(capped) };
}

/** Rollenvorschlag für n Mitspieler ohne Erzähler. */
export function suggestRoles(n: number): RoleCounts {
    const special = {
        WERWOLF: Math.max(1, Math.floor(n / 4)),
        SEHERIN: 1, HEXE: n >= 5 ? 1 : 0, AMOR: n >= 6 ? 1 : 0, JAEGER: n >= 7 ? 1 : 0, KLEINES_MAEDCHEN: n >= 8 ? 1 : 0,
    };
    return { ...special, DORFBEWOHNER: Math.max(0, n - totalRoles(special)) };
}

/** Was zum Start noch fehlt, null = es kann losgehen. `people` zählt den Erzähler mit. */
export function setupBlock({ people, hasNarrator, roleCounts }: { people: number; hasNarrator: boolean; roleCounts: RoleCounts }): string | null {
    const total = totalRoles(roleCounts);
    if (people < MIN_PEOPLE) return 'Mit Erzähler braucht ihr mindestens 5 Personen (1 Erzähler + 4 Mitspieler).';
    if (!hasNarrator) return 'Bestimme einen Erzähler.';
    if (total !== people - 1) return `Verteile genau ${people - 1} Rollen (aktuell ${total}).`;
    if (!roleCounts.WERWOLF) return 'Ohne Werwolf gibt es nichts zu jagen.';
    // Nach dem ersten Opfer reicht den Wölfen Gleichstand zum Sieg (checkWinner).
    return roleCounts.WERWOLF * 2 >= total - 1 ? 'Zu viele Werwölfe: Nach dem ersten Opfer hätten sie schon gewonnen.' : null;
}

export const newGame = (playerState: Record<string, PlayerState>): Game => ({
    playerState, dayNumber: 1, isDay: false, stepIndex: 0,
    witchState: { healUsed: false, poisonUsed: false },
    wolfVictim: null, poisonVictim: null, healed: false, seerTarget: null,
    guarded: null, lastGuarded: null, raven: null, elderHit: false, saved: null, spared: null, ballot: null,
    recentDeaths: [], news: false, lastStep: null, pendingHunter: null, firstVictimKey: null, winner: null, over: false,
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

/** Punkte in beiden Modi: Sieger 5, Liebespaar und Gerber 8. Der Erzähler bekommt immer NARRATOR_POINTS. */
export function pointsFor(state: PlayerState | undefined, winner: Winner | null): number {
    if (!state) return 0;
    if (winner === 'LIEBESPAAR') return state.inLove ? 8 : 0;
    if (winner === 'GERBER') return state.role === 'GERBER' ? 8 : 0;
    const withWolves = state.role === 'WERWOLF' || state.role === 'GUENSTLING';
    if (winner === 'WERWOLFE') return withWolves ? 5 : 0;
    return winner === 'DORF' && !withWolves && state.role !== 'GERBER' ? 5 : 0;
}
export const NARRATOR_POINTS = 2;

const settle = (game: Game): Game => (game.pendingHunter ? game : { ...game, winner: checkWinner(game.playerState) });

function kill(game: Game, kills: Death[]): Game {
    const { playerState, dead } = killPlayers(game.playerState, kills);
    return settle({
        ...game,
        playerState,
        recentDeaths: dead,
        news: true,
        firstVictimKey: game.firstVictimKey || (dead[0]?.key ?? null),
        pendingHunter: dead.find((d) => playerState[d.key].role === 'JAEGER')?.key ?? null,
    });
}

/** Nach Ansage und Jäger-Schuss: vom Morgen zur Abstimmung, von dort in die nächste Nacht. */
function proceed(game: Game): Game {
    if (game.pendingHunter || game.winner || !game.isDay) return game;
    if (game.stepIndex === 0) return { ...game, stepIndex: 1 };
    return game.stepIndex === 1 ? game : { ...game, isDay: false, dayNumber: game.dayNumber + 1, stepIndex: 0, lastStep: null, raven: null, saved: null, spared: null, ballot: null };
}

/** Der Erzähler hat die Neuigkeiten vorgelesen. */
export const announced = (game: Game): Game => proceed({ ...game, news: false });

/** Tot und schon angesagt: Nur das dürfen die Handys zeigen. */
export const visibleDead = (game: Game, key: string): boolean =>
    !game.playerState[key]?.alive && !(game.news && game.recentDeaths.some((d) => d.key === key));

/** Schrittfolge der aktuellen Nacht. Tote Rollen fallen automatisch raus. */
export function buildNightSteps(game: Game): Step[] {
    const alive = new Set(Object.values(game.playerState).filter((s) => s.alive).map((s) => s.role));
    const steps: Step[] = [];
    if (alive.has('AMOR') && game.dayNumber === 1) steps.push('AMOR', 'LOVERS_MEET');
    if (alive.has('GUENSTLING') && game.dayNumber === 1) steps.push('GUENSTLING');
    if (alive.has('LEIBWAECHTER')) steps.push('LEIBWAECHTER');
    if (alive.has('SEHERIN')) steps.push('SEHERIN');
    if (alive.has('WERWOLF')) steps.push('WERWOLF');
    if (alive.has('HEXE')) steps.push('HEXE');
    if (alive.has('RABE')) steps.push('RABE');
    return steps;
}

/** DAWN fängt eine Nacht ohne wache Rollen ab, damit der Bildschirm nie leer ist. */
export const currentStep = (game: Game): Step => (game.isDay
    ? (game.stepIndex === 0 ? 'DAY_DEATHS' : 'DAY_VOTE')
    : buildNightSteps(game)[game.stepIndex] ?? 'DAWN');

/** Opfer der Wölfe, wenn der Leibwächter es nicht schützt. */
export const attacked = (game: Game): string | null => (game.wolfVictim === game.guarded ? null : game.wolfVictim);

function savedVictim(game: Game): Game['saved'] {
    const key = game.wolfVictim;
    if (!key) return null;
    if (!attacked(game)) return { key, by: 'LEIBWAECHTER' };
    if (game.healed) return { key, by: 'HEXE' };
    return game.playerState[key]?.role === 'DORFAELTESTER' && !game.elderHit ? { key, by: 'DORFAELTESTER' } : null;
}

/** Weiter; nach dem letzten Schritt der Nacht wird es Morgen, und erst dann sterben die Opfer. */
export function nextStep(game: Game): Game {
    if (game.stepIndex + 1 < buildNightSteps(game).length) return { ...game, stepIndex: game.stepIndex + 1 };
    const kills: Death[] = [];
    const saved = savedVictim(game);
    if (game.wolfVictim && !saved) kills.push({ key: game.wolfVictim, reason: 'Wolf' });
    if (game.poisonVictim) kills.push({ key: game.poisonVictim, reason: 'Hexe' });
    return kill({
        ...game, isDay: true, stepIndex: 0, lastStep: currentStep(game),
        wolfVictim: null, poisonVictim: null, healed: false, seerTarget: null,
        guarded: null, lastGuarded: game.guarded, saved, elderHit: game.elderHit || saved?.by === 'DORFAELTESTER',
    }, kills);
}

export const chooseLovers = (game: Game, lovers: string[]): Game => nextStep({
    ...game,
    playerState: Object.fromEntries(Object.entries(game.playerState).map(([k, s]) => [k, { ...s, inLove: lovers.includes(k) }])),
});

export const chooseVictim = (game: Game, key: string | null): Game => nextStep({ ...game, wolfVictim: key });

export const guard = (game: Game, key: string | null): Game => nextStep({ ...game, guarded: key });

export const markByRaven = (game: Game, key: string | null): Game => nextStep({ ...game, raven: key });

export const heal = (game: Game): Game => ({ ...game, healed: true, witchState: { ...game.witchState, healUsed: true } });

export const poison = (game: Game, key: string): Game => ({ ...game, poisonVictim: key, witchState: { ...game.witchState, poisonUsed: true } });

/** null = das Dorf konnte sich nicht einigen, dann gibt es nichts anzusagen und es wird gleich Nacht. */
export const vote = (game: Game, key: string | null): Game => {
    const voted = { ...game, stepIndex: 2 };
    if (!key) return proceed(voted);
    const player = game.playerState[key];
    if (player.role === 'DORFDEPP' && !player.noVote) {
        return { ...voted, news: true, recentDeaths: [], spared: key, playerState: { ...game.playerState, [key]: { ...player, noVote: true } } };
    }
    const hanged = kill(voted, [{ key, reason: 'Voting' }]);
    return player.role === 'GERBER' ? { ...hanged, winner: 'GERBER', pendingHunter: null } : hanged;
};

/** Wer abstimmen darf. */
export const voters = (game: Game): string[] =>
    Object.keys(game.playerState).filter((k) => game.playerState[k].alive && !game.playerState[k].noVote);

/** Mit `options` ist es die Stichwahl zwischen ihnen. */
export const openBallot = (game: Game, options?: string[]): Game => ({
    ...game,
    ballot: {
        id: `${game.dayNumber}${options ? '-stich' : ''}`,
        options: options ?? Object.keys(game.playerState).filter((k) => game.playerState[k].alive),
        runoff: !!options,
        votes: null,
    },
});

/** Gültige Stimmen dieser Abstimmung, eine verspätete aus der vorigen zählt nicht. */
export const validVotes = (game: Game, votes: Votes): Record<string, string | null> => {
    const { id, options } = game.ballot!;
    return Object.fromEntries(voters(game)
        .filter((k) => votes[k]?.ballot === id && (votes[k].key === null || options.includes(votes[k].key)))
        .map((k) => [k, votes[k].key]));
};

export const closeBallot = (game: Game, votes: Votes): Game => ({ ...game, ballot: { ...game.ballot!, votes: validVotes(game, votes) } });

/** Stimmen je Person, die meisten zuerst. `top` = wer vorn liegt, leer, wenn niemand jemanden gewählt hat. */
export function tally(game: Game): { counts: { key: string; votes: number }[]; top: string[] } {
    const { options, runoff, votes } = game.ballot!;
    const cast = Object.values(votes ?? {});
    const counts = options
        .map((key) => ({ key, votes: cast.filter((k) => k === key).length + (!runoff && game.raven === key ? 2 : 0) }))
        .filter((c) => c.votes > 0)
        .sort((a, b) => b.votes - a.votes);
    return { counts, top: cast.some(Boolean) ? counts.filter((c) => c.votes === counts[0].votes).map((c) => c.key) : [] };
}

export const hunterShot = (game: Game, key: string | null): Game => {
    const shot = { ...game, pendingHunter: null };
    return key ? kill(shot, [{ key, reason: 'Jäger' }]) : proceed(settle(shot));
};

/** Für Verklicker: Zustand direkt setzen. Löst bewusst weder Jäger noch Liebeskummer aus. */
export const correct = (game: Game, key: string, change: Partial<Pick<PlayerState, 'alive' | 'inLove'>>): Game => {
    const next = { ...game.playerState[key], ...change };
    return settle({ ...game, playerState: { ...game.playerState, [key]: { ...next, deathReason: next.alive ? null : next.deathReason ?? 'Korrektur' } } });
};
