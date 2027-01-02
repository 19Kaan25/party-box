/* Wortpool, Auslosung und Wertung, von beiden Imposter-Modi genutzt. */

import { IMPOSTER_CATEGORIES } from '../constants/imposterCategories';
import { shuffleArray } from '../utils/helpers';

export interface PoolWord { word: string; hint: string; categoryName: string }
export type HintMode = 'word' | 'category' | 'none';
export interface ImposterSettings { imposterCount?: number; allImposterChance?: number; selectedCategories?: string[]; imposterHint?: HintMode }
interface VoteResult { voteCount: number; targetKey: string | null; tiedKeys: string[] }

const OWN = 'Eigene Wörter';

/** Eigene Wörter der Lobby. Ältere sind nur ein Text ohne Hilfswort. */
export const ownWords = (raw: unknown[]): PoolWord[] => (raw as (string | { word: string; hint: string })[])
    .map((entry) => (typeof entry === 'string' ? { word: entry, hint: OWN } : entry))
    .map(({ word, hint }) => ({ word, hint, categoryName: OWN }));

/** Wortpool aus den gewählten Kategorien, 'custom' sind die eigenen Wörter. Abgeschaffte Kategorien zählen nicht. */
export const buildWordPool = (selected: string[] = [], own: unknown[] = []): PoolWord[] => selected.flatMap((id) => {
    if (id === 'custom') return ownWords(own);
    const category = IMPOSTER_CATEGORIES[id];
    return category ? Object.entries(category.words).map(([word, hint]) => ({ word, hint, categoryName: category.name })) : [];
});

/** Was statt des Geheimworts auf der Karte des Imposters steht. */
export function imposterHint(mode: HintMode = 'word', round: { hint?: string; categoryName?: string }) {
    if (mode === 'category') return { label: 'Kategorie', text: round.categoryName };
    if (mode === 'none') return { label: 'Hinweis', text: 'keiner' };
    return { label: 'Dein Hilfswort', text: round.hint };
}

/** Hoechstplatzierte Person(en) der einzigen Abstimmung ermitteln. */
export function resolveImposterVote(votes: Record<string, string> = {}, voterKeys: string[] = [], candidateKeys: string[] = []): VoteResult {
    const voters = new Set(voterKeys);
    const candidates = new Set(candidateKeys);
    const counts = new Map<string, number>();

    Object.entries(votes).forEach(([voter, target]) => {
        if (!voters.has(voter) || !candidates.has(target)) return;
        counts.set(target, (counts.get(target) || 0) + 1);
    });

    const highest = Math.max(0, ...counts.values());
    const tiedKeys = [...counts.entries()]
        .filter(([, count]) => count === highest)
        .map(([key]) => key);

    return {
        voteCount: [...counts.values()].reduce((sum, count) => sum + count, 0),
        targetKey: highest > 0 && tiedKeys.length === 1 ? tiedKeys[0] : null,
        tiedKeys: highest > 0 && tiedKeys.length > 1 ? tiedKeys : [],
    };
}

/** Bei Gleichstand entscheidet das Los unter den Hoechstplatzierten. */
export function chooseImposterVoteTarget(result: VoteResult, fallbackKey: string | null = null): string | null {
    if (result?.targetKey) return result.targetKey;
    if (!result?.tiedKeys?.length) return fallbackKey;
    return result.tiedKeys[Math.floor(Math.random() * result.tiedKeys.length)];
}

/**
 * Punkte der Runde nach der einmaligen Abstimmung.
 * Rueckgabe als Objekt, damit sie direkt serialisierbar und leicht testbar ist.
 */
export function calculateImposterPoints(playerKeys: string[], imposterKeys: string[], votedOutKey: string, guessedCorrect = false) {
    const imposters = new Set(imposterKeys);
    const caught = imposters.has(votedOutKey);
    const points: Record<string, number> = {};

    imposterKeys.forEach((key) => {
        if (key === votedOutKey) return;
        points[key] = imposterKeys.length > 1 ? 2 : 4;
    });

    if (caught) {
        playerKeys.forEach((key) => {
            if (!imposters.has(key)) points[key] = (points[key] || 0) + 2;
        });
        if (guessedCorrect) points[votedOutKey] = (points[votedOutKey] || 0) + 4;
    }

    return points;
}

/** So viele Imposter lassen sich einstellen: Einer kennt immer das Wort. */
export const maxImposters = (people: number) => Math.max(1, people - 1);

/**
 * Wort und Imposter einer neuen Runde. Mit `allImposterChance` Prozent sind alle Imposter und es gibt kein Wort.
 * Hilfswort und Kategorie gibt es auch dann, sonst verriete der fehlende Hinweis auf der Karte die Runde.
 */
export function drawRound({ playerKeys, settings, pool, used }: {
    playerKeys: string[]; settings: ImposterSettings; pool: PoolWord[]; used: unknown[];
}) {
    const everyone = Math.random() * 100 < (settings.allImposterChance || 0);
    const fresh = pool.filter(({ word }) => !used.includes(word));
    const candidates = fresh.length > 0 ? fresh : pool;
    const { word, hint, categoryName } = candidates[Math.floor(Math.random() * candidates.length)];
    const count = everyone ? playerKeys.length : Math.min(settings.imposterCount || 1, maxImposters(playerKeys.length));
    return { word: everyone ? null : word, hint, categoryName, imposterKeys: shuffleArray(playerKeys).slice(0, count) };
}
