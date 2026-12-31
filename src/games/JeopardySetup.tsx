import { useState } from 'react';
import SetupShell, { AllOrNone, Choice, MoreRules, SecondsChoice, SetupSection } from '../components/SetupShell';
import { TeamSection } from './ActivitySetup';
import { teamLayout } from './activityUi';
import { DevicePickers, StealPicker } from './JeopardyDevices';
import { BOARD_SIZE, CATEGORIES, buzzerGaps, contestantsOf, effectiveSetup, rosterOf, type Setup } from './jeopardyLogic';
import RosterPanel from '../components/RosterPanel';
import type { RosterEntry } from '../utils/roster';
import { TEAM_INFO } from './activityUi';
import type { LobbyPlayer } from '../lib/legacyPatch';

const ACCENT = 'bg-amber-700 text-white';
const SECOND_OPTIONS = [15, 30, 60, 90];
const MIN_TEAM_PLAYERS = 4;
const MODE_OPTIONS = [
    ['TURNS', 'Der Reihe nach', 'Teams wählen reihum. Richtig: volle Punkte. Falsch: minus die Hälfte, dann haben die anderen Teams 5 Sekunden zum Buzzern. Wer zuerst buzzert, antwortet (± die Hälfte), bei falsch das nächste Team in der Buzz-Reihenfolge.'],
    ['BUZZER', 'Buzzer', 'Alle buzzern bei jeder Frage. Wer zuerst drückt, antwortet. Wer richtig liegt, wählt das nächste Feld.'],
] as const;
const ON_OFF = [[true, 'An'], [false, 'Aus']] as const;
const PLAY_OPTIONS = [['SOLO', 'Jeder gegen jeden'], ['TEAMS', 'Teams']] as const;
const HAND_OVER_OPTIONS = [[false, 'Fester Moderator'], [true, 'Handy wird weitergegeben']] as const;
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
    const fullRoster = draggedRoster ?? rosterOf(setup, players);
    // Der feste Moderator spielt nicht mit, bleibt aber gespeichert: bei „Handy wird weitergegeben“ ist er wieder dabei.
    const benched = (id: string | null) => !setup.handOver && !!id && id === setup.moderatorId;
    const changeRoster = (next: RosterEntry[], save: boolean) => {
        if (!isHost) return;
        const all = [...next, ...fullRoster.filter((r) => benched(r.userId))];
        setDraggedRoster(save ? null : all);
        if (!save) return;
        updateSetup('roster', all);
        updateSetup('out', players.filter((p) => !all.some((r) => r.userId === p.id)).map((p) => p.id));
    };
    const sides: Record<string, string[]> = solo ? Object.fromEntries(contestants.map((p) => [p.id, [p.id]])) : teams;
    const gaps = buzzerGaps({ sides, playerIds: players.map((p) => p.id), tvId: setup.tvId, moderatorId: setup.moderatorId })
        .map((k) => (solo ? nameOf(k) : `Team ${TEAMS[k]?.label}`));

    // Der einzige Gegner kennt die Lösung, das Spiel lässt das Abstauben dann weg (JeopardyEngine, `steal`).
    const noSteal = setup.tv && solo && setup.handOver && contestants.length < 3;

    let blockReason: string | null = null;
    if (CATEGORIES.length < BOARD_SIZE) blockReason = `Noch nicht genug Fragen: Es braucht ${BOARD_SIZE} Kategorien, vorhanden sind ${CATEGORIES.length}.`;
    else if (setup.tv && (!setup.tvId || !setup.moderatorId)) blockReason = 'Wähle ein Fernseher-Handy und ein Moderator-Handy.';
    else if (contestants.length < 2) blockReason = 'Ihr braucht mindestens 2 Mitspieler (ohne Moderator).';
    else if (setup.categories.length < BOARD_SIZE) blockReason = `Wähle mindestens ${BOARD_SIZE} Kategorien.`;
    else if (!solo && unassigned.length > 0) blockReason = `Noch nicht in einem Team: ${unassigned.map(nameOf).join(', ')} — „Neu mischen“ oder antippen.`;
    else if (!solo && teamKeys.some((k: string) => teams[k].length < 2)) blockReason = 'Jedes Team braucht mindestens 2 Personen.';
    else if (setup.tv && !noSteal && setup.steal === 'BUZZ' && gaps.length > 0) blockReason = `Noch kein Handy zum Buzzern: ${gaps.join(', ')}. Wähle unter „Weitere Regeln“ „Reinrufen“ oder nimm sie aus der Mitspielerliste.`;

    const choose = (key: keyof Setup) => (value: unknown) => updateSetup(key, value);

    return (
        <SetupShell
            game="JEOPARDY"
            accent={ACCENT}
            isHost={isHost}
            blockReason={blockReason}
            onStart={() => onStart({ ...setup, play: solo ? 'SOLO' : 'TEAMS', teamCount, teams })}
        >
            <SetupSection title="Auf Fernseher spielen" hint="Ein Handy zeigt das Brett auf dem Fernseher, eines bedient alles. Gäste ohne Handy können mitspielen. Gespielt wird der Reihe nach, ohne Daily Double.">
                <Choice options={ON_OFF} value={setup.tv} onChange={choose('tv')} accent={ACCENT} />
            </SetupSection>

            {setup.tv ? (
                <>
                    <DevicePickers
                        players={players}
                        tvId={setup.tvId}
                        moderatorId={setup.moderatorId}
                        onAssign={(next) => { updateSetup('tvId', next.tvId); updateSetup('moderatorId', next.moderatorId); }}
                    />
                    <SetupSection
                        title="Moderation"
                        hint={setup.handOver
                            ? 'Alle spielen mit. Ist das eigene Team dran, gibt man das Moderator-Handy jemand anderem.'
                            : 'Wem das Moderator-Handy gehört, der moderiert und spielt nicht mit.'}
                    >
                        <Choice options={HAND_OVER_OPTIONS} value={setup.handOver} onChange={choose('handOver')} accent={ACCENT} />
                    </SetupSection>
                    <div className="py-5">
                        <RosterPanel
                            roster={fullRoster.filter((r) => !benched(r.userId))}
                            players={players.filter((p) => !benched(p.id))}
                            myUserId={me}
                            onChange={changeRoster}
                            hint={solo ? 'In dieser Reihenfolge seid ihr dran.' : 'Die Reihenfolge der Teams wird ausgelost.'}
                            badgeOf={(r: RosterEntry) => (r.userId && r.userId === setup.tvId ? 'Fernseher-Handy' : r.userId && r.userId === setup.moderatorId ? 'Moderator-Handy' : null)}
                        />
                    </div>
                </>
            ) : (
                <>
                    <SetupSection title="Spielmodus" hint={MODE_OPTIONS.find(([k]) => k === setup.mode)?.[2]}>
                        <Choice options={MODE_OPTIONS} value={setup.mode} onChange={choose('mode')} accent={ACCENT} />
                    </SetupSection>
                    <SetupSection
                        title="Moderator"
                        hint={setup.moderatorId
                            ? `${nameOf(setup.moderatorId)} spielt nicht mit, sieht alle Lösungen, wertet die Antworten und kann Punkte ändern.`
                            : 'Ohne Moderator wertet der Host. Antwortet sein Team, wertet jemand aus dem nächsten Team.'}
                    >
                        <Choice
                            options={[['', 'Keiner'] as const, ...players.map((p) => [p.id, p.name] as const)]}
                            value={setup.moderatorId ?? ''}
                            onChange={(v: string) => updateSetup('moderatorId', v || null)}
                            accent={ACCENT}
                        />
                    </SetupSection>
                </>
            )}

            <SetupSection title="Wer spielt?" hint={teamsPossible ? null : `Jeder gegen jeden, Teams gibt es ab ${MIN_TEAM_PLAYERS} Mitspielern.`}>
                {teamsPossible && <Choice options={PLAY_OPTIONS} value={setup.play} onChange={choose('play')} accent={ACCENT} />}
            </SetupSection>

            {!solo && <TeamSection players={contestants} layout={layout} isHost={isHost} updateSetup={updateSetup} accent={ACCENT} />}

            <SetupSection
                title={`Kategorien (${setup.categories.length})`}
                hint={`${BOARD_SIZE} davon kommen aufs Brett.`}
                action={<AllOrNone all={CATEGORIES.map((c) => c.id)} value={setup.categories} onChange={choose('categories')} />}
            >
                <Choice grid options={CATEGORIES.map((c) => [c.id, c.name] as const)} value={setup.categories} onChange={choose('categories')} accent={ACCENT} />
            </SetupSection>

            <MoreRules>
                {noSteal && <SetupSection title="Abstauben nach falscher Antwort" hint="Zu zweit mit wanderndem Handy gibt es kein Abstauben: Der Gegner hält die Lösung in der Hand." />}
                {setup.tv && !noSteal && <StealPicker steal={setup.steal} gaps={gaps} onChange={choose('steal')} />}

                <SetupSection title="Antwortzeit pro Frage" hint="Ist die Zeit um, entscheidet die Person, die wertet, ob die Antwort noch rechtzeitig kam.">
                    <SecondsChoice options={SECOND_OPTIONS} value={setup.seconds} min={5} max={300} onChange={choose('seconds')} accent={ACCENT} />
                </SetupSection>

                {!setup.tv && (
                    <SetupSection title="Daily Double" hint="Ein verdecktes Feld: Nur das wählende Team antwortet, mit selbst gewähltem Einsatz.">
                        <Choice options={ON_OFF} value={setup.dailyDouble} onChange={choose('dailyDouble')} accent={ACCENT} />
                    </SetupSection>
                )}
                {setup.mode === 'BUZZER' && (
                    <SetupSection title="Minuspunkte bei falscher Antwort">
                        <Choice options={ON_OFF} value={setup.negative} onChange={choose('negative')} accent={ACCENT} />
                    </SetupSection>
                )}
            </MoreRules>
        </SetupShell>
    );
}
