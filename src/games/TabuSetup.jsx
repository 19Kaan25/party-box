import React from 'react';
import SetupShell, { AllOrNone, Choice, MoreRules, SetupSection, Stepper } from '../components/SetupShell';
import { TeamSection } from './ActivitySetup';
import { teamLayout } from './activityUi';
import { MIN_PLAYERS, MIN_TEAM_PLAYERS } from './tabuLogic';
import { CATEGORY_NAMES, effectiveSetup, poolFor } from './tabuUi';

const ACCENT = 'bg-cyan-700 text-white';
const MODE_OPTIONS = [['TEAMS', 'Teams'], ['SOLO', 'Jeder gegen jeden']];
const SECOND_OPTIONS = [30, 45, 60, 90, 120];
const END_OPTIONS = [['SCORE', 'Zielpunktzahl'], ['ROUNDS', 'Rundenzahl']];
const TABU_SHOWN_OPTIONS = [[5, '5'], [3, '3'], [0, 'Nur Begriff']];
/** Reihenfolge der Kacheln, Paare stehen nebeneinander. Die von CATEGORY_NAMES bestimmt den Kartenpool und bleibt deshalb, wie sie ist. */
const CATEGORY_OPTIONS = [
    'zuhause', 'unterwegs', 'essen', 'tiere', 'berufe', 'wissen', 'natur', 'welt_reisen',
    'sport_spiele', 'freizeit', 'technik', 'koerper_gefuehle', 'film_musik',
].map((key) => [key, CATEGORY_NAMES[key]]);
const DIFFICULTIES = [[3, 'Leicht'], [4, 'Mittel'], [5, 'Schwer']];
const PENALTY_OPTIONS = [[0, '0'], [-1, '−1']];
const WATCHER_OPTIONS = [
    ['ALL', 'Alle Gegner', 'Alle Gegner sehen die Karte und dürfen buzzern.'],
    ['ONE', 'Ein Gegner reihum', 'Pro Zug sieht genau eine Person aus den Gegnern die Karte und buzzert.'],
    ['NONE', 'Am Tisch', 'Gegner schauen dem Erklärer über die Schulter und buzzern auf dem eigenen Handy.'],
];
const STEAL_OPTIONS = [
    [false, 'Verfällt', 'Die Karte, die bei Zeitablauf offen ist, zählt nicht.'],
    [true, 'Klauen', 'Das nächste Team darf die offene Karte einmal raten und bekommt dafür einen Punkt.'],
];

/** Nur noch für Jeopardy, bis dessen Einstellungen auch auf SetupShell umziehen. */
export function MultiChips({ options, values, onChange, active }) {
    return (
        <div className="flex flex-wrap gap-2">
            {options.map(([key, label]) => (
                <button
                    key={key}
                    onClick={() => onChange(values.includes(key) ? values.filter((v) => v !== key) : [...values, key])}
                    className={`px-4 py-2 rounded-xl border text-sm ${values.includes(key) ? `${active} text-white` : 'bg-slate-900 border-slate-700 text-slate-300'}`}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}

export default function TabuSetup({ players, setup: rawSetup, isHost, updateSetup, onStart }) {
    const setup = effectiveSetup(rawSetup, players.length);
    const solo = setup.mode === 'SOLO';
    const layout = teamLayout(players, setup);
    const { teamCount, teamKeys, teams, unassigned } = layout;
    const nameOf = (id) => players.find((p) => p.id === id)?.name || '?';
    const poolSize = poolFor(setup).length;

    let blockReason = null;
    if (players.length < MIN_PLAYERS) blockReason = `Ihr braucht mindestens ${MIN_PLAYERS} Spieler.`;
    else if (setup.categories.length === 0) blockReason = 'Wähle mindestens eine Kategorie.';
    else if (setup.difficulties.length === 0) blockReason = 'Wähle mindestens eine Schwierigkeit.';
    else if (!solo && unassigned.length > 0) blockReason = `Noch nicht in einem Team: ${unassigned.map(nameOf).join(', ')} — „Neu mischen" oder antippen.`;
    else if (!solo && teamKeys.some((k) => teams[k].length < 2)) blockReason = 'Jedes Team braucht mindestens 2 Personen.';

    const skipMode = setup.skips < 0 ? 'ALL' : setup.skips === 0 ? 'OFF' : 'COUNT';

    const choose = (key) => (value) => updateSetup(key, value);

    return (
        <SetupShell game="TABU" accent={ACCENT} isHost={isHost} blockReason={blockReason} onStart={() => onStart({ ...setup, teamCount, teams })}>
            <SetupSection
                title="Spielmodus"
                hint={solo
                    ? `${players.length < MIN_TEAM_PLAYERS ? `Jeder gegen jeden, Teams gibt es ab ${MIN_TEAM_PLAYERS} Spielern. ` : ''}Alle raten mit und dürfen „Tabu!“ drücken. Einen Punkt bekommen der Erklärer und wer es errät.`
                    : 'Einer erklärt, das eigene Team rät laut.'}
            >
                {players.length >= MIN_TEAM_PLAYERS && <Choice options={MODE_OPTIONS} value={setup.mode} onChange={choose('mode')} accent={ACCENT} />}
            </SetupSection>

            {!solo && <TeamSection players={players} layout={layout} isHost={isHost} updateSetup={updateSetup} accent={`${ACCENT} border-cyan-600`} box={SetupSection} />}

            <SetupSection title="Rundenzeit">
                <Choice options={SECOND_OPTIONS.map((s) => [s, `${s} s`])} value={setup.seconds} onChange={choose('seconds')} accent={ACCENT} />
            </SetupSection>

            <SetupSection
                title="Spielende"
                hint={setup.endMode === 'SCORE'
                    ? `Wer nach einem vollen Umlauf ${setup.target} Punkte hat, gewinnt${solo ? ' (pro Person)' : ''}.`
                    : `Jeder erklärt ${setup.rounds}-mal${solo ? '' : ' (bei ungleichen Teams zählt das größte)'}.`}
            >
                <div className="flex flex-wrap gap-x-4 gap-y-3">
                    <Choice options={END_OPTIONS} value={setup.endMode} onChange={choose('endMode')} accent={ACCENT} />
                    {setup.endMode === 'SCORE'
                        ? <Stepper label="Zielpunktzahl" value={setup.target} min={5} max={100} step={5} onChange={choose('target')} />
                        : <Stepper label="Rundenzahl" value={setup.rounds} min={1} max={10} onChange={choose('rounds')} />}
                </div>
            </SetupSection>

            <SetupSection title="Schwierigkeit">
                <Choice options={DIFFICULTIES} value={setup.difficulties} onChange={choose('difficulties')} accent={ACCENT} />
            </SetupSection>

            <SetupSection
                title={`Kategorien (${poolSize} Karten)`}
                action={<AllOrNone all={Object.keys(CATEGORY_NAMES)} value={setup.categories} onChange={choose('categories')} />}
            >
                <Choice grid options={CATEGORY_OPTIONS} value={setup.categories} onChange={choose('categories')} accent={ACCENT} />
            </SetupSection>

            <MoreRules>
                <SetupSection title="Tabu-Wörter auf der Karte" hint={setup.tabuShown === 0 ? 'Nur der Begriff, gut für Anfänger und Kinder.' : null}>
                    <Choice options={TABU_SHOWN_OPTIONS} value={setup.tabuShown} onChange={choose('tabuShown')} accent={ACCENT} />
                </SetupSection>

                {!solo && (
                    <>
                        <SetupSection title="Wer sieht die Karte und darf buzzern?" hint={WATCHER_OPTIONS.find(([k]) => k === setup.watcher)?.[2]}>
                            <Choice options={WATCHER_OPTIONS} value={setup.watcher} onChange={choose('watcher')} accent={ACCENT} />
                        </SetupSection>
                        <SetupSection title="Letzte Karte bei Zeitablauf" hint={STEAL_OPTIONS.find(([k]) => k === setup.steal)?.[2]}>
                            <Choice options={STEAL_OPTIONS} value={setup.steal} onChange={choose('steal')} accent={ACCENT} />
                        </SetupSection>
                    </>
                )}

                <SetupSection title="Überspringen pro Zug">
                    <div className="flex flex-wrap gap-x-4 gap-y-3">
                        <Choice
                            options={[['ALL', 'Unbegrenzt'], ['COUNT', 'Anzahl'], ['OFF', 'Aus']]}
                            value={skipMode}
                            onChange={(v) => updateSetup('skips', v === 'ALL' ? -1 : v === 'OFF' ? 0 : 3)}
                            accent={ACCENT}
                        />
                        {skipMode === 'COUNT' && <Stepper label="Überspringen" value={setup.skips} min={1} max={20} onChange={choose('skips')} />}
                    </div>
                </SetupSection>

                {skipMode !== 'OFF' && (
                    <SetupSection title="Strafe fürs Überspringen">
                        <Choice options={PENALTY_OPTIONS} value={setup.skipPenalty} onChange={choose('skipPenalty')} accent={ACCENT} />
                    </SetupSection>
                )}
                <SetupSection title="Strafe für Tabu">
                    <Choice options={PENALTY_OPTIONS} value={setup.tabuPenalty} onChange={choose('tabuPenalty')} accent={ACCENT} />
                </SetupSection>
            </MoreRules>
        </SetupShell>
    );
}
