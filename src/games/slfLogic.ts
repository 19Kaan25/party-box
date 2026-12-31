/**
 * Stadt Land Fluss — reine Wertungslogik ohne React, damit sie testbar ist
 * und in Supabase-Phase 5 in eine RPC wandern kann.
 *
 * Wer entscheidet (Einstellung vor dem Spiel):
 * - VOTE (Standard): alle Anwesenden außer dem Verfasser stimmen ab, auch sein Team.
 *   Nötig ist mehr als die Hälfte ALLER Anwesenden — der Verfasser zählt wie „bleibt“.
 *   Sonst hätten bei zwei gleich großen Teams die Gegner allein immer die Mehrheit.
 * - HOST: ein Tipp des Hosts entscheidet, auch über seine eigene Antwort.
 */

import { ALPHABET } from '../utils/helpers';

/**
 * Buchstabe für die nächste Runde: weder ausgeschlossen noch in dieser Partie schon dran.
 * Erst wenn alle durch sind, beginnt der Vorrat von vorn.
 */
export function pickLetter(excluded: string[], used: string[], random: () => number = Math.random): string {
    const allowed = ALPHABET.filter((l) => !excluded.includes(l));
    if (!allowed.length) return 'A';
    const fresh = allowed.filter((l) => !used.includes(l));
    const pool = fresh.length ? fresh : allowed;
    return pool[Math.floor(random() * pool.length)];
}

/** Eine Stimme: ungültig, doppelt oder „zählt doch“ (bei falschem Buchstaben). */
export type Vote = 'reject' | 'dup' | 'accept';
/** votes[autor][kategorieIndex][wähler]; Kategorie als Index, weil Namen Punkte enthalten dürfen. */
export type Votes = Record<string, Record<string, Record<string, Vote | null>>>;
export type Answers = Record<string, Record<string, string>>;
export type Teams = Record<string, string[]>;
export type Referee = 'VOTE' | 'HOST';

export interface Cell {
    word: string;
    letterOk: boolean;
    valid: boolean;
    duplicate: boolean;
    points: number;
    /** Stimmen gegen den Normalfall (reject bei passendem, accept bei falschem Buchstaben). */
    flip: number;
    /** Stimmen für „Doppelt“. */
    dup: number;
    needed: number;
}

export const POINTS = { UNIQUE: 20, NORMAL: 10, DUPLICATE: 5 } as const;

const ARTICLE = /^(der|die|das|den|dem|des|ein|eine|einen|the)\s+/;
const stripMarks = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const alnum = (s: string) => s.replace(/[^a-z0-9]/g, '');

/** Vergleichsschlüssel: „Der Rhein“ = „rhein“, „München“ = „Muenchen“. */
export function normalize(word: string): string {
    const folded = stripMarks(word.trim().toLowerCase()
        .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss'));
    return alnum(folded.replace(ARTICLE, '')) || alnum(folded);
}

/** Beginnt das Wort (mit oder ohne Artikel) mit dem Buchstaben? Ä zählt als A. */
export function matchesLetter(word: string, letter: string): boolean {
    const base = stripMarks(word.trim().toLowerCase());
    const l = letter.toLowerCase();
    return [base, base.replace(ARTICLE, '')].some((c) => alnum(c)[0] === l);
}

/** „Fertig“ ist erst möglich, wenn jedes Feld ausgefüllt ist und mit dem Rundenbuchstaben beginnt. */
export function canFinish(answers: Record<string, string>, categories: string[], letter: string): boolean {
    return categories.every((cat) => {
        const word = (answers[cat] || '').trim();
        return !!word && matchesLetter(word, letter);
    });
}

/** Seite eines Spielers: im Teammodus sein Team, sonst er selbst. */
export function sideOf(id: string, teams: Teams | null): string {
    if (!teams) return id;
    return Object.keys(teams).find((k) => teams[k].includes(id)) ?? id;
}

/** Wer über eine Antwort entscheidet; der Verfasser nicht — sind alle betroffen, alle. */
export function deciders(pool: string[], authors: string[], referee: Referee, host: string): string[] {
    if (referee === 'HOST') return [host];
    const free = pool.filter((id) => !authors.includes(id));
    return free.length ? free : pool;
}

const majority = (n: number) => Math.floor(n / 2) + 1;

/** Nötige Stimmen: mehr als die Hälfte aller Anwesenden, höchstens so viele, wie abstimmen dürfen. */
const neededFor = (who: string[], pool: string[], referee: Referee) =>
    (referee === 'HOST' ? 1 : Math.min(majority(pool.length), who.length));

interface RoundInput {
    categories: string[];
    letter: string;
    answers: Answers;
    votes: Votes;
    /** Anwesende, die diese Runde abgegeben haben. */
    voters: string[];
    referee: Referee;
    host: string;
}

export function scoreRound({ categories, letter, answers, votes, voters, referee, host }: RoundInput) {
    const ids = Object.keys(answers);
    const total: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
    const cells: Record<string, Record<number, Cell>> = Object.fromEntries(ids.map((id) => [id, {}]));
    const voteOf = (author: string, ci: number, voter: string) => votes[author]?.[ci]?.[voter] ?? null;

    categories.forEach((cat, ci) => {
        // 1. Gültigkeit jeder Antwort
        ids.forEach((id) => {
            const word = (answers[id]?.[cat] || '').trim();
            const letterOk = !word || matchesLetter(word, letter);
            const who = deciders(voters, [id], referee, host);
            const flip = who.filter((v) => voteOf(id, ci, v) === (letterOk ? 'reject' : 'accept')).length;
            const needed = neededFor(who, voters, referee);
            const dup = who.filter((v) => voteOf(id, ci, v) === 'dup').length;
            const valid = !!word && (letterOk ? flip < needed : flip >= needed);
            cells[id][ci] = { word, letterOk, valid, duplicate: false, points: 0, flip, dup, needed };
        });

        // 2. Doppelt: automatisch bei gleichem Schlüssel oder per Mehrheit markiert
        const valid = ids.filter((id) => cells[id][ci].valid);
        const keys = valid.map((id) => normalize(cells[id][ci].word));
        valid.forEach((id, i) => {
            const c = cells[id][ci];
            const duplicate = keys.filter((k) => k === keys[i]).length > 1 || c.dup >= c.needed;
            const points = duplicate ? POINTS.DUPLICATE : valid.length === 1 ? POINTS.UNIQUE : POINTS.NORMAL;
            Object.assign(c, { duplicate, points });
            total[id] += points;
        });
    });

    return { total, cells };
}

export interface TeamResult { sum: number; active: number; factor: number; score: number }

/**
 * Teampunkte einer Runde: Summe der Mitglieder; mit Ausgleich bekommt das Team für jeden
 * fehlenden Spieler (bis zur Größe des größten Teams) den eigenen Durchschnitt dazu —
 * dasselbe wie Summe × größtes/eigenes. Gezählt wird, wer diese Runde abgegeben hat.
 */
export function teamRound({ total, teams, submitted, balance = true }: { total: Record<string, number>; teams: Teams; submitted: string[]; balance?: boolean }) {
    const active = Object.fromEntries(Object.entries(teams).map(([k, m]) => [k, m.filter((id) => submitted.includes(id))]));
    const biggest = Math.max(0, ...Object.values(active).map((m) => m.length));
    return Object.fromEntries(Object.entries(active).map(([k, m]): [string, TeamResult] => {
        const sum = m.reduce((s, id) => s + (total[id] || 0), 0);
        const factor = !m.length ? 0 : balance ? biggest / m.length : 1;
        return [k, { sum, active: m.length, factor, score: Math.round(sum * factor) }];
    }));
}

/** Spieler ohne Team (später dazugekommen) ins jeweils kleinste Team setzen. */
export function placeNewcomers(teams: Teams, ids: string[]): Teams {
    const assigned = new Set(Object.values(teams).flat());
    const newcomers = ids.filter((id) => !assigned.has(id));
    if (!newcomers.length) return teams;
    const next = Object.fromEntries(Object.entries(teams).map(([k, m]) => [k, [...m]]));
    newcomers.forEach((id) => {
        const smallest = Object.keys(next).reduce((a, b) => (next[b].length < next[a].length ? b : a));
        next[smallest].push(id);
    });
    return next;
}

export const MIN_PLAYERS = 2;
export const MIN_TEAM_PLAYERS = 4;
export const MAX_ROUNDS = 26;
export const MIN_SECONDS = 30;
export const MAX_SECONDS = 240;

export interface SlfSetup {
    rounds: number;
    timer: number;
    categories: string[];
    excludedLetters: string[];
    mode: 'SOLO' | 'TEAMS';
    referee: Referee;
    balance: boolean;
    teamCount: number;
    teams: Teams;
}

/** Ganze Zahl in den Grenzen; leer oder unlesbar ergibt den Standard. Ältere Lobbys speichern Text. */
const within = (value: unknown, min: number, max: number, standard: number) => {
    const n = parseInt(String(value ?? ''), 10);
    return Number.isNaN(n) ? standard : Math.max(min, Math.min(max, n));
};

/** Einstellungen, wie sie angezeigt und gespielt werden. Ohne eigene Auswahl gelten die der letzten Partie. */
export function slfSetup(gameState: Record<string, unknown>, playerCount: number): SlfSetup {
    const draft = (gameState.setup ?? {}) as Partial<SlfSetup>;
    return {
        rounds: within(draft.rounds ?? gameState.maxRounds, 1, MAX_ROUNDS, 3),
        timer: within(draft.timer ?? gameState.timerLimit, MIN_SECONDS, MAX_SECONDS, 90),
        categories: draft.categories ?? (gameState.categories as string[] | undefined) ?? ['Stadt', 'Land', 'Fluss'],
        excludedLetters: draft.excludedLetters ?? (gameState.excludedLetters as string[] | undefined) ?? [],
        mode: playerCount >= MIN_TEAM_PLAYERS ? draft.mode ?? 'SOLO' : 'SOLO',
        referee: draft.referee ?? 'VOTE',
        balance: draft.balance ?? true,
        teamCount: draft.teamCount ?? 2,
        teams: draft.teams ?? {},
    };
}
