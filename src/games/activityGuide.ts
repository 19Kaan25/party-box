// Sagt jedem Spieler in einem Satz, was gerade passiert und was er tun soll. Reine Texte und
// Rollen-Logik ohne React, damit jede Rolle in jedem Schritt getestet ist.
import { movesFor, traceMoves } from './activityLogic';

export type DrawType = 'DRAW' | 'MIME' | 'EXPLAIN';
export type Stage = 'CHOOSE' | 'READY' | 'RUNNING' | 'PAUSED' | 'REVEAL';
/** guesser = rät für sein Team (oder allein), racer = alle raten um die Wette, idle = Gegner ohne Aufgabe. */
export type Role = 'actor' | 'guesser' | 'racer' | 'watcher' | 'idle' | 'spectator';
type ResultKind = 'erraten' | 'zeit' | 'regelverstoss' | 'aufgegeben' | 'abgebrochen';

interface TurnRoles { actor: string; team: string; open: boolean; watchers?: string[]; guesser?: string | null }

export function roleOf({ me, turn, teams, three }: { me: string; turn: TurnRoles; teams: Record<string, string[]>; three: boolean }): Role {
    const myTeam = Object.keys(teams).find((k) => teams[k].includes(me));
    if (!myTeam) return 'spectator';
    if (turn.actor === me) return 'actor';
    if (turn.watchers?.includes(me)) return 'watcher';
    if (three) return turn.guesser === me ? 'guesser' : 'racer';
    if (turn.open) return 'racer';
    return myTeam === turn.team ? 'guesser' : 'idle';
}

export const STEPS = ['Wählen', 'Bereit', 'Los', 'Auflösung'];
export const stepIndex = (stage: Stage): number => ({ CHOOSE: 0, READY: 1, RUNNING: 2, PAUSED: 2, REVEAL: 3 })[stage];

export interface GuideInput {
    stage: Stage; role: Role; type: DrawType; open: boolean; three: boolean;
    actor: string; team: string; countdown: boolean; isHost: boolean;
    /** Zeit abgelaufen, wer prüft, darf noch kurz „war rechtzeitig“ sagen. */
    grace: boolean;
    /** decides: darf ich mit entscheiden? alone: ohne Schiedsrichter entscheidet der Darsteller allein. */
    report: { by: string; teams: string; decides: boolean; alone: boolean } | null;
    resultKind: ResultKind | null; finished: boolean;
    /** true: beim Erraten wird gefragt, wer es war (offene Runde, Wettlauf zu dritt). */
    askWinner: boolean;
}

const DOES: Record<DrawType, string> = { DRAW: 'zeichnet', MIME: 'vorspielt', EXPLAIN: 'erklärt' };
const ACT: Record<DrawType, string> = {
    DRAW: 'Zeichne den Begriff', MIME: 'Spiel den Begriff ohne Worte vor', EXPLAIN: 'Erkläre den Begriff',
};
const WATCH: Record<DrawType, string> = {
    DRAW: 'Verboten sind Sprechen, Gesten, Buchstaben und Zahlen.',
    MIME: 'Verboten sind Sprechen, Geräusche und Gegenstände.',
    EXPLAIN: 'Verboten sind Wortteile und die Tabu-Wörter.',
};
const RESULT_TITLE: Record<ResultKind, string> = {
    erraten: 'Erraten!', zeit: 'Die Zeit ist um', regelverstoss: 'Regelverstoß, kein Punkt', aufgegeben: 'Nicht erraten', abgebrochen: 'Versuch abgebrochen',
};

export function guideFor(g: GuideInput): { title: string; hint: string } {
    const { stage, role, type, actor, team } = g;

    if (stage === 'REVEAL') {
        const button = g.finished ? 'Zum Endergebnis' : 'Nächster Zug';
        return {
            title: g.resultKind ? RESULT_TITLE[g.resultKind] : 'Auflösung',
            hint: g.isHost ? `Tippe auf „${button}“, wenn alle so weit sind.` : g.finished ? 'Gleich zeigt der Host das Endergebnis.' : 'Gleich startet der Host den nächsten Zug.',
        };
    }
    if (stage === 'PAUSED') {
        if (!g.report) return { title: 'Der Host hat pausiert', hint: 'Die Zeit steht. Gleich geht es weiter.' };
        const { by, teams, decides, alone } = g.report;
        if (decides) return { title: `${by} meldet einen Regelverstoß`, hint: alone ? 'Stimmt das? Die Zeit steht, bis du entschieden hast.' : 'Redet kurz darüber. Dann tippt jedes Team einmal.' };
        if (alone) return { title: `Kurze Pause: ${actor} klärt eine Meldung`, hint: 'Die Zeit steht solange.' };
        return { title: `Kurze Pause: ${teams} klären eine Meldung`, hint: 'Die Zeit steht. Nur diese beiden entscheiden, damit es fair bleibt.' };
    }
    if (g.grace) {
        return role === 'actor' || role === 'watcher'
            ? { title: 'Zeit um! War es noch rechtzeitig?', hint: 'Einer von euch tippt. Ohne Antwort zählt es gleich nicht.' }
            : { title: 'Die Zeit ist um', hint: 'Nicht mehr raten. Gleich steht fest, ob es noch gezählt hat.' };
    }

    if (role === 'actor') {
        const guessers = g.three ? 'Die anderen raten' : g.open ? 'Alle Teams raten' : 'Dein Team rät';
        if (stage === 'CHOOSE') return { title: 'Du bist dran. Wie schwer soll es sein?', hint: `${guessers}, was du ${type === 'MIME' ? 'vorspielst' : type === 'DRAW' ? 'zeichnest' : 'erklärst'}.` };
        if (stage === 'READY') return { title: 'Bereit? Dann tippe auf „Los“', hint: 'Danach siehst du den Begriff, und die Zeit läuft.' };
        if (g.countdown) return { title: 'Gleich siehst du deinen Begriff', hint: 'Halte das Handy so, dass niemand mitliest.' };
        return {
            title: ACT[type],
            hint: g.askWinner ? 'Ruft jemand das richtige Wort, tippe unten an, wer es war.' : `Ruft ${g.three ? 'der Rater' : 'dein Team'} das richtige Wort, tippe auf „Erraten“.`,
        };
    }

    const watching = g.three ? 'Du bist später dazugekommen und schaust diesmal zu.' : 'Du schaust zu, bis dich der Host einem Team zuteilt.';
    const later: Record<Exclude<Role, 'actor'>, string> = {
        guesser: `Gleich rätst du, was ${actor} ${DOES[type]}.`,
        racer: `Gleich raten alle um die Wette, was ${actor} ${DOES[type]}. Du auch.`,
        watcher: 'Gleich siehst du den Begriff und achtest auf die Regeln. Rate nicht mit.',
        idle: `${team} ist dran. Du kannst dich zurücklehnen und zuschauen.`,
        spectator: watching,
    };
    if (stage === 'CHOOSE') return { title: `${actor} wählt, wie schwer es wird`, hint: later[role] };
    if (stage === 'READY') return { title: `${actor} macht sich bereit`, hint: later[role] };
    if (g.countdown) return { title: 'Gleich geht es los', hint: later[role] };

    if (role === 'guesser') return { title: `Ruf laut, was ${actor} ${DOES[type]}`, hint: 'Rate drauflos, falsche Tipps kosten nichts.' };
    if (role === 'racer') return { title: `Ruf laut, was ${actor} ${DOES[type]}`, hint: 'Alle raten mit. Wer es zuerst ruft, rückt vor.' };
    if (role === 'watcher') return { title: `Achte darauf, dass ${actor} fair spielt`, hint: `Rate nicht mit. ${WATCH[type]}` };
    return { title: `Schau zu: ${team} rät`, hint: role === 'idle' ? `Diesmal rätst du nicht mit. ${WATCH[type]}` : watching };
}

/** Jeder Countdown zeigt am Ende noch eine Sekunde lang die 0, als kleine Reserve zum Reagieren. */
export const ZERO_MS = 1000;
export const countToZero = (ms: number): number => Math.max(0, Math.ceil((ms - ZERO_MS) / 1000));

export const fieldLabel = (position: number, goal: number): string =>
    position < goal ? `Feld ${position}` : position === goal ? 'Ziel' : `Ziel +${position - goal}`;

/** Kein Punkt: warum nicht, und wo das Team stehen bleibt. Dazwischen steht der Teamname. */
export function stayNote(kind: string, position: number): { why: string; where: string } {
    return {
        why: ({
            zeit: 'Begriff wurde nicht erraten.', aufgegeben: 'Begriff wurde nicht erraten.',
            regelverstoss: 'Regelverstoß, der Begriff zählt nicht.', abgebrochen: 'Der Durchgang wurde abgebrochen.',
        } as Record<string, string>)[kind] || '',
        where: position > 0 ? `bleibt auf Feld ${position}.` : 'bleibt auf dem Startfeld.',
    };
}

/** Gesammelte Korrektur in Worten, z. B. für die Abstimmung. Werte sind Änderungen, keine Zielfelder. */
export function adjustLabel(pos: Record<string, number>, skips: Record<string, number>, nameOf: (team: string) => string): string {
    const changed = (list: Record<string, number>) => Object.entries(list).filter(([, n]) => n);
    return [
        ...changed(pos).map(([team, n]) => `${nameOf(team)} ${Math.abs(n)} ${Math.abs(n) === 1 ? 'Feld' : 'Felder'} ${n > 0 ? 'vor' : 'zurück'}`),
        ...changed(skips).map(([team, n]) => `${nameOf(team)} ${Math.abs(n)}× ${n > 0 ? 'mehr' : 'weniger'} überspringen`),
    ].join(', ');
}

/** Die drei Stufen zur Auswahl. In offenen Runden zählt die Stufe nicht (feste Felder), dann ist `fields` null. */
export const levelsFor = (open: boolean) => [3, 4, 5].map((level, i) => ({
    level, name: ['Leicht', 'Mittel', 'Schwer'][i], fields: open ? null : `${level} Felder`,
}));

interface MoveInfo { three: boolean; open: boolean; team: string; difficulty: number; watcherTeams: string[] }
/** pushed: nur zurückgeschoben, nicht selbst gezogen. */
export interface MoveNote { team: string; delta: number; reason: string; pushed: boolean }

/** Wer hat sich bewegt und warum, in der Reihenfolge des Geschehens. before/after: Positionen vor und nach dem Versuch. */
export function moveNotes(
    info: MoveInfo, result: { kind: string; winner?: string | null },
    before: Record<string, number>, after: Record<string, number>, goal: number, nameOf: (team: string) => string,
): MoveNote[] {
    const moves = movesFor(info, result) as [string, number][];
    const { pos, pushes } = traceMoves(before, moves, goal, info.three) as { pos: Record<string, number>; pushes: { team: string; by: string; from: number }[] };
    const movers = moves.map(([team]) => team);
    const own = (team: string) => {
        if (result.kind !== 'erraten') return 'aufgepasst';
        if (info.three || info.open) return result.winner === team ? 'zuerst erraten' : 'gut dargestellt';
        return `Begriff erraten, Stufe ${info.difficulty}`;
    };
    return [...new Set([...movers, ...pushes.map((p) => p.team), ...Object.keys(after)])].flatMap((team) => {
        const delta = (after[team] || 0) - (before[team] || 0);
        if (!delta) return [];
        const moved = movers.includes(team);
        if (after[team] !== pos[team]) return [{ team, delta, reason: 'vom Schiedsrichter geändert', pushed: false }];
        const reasons = pushes.filter((p) => p.team === team).map(({ by, from }) =>
            `${nameOf(by)} ${movers.includes(by) ? 'landet' : 'rutscht'} auf Feld ${from} und schiebt ${nameOf(team)} zurück auf ${from > 1 ? `Feld ${from - 1}` : 'Start'}.`);
        return [{ team, delta, reason: [...(moved ? [own(team)] : []), ...reasons].join('. '), pushed: !moved }];
    });
}
