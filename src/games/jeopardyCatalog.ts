import type { Category, Clue } from './jeopardyLogic';

/**
 * Fragenkatalog: eine Datei pro Kategorie in src/constants/jeopardy/, die id ist der Dateiname.
 * Format und Maßstab: .claude/rules/jeopardy.md, geprüft von scripts/validate-jeopardy.mjs.
 */
interface RawCategory { category: string; hint?: string; questions: Clue[] }

const files = import.meta.glob<RawCategory>('../constants/jeopardy/*.json', { eager: true, import: 'default' });

export const CATEGORIES: Category[] = Object.entries(files)
    .map(([path, raw]) => ({
        id: path.split('/').pop()!.replace(/\.json$/, ''),
        name: raw.category,
        hint: raw.hint,
        questions: raw.questions,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
