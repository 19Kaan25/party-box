import { useState } from 'react';
import { Settings, ArrowRight } from 'lucide-react';
import { Chips, Section, TeamSection } from './ActivitySetup';
import { MultiChips } from './TabuSetup';
import { teamLayout } from './activityUi';
import { DevicePickers, StealPicker } from './JeopardyDevices';
import { BOARD_SIZE, CATEGORIES, buzzerGaps, contestantsOf, effectiveSetup, type Setup } from './jeopardyLogic';
import RosterPanel from '../components/RosterPanel';
import { seedRoster, type RosterEntry } from '../utils/roster';
import { TEAM_INFO } from './activityUi';
import type { LobbyPlayer } from '../lib/legacyPatch';

const ACCENT = 'bg-amber-600 border-amber-500';
const MIN_TEAM_PLAYERS = 4;
const MODE_OPTIONS = [
    ['TURNS', 'Der Reihe nach', 'Teams wählen reihum. Richtig: volle Punkte. Falsch: minus die Hälfte, dann haben die anderen Teams 5 Sekunden zum Buzzern. Wer zuerst buzzert, antwortet (± die Hälfte), bei falsch das nächste Team in der Buzz-Reihenfolge.'],
    ['BUZZER', 'Buzzer', 'Alle buzzern bei jeder Frage. Wer zuerst drückt, antwortet. Wer richtig liegt, wählt das nächste Feld.'],
];
const ON_OFF = [[true, 'An'], [false, 'Aus']];
const TEAMS = TEAM_INFO as Record<string, { label: string }>;

interface Props {
    players: LobbyPlayer[];
    me: string;
    setup: Partial<Setup> | undefined;
    isHost: boolean;
    updateSetup: (key: keyof Setup, value: unknown) => void;
    onStart: (setup: Setup) => void;
}

export default function JeopardySetup({ players, me, setup: rawSetup, isHost, updateSetup, onStart }: Props) {
    const setup = effectiveSetup(rawSetup, players.map((p) => p.id));
    const contestants = contestantsOf(setup, players);
    const teamsPossible = contestants.length >= MIN_TEAM_PLAYERS;
    const solo = setup.play === 'SOLO' || !teamsPossible;
    const layout = teamLayout(contestants, setup);
    const { teamCount, teamKeys, teams, unassigned } = layout;
    const nameOf = (id: string) => [...contestants, ...players].find((p) => p.id === id)?.name || '?';

    // ---- Auf Fernseher spielen ----
    // Beim Sortieren nur lokal: RosterPanel meldet jede übersprungene Zeile, gespeichert wird beim Loslassen.
    const [draggedRoster, setDraggedRoster] = useState<RosterEntry[] | null>(null);
    const fullRoster = draggedRoster ?? seedRoster(setup.roster, players);
    // Der feste Moderator spielt nicht mit, bleibt aber gespeichert: bei „Handy wird weitergegeben“ ist er wieder dabei.
    const benched = (id: string | null) => !setup.handOver && !!id && id === setup.moderatorId;
    const changeRoster = (next: RosterEntry[], save: boolean) => {
        if (!isHost) return;
        const all = [...next, ...fullRoster.filter((r) => benched(r.userId))];
        setDraggedRoster(save ? null : all);
        if (save) updateSetup('roster', all);
    };
    const sides: Record<string, string[]> = solo ? Object.fromEntries(contestants.map((p) => [p.id, [p.id]])) : teams;
    const gaps = buzzerGaps({ sides, playerIds: players.map((p) => p.id), tvId: setup.tvId, moderatorId: setup.moderatorId })
        .map((k) => (solo ? nameOf(k) : `Team ${TEAMS[k]?.label}`));

    // Lokal tippen, erst beim Verlassen speichern: sonst ginge jeder Tastendruck als Patch raus.
    const [secondsText, setSecondsText] = useState<string | null>(null);

    let blockReason: string | null = null;
    if (CATEGORIES.length < BOARD_SIZE) blockReason = `Noch nicht genug Fragen: Es braucht ${BOARD_SIZE} Kategorien, vorhanden sind ${CATEGORIES.length}.`;
    else if (setup.tv && (!setup.tvId || !setup.moderatorId)) blockReason = 'Wähle ein Fernseher-Handy und ein Moderator-Handy.';
    else if (contestants.length < 2) blockReason = 'Ihr braucht mindestens 2 Mitspieler (ohne Moderator).';
    else if (setup.categories.length < BOARD_SIZE) blockReason = `Wähle mindestens ${BOARD_SIZE} Kategorien.`;
    else if (!solo && unassigned.length > 0) blockReason = `Noch nicht in einem Team: ${unassigned.map(nameOf).join(', ')} — „Neu mischen“ oder antippen.`;
    else if (!solo && teamKeys.some((k: string) => teams[k].length < 2)) blockReason = 'Jedes Team braucht mindestens 2 Personen.';
    else if (setup.tv && setup.steal === 'BUZZ' && gaps.length > 0) blockReason = `Noch kein Handy zum Buzzern: ${gaps.join(', ')} — nötig ist ein Handy in der Lobby, das nicht Fernseher oder Moderator ist. Sonst „Reinrufen“ wählen oder aus der Mitspielerliste nehmen.`;

    const commitSeconds = () => {
        if (secondsText == null) return;
        // Leer gelassen: Der alte Wert bleibt.
        if (secondsText) updateSetup('seconds', effectiveSetup({ seconds: Number(secondsText) }, []).seconds);
        setSecondsText(null);
    };

    return (
        <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center p-4 sm:p-6 relative">
            <h2 className="text-4xl font-bold mb-2 text-amber-400 mt-12 text-center">Jeopardy</h2>
            <p className="text-slate-400 mb-6 text-center max-w-md">
                5 Kategorien, Fragen von 100 bis 500 Punkten — je schwerer, desto mehr Punkte.
            </p>

            {!isHost && <p className="text-slate-500 text-sm mb-4">Live-Ansicht – der Host nimmt die Einstellungen vor.</p>}
            <fieldset disabled={!isHost} className={`w-full max-w-2xl ${!isHost ? 'opacity-60' : ''}`}>
                <div className="w-full bg-slate-800 rounded-3xl p-5 sm:p-6 border border-slate-700 shadow-xl">
                    <h3 className="text-xl font-bold mb-5 flex items-center gap-2">
                        <Settings size={20} className="text-amber-400" /> Spieleinstellungen
                    </h3>

                    <div role="group" aria-label="Auf Fernseher spielen">
                        <Section title="Auf Fernseher spielen" hint="Ein Handy zeigt das Brett auf dem Fernseher, eines bedient alles. Gäste ohne Handy können mitspielen. Gespielt wird der Reihe nach, ohne Daily Double.">
                            <Chips options={ON_OFF} value={setup.tv} onChange={(v: boolean) => updateSetup('tv', v)} active={ACCENT} />
                        </Section>
                    </div>

                    {setup.tv ? (
                        <>
                            <DevicePickers
                                players={players}
                                tvId={setup.tvId}
                                moderatorId={setup.moderatorId}
                                onAssign={(next) => { updateSetup('tvId', next.tvId); updateSetup('moderatorId', next.moderatorId); }}
                            />
                            <Section
                                title="Moderation"
                                hint={setup.handOver
                                    ? 'Alle spielen mit. Ist das eigene Team dran, gibt man das Moderator-Handy jemand anderem.'
                                    : 'Wem das Moderator-Handy gehört, der moderiert und spielt nicht mit.'}
                            >
                                <Chips options={[[false, 'Fester Moderator'], [true, 'Handy wird weitergegeben']]} value={setup.handOver} onChange={(v: boolean) => updateSetup('handOver', v)} active={ACCENT} />
                            </Section>
                        </>
                    ) : (
                        <>
                            <Section title="Spielmodus" hint={MODE_OPTIONS.find(([k]) => k === setup.mode)?.[2]}>
                                <Chips options={MODE_OPTIONS} value={setup.mode} onChange={(v: string) => updateSetup('mode', v)} active={ACCENT} />
                            </Section>

                            <Section
                                title="Moderator"
                                hint={setup.moderatorId
                                    ? `${nameOf(setup.moderatorId)} spielt nicht mit, sieht alle Lösungen, wertet die Antworten und kann Punkte ändern.`
                                    : 'Ohne Moderator wertet der Host. Antwortet sein Team, wertet jemand aus dem nächsten Team.'}
                            >
                                <Chips
                                    options={[['', 'Keiner'], ...players.map((p) => [p.id, p.name])]}
                                    value={setup.moderatorId ?? ''}
                                    onChange={(v: string) => updateSetup('moderatorId', v || null)}
                                    active={ACCENT}
                                />
                            </Section>
                        </>
                    )}

                    {setup.tv && (
                        <div className="mb-4">
                            <RosterPanel
                                roster={fullRoster.filter((r) => !benched(r.userId))}
                                players={players.filter((p) => !benched(p.id))}
                                myUserId={me}
                                onChange={changeRoster}
                                hint={solo ? 'In dieser Reihenfolge seid ihr dran.' : 'Die Reihenfolge der Teams wird ausgelost.'}
                                badgeOf={(r: RosterEntry) => (r.userId && r.userId === setup.tvId ? 'Fernseher-Handy' : r.userId && r.userId === setup.moderatorId ? 'Moderator-Handy' : null)}
                            />
                        </div>
                    )}

                    <Section title="Wer spielt?" hint={teamsPossible ? null : `Teams gibt es erst ab ${MIN_TEAM_PLAYERS} Mitspielern.`}>
                        {teamsPossible && (
                            <Chips options={[['SOLO', 'Jeder gegen jeden'], ['TEAMS', 'Teams']]} value={setup.play} onChange={(v: string) => updateSetup('play', v)} active={ACCENT} />
                        )}
                    </Section>

                    {solo && setup.tv ? null : solo ? (
                        <Section title="Mitspieler" hint={null}>
                            <div className="flex flex-wrap gap-2">
                                {contestants.map((p) => <span key={p.id} className="px-3 py-1.5 rounded-xl bg-slate-800 text-sm">{p.name}</span>)}
                            </div>
                        </Section>
                    ) : (
                        <TeamSection players={contestants} layout={layout} isHost={isHost} updateSetup={updateSetup} accent={ACCENT} />
                    )}

                    {setup.tv && <StealPicker steal={setup.steal} gaps={gaps} onChange={(v) => updateSetup('steal', v)} />}

                    <Section title="Antwortzeit pro Frage (Sekunden)" hint="Zwischen 5 und 300 Sekunden. Ist die Zeit um, entscheidet die Person, die wertet, ob die Antwort noch rechtzeitig kam.">
                        <input
                            type="number"
                            inputMode="numeric"
                            min={5}
                            max={300}
                            aria-label="Antwortzeit in Sekunden"
                            value={secondsText ?? String(setup.seconds)}
                            onChange={(e) => setSecondsText(e.target.value)}
                            onBlur={commitSeconds}
                            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                            className="w-28 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xl font-bold tabular-nums"
                        />
                    </Section>

                    {!setup.tv && <div className="grid sm:grid-cols-2 gap-x-4">
                        <Section title="Daily Double" hint="Ein verdecktes Feld: nur das wählende Team antwortet, mit selbst gewähltem Einsatz.">
                            <Chips options={ON_OFF} value={setup.dailyDouble} onChange={(v: boolean) => updateSetup('dailyDouble', v)} active={ACCENT} />
                        </Section>
                        {setup.mode === 'BUZZER' && (
                            <Section title="Minuspunkte bei falscher Antwort" hint={null}>
                                <Chips options={ON_OFF} value={setup.negative} onChange={(v: boolean) => updateSetup('negative', v)} active={ACCENT} />
                            </Section>
                        )}
                    </div>}

                    {CATEGORIES.length > 0 && (
                        <Section title={`Kategorien (${setup.categories.length} gewählt, ${BOARD_SIZE} kommen aufs Brett)`} hint={null}>
                            <MultiChips
                                options={CATEGORIES.map((c) => [c.id, c.name])}
                                values={setup.categories}
                                onChange={(v: string[]) => updateSetup('categories', v)}
                                active={ACCENT}
                            />
                        </Section>
                    )}

                    {blockReason && <p className="text-sm text-amber-400 mb-4">{blockReason}</p>}

                    <button
                        onClick={() => onStart({ ...setup, play: solo ? 'SOLO' : 'TEAMS', teamCount, teams })}
                        disabled={!!blockReason}
                        className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-500 text-white font-bold py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2"
                    >
                        <ArrowRight size={18} /> Spiel starten
                    </button>
                </div>
            </fieldset>
        </div>
    );
}
