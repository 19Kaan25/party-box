/**
 * Jeopardy — reine Spiellogik ohne React, damit sie testbar ist.
 *
 * Zwei Modi:
 * - TURNS („Der Reihe nach“): Teams wählen reihum. Das Team am Zug bekommt richtig +Wert,
 *   falsch −Wert/2; danach haben die anderen Teams 5 s zum Buzzern. Wer zuerst buzzert, antwortet
 *   (±Wert/2), bei falsch das nächste Team in der Buzz-Reihenfolge.
 * - BUZZER (klassisch): Wer zuerst buzzert, antwortet (±Wert, Minus abschaltbar), dann das
 *   nächste Team in der Buzz-Reihenfolge. Wer richtig lag, wählt das nächste Feld.
 * Daily Double (beide Modi): nur das wählende Team, ±Einsatz, kein Abstauben.
 */
import { CATEGORIES } from './jeopardyCatalog';
import { MAX_ROSTER, seedRoster, type RosterEntry } from '../utils/roster';

export const POINTS = [100, 200, 300, 400, 500];
export const BOARD_SIZE = 5;
export const READ_DELAY_MS = 3000;
export const DEFAULT_SECONDS = 30;
/** „Der Reihe nach“: so lange dürfen die anderen Teams nach einer falschen Antwort buzzern. */
export const STEAL_WINDOW_MS = 5000;
/** Reinrufen (Fernseher): länger, weil der Moderator erst antippen muss, wer gerufen hat. */
export const SHOUT_WINDOW_MS = 10_000;
/** Abstauben: so lange hat, wer gebuzzert oder gerufen hat, um die Antwort zu sagen. */
export const STEAL_ANSWER_MS = 8000;
/** … und so lange darf der Wertende danach noch tippen: Gesagt war die Antwort ja rechtzeitig. */
export const STEAL_JUDGE_MS = 5000;
/** Zeitablauf wird erst nach dieser Frist verbucht, damit ein knapper „Richtig“-Tipp zuerst ankommt. */
export const TIMEOUT_GRACE_MS = 1500;

export type Mode = 'TURNS' | 'BUZZER';
/** WAGER: Daily-Double-Einsatz · ANSWER: Team am Zug antwortet · OPEN: Buzzer offen · REVEAL: Lösung. */
export type Stage = 'WAGER' | 'ANSWER' | 'OPEN' | 'REVEAL';

/** Abstauben auf dem Fernseher: SHOUT = reinrufen, BUZZ = Buzzer am Handy, NONE = gar nicht. */
export type Steal = 'SHOUT' | 'BUZZ' | 'NONE';

export interface Clue {
    id: string;
    points: number;
    question: string;
    answer: string;
    /** Weitere Antworten, die auch zählen (nur für den Wertenden sichtbar). */
    accept?: string[];
}
/** `hint` steht bei jeder Frage der Kategorie unter dem Text (z. B. „Welches Land hat diese Flagge?“). */
export interface Category { id: string; name: string; hint?: string; questions: Clue[] }
/** ids[ci][pi]: die gezogene Frage je Kategorie und Punktwert. */
export interface Board { cats: string[]; ids: string[][]; dd: string | null }

export { CATEGORIES };

export interface Setup {
    mode: Mode;
    play: 'TEAMS' | 'SOLO';
    teamCount: number;
    teams: Record<string, string[]>;
    seconds: number;
    moderatorId: string | null;
    dailyDouble: boolean;
    negative: boolean;
    categories: string[];
    /** „Auf Fernseher spielen“: tvId zeigt das Brett, moderatorId ist das Handy, das alles bedient. */
    tv: boolean;
    tvId: string | null;
    /** Das Moderator-Handy wandert, alle spielen mit. Sonst spielt sein Besitzer nicht mit. */
    handOver: boolean;
    steal: Steal;
    /** Mitspieler auf dem Fernseher, auch Gäste ohne Handy; null = alle in der Lobby. */
    roster: RosterEntry[] | null;
    /** Wen der Host aus der Liste genommen hat; alle anderen, die später dazukommen, spielen mit. null = alte Lobby. */
    out: string[] | null;
}

/** Gespeicherte Rohwerte plus Standardwerte; ein Moderator, der weg ist, fällt raus. */
export function effectiveSetup(raw: Partial<Setup> = {}, playerIds: string[], categories: Category[] = CATEGORIES): Setup {
    const known = categories.map((c) => c.id);
    const seconds = Number.isFinite(raw.seconds) ? Math.round(raw.seconds as number) : DEFAULT_SECONDS;
    const tv = raw.tv ?? false;
    const tvId = raw.tvId && playerIds.includes(raw.tvId) ? raw.tvId : null;
    return {
        mode: tv ? 'TURNS' : raw.mode ?? 'TURNS',
        play: raw.play ?? 'SOLO',
        teamCount: raw.teamCount ?? 2,
        teams: raw.teams ?? {},
        seconds: Math.min(300, Math.max(5, seconds)),
        // Ohne Fernseher darf auch das frühere Fernseher-Handy moderieren, mit Fernseher nie beides zugleich.
        moderatorId: raw.moderatorId && playerIds.includes(raw.moderatorId) && !(tv && raw.moderatorId === tvId) ? raw.moderatorId : null,
        dailyDouble: !tv && (raw.dailyDouble ?? true),
        negative: raw.negative ?? true,
        categories: raw.categories ? raw.categories.filter((id) => known.includes(id)) : known,
        tv,
        tvId,
        handOver: raw.handOver ?? false,
        steal: raw.steal ?? 'SHOUT',
        roster: raw.roster ?? null,
        out: raw.out ?? null,
    };
}

export interface Devices { tvId: string | null; moderatorId: string | null }

/** Ein Handy hat nur eine Rolle: Wer das der anderen Rolle wählt, tauscht die beiden. */
export function assignDevice(now: Devices, role: 'tv' | 'moderator', id: string): Devices {
    return role === 'tv'
        ? { tvId: id, moderatorId: now.moderatorId === id ? now.tvId : now.moderatorId }
        : { moderatorId: id, tvId: now.tvId === id ? now.moderatorId : now.tvId };
}

/** Mitspielerliste am Fernseher: die gespeicherte ohne Gegangene, dahinter alle, die seitdem dazugekommen sind. */
export function rosterOf({ roster, out }: Pick<Setup, 'roster' | 'out'>, players: { id: string; name: string }[]): RosterEntry[] {
    const seated = seedRoster(roster, players).filter((r) => !r.userId || players.some((p) => p.id === r.userId));
    const joined = out ? players.filter((p) => !out.includes(p.id) && !seated.some((r) => r.userId === p.id)) : [];
    return [...seated, ...joined.map((p) => ({ key: p.id, name: p.name, userId: p.id }))].slice(0, MAX_ROSTER + 1); // + fester Moderator
}

/** Wer mitspielt. Auf dem Fernseher auch Gäste (id = `key`, bei Lobby-Mitgliedern deren uid). */
export function contestantsOf(setup: Pick<Setup, 'tv' | 'handOver' | 'roster' | 'out' | 'moderatorId'>, players: { id: string; name: string }[]): { id: string; name: string }[] {
    const all = setup.tv ? rosterOf(setup, players).map((r) => ({ id: r.key, name: r.name })) : players;
    return setup.tv && setup.handOver ? all : all.filter((p) => p.id !== setup.moderatorId);
}

/** Seiten ohne eigenes Buzzer-Handy. Fernseher- und Moderator-Handy können nicht buzzern. */
export function buzzerGaps({ sides, playerIds, tvId, moderatorId }: Devices & { sides: Record<string, string[]>; playerIds: string[] }): string[] {
    const phones = playerIds.filter((id) => id !== tvId && id !== moderatorId);
    return Object.keys(sides).filter((k) => !sides[k].some((id) => phones.includes(id)));
}

export const cellKey = (ci: number, pi: number) => `${ci}-${pi}`;

const pickOne = <T,>(list: T[], random: () => number) => list[Math.floor(random() * list.length)];

/**
 * Bis zu 5 der gewählten Kategorien in zufälliger Reihenfolge, je Punktwert eine zufällige Frage
 * aus dem Pool; Daily Double auf einem 300–500er Feld. `seen`: schon gespielte Fragen, älteste zuerst.
 * Sie kommen erst wieder, wenn der Pool eines Feldes leer ist, dann die älteste.
 */
export function buildBoard(categories: Category[], chosen: string[], dailyDouble: boolean, random: () => number = Math.random, seen: string[] = []): Board {
    const pool = categories.map((c) => c.id).filter((id) => chosen.includes(id));
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const cats = pool.slice(0, BOARD_SIZE);
    const ids = cats.map((id) => {
        const questions = categories.find((c) => c.id === id)!.questions;
        return POINTS.map((p) => {
            const pool = questions.filter((q) => q.points === p).map((q) => q.id);
            const fresh = pool.filter((q) => !seen.includes(q));
            return (fresh.length ? pickOne(fresh, random) : seen.find((q) => pool.includes(q))) ?? '';
        });
    });
    const dd = dailyDouble && cats.length
        ? cellKey(Math.floor(random() * cats.length), 2 + Math.floor(random() * 3))
        : null;
    return { cats, ids, dd };
}

export const maxWager = (score: number) => Math.max(score, 500);
export function clampWager(wager: number, score: number): number {
    if (!Number.isFinite(wager)) return 5;
    return Math.min(maxWager(score), Math.max(5, Math.round(wager)));
}

export interface JudgeInput {
    mode: Mode;
    stage: 'ANSWER' | 'OPEN';
    negative: boolean;
    value: number;
    team: string;
    /** Teams, die nach diesem noch antworten dürften. */
    teamsLeft: number;
    /** Gesetzt = Daily Double. */
    wager?: number;
}
export interface Outcome { delta: number; next: 'OPEN' | 'REVEAL' }

export function judge(input: JudgeInput, correct: boolean): Outcome {
    const { mode, stage, negative, value, teamsLeft, wager } = input;
    if (wager != null) return { delta: correct ? wager : -wager, next: 'REVEAL' };
    if (mode === 'TURNS') {
        if (stage === 'ANSWER') return correct ? { delta: value, next: 'REVEAL' } : { delta: -value / 2, next: 'OPEN' };
        if (correct) return { delta: value / 2, next: 'REVEAL' };
        return { delta: -value / 2, next: teamsLeft > 0 ? 'OPEN' : 'REVEAL' };
    }
    if (correct) return { delta: value, next: 'REVEAL' };
    return { delta: negative ? -value : 0, next: teamsLeft > 0 ? 'OPEN' : 'REVEAL' };
}

/**
 * Wie viele Teams nach dieser Antwort noch antworten könnten. `out`: schon dran gewesen oder gespickt.
 * Beim Abstauben (Reihe nach) zählt nach Ablauf der 5 s nur noch, wer schon gebuzzert hat. Beim Reinrufen ist `windowOpen` immer wahr.
 */
export function teamsLeftAfter({ mode, stage, windowOpen, order, out, nextQueued }: {
    mode: Mode; stage: 'ANSWER' | 'OPEN'; windowOpen: boolean; order: string[]; out: string[]; nextQueued: { id: string; team: string } | null;
}): number {
    if (mode === 'TURNS' && stage === 'OPEN' && !windowOpen) return nextQueued ? 1 : 0;
    return order.filter((t) => !out.includes(t)).length;
}

/**
 * Ende des Buzz-Fensters nach einer falschen Antwort: Abstauben 5 s ab der ersten Falschantwort, Buzzer-Modus neu.
 * `restarts` (Reinrufen, 10 s): auch beim Abstauben neu, weil am Tisch alle still sind, solange jemand antwortet.
 */
export function windowEnd({ mode, stage, now, endsAt, seconds, stealMs = STEAL_WINDOW_MS, restarts = false }: { mode: Mode; stage: 'ANSWER' | 'OPEN'; now: number; endsAt: number; seconds: number; stealMs?: number; restarts?: boolean }): number {
    if (mode === 'TURNS') return stage === 'ANSWER' || restarts ? now + stealMs : endsAt;
    return now + seconds * 1000;
}

/** Erster Buzz eines Teams, das noch antworten darf. Unbekannte IDs (Moderator, Zuschauer) zählen nicht. */
export function activeBuzzer(buzzes: string[] | undefined, teamOf: (id: string) => string | null, excluded: string[]) {
    for (const id of buzzes || []) {
        const team = teamOf(id);
        if (team && !excluded.includes(team)) return { id, team };
    }
    return null;
}

export function nextPicker({ mode, order, picker, winner }: { mode: Mode; order: string[]; picker: string; winner: string | null }): string {
    if (mode === 'BUZZER') return winner ?? picker;
    // shortcut: abwesende Teams werden nicht übersprungen; bei Bedarf wie nextSide() in tabuLogic.
    return order[(order.indexOf(picker) + 1) % order.length];
}

/**
 * Genau eine Person wertet, damit sich zwei Tipps nie widersprechen:
 * der Moderator, sonst der Host, sonst (sein Team antwortet) jemand aus dem nächsten Team.
 */
export function judgeFor({ moderatorId, hostId, members, order, answering }: {
    moderatorId: string | null; hostId: string; members: Record<string, string[]>; order: string[]; answering: string;
}): string | null {
    if (moderatorId) return moderatorId;
    if (!(members[answering] || []).includes(hostId)) return hostId;
    const start = order.indexOf(answering);
    for (let i = 1; i < order.length; i++) {
        const first = members[order[(start + i) % order.length]]?.[0];
        if (first) return first;
    }
    return null;
}

export const isBoardDone = (used: Record<string, unknown>, cats: number) => Object.keys(used).length >= cats * POINTS.length;

/**
 * Was bei abgelaufener Zeit von selbst passiert: beim Abstauben zu langsam = falsch, niemand gebuzzert = Lösung.
 * Das Team am Zug wertet immer ein Mensch, sonst ginge eine Antwort in der letzten Sekunde verloren.
 */
export function timeoutAction(stage: Stage, buzzed: boolean): 'WRONG' | 'REVEAL' | null {
    if (stage === 'OPEN') return buzzed ? 'WRONG' : 'REVEAL';
    return null;
}
