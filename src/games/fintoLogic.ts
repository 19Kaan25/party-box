import { shuffled } from './activityLogic';
import { normalize } from './slfLogic';

/** Reine Spiellogik von Finto (Fibbage-Prinzip), getestet in fintoLogic.test.ts. */

export interface Question {
    id: string;
    question: string;
    /** So wird die Lösung angezeigt. */
    answer: string;
    /** Nur für den Abgleich der Lügen, nie angezeigt. */
    acceptedAnswers: string[];
    explanation: string;
}

/** Eine Antwortmöglichkeit der Abstimmung; die Wahrheit hat keine Autoren. */
export interface Option {
    text: string;
    authors: string[];
    truth?: true;
}

export const MIN_PLAYERS = 3;
export const MAX_LIE = 60;
export const VOTE_SECONDS = 30;
export const WRITE_PRESETS = [30, 60, 90];
export const MIN_WRITE = 5;
export const MAX_WRITE = 300;
export const ROUND_PRESETS = [5, 8, 10];
/** Erst nach Ablauf + Puffer weiterschalten, damit ein knappes „Abschicken“ noch ankommt. */
export const TIMEOUT_GRACE_MS = 1500;

/** Gleicher Vergleichsschlüssel wie bei Stadt Land Fluss: ohne Artikel, Umlaute, Akzente, Satzzeichen, Leerzeichen. */
export function isTooClose(text: string, q: Question): boolean {
    const key = normalize(text);
    return [q.answer, ...q.acceptedAnswers].some((a) => normalize(a) === key);
}

/** Lügen (Spieler-id -> Text) zusammenfassen, Wahrheit dazu, einmal mischen. */
export function buildOptions(answers: Record<string, string>, q: Question, random = Math.random): Option[] {
    const byKey = new Map<string, Option>();
    for (const [id, raw] of Object.entries(answers)) {
        const text = raw.trim();
        const key = normalize(text);
        // Leere Eingaben und Lügen, die doch die Lösung treffen (Absicherung zur Prüfung im Client), fallen raus.
        if (!key || isTooClose(text, q)) continue;
        const existing = byKey.get(key);
        if (existing) existing.authors.push(id);
        else byKey.set(key, { text, authors: [id] });
    }
    return shuffled([...byKey.values(), { text: q.answer, authors: [], truth: true }], random);
}

/** Punkte dieser Runde: +2 je Autor pro fremdem Hereinfall, +1 für die Wahrheit. */
export function scoreRound(options: Option[], votes: Record<string, number>, playerIds: string[]): Record<string, number> {
    const delta: Record<string, number> = {};
    const add = (id: string, n: number) => { delta[id] = (delta[id] || 0) + n; };
    for (const [voter, index] of Object.entries(votes)) {
        const option = options[index];
        if (!option || !playerIds.includes(voter)) continue;
        if (option.truth) add(voter, 1);
        else option.authors.filter((a) => a !== voter).forEach((a) => add(a, 2));
    }
    return delta;
}

/** Schreibzeit aus dem Setup (Knopf oder eigene Eingabe): 5–300 s, leer = 60. */
export function clampSeconds(value: unknown): number {
    const n = parseInt(String(value ?? ''), 10);
    return Number.isNaN(n) ? 60 : Math.min(Math.max(n, MIN_WRITE), MAX_WRITE);
}

export function drawQuestionIds(ids: string[], rounds: number, random = Math.random): string[] {
    return shuffled(ids, random).slice(0, rounds);
}
