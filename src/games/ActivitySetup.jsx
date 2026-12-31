import React, { useState } from 'react';
import { Shuffle, ArrowRight, Users, Minus, Plus, ChevronDown, HelpCircle } from 'lucide-react';
import { MIN_PLAYERS, FIELDS_PER_AREA, OPEN_OWN, OPEN_OTHER, OPEN_ACTOR, dealTeams, assignTo } from './activityLogic';
import { TEAM_INFO, CATEGORY_NAMES, effectiveSetup, teamLayout } from './activityUi';
import { TeamToken } from './ActivityBoard';

const WATCHER_OPTIONS = [
    ['NONE', 'Am Tisch', 'Nur der Darsteller sieht die Karte, Gegner schauen über die Schulter.'],
    ['OPPONENTS', 'Alle Gegner', 'Alle außerhalb des Darsteller-Teams sehen die Karte live.'],
    ['ONE_TEAM', 'Ein Gegnerteam', 'Reihum sieht genau ein anderes Team die Karte.'],
    ['ONE_PLAYER', 'Ein Aufpasser', 'Reihum sieht genau eine Person aus den Gegnern die Karte.'],
];
const THREE_WATCHER_OPTIONS = [
    ['NONE', 'Aus', 'Bei Erklären raten beide, geprüft wird nicht (Ehrensache).'],
    ['ONE_PLAYER', 'An', 'Bei Erklären ist einer Rater, der andere Aufpasser — reihum.'],
];
const REFEREE_OPTIONS = [
    ['HOST', 'Host korrigiert', 'Regelverstöße klären die zwei betroffenen Teams. Ergebnis und Felder korrigiert der Host direkt.'],
    ['VOTE', 'Gruppe stimmt ab', 'Regelverstöße klären die zwei betroffenen Teams. Korrekturen an Ergebnis und Feldern gelten erst mit Mehrheit.'],
    ['OFF', 'Kein Schiedsrichter', 'Der Darsteller entscheidet Meldungen allein, Korrekturen gibt es nicht.'],
];
const SKIP_SCOPE_OPTIONS = [
    ['GAME', 'Ganze Partie', 'Jedes Team hat dieses Budget für die ganze Partie.'],
    ['TURN', 'Pro Zug', 'Wer dran ist, darf in jedem Zug so oft überspringen.'],
];
const OPEN_OPTIONS = [[0, 'Aus'], [10, '10 %'], [20, '20 %'], [35, '35 %'], [50, '50 %'], [100, 'Immer']];
const TIEBREAK_OPTIONS = [
    ['SHARED', 'Gleichstand', 'Haben zwei am Ende gleich viele Felder, teilen sie sich den Platz.'],
    ['TIME', 'Schnelleres Team gewinnt', 'Es zählt die Zeit pro eigenem Durchgang im Schnitt. Nicht erraten zählt als volle Zeit.'],
];
const MAX_SKIPS = 99;
const LENGTH_OPTIONS = [[3, 'Kurz'], [4, 'Mittel'], [6, 'Lang']];
const SECOND_OPTIONS = [30, 45, 60, 90];
const MIN_SECONDS = 10;
const MAX_SECONDS = 600; // mehr nimmt auch die Wort-Statistik nicht an (activity_word_events.limit_ms)

export function Chips({ options, value, onChange, active = 'bg-orange-600 border-orange-500' }) {
    return (
        <div className="flex flex-wrap gap-2">
            {options.map(([key, label]) => (
                <button
                    key={String(key)}
                    onClick={() => onChange(key)}
                    className={`px-4 py-2 rounded-xl border text-sm transition-all ${value === key
                        ? `${active} text-white shadow-lg`
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}`}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}

export function Section({ title, hint, children }) {
    return (
        <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700 mb-4">
            <label className="block text-sm font-medium text-slate-300 mb-2">{title}</label>
            {children}
            {hint && <p className="text-xs text-slate-500 mt-2">{hint}</p>}
        </div>
    );
}

/** Zeit pro Durchgang: gängige Werte zum Antippen oder eine eigene Zahl. */
function SecondsPicker({ value, onChange }) {
    const custom = !SECOND_OPTIONS.includes(value);
    const [draft, setDraft] = useState(null);   // nur während des Tippens
    return (
        <div className="flex flex-wrap items-center gap-2">
            <Chips options={SECOND_OPTIONS.map((s) => [s, `${s} s`])} value={value} onChange={onChange} />
            <label className={`flex items-center gap-2 rounded-xl border px-3 py-1 text-sm ${custom ? 'border-orange-500 bg-orange-600 text-white' : 'border-slate-700 bg-slate-900 text-slate-300'}`}>
                Eigene
                <input
                    type="text"
                    inputMode="numeric"
                    maxLength={3}
                    aria-label={`Eigene Zeit in Sekunden, ${MIN_SECONDS} bis ${MAX_SECONDS}`}
                    placeholder="z. B. 75"
                    value={draft ?? (custom ? value : '')}
                    onChange={(e) => {
                        const text = e.target.value.replace(/\D/g, '');
                        setDraft(text);
                        if (+text >= MIN_SECONDS && +text <= MAX_SECONDS) onChange(+text);
                    }}
                    onBlur={() => {
                        if (draft) onChange(Math.max(MIN_SECONDS, Math.min(MAX_SECONDS, +draft)));
                        setDraft(null);
                    }}
                    className="w-20 rounded-lg bg-slate-950 px-2 py-1.5 text-center text-base text-white placeholder:text-slate-500"
                />
                s
            </label>
        </div>
    );
}

/**
 * Team-Einteilung: mischen oder von Hand (Team wählen, dann Namen antippen).
 * Auch von Tabu, Jeopardy und Stadt Land Fluss genutzt.
 */
export function TeamSection({ players, layout, isHost, updateSetup, accent = 'bg-orange-600 border-orange-500', box = Section }) {
    const Box = box;
    const { ids, maxTeams, teamCount, teamKeys, teams, unassigned } = layout;
    const [picked, setPicked] = useState(null);
    const active = teamKeys.includes(picked) ? picked : teamKeys[0];
    const nameOf = (id) => players.find((p) => p.id === id)?.name || '?';
    const reshuffle = (count = teamCount) => updateSetup('teams', dealTeams(ids, count));
    const assign = (list) => isHost && updateSetup('teams', assignTo(teams, list, active));
    const small = 'min-h-11 px-3 rounded-xl border border-slate-600 bg-slate-800 text-sm flex items-center gap-1.5';
    return (
        <Box title={<span className="flex items-center gap-2"><Users size={16} /> Teams</span>}>
            <div className="flex items-center gap-2 mb-4 flex-wrap">
                {[2, 3, 4].filter((n) => n <= maxTeams).map((n) => (
                    <button
                        key={n}
                        onClick={() => { updateSetup('teamCount', n); reshuffle(n); }}
                        className={`min-h-11 px-3 rounded-xl border text-sm ${teamCount === n ? accent : 'bg-slate-900 border-slate-700 text-slate-300'}`}
                    >
                        {n} Teams
                    </button>
                ))}
                <button onClick={() => reshuffle()} className={`ml-auto ${small}`}>
                    <Shuffle size={14} /> Neu mischen
                </button>
            </div>

            <p className="mb-2 text-sm text-slate-300">Teams stehen schon fest? Team wählen, dann die Namen antippen.</p>
            <div className="grid grid-cols-2 gap-2">
                {teamKeys.map((k) => (
                    <button
                        key={k}
                        onClick={() => setPicked(k)}
                        aria-pressed={k === active}
                        aria-label={`Team ${TEAM_INFO[k].label} auswählen, ${teams[k].length} Spieler`}
                        className={`flex min-w-0 flex-col rounded-xl border-2 p-2.5 text-left ${TEAM_INFO[k].ring} ${k === active ? 'bg-slate-700 ring-2 ring-white' : 'bg-slate-800/60'}`}
                    >
                        <span className={`flex items-center gap-1.5 whitespace-nowrap text-sm font-bold ${TEAM_INFO[k].text}`}>
                            <TeamToken team={k} size={16} /> Team {TEAM_INFO[k].label}
                            <span className="ml-auto tabular-nums text-slate-300">{teams[k].length}</span>
                        </span>
                        <span className="mt-1 block break-words text-sm text-slate-300">{teams[k].map(nameOf).join(', ') || 'Noch niemand'}</span>
                    </button>
                ))}
            </div>

            <p className="mb-2 mt-4 text-sm">Wer spielt in <b className={TEAM_INFO[active].text}>Team {TEAM_INFO[active].label}</b>?</p>
            <div className="flex flex-wrap gap-2">
                {ids.map((id) => {
                    const team = teamKeys.find((k) => teams[k].includes(id));
                    return (
                        <button
                            key={id}
                            onClick={() => assign([id])}
                            aria-pressed={team === active}
                            className={`min-h-11 max-w-full rounded-xl border-2 px-3 text-sm flex items-center gap-2 ${team ? TEAM_INFO[team].ring : 'border-dashed border-amber-400'} ${team === active ? 'bg-slate-600 font-bold' : 'bg-slate-900'}`}
                        >
                            {team && <TeamToken team={team} size={14} />}<span className="truncate">{nameOf(id)}</span>
                        </button>
                    );
                })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
                {unassigned.length > 0 && <span className="text-sm text-amber-400">Ohne Team: {unassigned.length}</span>}
                {unassigned.length > 1 && (
                    <button onClick={() => assign(unassigned)} className={small}>Alle übrigen in Team {TEAM_INFO[active].label}</button>
                )}
                {unassigned.length < ids.length && (
                    <button onClick={() => updateSetup('teams', Object.fromEntries(teamKeys.map((k) => [k, []])))} className={`ml-auto ${small}`}>Teams leeren</button>
                )}
            </div>
        </Box>
    );
}

export default function ActivitySetup({ players, setup: rawSetup, isHost, updateSetup, onStart, onHelp }) {
    const three = players.length === MIN_PLAYERS;
    const setup = effectiveSetup(rawSetup, three);
    const layout = teamLayout(players, setup);
    const { teamCount, teamKeys, teams, unassigned } = layout;
    const nameOf = (id) => players.find((p) => p.id === id)?.name || '?';

    let blockReason = null;
    if (players.length < MIN_PLAYERS) blockReason = `Ihr braucht mindestens ${MIN_PLAYERS} Spieler.`;
    else if (setup.categories.length === 0) blockReason = 'Wähle unter „Mehr Einstellungen“ mindestens eine Kategorie.';
    else if (!three && unassigned.length > 0) blockReason = `Noch nicht in einem Team: ${unassigned.map(nameOf).join(', ')} — „Neu mischen" oder antippen.`;
    else if (!three && teamKeys.some((k) => teams[k].length < 2)) blockReason = 'Jedes Team braucht mindestens 2 Personen.';

    const watcherOptions = three ? THREE_WATCHER_OPTIONS : WATCHER_OPTIONS;
    const watcherValue = three ? (setup.watcher === 'NONE' ? 'NONE' : 'ONE_PLAYER') : setup.watcher;

    return (
        <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center p-4 sm:p-6 relative">
            <h2 className="text-5xl font-black mb-2 text-white mt-12 text-center">Activity</h2>
            <p className="text-slate-400 mb-4 text-center max-w-md">
                Zeichnen, Pantomime, Erklären — wer bringt seinem Team die meisten Begriffe bei?
            </p>

            <button onClick={onHelp} className="mb-5 flex min-h-11 items-center gap-2 rounded-full bg-white px-5 font-bold text-slate-900">
                <HelpCircle size={18} aria-hidden /> So geht Activity
            </button>

            {!isHost && <p className="text-slate-500 text-sm mb-4">Der Host stellt das Spiel ein. Du siehst hier live mit.</p>}
            <fieldset disabled={!isHost} className={`w-full max-w-2xl ${!isHost ? 'opacity-60' : ''}`}>
                <div className="w-full bg-slate-800 rounded-3xl p-5 sm:p-6 border border-slate-700 shadow-xl">
                    {three ? (
                        <Section title="Drei-Spieler-Modus" hint="Jeder spielt für sich. Wer zuerst richtig rät, bekommt die Stufe, der Darsteller eins weniger.">
                            <div className="flex flex-wrap gap-2">
                                {players.map((p) => <span key={p.id} className="px-3 py-1.5 rounded-xl bg-slate-800 text-sm">{p.name}</span>)}
                            </div>
                        </Section>
                    ) : (
                        <TeamSection players={players} layout={layout} isHost={isHost} updateSetup={updateSetup} />
                    )}

                    <Section title="Spiellänge" hint={`${setup.length} Bereiche à ${FIELDS_PER_AREA} Felder = ${setup.length * FIELDS_PER_AREA} Felder. Lang dauert grob 45–60 Minuten.`}>
                        <Chips options={LENGTH_OPTIONS} value={setup.length} onChange={(v) => updateSetup('length', v)} />
                    </Section>

                    <Section title="Zeit pro Durchgang">
                        <SecondsPicker value={setup.seconds} onChange={(v) => updateSetup('seconds', v)} />
                    </Section>

                    <details className="group mb-4 rounded-xl border border-slate-700">
                        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
                            <span className="min-w-0 flex-1">
                                <span className="block font-bold">Mehr Einstellungen</span>
                                <span className="block text-sm text-slate-400">
                                    {setup.categories.length === Object.keys(CATEGORY_NAMES).length ? 'Alle Kategorien' : `${setup.categories.length} Kategorien`}, {setup.skips < 0 ? 'beliebig oft' : `${setup.skips}×`} überspringen{!three && `, offene Runden ${setup.openChance ? `${setup.openChance} %` : 'aus'}`}
                                </span>
                            </span>
                            <ChevronDown size={20} className="shrink-0 transition-transform group-open:rotate-180" aria-hidden />
                        </summary>
                        <div className="px-3 pt-2">
                            {!three && (
                                <Section
                                    title="Offene Runden"
                                    hint={`In einer offenen Runde raten alle Teams mit. Errät es das eigene Team zuerst, gibt es ${OPEN_OWN} Felder. Sonst bekommt das schnellere Team ${OPEN_OTHER} und das Team des Darstellers ${OPEN_ACTOR}. Die Prozentzahl sagt, wie oft das bei einem Durchgang vorkommt.`}
                                >
                                    <Chips options={OPEN_OPTIONS} value={setup.openChance} onChange={(v) => updateSetup('openChance', v)} />
                                </Section>
                            )}

                            <Section title="Gleichstand am Ende" hint={TIEBREAK_OPTIONS.find(([k]) => k === setup.tiebreak)?.[2]}>
                                <Chips options={TIEBREAK_OPTIONS} value={setup.tiebreak} onChange={(v) => updateSetup('tiebreak', v)} />
                            </Section>

                            <Section title={`Kategorien (${setup.categories.length} gewählt)`}>
                                <div className="flex flex-wrap gap-2">
                                    {Object.entries(CATEGORY_NAMES).map(([key, label]) => (
                                        <button
                                            key={key}
                                            onClick={() => updateSetup('categories', setup.categories.includes(key)
                                                ? setup.categories.filter((c) => c !== key)
                                                : [...setup.categories, key])}
                                            className={`px-4 py-2 rounded-xl border text-sm ${setup.categories.includes(key)
                                                ? 'bg-orange-600 border-orange-500 text-white'
                                                : 'bg-slate-900 border-slate-700 text-slate-300'}`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </Section>

                            <Section title="Aufpasser — wer sieht die Karte mit?" hint={watcherOptions.find(([k]) => k === watcherValue)?.[2]}>
                                <Chips options={watcherOptions} value={watcherValue} onChange={(v) => updateSetup('watcher', v)} />
                            </Section>

                            <Section title="Wort überspringen" hint={`${setup.skips < 0 ? 'So oft ihr wollt.' : SKIP_SCOPE_OPTIONS.find(([k]) => k === setup.skipScope)?.[2]} Das geht erst nach „Los“, die Zeit läuft dabei weiter.`}>
                                <div className="flex flex-wrap items-center gap-2 mb-3">
                                    <button
                                        onClick={() => updateSetup('skips', Math.max(0, setup.skips - 1))}
                                        disabled={setup.skips <= 0}
                                        aria-label="Einmal weniger überspringen"
                                        className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center disabled:opacity-40"
                                    >
                                        <Minus size={16} />
                                    </button>
                                    <span className="w-12 text-center text-xl font-bold tabular-nums">{setup.skips < 0 ? '∞' : setup.skips}</span>
                                    <button
                                        onClick={() => updateSetup('skips', Math.min(MAX_SKIPS, setup.skips + 1))}
                                        disabled={setup.skips < 0 || setup.skips >= MAX_SKIPS}
                                        aria-label="Einmal mehr überspringen"
                                        className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center disabled:opacity-40"
                                    >
                                        <Plus size={16} />
                                    </button>
                                    <button
                                        onClick={() => updateSetup('skips', setup.skips < 0 ? 2 : -1)}
                                        className={`px-4 py-2 rounded-xl border text-sm ${setup.skips < 0
                                            ? 'bg-orange-600 border-orange-500 text-white'
                                            : 'bg-slate-900 border-slate-700 text-slate-300'}`}
                                    >
                                        ∞ Unbegrenzt
                                    </button>
                                </div>
                                {setup.skips >= 0 && <Chips options={SKIP_SCOPE_OPTIONS} value={setup.skipScope} onChange={(v) => updateSetup('skipScope', v)} />}
                            </Section>

                            <Section title="Schiedsrichter" hint={REFEREE_OPTIONS.find(([k]) => k === setup.referee)?.[2]}>
                                <Chips options={REFEREE_OPTIONS} value={setup.referee} onChange={(v) => updateSetup('referee', v)} />
                            </Section>
                        </div>
                    </details>

                    {blockReason && <p className="text-sm text-amber-400 mb-4">{blockReason}</p>}

                    <button
                        onClick={() => onStart({ ...setup, teamCount, teams })}
                        disabled={!!blockReason}
                        className="w-full bg-orange-500 hover:bg-orange-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 text-lg font-black py-4 rounded-2xl shadow-lg flex items-center justify-center gap-2"
                    >
                        <ArrowRight size={18} /> Spiel starten
                    </button>
                </div>
            </fieldset>
        </div>
    );
}
