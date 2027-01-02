/* =====================================================================
 *  Imposter auf EINEM Handy ("pass the phone").
 *
 *  Der komplette Rundenablauf laeuft auf dem Geraet des Hosts. Alle anderen
 *  Lobby-Mitglieder sehen nur "Spiel laeuft...".
 *
 *  Zustandshaltung: lokaler State ZUERST, Server hinterher.
 *  Jeder Schritt setzt sofort den React-State (damit ein weitergereichtes
 *  Handy nicht auf einen Roundtrip wartet) und spiegelt ihn danach nach
 *  gameState.sd. Beim Mounten wird der lokale State aus gameState.sd
 *  vorbelegt -- laedt der Host mitten in der Runde neu, geht es genau dort
 *  weiter. Der Host bleibt waehrend der Runde die Wahrheit; die Serverkopie
 *  ist reine Wiederherstellung.
 *
 *  gameState.sd = { step, roster, round, revealIndex, revealStage,
 *                   votedOutKey, sessionUsed, summary }
 *  gameState.phase = 'SETUP' | 'SINGLE_RUNNING'  -- daran haengt der
 *  Nicht-Host-Schirm und die Weiche in ImposterEngine.jsx.
 *
 *  Dass damit auch das Geheimwort bei allen Clients liegt, ist bewusst in
 *  Kauf genommen (Freundes-/Familienkreis) -- genau wie im Mehrgeraete-Modus.
 *
 *  FALLE: Ein Patch mit status 'LOBBY_WAITING' beendet die games-Zeile und
 *  wirft gameState weg -- deshalb fassen "Naechste Runde" und "Einstellungen
 *  aendern" die Lobby nie an, damit die Mitspielerliste erhalten bleibt.
 * ===================================================================== */

import React, { useState } from 'react';
import { Crown, VenetianMask } from 'lucide-react';

import { doc, updateDoc, arrayUnion } from '../lib/firestoreBridge';
import GameHeader from '../components/GameHeader';
import HoldCard from '../components/HoldCard';
import RosterPanel from '../components/RosterPanel';
import ImposterSetup from './ImposterSetup';
import { CardFace, GO, GuessScreen, NextRound, RedealButton, ResultScreen, Screen } from './ImposterScreens';
import { buildWordPool, calculateImposterPoints, drawRound } from './imposterWords';
import { seedRoster } from '../utils/roster';

export default function ImposterSingleDevice({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby }) {
    const { gameState, players, id: lobbyCode, customImposterWords = [], usedImposterWords = [] } = lobby;
    const settings = gameState.settings || {};
    // Gespiegelter Fortschritt. Wird NUR beim Mounten gelesen (Wiederherstellung
    // nach einem Reload) -- waehrend der Runde fuehrt der lokale State.
    const saved = gameState.sd || {};

    // Alle Hooks ganz oben -- die Phasen sind bedingte Returns (Engine-Konvention).
    const [localStep, setStep] = useState(saved.step || 'SETUP');
    const [localRoster, setRoster] = useState(() => seedRoster(saved.roster, players));
    const [round, setRound] = useState(saved.round || null);
    const [revealIndex, setRevealIndex] = useState(saved.revealIndex || 0);
    const [revealStage, setRevealStage] = useState(saved.revealStage || 'HANDOFF');
    const [votedOutKey, setVotedOutKey] = useState(saved.votedOutKey || null);
    const [sessionUsed, setSessionUsed] = useState(saved.sessionUsed || []);
    const [wordShown, setWordShown] = useState(false);   // nur lokal: nach einem Reload tippt der Host noch einmal
    const [summary, setSummary] = useState(saved.summary || null);

    // Mitspieler sehen in den Einstellungen immer den gespeicherten Stand, der lokale State gehört dem Host.
    const watching = !isHost && gameState.phase === 'SETUP';
    const step = watching ? saved.step || 'SETUP' : localStep;
    const roster = watching ? seedRoster(saved.roster, players) : localRoster;

    // ---------------------------------------------------------
    // NICHT-HOST: das Spiel laeuft woanders
    // ---------------------------------------------------------
    if (!isHost && !(gameState.phase === 'SETUP' && step === 'SETUP')) {
        const list = saved.roster || [];
        const running = gameState.phase === 'SINGLE_RUNNING';
        const statusText = {
            REVEAL: `Karten werden aufgedeckt (${Math.min((saved.revealIndex || 0) + 1, list.length || 1)} von ${list.length})`,
            ORDER: 'Die Reihenfolge steht – die Diskussion läuft',
            VOTE: 'Es wird abgestimmt',
            GUESS: 'Der Imposter darf raten',
            RESULT: 'Runde vorbei – der Host macht weiter'
        }[saved.step];
        return (
            <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8">
                <GameHeader isHost={false} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} />

                <div className="max-w-md mx-auto mt-12 bg-slate-800 rounded-3xl p-8 border border-slate-700 shadow-xl text-center">
                    <VenetianMask size={56} className="mx-auto text-emerald-400 mb-4" />
                    <h2 className="text-2xl font-bold">{running ? 'Spiel läuft...' : 'Der Host richtet ein...'}</h2>
                    <p className="text-slate-400 text-sm mt-3">
                        Imposter läuft diese Runde auf einem einzigen Handy. Schau auf das Gerät des Hosts.
                    </p>
                    {running && statusText && (
                        <p className="text-emerald-400 text-sm font-bold mt-4">{statusText}</p>
                    )}
                    <div className="flex justify-center gap-1.5 mt-6">
                        {[0, 1, 2].map(i => (
                            <span
                                key={i}
                                className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"
                                style={{ animationDelay: `${i * 150}ms` }}
                            />
                        ))}
                    </div>

                    {list.length > 0 && (
                        <div className="mt-8 bg-slate-900 rounded-2xl p-4 border border-slate-700 text-left">
                            <p className="text-xs uppercase font-bold tracking-widest text-slate-500 mb-3">Mitspieler</p>
                            <ol className="space-y-1.5">
                                {list.map((r, i) => (
                                    <li key={r.key} className="text-sm text-slate-300 flex gap-2">
                                        <span className="text-slate-600 w-4 text-right shrink-0">{i + 1}.</span>
                                        <span className="[overflow-wrap:anywhere]">{r.name}</span>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    // ---------------------------------------------------------
    // ABGELEITETE WERTE
    // ---------------------------------------------------------
    const wordPool = buildWordPool(settings.selectedCategories, customImposterWords);
    const scoringOn = !!lobby.settings?.globalLeaderboard;
    const isLobbyMember = (userId) => !!userId && players.some(p => p.id === userId);
    const nameOf = (key) => roster.find(r => r.key === key)?.name || 'Unbekannt';

    /**
     * Fortschritt nach gameState.sd spiegeln. Wird immer NACH dem lokalen
     * setState aufgerufen -- die Anzeige wartet nie auf den Roundtrip.
     * `extra` nimmt Keys ausserhalb von sd auf (phase, players, ...).
     */
    const persist = async (fields, extra = {}) => {
        const patch = { ...extra };
        Object.entries(fields).forEach(([key, value]) => {
            patch[`gameState.sd.${key}`] = value;
        });
        await updateDoc(doc(db, 'lobbies', lobbyCode), patch);
    };

    // Zurueck auf Mehrgeraete. Die Phase muss mit zurueckgesetzt werden: nach
    // einem Reload waehrend der Runde steht dort noch 'SINGLE_RUNNING', und
    // darauf greift auch die Weiche in ImposterEngine.jsx.
    const switchToMultiDevice = async () => {
        await updateDoc(doc(db, 'lobbies', lobbyCode), {
            'gameState.settings': { ...settings, mode: 'MULTI' },
            'gameState.phase': 'SETUP'
        });
    };

    // ---------------------------------------------------------
    // MITSPIELERLISTE
    // ---------------------------------------------------------
    const applyRoster = (next, save = true) => {
        if (!isHost) return;
        setRoster(next);
        if (save) persist({ roster: next });
    };

    // ---------------------------------------------------------
    // RUNDENSTART
    // ---------------------------------------------------------
    const startRound = async () => {
        if (!isHost) return;
        if (roster.length < 3 || wordPool.length === 0) return;

        const nextRound = {
            ...drawRound({
                playerKeys: roster.map((r) => r.key),
                settings,
                pool: wordPool,
                used: [...usedImposterWords, ...sessionUsed],   // lobbyweit und in dieser Sitzung
            }),
            startIndex: Math.floor(Math.random() * roster.length)   // wer anfaengt, ist jede Runde neu ausgewuerfelt
        };
        const nextUsed = nextRound.word ? [...sessionUsed, nextRound.word] : sessionUsed;

        setRound(nextRound);
        setSessionUsed(nextUsed);
        setRevealIndex(0);
        setRevealStage('HANDOFF');
        setVotedOutKey(null);
        setSummary(null);
        setWordShown(false);
        setStep('REVEAL');

        await persist(
            {
                step: 'REVEAL',
                roster,
                round: nextRound,
                revealIndex: 0,
                revealStage: 'HANDOFF',
                votedOutKey: null,
                sessionUsed: nextUsed,
                summary: null
            },
            { 'gameState.phase': 'SINGLE_RUNNING' }
        );
    };

    // ---------------------------------------------------------
    // ERGEBNIS: Punkte verteilen (nur hier, nie in einem Effekt --
    // sonst koennte eine Neuberechnung doppelt gutschreiben)
    // ---------------------------------------------------------
    const finishRound = async (guessedCorrect = false) => {
        const points = calculateImposterPoints(
            roster.map((entry) => entry.key),
            round.imposterKeys,
            votedOutKey,
            guessedCorrect
        );
        const caught = round.imposterKeys.includes(votedOutKey);
        const allImposters = round.imposterKeys.length === roster.length;
        const delta = new Map();

        if (scoringOn) {
            roster.forEach((entry) => {
                if (isLobbyMember(entry.userId) && points[entry.key] > 0) {
                    delta.set(entry.userId, points[entry.key]);
                }
            });
        }

        const extra = {
            ...(round.word && { usedImposterWords: arrayUnion(round.word) }),
        };
        if (delta.size > 0) {
            // Der Server spiegelt players[].globalScore absolut nach
            // lobby_members.score -- wie in den anderen vier Engines.
            extra.players = players.map(p => ({
                ...p,
                globalScore: (p.globalScore ?? 0) + (delta.get(p.id) ?? 0)
            }));
        }

        const nextSummary = {
            caught,
            guessedCorrect: caught ? guessedCorrect : null,
            allImposters,
            votedOutKey,
            entries: roster
                .filter(r => delta.has(r.userId))
                .map(r => ({ key: r.key, name: r.name, points: delta.get(r.userId) }))
        };
        setSummary(nextSummary);
        setStep('RESULT');

        await persist({ step: 'RESULT', summary: nextSummary }, extra);
    };

    const backToSetup = async () => {
        setStep('SETUP');
        await persist({ step: 'SETUP', roster }, { 'gameState.phase': 'SETUP' });
    };

    const resolveSelection = async () => {
        if (!votedOutKey) return;
        const caught = round.imposterKeys.includes(votedOutKey);
        const allImposters = round.imposterKeys.length === roster.length;
        if (caught && !allImposters) {
            setStep('GUESS');
            await persist({ step: 'GUESS' });
            return;
        }
        await finishRound(false);
    };

    // ---------------------------------------------------------
    // RENDERING: SETUP
    // ---------------------------------------------------------
    if (step === 'SETUP') {
        return (
            <ImposterSetup
                lobby={lobby}
                isHost={isHost}
                people={roster.length}
                onSwitchMode={switchToMultiDevice}
                onStart={startRound}
                roster={(
                    <RosterPanel
                        roster={roster}
                        players={players}
                        myUserId={user.uid}
                        onChange={applyRoster}
                        hint="In dieser Reihenfolge geht das Handy herum."
                    />
                )}
            />
        );
    }

    // Ohne Runde gibt es nichts zu rendern (z.B. nach einem Reload mitten im Spiel).
    if (!round) {
        return (
            <Screen actions={<button type="button" onClick={backToSetup} className={GO}>Zu den Einstellungen</button>}>
                <p className="my-auto text-lg text-slate-300">Die Runde ist nicht mehr verfügbar.</p>
            </Screen>
        );
    }

    const redeal = <RedealButton onRedeal={startRound} />;

    // ---------------------------------------------------------
    // RENDERING: KARTEN ANSEHEN (Handy wandert)
    // ---------------------------------------------------------
    const current = step === 'REVEAL' && roster[revealIndex];
    if (current) {
        const next = roster[revealIndex + 1];
        // Erst schauen, dann weitergeben: Ein versehentlicher Doppeltipp überspringt niemanden.
        const seen = revealStage === 'SHOWN';
        const passOn = () => {
            if (next) setRevealIndex(revealIndex + 1); else setStep('ORDER');
            setRevealStage('HANDOFF');
            persist({ step: next ? 'REVEAL' : 'ORDER', revealIndex: next ? revealIndex + 1 : revealIndex, revealStage: 'HANDOFF' });
        };
        return (
            <Screen actions={(
                <>
                    <button type="button" onClick={passOn} disabled={!seen} className={`${GO} py-2 [overflow-wrap:anywhere]`}>
                        {next ? `Weitergeben an ${next.name}` : 'Alle haben geschaut'}
                    </button>
                    {redeal}
                </>
            )}
            >
                <div>
                    <p className="text-slate-300">Gib das Handy an ({revealIndex + 1} von {roster.length})</p>
                    <h2 className="font-display text-4xl font-extrabold [overflow-wrap:anywhere]">{current.name}</h2>
                </div>
                <HoldCard
                    key={current.key}
                    label="Deine Karte"
                    onSeen={() => { if (!seen) { setRevealStage('SHOWN'); persist({ revealStage: 'SHOWN' }); } }}
                >
                    <CardFace imposter={round.imposterKeys.includes(current.key)} mode={settings.imposterHint} round={round} />
                </HoldCard>
            </Screen>
        );
    }

    // ---------------------------------------------------------
    // RENDERING: REIHENFOLGE & STARTSPIELER
    // ---------------------------------------------------------
    if (step === 'ORDER' || step === 'REVEAL') {
        const starter = roster[round.startIndex] || roster[0];
        return (
            <Screen actions={(
                <>
                    <button type="button" onClick={() => { setStep('VOTE'); persist({ step: 'VOTE' }); }} className={GO}>Abstimmung öffnen</button>
                    {redeal}
                </>
            )}
            >
                <div>
                    <Crown size={40} className="mx-auto mb-1 text-yellow-400" />
                    <p className="text-slate-300">Es beginnt</p>
                    <h2 className="font-display text-4xl font-extrabold [overflow-wrap:anywhere]">{starter.name}</h2>
                    <p className="mt-2 text-slate-300">Sagt reihum ein passendes Wort.</p>
                </div>
                <ol className="space-y-2 text-left">
                    {roster.map((r, i) => (
                        <li key={r.key} className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 ${r === starter ? 'border-yellow-400' : 'border-slate-700'}`}>
                            <span className="w-5 text-center text-slate-400">{i + 1}</span>
                            <span className="min-w-0 flex-1 font-bold [overflow-wrap:anywhere]">{r.name}</span>
                            {r === starter && <Crown size={18} className="shrink-0 text-yellow-400" aria-label="beginnt" />}
                        </li>
                    ))}
                </ol>
            </Screen>
        );
    }

    // ---------------------------------------------------------
    // RENDERING: ABSTIMMUNG (der Host traegt das Ergebnis ein)
    // ---------------------------------------------------------
    if (step === 'VOTE') {
        return (
            <Screen actions={<button type="button" onClick={resolveSelection} disabled={!votedOutKey} className={GO}>Auflösen</button>}>
                <div>
                    <h2 className="font-display text-4xl font-extrabold">Wen habt ihr gewählt?</h2>
                    <p className="mt-2 text-slate-300">Zählt bis drei und zeigt alle gleichzeitig auf eine Person.</p>
                </div>
                <div className="space-y-2.5">
                    {roster.map((r) => (
                        <button
                            key={r.key}
                            type="button"
                            aria-pressed={votedOutKey === r.key}
                            onClick={() => { setVotedOutKey(r.key); persist({ votedOutKey: r.key }); }}
                            className={`min-h-14 w-full rounded-2xl border-2 px-3 text-lg font-bold [overflow-wrap:anywhere] ${votedOutKey === r.key ? 'border-emerald-300 bg-emerald-700' : 'border-slate-600 bg-slate-800'}`}
                        >
                            {r.name}
                        </button>
                    ))}
                </div>
            </Screen>
        );
    }

    if (step === 'GUESS') {
        return (
            <GuessScreen
                name={nameOf(votedOutKey)}
                word={round.word}
                shown={wordShown}
                isHost
                onShow={() => setWordShown(true)}
                onResult={finishRound}
            />
        );
    }

    if (step === 'RESULT') {
        return (
            <ResultScreen
                round={round}
                mode={settings.imposterHint}
                people={roster}
                imposters={round.imposterKeys}
                votedOut={summary?.votedOutKey}
                caught={summary?.caught}
                guessedCorrect={summary?.guessedCorrect}
                points={summary?.entries ?? []}
                actions={(
                    <NextRound
                        onNext={startRound}
                        onSettings={backToSetup}
                        onFinish={() => updateLobbyStatus('LOBBY_WAITING', null, { gameState: {} })}
                    />
                )}
            />
        );
    }

    return null;
}
