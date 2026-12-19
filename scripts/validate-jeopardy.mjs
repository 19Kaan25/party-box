// Prüft den Jeopardy-Fragenkatalog: eine Datei pro Kategorie in src/constants/jeopardy/.
// Aufruf: node scripts/validate-jeopardy.mjs [ordner]   — Exit-Code 1 bei jedem Fehler.
// Format und Maßstab für die Schwierigkeit je Punktwert: .claude/rules/jeopardy.md
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const POINTS = [100, 200, 300, 400, 500];
const BOARD_SIZE = 5;
const dir = process.argv[2] || fileURLToPath(new URL('../src/constants/jeopardy', import.meta.url));
const errors = [];
const warnings = [];
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const ids = new Map(); // Fragen-id -> Datei; die Partie speichert ids, also müssen sie eindeutig sein

const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
for (const file of files) {
    let data;
    try { data = JSON.parse(readFileSync(join(dir, file), 'utf8')); } catch (e) { errors.push(`${file}: kein gültiges JSON (${e.message})`); continue; }
    if (!/^[a-z0-9-]+\.json$/.test(file)) errors.push(`${file}: Dateiname (= Kategorie-id) nur a-z, 0-9 und -`);
    if (!text(data.category)) errors.push(`${file}: category fehlt`);
    if (data.hint != null && !text(data.hint)) errors.push(`${file}: hint ist leer`);
    const questions = Array.isArray(data.questions) ? data.questions : [];
    for (const p of POINTS) {
        if (!questions.some((q) => q.points === p)) errors.push(`${file}: keine Frage für ${p} Punkte`);
    }
    const answers = new Map(); // in derselben Kategorie könnten zwei Felder sonst dieselbe Lösung haben
    for (const [i, q] of questions.entries()) {
        const at = `${file} ${q.id ?? `#${i}`}`;
        if (!text(q.id)) errors.push(`${at}: id fehlt`);
        else if (ids.has(q.id)) errors.push(`${at}: id gibt es schon in ${ids.get(q.id)}`);
        else ids.set(q.id, file);
        if (!POINTS.includes(q.points)) errors.push(`${at}: points ${q.points} (erlaubt ${POINTS.join('/')})`);
        if (!text(q.question)) errors.push(`${at}: question fehlt`);
        if (!text(q.answer)) errors.push(`${at}: answer fehlt`);
        if (q.accept != null && (!Array.isArray(q.accept) || !q.accept.every(text))) errors.push(`${at}: accept muss eine Liste von Texten sein`);
        if (text(q.answer)) {
            const key = q.answer.trim().toLowerCase();
            if (answers.has(key)) warnings.push(`${at}: Antwort „${q.answer}“ auch bei ${answers.get(key)}`);
            answers.set(key, q.id);
        }
    }
}
if (files.length < BOARD_SIZE) errors.push(`nur ${files.length} Kategorien, ein Brett braucht ${BOARD_SIZE}`);

if (warnings.length) console.warn(`Jeopardy: ${warnings.length} Hinweise\n- ${warnings.join('\n- ')}`);
if (errors.length) {
    console.error(`Jeopardy: ${errors.length} Fehler\n- ${errors.join('\n- ')}`);
    process.exit(1);
}
console.log(`Jeopardy: ${files.length} Kategorien, ${ids.size} Fragen OK`);
