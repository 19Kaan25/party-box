// Activity: Wort-Statistik aus echten Partien auswerten und Umstufungen vorschlagen.
//
//   node scripts/activity-word-stats.mjs            Bericht (nur lesen)
//   node scripts/activity-word-stats.mjs --apply    Vorschläge in die activity*.json übernehmen
//   Optionen: --min=5 (Mindestzahl Ereignisse je Begriff), --type=DRAW|MIME|EXPLAIN
//
// Datenquelle: public.activity_word_events (siehe Migration 20260812090000), gelesen über
// `pnpm exec supabase db query --remote --read-only`. Ein Ereignis = ein gezeigter Begriff.
//
// Schwere-Wert je Ereignis: erraten = verbrauchter Anteil der Zeit (0–1), Zeit um / nicht
// erraten / getauscht = 1. Regelverstöße zählen nicht (Fehler des Darstellers, nicht des Worts).
// Offene Runden (alle raten mit) werden mit 1,25 gewichtet, weil dort schneller geraten wird.
// Vorgeschlagene Stufe wie bei der Ersteinstufung relativ je Darstellungsart:
// leichteste 35 % = 3, schwerste 30 % = 5 (docs/activity-karten-leitfaden.md).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const APPLY = process.argv.includes('--apply');
const MIN = Number(arg('min', 5));
const ONLY = arg('type', null);
const FILES = { DRAW: 'activityMalen', MIME: 'activityPantomime', EXPLAIN: 'activityTabu' };
const TYPE_DE = { DRAW: 'Zeichnen', MIME: 'Pantomime', EXPLAIN: 'Erklären' };
const OPEN_FACTOR = 1.25;
const HIGH_SKIP = 0.4;

const SQL = `select type, word, outcome, ms, limit_ms, open from public.activity_word_events where outcome <> 'regelverstoss'`;

function loadEvents() {
    let out;
    try {
        out = execFileSync('npx', ['supabase', 'db', 'query', '--remote', '--read-only', '-o', 'json', SQL], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
    } catch {
        console.error('\nAbfrage fehlgeschlagen (Meldung der CLI oben). Fehlt die Tabelle, zuerst die Migration einspielen: pnpm exec supabase db push --remote');
        process.exit(1);
    }
    return JSON.parse(out.slice(out.indexOf('{'))).rows;
}

/** Schwere je Begriff aus seinen Ereignissen. Rein, damit es sich unten selbst prüfen lässt. */
export function scoreWord(events) {
    const score = events.reduce((sum, e) => {
        const used = e.outcome === 'erraten' ? Math.min(1, e.ms / e.limit_ms) : 1;
        return sum + Math.min(1, used * (e.open ? OPEN_FACTOR : 1));
    }, 0) / events.length;
    const guessed = events.filter((e) => e.outcome === 'erraten').map((e) => e.ms).sort((a, b) => a - b);
    return {
        n: events.length,
        score,
        skipRate: events.filter((e) => e.outcome === 'tausch').length / events.length,
        guessRate: guessed.length / events.length,
        medianSec: guessed.length ? guessed[Math.floor(guessed.length / 2)] / 1000 : null,
    };
}

/** Stufe relativ zu allen ausreichend gespielten Begriffen derselben Darstellungsart. */
export function suggestLevels(stats) {
    const sorted = [...stats].sort((a, b) => a.score - b.score);
    sorted.forEach((s, i) => { const p = i / sorted.length; s.suggested = p < 0.35 ? 3 : p >= 0.70 ? 5 : 4; });
    return stats;
}

// Selbstprüfung der reinen Logik (läuft bei jedem Aufruf, kostet nichts).
{
    const fast = scoreWord([{ outcome: 'erraten', ms: 6000, limit_ms: 60000 }, { outcome: 'erraten', ms: 6000, limit_ms: 60000 }]);
    const slow = scoreWord([{ outcome: 'tausch', ms: 3000, limit_ms: 60000 }, { outcome: 'zeit', ms: 60000, limit_ms: 60000 }]);
    assert.ok(Math.abs(fast.score - 0.1) < 1e-9 && fast.medianSec === 6 && fast.skipRate === 0, 'scoreWord schnell');
    assert.ok(slow.score === 1 && slow.skipRate === 0.5 && slow.medianSec === null, 'scoreWord langsam');
    const lv = suggestLevels([0.1, 0.2, 0.3, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1].map((score) => ({ score })));
    assert.ok(lv.map((s) => s.suggested).join('') === '3333444555', 'suggestLevels');
}

const events = loadEvents();
const files = Object.fromEntries(Object.entries(FILES).map(([t, f]) => [t, JSON.parse(readFileSync(new URL(`../src/constants/${f}.json`, import.meta.url), 'utf8'))]));
let changed = 0;
console.log(`${events.length} Ereignisse (ohne Regelverstöße), Mindestzahl je Begriff: ${MIN}\n`);

for (const type of Object.keys(FILES)) {
    if (ONLY && ONLY !== type) continue;
    const cards = new Map(Object.values(files[type]).flat().map((c) => [c.word, c]));
    const byWord = new Map();
    for (const e of events.filter((x) => x.type === type)) {
        if (cards.has(e.word)) (byWord.get(e.word) || byWord.set(e.word, []).get(e.word)).push(e);
    }
    const stats = suggestLevels([...byWord].filter(([, es]) => es.length >= MIN).map(([word, es]) => ({ word, current: cards.get(word).difficulty, ...scoreWord(es) })));
    const moves = stats.filter((s) => s.suggested !== s.current).sort((a, b) => b.n - a.n);
    const skippy = stats.filter((s) => s.skipRate >= HIGH_SKIP);
    console.log(`## ${TYPE_DE[type]}: ${stats.length} Begriffe mit genug Daten, ${moves.length} Umstufungen vorgeschlagen`);
    if (stats.length < 20) console.log('   (unter 20 Begriffen ist die relative Einstufung noch wenig aussagekräftig)');
    for (const s of moves) {
        console.log(`   ${s.word.padEnd(28)} ${s.current} → ${s.suggested}   n=${String(s.n).padStart(3)}  erraten ${(s.guessRate * 100).toFixed(0).padStart(3)} %  Tausch ${(s.skipRate * 100).toFixed(0).padStart(3)} %  Median ${s.medianSec?.toFixed(1) ?? '–'} s`);
        if (APPLY) { cards.get(s.word).difficulty = s.suggested; changed++; }
    }
    if (skippy.length) console.log(`   Oft getauscht (≥ ${HIGH_SKIP * 100} %, Kandidaten zum Streichen): ${skippy.map((s) => `${s.word} (${(s.skipRate * 100).toFixed(0)} %)`).join(', ')}`);
    console.log('');
}

if (APPLY) {
    for (const [type, f] of Object.entries(FILES)) writeFileSync(new URL(`../src/constants/${f}.json`, import.meta.url), JSON.stringify(files[type], null, 2) + '\n');
    console.log(`${changed} Stufen geändert. Danach: node scripts/validate-activity-cards.mjs (Mindestbestand je Stufe prüfen).`);
}
