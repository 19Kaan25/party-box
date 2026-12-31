import React from 'react';
import { doc, updateDoc } from '../lib/firestoreBridge';
import { Skull, Heart, Trophy, Users, Home, RotateCcw } from 'lucide-react';

import GameHeader from '../components/GameHeader';
import { SECONDARY } from '../components/ui';
import WerwolfSingleDevice from './WerwolfSingleDevice';
import WerwolfNarrator from './WerwolfNarrator';
import WerwolfPlayer from './WerwolfPlayer';
import WerwolfSetup from './WerwolfSetup';
import { DEFAULT_RULES, NARRATOR_POINTS, capRoles, newGame, pointsFor, setupBlock, suggestRoles, winnerInfo } from './werwolfLogic';
import { WERWOLF_ROLES } from '../constants/gameData';
import { createRestartGameState } from '../constants/gameSetup';
import { shuffleArray } from '../utils/helpers';

export default function WerwolfEngine({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby }) {
    const { gameState, players, id: lobbyCode } = lobby;

    const narratorId = players.some((player) => player.id === gameState.setupNarratorId)
        ? gameState.setupNarratorId
        : (players[0]?.id || user?.uid || '');
    // Solange der Host nichts ändert, folgen die Rollen der Spielerzahl.
    const roleCounts = gameState.setupRoleCounts ? capRoles(gameState.setupRoleCounts) : suggestRoles(players.length - 1);
    const rules = gameState.setupRules || DEFAULT_RULES;

    // ==========================================
    // MODUS-WEICHE: alles auf einem Handy laeuft in einer eigenen Komponente.
    // Die Phase wird mitgeprueft, damit eine laufende Einzelgeraet-Partie auch
    // dann korrekt rendert, wenn der Modus-Flag verlorenginge.
    // ==========================================
    if (gameState.settings?.mode === 'SINGLE' || gameState.phase === 'SINGLE_RUNNING') {
        return (
            <WerwolfSingleDevice
                key={!isHost && gameState.phase === 'SETUP' ? 'watching' : 'active'}
                lobby={lobby}
                user={user}
                isHost={isHost}
                db={db}
                updateLobbyStatus={updateLobbyStatus}
                leaveLobby={leaveLobby}
            />
        );
    }

    // ==========================================
    // Phase: SETUP
    // ==========================================
    if (gameState.phase === 'SETUP') {
        const blockReason = setupBlock({ people: players.length, hasNarrator: true, roleCounts });

        const save = (patch) => isHost && updateDoc(doc(db, 'lobbies', lobbyCode), patch);

        const startGame = async () => {
            if (!isHost || blockReason) return;

            const activePlayers = players.filter(p => p.id !== narratorId);

            const rolesPool = [];
            Object.entries(roleCounts).forEach(([roleId, count]) => {
                for(let i=0; i<count; i++) rolesPool.push(roleId);
            });

            const shuffledRoles = shuffleArray(rolesPool);
            const playerState = {};

            activePlayers.forEach((p, idx) => {
                playerState[p.id] = {
                    role: shuffledRoles[idx],
                    alive: true,
                    inLove: false,
                    deathReason: null
                };
            });

            await updateDoc(doc(db, 'lobbies', lobbyCode), {
                'gameState.phase': 'PLAYING',
                'gameState.narrator': narratorId,
                'gameState.game': newGame(playerState)
            });
        };

        return (
            <WerwolfSetup
                isHost={isHost}
                people={players.map((p) => ({ key: p.id, name: p.name }))}
                myKey={user.uid}
                narratorKey={narratorId}
                onNarrator={(id) => save({ 'gameState.setupNarratorId': id })}
                roleCounts={roleCounts}
                autoRoles={!gameState.setupRoleCounts}
                onRoles={(next) => save({ 'gameState.setupRoleCounts': next })}
                blockReason={blockReason}
                rules={rules}
                onRules={(next) => save({ 'gameState.setupRules': next })}
                onSwitchMode={() => save({ 'gameState.settings.mode': 'SINGLE', 'gameState.sd.step': 'SETUP' })}
                onStart={startGame}
            />
        );
    }

    // ==========================================
    // Phase: PLAYING (Narrator, Hunter, oder Normal Player)
    // ==========================================
    if (gameState.phase === 'PLAYING') {
        const narratorPresent = players.some((player) => player.id === gameState.narrator);
        // Verlaesst der Erzähler, übernimmt der aktuelle Partyleiter dessen
        // Dashboard. Die Partie bleibt dadurch ohne manuelle DB-Reparatur
        // spielbar.
        const isNarrator = user.uid === gameState.narrator || (isHost && !narratorPresent);
        const { game } = gameState;
        const saveGame = (next) => updateDoc(doc(db, 'lobbies', lobbyCode), {
            'gameState.game': next,
            ...(next.over ? { 'gameState.phase': 'FINAL_RESULTS' } : {})
        });

        // Wer die Lobby verlassen hat, zählt weder als Ziel noch für den Sieg. Seine Rolle bleibt
        // gespeichert, falls er wiederkommt.
        const actors = players
            .filter((p) => game.playerState[p.id])
            .map((p) => ({ key: p.id, name: p.name }));

        if (isNarrator) {
            const present = Object.fromEntries(actors.map((a) => [a.key, game.playerState[a.key]]));
            const abortGame = async () => {
                if (window.confirm('Möchtest du das Spiel abbrechen und in die Lobby zurückkehren? Es werden keine Punkte verteilt.')) {
                    await updateDoc(doc(db, 'lobbies', lobbyCode), { status: 'LOBBY_WAITING', 'gameState': {} });
                }
            };

            return (
                <WerwolfNarrator
                    actors={actors}
                    game={{ ...game, playerState: present }}
                    rules={rules}
                    onGame={(next) => saveGame({ ...next, playerState: { ...game.playerState, ...next.playerState } })}
                    phones
                    votes={gameState.votes}
                    note={narratorPresent ? undefined : 'Der Erzähler ist gegangen, du übernimmst als Partyleiter.'}
                    onAbort={abortGame}
                />
            );
        }

        return (
            <div className={`min-h-dvh text-white ${game.isDay ? 'bg-orange-950' : 'bg-slate-950'}`}>
                <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} absolute={true} hideHostButton={true} />
                <WerwolfPlayer me={user.uid} people={actors} game={game} rules={rules} onGame={saveGame}
                    votes={gameState.votes}
                    onVote={(key) => updateDoc(doc(db, 'lobbies', lobbyCode), { [`gameState.votes.${user.uid}`]: { ballot: game.ballot.id, key } })}
                />
            </div>
        );
    }

    // ==========================================
    // Phase: FINAL RESULTS
    // ==========================================
    if (gameState.phase === 'FINAL_RESULTS') {
        const isNarratorOrHost = user.uid === gameState.narrator || isHost;
        const { winner: winningFaction, playerState } = gameState.game;

        const { title: factionTitle, sub: factionSub, color: factionColor } = winnerInfo(winningFaction, playerState);

        const scored = lobby.settings.globalLeaderboard ? {
            players: players.map((p) => ({
                ...p,
                globalScore: (p.globalScore || 0) + (p.id === gameState.narrator ? NARRATOR_POINTS : pointsFor(playerState[p.id], winningFaction)),
            })),
        } : {};
        const backToLobby = () => updateLobbyStatus('LOBBY_WAITING', null, { ...scored, gameState: {} });
        /** Zurück zu den Einstellungen, Erzähler und Rollen bleiben. */
        const playAgain = () => updateLobbyStatus(null, null, { ...scored, gameState: createRestartGameState('WERWOLF', gameState) });

        return (
            <div className="min-h-screen bg-slate-950 text-white p-4 sm:p-8 relative flex flex-col items-center">
                <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} absolute={true} hideHostButton={true} />

                <div className="max-w-3xl w-full mx-auto mt-16 text-center">
                    <div className="mb-10 animate-in zoom-in duration-500">
                        <Trophy size={64} className={`mx-auto mb-4 ${factionColor}`} />
                        <h2 className={`text-5xl sm:text-6xl font-black uppercase tracking-widest ${factionColor}`}>{factionTitle}</h2>
                        <p className="text-slate-400 mt-3 text-xl">{factionSub}</p>
                    </div>

                    <div className="bg-slate-800 rounded-3xl p-6 sm:p-8 border border-slate-700 shadow-2xl mb-10 text-left">
                        <h3 className="text-2xl font-bold mb-6 flex items-center gap-2 border-b border-slate-700 pb-4">
                            <Users className="text-indigo-400" /> Die wahren Rollen
                        </h3>

                        <div className="space-y-3">
                            {players.map(p => {
                                if (p.id === gameState.narrator) {
                                    return (
                                        <div key={p.id} className="flex justify-between items-center p-4 rounded-xl bg-slate-900 border border-slate-700 opacity-70">
                                            <span className="font-bold">{p.name} {p.id === user.uid && '(Du)'}</span>
                                            <div className="flex items-center gap-3">
                                                <span className="text-sm font-medium text-slate-400">Erzähler</span>
                                                {lobby.settings.globalLeaderboard && (
                                                    <span className="text-slate-300 font-bold text-sm bg-slate-700 px-2 py-1 rounded">+{NARRATOR_POINTS} Pkt</span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                }

                                const s = playerState[p.id];
                                if (!s) return null;

                                const roleObj = WERWOLF_ROLES[s.role];

                                const pointsGained = pointsFor(s, winningFaction);
                                const isWinner = pointsGained > 0;

                                return (
                                    <div key={p.id} className={`flex flex-col sm:flex-row justify-between sm:items-center p-4 rounded-xl border transition-all ${isWinner ? 'bg-green-900/20 border-green-500/30' : 'bg-slate-900 border-slate-700'}`}>
                                        <div className="flex items-center gap-3 mb-2 sm:mb-0">
                                            <span className={`font-bold text-lg ${s.alive ? 'text-white' : 'text-slate-500 line-through'}`}>{p.name} {p.id === user.uid && '(Du)'}</span>
                                            {!s.alive && <Skull size={16} className="text-red-900" title="Verstorben" />}
                                            {s.inLove && <Heart size={16} className="text-rose-500 fill-rose-500" title="Teil des Liebespaares" />}
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className={`px-3 py-1 rounded-full text-xs font-bold ${roleObj?.bg} ${roleObj?.color}`}>{roleObj?.name}</span>
                                            {lobby.settings.globalLeaderboard && isWinner && (
                                                <span className="text-green-400 font-bold text-sm bg-green-500/10 px-2 py-1 rounded">+{pointsGained} Pkt</span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {isNarratorOrHost ? (
                        <div className="mx-auto max-w-md space-y-3">
                            <button onClick={playAgain} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 text-xl font-bold hover:bg-indigo-500">
                                <RotateCcw size={22} /> Noch eine Runde
                            </button>
                            <button onClick={backToLobby} className={`${SECONDARY} flex min-h-14 w-full items-center justify-center gap-2`}>
                                <Home size={20} /> {lobby.settings.globalLeaderboard ? 'Punkte verteilen und zurück zur Lobby' : 'Zurück zur Lobby'}
                            </button>
                        </div>
                    ) : (
                        <p className="text-slate-500 italic text-lg text-center bg-slate-900 p-4 rounded-xl border border-slate-800">
                            Der Host oder der Erzähler macht weiter.
                        </p>
                    )}
                </div>
            </div>
        );
    }

    return null;
}
