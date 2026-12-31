import React, { useState } from 'react';
import { HelpCircle, Shuffle } from 'lucide-react';
import SetupShell, { AllOrNone, Choice, MoreRules, SecondsChoice, SetupSection, Stepper } from '../components/SetupShell';
import { MIN_PLAYERS, FIELDS_PER_AREA, OPEN_OWN, OPEN_OTHER, OPEN_ACTOR, dealTeams, assignTo } from './activityLogic';
import { TEAM_INFO, CATEGORY_NAMES, effectiveSetup, teamLayout } from './activityUi';
import { TeamToken } from './ActivityBoard';

const ACCENT = 'bg-orange-700 text-white';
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

/**
 * Team-Einteilung: mischen oder von Hand (Team wählen, dann Namen antippen).
 * Auch von Tabu, Jeopardy und Stadt Land Fluss genutzt.
 */
export function TeamSection({ players, layout, isHost, updateSetup, accent }) {
    const { ids, maxTeams, teamCount, teamKeys, teams, unassigned } = layout;
    const [picked, setPicked] = useState(null);
    const active = teamKeys.includes(picked) ? picked : teamKeys[0];
    const nameOf = (id) => players.find((p) => p.id === id)?.name || '?';
    const reshuffle = (count = teamCount) => updateSetup('teams', dealTeams(ids, count));
    const assign = (list) => isHost && updateSetup('teams', assignTo(teams, list, active));
    const small = 'min-h-11 px-3 rounded-xl bg-slate-800 font-medium text-slate-300 enabled:hover:bg-slate-700 flex items-center gap-1.5';
    return (
        <SetupSection title="Teams">
            <div className="flex items-center gap-2 mb-4 flex-wrap">
                <Choice
                    options={[2, 3, 4].filter((n) => n <= maxTeams).map((n) => [n, `${n} Teams`])}
                    value={teamCount}
                    onChange={(n) => { updateSetup('teamCount', n); reshuffle(n); }}
                    accent={accent}
                />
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
        </SetupSection>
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
    else if (setup.categories.length === 0) blockReason = 'Wähle mindestens eine Kategorie.';
    else if (!three && unassigned.length > 0) blockReason = `Noch nicht in einem Team: ${unassigned.map(nameOf).join(', ')} — „Neu mischen" oder antippen.`;
    else if (!three && teamKeys.some((k) => teams[k].length < 2)) blockReason = 'Jedes Team braucht mindestens 2 Personen.';

    const watcherOptions = three ? THREE_WATCHER_OPTIONS : WATCHER_OPTIONS;
    const watcherValue = three ? (setup.watcher === 'NONE' ? 'NONE' : 'ONE_PLAYER') : setup.watcher;

    const unlimited = setup.skips < 0;
    const choose = (key) => (value) => updateSetup(key, value);

    return (
        <SetupShell
            game="ACTIVITY"
            accent={ACCENT}
            isHost={isHost}
            blockReason={blockReason}
            onStart={() => onStart({ ...setup, teamCount, teams })}
            everyone={(
                <button onClick={onHelp} className="mt-4 flex min-h-11 items-center gap-2 rounded-xl bg-slate-800 px-4 font-medium text-slate-300 hover:bg-slate-700">
                    <HelpCircle size={18} aria-hidden /> So geht Activity
                </button>
            )}
        >
            {three
                ? <SetupSection title="Jeder für sich" hint="Wer zuerst richtig rät, bekommt die Stufe, der Darsteller eins weniger. Teams gibt es ab 4 Spielern." />
                : <TeamSection players={players} layout={layout} isHost={isHost} updateSetup={updateSetup} accent={ACCENT} />}

            <SetupSection title="Spiellänge" hint={`${setup.length} Bereiche à ${FIELDS_PER_AREA} Felder = ${setup.length * FIELDS_PER_AREA} Felder. Lang dauert grob 45–60 Minuten.`}>
                <Choice options={LENGTH_OPTIONS} value={setup.length} onChange={choose('length')} accent={ACCENT} />
            </SetupSection>

            <SetupSection title="Zeit pro Durchgang">
                <SecondsChoice options={SECOND_OPTIONS} value={setup.seconds} min={MIN_SECONDS} max={MAX_SECONDS} onChange={choose('seconds')} accent={ACCENT} />
            </SetupSection>

            <SetupSection
                title="Kategorien"
                action={<AllOrNone all={Object.keys(CATEGORY_NAMES)} value={setup.categories} onChange={choose('categories')} />}
            >
                <Choice grid options={Object.entries(CATEGORY_NAMES)} value={setup.categories} onChange={choose('categories')} accent={ACCENT} />
            </SetupSection>

            <MoreRules>
                {!three && (
                    <SetupSection
                        title="Offene Runden"
                        hint={`In einer offenen Runde raten alle Teams mit. Errät es das eigene Team zuerst, gibt es ${OPEN_OWN} Felder. Sonst bekommt das schnellere Team ${OPEN_OTHER} und das Team des Darstellers ${OPEN_ACTOR}. Die Prozentzahl sagt, wie oft das bei einem Durchgang vorkommt.`}
                    >
                        <Choice options={OPEN_OPTIONS} value={setup.openChance} onChange={choose('openChance')} accent={ACCENT} />
                    </SetupSection>
                )}

                <SetupSection title="Gleichstand am Ende" hint={TIEBREAK_OPTIONS.find(([k]) => k === setup.tiebreak)?.[2]}>
                    <Choice options={TIEBREAK_OPTIONS} value={setup.tiebreak} onChange={choose('tiebreak')} accent={ACCENT} />
                </SetupSection>

                <SetupSection title="Aufpasser: Wer sieht die Karte mit?" hint={watcherOptions.find(([k]) => k === watcherValue)?.[2]}>
                    <Choice options={watcherOptions} value={watcherValue} onChange={choose('watcher')} accent={ACCENT} />
                </SetupSection>

                <SetupSection title="Wort überspringen" hint={`${unlimited ? 'So oft ihr wollt.' : SKIP_SCOPE_OPTIONS.find(([k]) => k === setup.skipScope)?.[2]} Das geht erst nach „Los“, die Zeit läuft dabei weiter.`}>
                    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-3">
                        <Stepper label="Überspringen" value={setup.skips} text={unlimited ? '∞' : undefined} min={0} max={unlimited ? -1 : MAX_SKIPS} onChange={choose('skips')} />
                        <Choice options={[[true, 'Unbegrenzt']]} value={unlimited} onChange={() => updateSetup('skips', unlimited ? 2 : -1)} accent={ACCENT} />
                    </div>
                    {!unlimited && <Choice options={SKIP_SCOPE_OPTIONS} value={setup.skipScope} onChange={choose('skipScope')} accent={ACCENT} />}
                </SetupSection>

                <SetupSection title="Schiedsrichter" hint={REFEREE_OPTIONS.find(([k]) => k === setup.referee)?.[2]}>
                    <Choice options={REFEREE_OPTIONS} value={setup.referee} onChange={choose('referee')} accent={ACCENT} />
                </SetupSection>
            </MoreRules>
        </SetupShell>
    );
}
