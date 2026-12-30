/* =====================================================================
 *  Werwolf auf EINEM Handy.
 *
 *  Erst wandert das Handy fuer die Rollenvergabe durch die Runde, danach
 *  behaelt es der Erzaehler und wird durch Naechte und Tage gefuehrt. Alle
 *  anderen Lobby-Mitglieder sehen nur "Spiel laeuft...".
 *
 *  Zustandshaltung wie bei Imposter: lokaler State ZUERST (kein Roundtrip
 *  pro Tastendruck), danach Spiegelung nach gameState.sd. Beim Mounten wird
 *  der lokale State daraus vorbelegt -- laedt der Host mitten im Spiel neu,
 *  geht es genau dort weiter.
 *
 *  gameState.sd = { step, roster, narratorKey, roleCounts, rules,
 *                   revealIndex, revealStage, game }
 *  gameState.phase = 'SETUP' | 'SINGLE_RUNNING'
 *
 *  FALLE: Ein Patch mit status 'LOBBY_WAITING' beendet die games-Zeile und
 *  wirft gameState weg -- "Neues Spiel" fasst die Lobby deshalb nie an,
 *  damit Mitspielerliste und Rollenverteilung erhalten bleiben.
 * ===================================================================== */

import React, { useState } from 'react';
import { Moon, Skull, Heart, Crown, Trophy, Smartphone, Check, Ghost } from 'lucide-react';

import { doc, updateDoc } from '../lib/firestoreBridge';
import GameHeader from '../components/GameHeader';
import RosterPanel from '../components/RosterPanel';
import { WERWOLF_ROLES } from '../constants/gameData';
import { shuffleArray } from '../utils/helpers';
import { seedRoster } from '../utils/roster';
import WerwolfNarrator from './WerwolfNarrator';
import { DEFAULT_RULES, newGame } from './werwolfLogic';

const EMPTY_COUNTS = {
    WERWOLF: 0, DORFBEWOHNER: 0, SEHERIN: 0, HEXE: 0, AMOR: 0, JAEGER: 0, KLEINES_MAEDCHEN: 0
};

/** Rollenvorschlag fuer n Mitspieler (ohne Erzaehler). Fuellt auf n auf. */
function suggestCounts(n) {
    if (n <= 0) return { ...EMPTY_COUNTS };
    const counts = { ...EMPTY_COUNTS };
    counts.WERWOLF = Math.max(1, Math.floor(n / 4));
    if (n >= 3) counts.SEHERIN = 1;
    if (n >= 5) counts.HEXE = 1;
    if (n >= 6) counts.AMOR = 1;
    if (n >= 7) counts.JAEGER = 1;
    if (n >= 8) counts.KLEINES_MAEDCHEN = 1;

    const used = Object.values(counts).reduce((a, b) => a + b, 0);
    if (used > n) {
        // Zu wenig Leute fuer die Sonderrollen: von hinten wieder abbauen.
        const order = ['KLEINES_MAEDCHEN', 'JAEGER', 'AMOR', 'HEXE', 'SEHERIN'];
        let over = used - n;
        for (const id of order) {
            while (over > 0 && counts[id] > 0) { counts[id] -= 1; over -= 1; }
        }
    }
    counts.DORFBEWOHNER = Math.max(0, n - Object.values(counts).reduce((a, b) => a + b, 0));
    return counts;
}

export default function WerwolfSingleDevice({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby }) {
    const { gameState, players, id: lobbyCode } = lobby;
    const settings = gameState.settings || {};
    const saved = gameState.sd || {};

    // Alle Hooks ganz oben -- die Phasen sind bedingte Returns (Engine-Konvention).
    const [step, setStep] = useState(saved.step || 'SETUP');
    const [roster, setRoster] = useState(() => seedRoster(saved.roster, players));
    const [narratorKey, setNarratorKey] = useState(saved.narratorKey ?? null);
    const [roleCounts, setRoleCounts] = useState(saved.roleCounts || { ...EMPTY_COUNTS });
    const [rules, setRules] = useState(saved.rules || DEFAULT_RULES);
    const [revealIndex, setRevealIndex] = useState(saved.revealIndex || 0);
    const [revealStage, setRevealStage] = useState(saved.revealStage || 'HANDOFF');
    const [game, setGame] = useState(saved.game || null);

    // ---------------------------------------------------------
    // NICHT-HOST: das Spiel laeuft woanders
    // ---------------------------------------------------------
    if (!isHost && !(gameState.phase === 'SETUP' && step === 'SETUP')) {
        const list = saved.roster || [];
        const running = gameState.phase === 'SINGLE_RUNNING';
        const statusText = {
            REVEAL: 'Die Rollen werden verteilt',
            NARRATOR_HANDOFF: 'Das Handy wird an den Erzähler übergeben',
            PLAY: saved.game?.isDay ? `Tag ${saved.game?.dayNumber}` : `Nacht ${saved.game?.dayNumber}`,
            RESULT: 'Das Spiel ist vorbei'
        }[saved.step];

        return (
            <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8">
                <GameHeader isHost={false} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} />

                <div className="max-w-md mx-auto mt-12 bg-slate-800 rounded-3xl p-8 border border-slate-700 shadow-xl text-center">
                    <Moon size={56} className="mx-auto text-indigo-400 mb-4" />
                    <h2 className="text-2xl font-bold">{running ? 'Spiel läuft...' : 'Der Host richtet ein...'}</h2>
                    <p className="text-slate-400 text-sm mt-3">
                        Werwolf läuft diese Runde auf einem einzigen Handy. Schau auf das Gerät des Hosts.
                    </p>
                    {running && statusText && (
                        <p className="text-indigo-300 text-sm font-bold mt-4">{statusText}</p>
                    )}
                    <div className="flex justify-center gap-1.5 mt-6">
                        {[0, 1, 2].map((i) => (
                            <span key={i} className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse"
                                style={{ animationDelay: `${i * 150}ms` }} />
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
                                        {r.key === saved.narratorKey && <span className="text-yellow-500 text-xs">Erzähler</span>}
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
    // ABGELEITETE WERTE & PERSISTENZ
    // ---------------------------------------------------------
    const actors = roster.filter((r) => r.key !== narratorKey);
    const requiredRoles = actors.length;
    const totalRoles = Object.values(roleCounts).reduce((a, b) => a + b, 0);
    const scoringOn = !!lobby.settings?.globalLeaderboard;

    const nameOf = (key) => roster.find((r) => r.key === key)?.name || 'Unbekannt';
    const isLobbyMember = (userId) => !!userId && players.some((p) => p.id === userId);

    const persist = async (fields, extra = {}) => {
        const patch = { ...extra };
        Object.entries(fields).forEach(([key, value]) => { patch[`gameState.sd.${key}`] = value; });
        await updateDoc(doc(db, 'lobbies', lobbyCode), patch);
    };

    const applyRoster = (next, save = true) => {
        setRoster(next);
        // Erzaehler mitziehen, falls er gerade entfernt wurde.
        if (narratorKey && !next.some((r) => r.key === narratorKey)) setNarratorKey(null);
        if (save) persist({ roster: next, narratorKey: next.some((r) => r.key === narratorKey) ? narratorKey : null });
    };

    const switchToMultiDevice = async () => {
        await updateDoc(doc(db, 'lobbies', lobbyCode), {
            'gameState.settings': { ...settings, mode: 'MULTI' },
            'gameState.phase': 'SETUP'
        });
    };

    /** Setzt den Spielzustand lokal und spiegelt ihn. Steht ein Sieger fest, folgt die Siegerehrung. */
    const commitGame = (next) => {
        const nextStep = next.winner ? 'RESULT' : 'PLAY';
        setGame(next);
        setStep(nextStep);
        persist({ game: next, step: nextStep });
    };

    // ---------------------------------------------------------
    // SPIELSTART
    // ---------------------------------------------------------
    const buildPlayerState = () => {
        const pool = [];
        Object.entries(roleCounts).forEach(([roleId, count]) => {
            for (let i = 0; i < count; i++) pool.push(roleId);
        });
        const shuffled = shuffleArray(pool);
        const playerState = {};
        actors.forEach((r, idx) => {
            playerState[r.key] = { role: shuffled[idx], alive: true, inLove: false, deathReason: null };
        });
        return playerState;
    };

    const startRound = async () => {
        if (totalRoles !== requiredRoles || requiredRoles < 3 || !narratorKey) return;
        if (!roleCounts.WERWOLF) return;

        const fresh = newGame(buildPlayerState());

        setGame(fresh);
        setRevealIndex(0);
        setRevealStage('HANDOFF');
        setStep('REVEAL');

        await persist(
            {
                step: 'REVEAL', roster, narratorKey, roleCounts, rules,
                revealIndex: 0, revealStage: 'HANDOFF', game: fresh
            },
            { 'gameState.phase': 'SINGLE_RUNNING' }
        );
    };

    const backToSetup = async () => {
        setStep('SETUP');
        await persist({ step: 'SETUP', roster, narratorKey, roleCounts, rules },
            { 'gameState.phase': 'SETUP' });
    };

    // ---------------------------------------------------------
    // RENDERING: SETUP
    // ---------------------------------------------------------
    if (step === 'SETUP') {
        const blockReason = roster.length < 4
            ? 'Mit Erzähler braucht ihr mindestens 4 Personen (1 Erzähler + 3 Mitspieler).'
            : (!narratorKey
                ? 'Bestimme einen Erzähler.'
                : (totalRoles !== requiredRoles
                    ? `Verteile genau ${requiredRoles} Rollen (aktuell ${totalRoles}).`
                    : (!roleCounts.WERWOLF ? 'Ohne Werwolf gibt es nichts zu jagen.' : null)));

        const setCounts = (next) => { setRoleCounts(next); persist({ roleCounts: next }); };
        const bump = (roleId, delta) => setCounts({
            ...roleCounts, [roleId]: Math.max(0, (roleCounts[roleId] || 0) + delta)
        });
        const setRule = (key, value) => {
            const next = { ...rules, [key]: value };
            setRules(next);
            persist({ rules: next });
        };

        return (
            <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8">
                <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} />

                {!isHost && <p className="text-center text-sm text-slate-500 mt-14">Live-Ansicht – der Host nimmt die Einstellungen vor.</p>}
                <div className={`max-w-4xl mx-auto mt-14 ${!isHost ? 'opacity-60 pointer-events-none' : ''}`}>
                    <div className="text-center mb-8">
                        <h2 className="text-4xl font-black tracking-widest text-indigo-400 uppercase">Werwolf</h2>
                        <p className="text-slate-400 mt-2">Ein Handy für alle – der Erzähler führt durch die Nacht</p>
                    </div>

                    {/* Modus-Umschalter */}
                    <div className="bg-slate-800 rounded-3xl p-4 border border-slate-700 shadow-xl mb-6">
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                onClick={switchToMultiDevice}
                                className="p-3 rounded-xl border-2 border-slate-700 bg-slate-900/50 text-slate-500 hover:border-slate-500 transition-all text-left"
                            >
                                <span className="block font-bold text-sm">Jeder sein Handy</span>
                                <span className="text-[10px] opacity-60">Alle in der Lobby spielen mit</span>
                            </button>
                            <button className="p-3 rounded-xl border-2 border-indigo-500 bg-indigo-500/10 text-white transition-all text-left">
                                <span className="font-bold text-sm flex items-center gap-1.5"><Smartphone size={14} /> Ein Handy</span>
                                <span className="text-[10px] opacity-60">Rollen reihum aufdecken</span>
                            </button>
                        </div>
                    </div>

                    <div className="mb-6">
                        <RosterPanel
                            roster={roster}
                            players={players}
                            myUserId={user.uid}
                            onChange={applyRoster}
                            hint="In dieser Reihenfolge wird das Handy für die Rollen weitergegeben. Zum Sortieren am Griff ziehen."
                            badgeOf={(item) => (item.key === narratorKey ? 'Erzähler' : null)}
                        />
                    </div>

                    {/* Erzaehler */}
                    <div className="bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-xl mb-6">
                        <h3 className="text-xl font-bold mb-1 flex items-center gap-2">
                            <Crown className="text-yellow-500" size={20} /> Erzähler
                        </h3>
                        <p className="text-xs text-slate-500 mb-4">
                            Der Erzähler bekommt keine Rolle, behält das Handy und leitet das Spiel.
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {roster.map((r) => (
                                <button
                                    key={r.key}
                                    onClick={() => { setNarratorKey(r.key); persist({ narratorKey: r.key }); }}
                                    className={`px-3 py-2 rounded-xl border-2 text-sm font-bold transition-all [overflow-wrap:anywhere] ${
                                        narratorKey === r.key
                                            ? 'border-yellow-500 bg-yellow-500/10 text-white'
                                            : 'border-slate-700 bg-slate-900/50 text-slate-400 hover:border-slate-500'
                                    }`}
                                >
                                    {r.name}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Rollen */}
                        <div className="bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-xl">
                            <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-3">
                                <h3 className="text-xl font-bold">Rollen</h3>
                                <span className={`px-3 py-1 rounded-full text-sm font-bold ${
                                    totalRoles === requiredRoles ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
                                }`}>
                                    {totalRoles} / {requiredRoles}
                                </span>
                            </div>

                            <button
                                onClick={() => setCounts(suggestCounts(requiredRoles))}
                                className="w-full mb-4 bg-slate-900 hover:bg-slate-700 border border-slate-700 text-slate-300 text-sm py-2 rounded-xl transition-colors"
                            >
                                Vorschlag für {requiredRoles} Mitspieler
                            </button>

                            <div className="space-y-2">
                                {Object.values(WERWOLF_ROLES).map((role) => (
                                    <div key={role.id} className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-700 bg-slate-900/50">
                                        <span className={`font-bold text-sm ${role.color} [overflow-wrap:anywhere]`}>{role.name}</span>
                                        <div className="flex items-center bg-slate-800 border border-slate-600 rounded-lg overflow-hidden shrink-0 h-9">
                                            <button onClick={() => bump(role.id, -1)} className="w-9 h-full hover:bg-slate-700 text-slate-300 font-bold text-lg">−</button>
                                            <div className="w-8 font-bold text-white text-center text-sm">{roleCounts[role.id] || 0}</div>
                                            <button onClick={() => bump(role.id, 1)} className="w-9 h-full hover:bg-slate-700 text-slate-300 font-bold text-lg">+</button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Sonderregeln */}
                        <div className="bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-xl h-fit">
                            <h3 className="text-xl font-bold mb-4 border-b border-slate-700 pb-3">Sonderregeln</h3>
                            <div className="space-y-4">
                                {[
                                    { key: 'witchSelfHeal', label: 'Hexe darf sich selbst heilen', hint: 'Sonst ist der Heiltrank für sie selbst gesperrt.' },
                                    { key: 'amorFirstNightOnly', label: 'Amor nur in der ersten Nacht', hint: 'Aus: Amor darf jede Nacht neu verkuppeln.' }
                                ].map((opt) => (
                                    <button
                                        key={opt.key}
                                        onClick={() => setRule(opt.key, !rules[opt.key])}
                                        className={`w-full text-left p-3 rounded-xl border-2 transition-all ${
                                            rules[opt.key]
                                                ? 'border-indigo-500 bg-indigo-500/10 text-white'
                                                : 'border-slate-700 bg-slate-900/50 text-slate-400 hover:border-slate-500'
                                        }`}
                                    >
                                        <span className="flex items-center justify-between font-bold text-sm">
                                            {opt.label}
                                            {rules[opt.key] && <Check size={16} className="text-indigo-400 shrink-0" />}
                                        </span>
                                        <span className="text-[10px] opacity-60">{opt.hint}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {blockReason && <p className="text-center text-sm text-amber-400 mt-6">{blockReason}</p>}

                    <button
                        onClick={startRound}
                        disabled={!!blockReason}
                        className="w-full mt-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-4 rounded-2xl shadow-lg transition-all active:scale-95"
                    >
                        Rollen verteilen
                    </button>
                </div>
            </div>
        );
    }

    if (!game) {
        return (
            <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-slate-800 rounded-3xl p-8 border border-slate-700 text-center">
                    <Ghost size={48} className="mx-auto text-slate-500 mb-4" />
                    <p className="text-slate-300 mb-6">Die Runde ist nicht mehr verfügbar.</p>
                    <button onClick={backToSetup} className="bg-white text-slate-900 font-bold px-6 py-3 rounded-xl hover:bg-slate-200 transition-all">
                        Zurück zum Setup
                    </button>
                </div>
            </div>
        );
    }

    // ---------------------------------------------------------
    // RENDERING: ROLLEN AUFDECKEN
    // ---------------------------------------------------------
    if (step === 'REVEAL') {
        const current = actors[revealIndex];
        const isLast = revealIndex === actors.length - 1;

        if (!current) {
            return (
                <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-6">
                    <button
                        onClick={() => { setStep('NARRATOR_HANDOFF'); persist({ step: 'NARRATOR_HANDOFF' }); }}
                        className="bg-white text-slate-900 font-bold px-6 py-3 rounded-xl"
                    >
                        Handy an den Erzähler
                    </button>
                </div>
            );
        }

        const roleObj = WERWOLF_ROLES[game.playerState[current.key]?.role];

        if (revealStage === 'HANDOFF') {
            return (
                <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
                    <div className="max-w-md w-full bg-slate-900 rounded-3xl p-8 border border-slate-700 shadow-2xl text-center">
                        <p className="text-xs uppercase font-bold tracking-widest text-slate-500 mb-6">
                            Spieler {revealIndex + 1} von {actors.length}
                        </p>
                        <Smartphone size={56} className="mx-auto text-indigo-400 mb-4 animate-bounce" />
                        <p className="text-slate-400">Gib das Handy weiter an</p>
                        <h2 className="text-4xl font-black text-white mt-2 mb-8 [overflow-wrap:anywhere]">{current.name}</h2>
                        <button
                            onClick={() => { setRevealStage('HIDDEN'); persist({ revealStage: 'HIDDEN' }); }}
                            className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold py-4 rounded-2xl shadow-lg transition-all active:scale-95"
                        >
                            Ich bin {current.name}
                        </button>
                        <p className="text-xs text-slate-500 mt-6 italic">Achte darauf, dass niemand mitschaut!</p>
                    </div>
                </div>
            );
        }

        const shown = revealStage === 'SHOWN';
        return (
            <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-slate-900 rounded-3xl p-8 border border-slate-700 shadow-2xl text-center">
                    <h2 className="text-2xl font-bold mb-6 text-white [overflow-wrap:anywhere]">{current.name}</h2>

                    <div
                        onClick={() => { if (!shown) { setRevealStage('SHOWN'); persist({ revealStage: 'SHOWN' }); } }}
                        className={`min-h-[19rem] rounded-2xl flex flex-col items-center justify-center p-5 transition-all duration-500 border-4 border-dashed ${
                            shown ? `${roleObj?.bg} border-slate-600` : 'bg-slate-800 border-slate-600 cursor-pointer'
                        }`}
                    >
                        {!shown ? (
                            <>
                                <Ghost size={64} className="text-slate-500 mb-4 animate-bounce" />
                                <p className="font-bold text-slate-400">Tippen zum Aufdecken</p>
                            </>
                        ) : (
                            <div className="animate-in zoom-in-50">
                                <h3 className={`text-3xl font-black mb-3 ${roleObj?.color}`}>{roleObj?.name}</h3>
                                <div className="w-12 h-1 bg-slate-700 mx-auto mb-3 rounded" />
                                <p className="text-slate-300 text-sm leading-relaxed">{roleObj?.description}</p>
                            </div>
                        )}
                    </div>

                    <button
                        onClick={() => {
                            const nextIndex = isLast ? revealIndex : revealIndex + 1;
                            const nextStep = isLast ? 'NARRATOR_HANDOFF' : 'REVEAL';
                            if (isLast) setStep('NARRATOR_HANDOFF'); else setRevealIndex(nextIndex);
                            setRevealStage('HANDOFF');
                            persist({ step: nextStep, revealIndex: nextIndex, revealStage: 'HANDOFF' });
                        }}
                        disabled={!shown}
                        className="w-full mt-8 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-white py-4 rounded-2xl font-bold transition-all active:scale-95"
                    >
                        {isLast ? `Verstanden – Handy an ${nameOf(narratorKey)}` : 'Verstanden – weitergeben'}
                    </button>
                </div>
            </div>
        );
    }

    // Nach der letzten Rollenkarte bleibt das Dashboard verdeckt, bis das
    // Handy sicher beim Erzähler angekommen ist.
    if (step === 'NARRATOR_HANDOFF') {
        return (
            <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
                <div className="max-w-md w-full bg-slate-900 rounded-3xl p-8 border border-slate-700 shadow-2xl text-center">
                    <Smartphone size={64} className="mx-auto text-yellow-400 mb-5 animate-bounce" />
                    <p className="text-slate-400">Gib das Handy an den Erzähler</p>
                    <h2 className="text-4xl font-black mt-2 [overflow-wrap:anywhere]">{nameOf(narratorKey)}</h2>
                    <p className="text-sm text-slate-500 mt-5">Die Erzähler-Ansicht öffnet sich erst nach der Bestätigung.</p>
                    <button
                        onClick={() => { setStep('PLAY'); persist({ step: 'PLAY' }); }}
                        className="w-full mt-8 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold py-4 rounded-2xl shadow-lg transition-all active:scale-95"
                    >
                        Ich bin {nameOf(narratorKey)}
                    </button>
                </div>
            </div>
        );
    }

    // ---------------------------------------------------------
    // RENDERING: ERZÄHLER
    // ---------------------------------------------------------
    if (step === 'PLAY') {
        return <WerwolfNarrator actors={actors} game={game} rules={rules} onGame={commitGame} />;
    }

    // ---------------------------------------------------------
    // RENDERING: SIEGEREHRUNG
    // ---------------------------------------------------------
    if (step === 'RESULT') {
        const { winner, playerState } = game;

        const isWinner = (key) => {
            const s = playerState[key];
            if (!s) return false;
            if (winner === 'LIEBESPAAR') return s.inLove;
            if (winner === 'DORF') return s.role !== 'WERWOLF';
            if (winner === 'WERWOLFE') return s.role === 'WERWOLF';
            return false;
        };
        const pointsFor = (key) => (winner === 'LIEBESPAAR' ? 8 : 5) * (isWinner(key) ? 1 : 0);

        const banner = {
            DORF: { title: 'Das Dorf gewinnt!', sub: 'Alle Werwölfe wurden zur Strecke gebracht.', color: 'text-blue-400' },
            WERWOLFE: { title: 'Die Werwölfe triumphieren!', sub: 'Das Dorf wurde überrannt.', color: 'text-red-500' },
            LIEBESPAAR: { title: 'Die Liebe siegt!', sub: 'Am Ende blieben nur die beiden übrig.', color: 'text-rose-500' },
            UNENTSCHIEDEN: { title: 'Niemand gewinnt', sub: 'Das Dorf wurde komplett ausgelöscht.', color: 'text-slate-400' }
        }[winner] || { title: 'Spiel vorbei', sub: '', color: 'text-slate-400' };

        // Statistik: welche Todesursache hat am meisten Leute geholt.
        const causeCount = {};
        actors.forEach((r) => {
            const reason = playerState[r.key]?.deathReason;
            if (reason) causeCount[reason] = (causeCount[reason] || 0) + 1;
        });
        const deadliest = Object.entries(causeCount).sort((a, b) => b[1] - a[1])[0];

        const finishAndAward = async (nextStep) => {
            const delta = new Map();
            if (scoringOn) {
                actors.forEach((r) => {
                    if (isLobbyMember(r.userId) && isWinner(r.key)) {
                        delta.set(r.userId, (delta.get(r.userId) ?? 0) + (winner === 'LIEBESPAAR' ? 8 : 5));
                    }
                });
                const narrator = roster.find((r) => r.key === narratorKey);
                if (narrator && isLobbyMember(narrator.userId)) {
                    delta.set(narrator.userId, (delta.get(narrator.userId) ?? 0) + 2);
                }
            }

            const extra = {};
            if (delta.size > 0) {
                extra.players = players.map((p) => ({
                    ...p, globalScore: (p.globalScore ?? 0) + (delta.get(p.id) ?? 0)
                }));
            }

            if (nextStep === 'LOBBY') {
                // Punkte und Rueckkehr in einem Patch: der Server verwirft
                // gameState-Keys, sobald status LOBBY_WAITING dabei ist.
                await updateLobbyStatus('LOBBY_WAITING', null, { ...extra, gameState: {} });
                return;
            }

            setStep(nextStep);
            if (nextStep === 'SETUP') {
                await persist({ step: 'SETUP' }, { ...extra, 'gameState.phase': 'SETUP' });
            } else {
                await persist({ step: nextStep }, extra);
            }
        };

        const playAgain = async () => {
            const fresh = newGame(buildPlayerState());
            // Punkte zuerst, danach die neue Runde.
            await finishAndAward('REVEAL');
            setGame(fresh);
            setRevealIndex(0);
            setRevealStage('HANDOFF');
            await persist({ step: 'REVEAL', game: fresh, revealIndex: 0, revealStage: 'HANDOFF' });
        };

        return (
            <div className="min-h-screen bg-slate-950 text-white p-4 sm:p-8">
                <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} hideHostButton={true} />

                <div className="max-w-2xl mx-auto mt-4">
                    <div className="text-center mb-8">
                        <Trophy size={56} className={`mx-auto mb-3 ${banner.color}`} />
                        <h2 className={`text-4xl sm:text-5xl font-black uppercase tracking-widest ${banner.color}`}>{banner.title}</h2>
                        <p className="text-slate-400 mt-2">{banner.sub}</p>
                    </div>

                    <div className="bg-slate-900 rounded-3xl p-5 border border-slate-700 shadow-xl mb-4">
                        <h3 className="text-sm font-bold uppercase tracking-widest text-slate-500 mb-3">Die wahren Rollen</h3>
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-800/60 border border-slate-700">
                                <span className="font-bold [overflow-wrap:anywhere]">{nameOf(narratorKey)}</span>
                                <span className="flex items-center gap-2 shrink-0">
                                    <span className="text-xs text-slate-400 flex items-center gap-1"><Crown size={12} className="text-yellow-500" /> Erzähler</span>
                                    {scoringOn && <span className="text-xs font-bold text-yellow-400 bg-yellow-500/10 px-2 py-1 rounded">+2</span>}
                                </span>
                            </div>
                            {actors.map((r) => {
                                const s = playerState[r.key];
                                const roleObj = WERWOLF_ROLES[s?.role];
                                const won = isWinner(r.key);
                                return (
                                    <div key={r.key} className={`flex items-center justify-between gap-2 p-3 rounded-xl border ${
                                        won ? 'bg-green-900/20 border-green-500/30' : 'bg-slate-800/60 border-slate-700'
                                    }`}>
                                        <span className="flex items-center gap-1.5 min-w-0">
                                            <span className={`font-bold [overflow-wrap:anywhere] ${s?.alive ? 'text-white' : 'text-slate-500 line-through'}`}>
                                                {r.name}
                                            </span>
                                            {!s?.alive && <Skull size={13} className="text-red-900 shrink-0" />}
                                            {s?.inLove && <Heart size={13} className="text-rose-500 fill-rose-500 shrink-0" />}
                                        </span>
                                        <span className="flex items-center gap-2 shrink-0">
                                            <span className={`text-xs px-2 py-1 rounded font-bold ${roleObj?.bg} ${roleObj?.color}`}>{roleObj?.name}</span>
                                            {scoringOn && won && (
                                                <span className="text-xs font-bold text-green-400 bg-green-500/10 px-2 py-1 rounded">
                                                    +{pointsFor(r.key)}
                                                </span>
                                            )}
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                        {!scoringOn && <p className="text-xs text-slate-500 italic mt-3">Globales Scoring ist aus.</p>}
                    </div>

                    <div className="bg-slate-900 rounded-3xl p-5 border border-slate-700 shadow-xl mb-6">
                        <h3 className="text-sm font-bold uppercase tracking-widest text-slate-500 mb-3">Statistik</h3>
                        <ul className="text-sm text-slate-300 space-y-1.5">
                            <li className="flex justify-between gap-2"><span className="text-slate-500">Nächte</span><span className="font-bold">{game.dayNumber}</span></li>
                            <li className="flex justify-between gap-2">
                                <span className="text-slate-500">Erstes Opfer</span>
                                <span className="font-bold [overflow-wrap:anywhere]">{game.firstVictimKey ? nameOf(game.firstVictimKey) : '—'}</span>
                            </li>
                            <li className="flex justify-between gap-2">
                                <span className="text-slate-500">Tödlichste Ursache</span>
                                <span className="font-bold">{deadliest ? `${deadliest[0]} (${deadliest[1]})` : '—'}</span>
                            </li>
                            <li className="flex justify-between gap-2">
                                <span className="text-slate-500">Überlebende</span>
                                <span className="font-bold">{actors.filter((r) => playerState[r.key]?.alive).length}</span>
                            </li>
                        </ul>
                    </div>

                    <button
                        onClick={playAgain}
                        className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold py-4 rounded-2xl shadow-lg transition-all active:scale-95"
                    >
                        Neues Spiel, gleiche Spieler
                    </button>
                    <button
                        onClick={() => finishAndAward('SETUP')}
                        className="w-full mt-3 bg-slate-800 hover:bg-slate-700 text-white font-bold py-3 rounded-2xl transition-all active:scale-95"
                    >
                        Spieler & Rollen ändern
                    </button>
                    <button
                        onClick={() => finishAndAward('LOBBY')}
                        className="w-full mt-3 text-slate-400 hover:text-white text-sm py-2 transition-colors"
                    >
                        Punkte verteilen & zurück zur Lobby
                    </button>
                </div>
            </div>
        );
    }

    return null;
}
