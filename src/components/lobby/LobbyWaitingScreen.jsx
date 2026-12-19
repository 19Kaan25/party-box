import React from 'react';
import { Users, LogOut, Check, Copy, Trophy, Crown, UserMinus, Play, Settings, ArrowRight, UserPlus } from 'lucide-react';
import AuthMenu from '../auth/AuthMenu';
import Avatar from '../friends/Avatar';
import { createInitialGameState } from '../../constants/gameSetup';

export default function LobbyWaitingScreen({
                                               authLogic,
                                               onOpenProfile,
                                               badgeCount,
                                               friendRequestCount,
                                               inviteCount,
                                               friendsLogic,
                                               currentLobby,
                                               onlineIds,
                                               copyToClipboard,
                                               copied,
                                               leaveLobby,
                                               user,
                                               isHost,
                                               promotePlayer,
                                               kickPlayer,
                                               updateLobbyStatus
                                           }) {
    // Freundschaftsknopf nur, wenn beide Seiten einen Benutzernamen haben und
    // noch keinerlei Beziehung besteht (auch keine laufende Anfrage).
    const ownHandle = authLogic.userData?.username;
    const relatedIds = new Set([
        ...(friendsLogic?.friends || []),
        ...(friendsLogic?.incoming || []),
        ...(friendsLogic?.outgoing || []),
    ].map((f) => f.id));

    const canAddFriend = (p) =>
        !!ownHandle && p.id !== user.uid && !!p.username && !!p.discriminator && !relatedIds.has(p.id);

    return (
        <div className="min-h-screen bg-slate-900 text-slate-100 p-4 sm:p-8 relative">
            <AuthMenu
                authLogic={authLogic}
                onOpenProfile={onOpenProfile}
                badgeCount={badgeCount}
                friendRequestCount={friendRequestCount}
                inviteCount={inviteCount}
            />

            <div className="max-w-4xl mx-auto mt-20 sm:mt-16">
                <div className="flex justify-between items-center mb-8 bg-slate-800 p-4 rounded-2xl border border-slate-700">
                    <div>
                        <p className="text-slate-400 text-sm font-medium">Lobby Code</p>
                        <div className="flex items-center gap-3">
                            <h2 className="text-3xl font-mono font-bold tracking-widest text-purple-400">{currentLobby.id}</h2>
                            <button onClick={copyToClipboard} className="p-2 hover:bg-slate-700 rounded-lg transition-colors text-slate-300" title="Code kopieren">
                                {copied ? <Check size={20} className="text-green-400" /> : <Copy size={20} />}
                            </button>
                        </div>
                    </div>
                    <button
                        onClick={() => { if(window.confirm('Willst du die Lobby wirklich verlassen?')) leaveLobby(); }}
                        className="text-red-400 hover:text-red-300 flex items-center gap-2 text-sm font-medium bg-red-400/10 px-4 py-2 rounded-lg transition-colors"
                    >
                        <LogOut size={16} /> Verlassen
                    </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Spielerliste */}
                    <div className="lg:col-span-1 bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-xl">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-xl font-bold flex items-center gap-2">
                                <Users className="text-indigo-400" /> Spieler ({currentLobby.players.length})
                            </h3>
                        </div>
                        <div className="space-y-3">
                            {/* Zweizeilig per flex-wrap + basis-full auf dem linken
                                Block. Einzeilig geht bei 227 px Zeilenbreite
                                rechnerisch nicht auf: Punkte-Badge (58 px,
                                nowrap) und Host-Buttons (71 px) belegen allein
                                129 px, es blieben 50 px fuer einen 36-px-Avatar
                                plus Gap. Der Name kam so auf 0-10 px.
                                Messung und verworfene Alternativen:
                                docs/known-issues.md */}
                            {currentLobby.players.map((p) => {
                                const safeName = p.name || 'Player';
                                const isOnline = !onlineIds || onlineIds.has(p.id);
                                return (
                                    <div key={p.id} className={`p-3 sm:p-4 rounded-xl flex flex-wrap items-center justify-between gap-y-2 gap-x-2 sm:gap-x-4 ${p.id === user.uid ? 'bg-indigo-600/20 border border-indigo-500/30' : 'bg-slate-900/50'}`}>
                                        <div className="flex items-center gap-3 min-w-0 basis-full">
                                            <div className="relative shrink-0">
                                                <Avatar url={p.photoURL} label={safeName} size="w-9 h-9" />
                                                {/* Presence: ohne Disconnect-Handling blieb ein
                                                    Spieler nach dem Schliessen des Tabs bisher
                                                    unbemerkt in der Liste stehen. */}
                                                <span
                                                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-slate-800 ${isOnline ? 'bg-green-400' : 'bg-slate-500'}`}
                                                    title={isOnline ? 'online' : 'nicht verbunden'}
                                                />
                                            </div>
                                            {/* Umbrechen statt abschneiden: 20 Zeichen passen
                                                auch ueber die volle Zeilenbreite (179 px netto)
                                                nicht in eine Zeile. overflow-wrap:anywhere
                                                nutzt zuerst normale Trennstellen und bricht
                                                erst dann mitten im Wort. */}
                                            <div className="min-w-0 flex items-baseline gap-1.5 flex-wrap">
                                                <span className="font-bold text-slate-200 [overflow-wrap:anywhere]">{safeName}</span>
                                                {p.id === user.uid && <span className="text-xs font-medium text-slate-400 whitespace-nowrap">(Du)</span>}
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-auto">
                                            {currentLobby.settings?.globalLeaderboard && (
                                                <span className="text-xs sm:text-sm font-bold text-yellow-400 bg-yellow-500/10 px-2.5 py-1 rounded-lg whitespace-nowrap border border-yellow-500/20">
                          {p.globalScore} Pkt
                        </span>
                                            )}
                                            {p.isHost && <Trophy size={18} className="text-yellow-500 shrink-0 drop-shadow-md" title="Host" />}

                                            {canAddFriend(p) && (
                                                <button
                                                    onClick={() => friendsLogic.sendRequest(`${p.username}#${p.discriminator}`)}
                                                    disabled={friendsLogic.busy}
                                                    className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-indigo-300 transition-colors disabled:opacity-40 shrink-0"
                                                    title={`${p.username}#${p.discriminator} als Freund hinzufügen`}
                                                >
                                                    <UserPlus size={18} />
                                                </button>
                                            )}

                                            {isHost && p.id !== user.uid && (
                                                <div className="flex items-center gap-0.5 ml-1 sm:ml-2 border-l border-slate-700 pl-1.5 sm:pl-2 shrink-0">
                                                    <button onClick={() => promotePlayer(p.id)} className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-yellow-400 transition-colors" title="Zum Partyleiter ernennen">
                                                        <Crown size={18} />
                                                    </button>
                                                    <button onClick={() => kickPlayer(p.id)} className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-red-400 transition-colors" title="Spieler rauswerfen">
                                                        <UserMinus size={18} />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                        {friendsLogic?.error && (
                            <p className="text-xs text-red-400 mt-3">{friendsLogic.error}</p>
                        )}
                        {!ownHandle && (
                            <p className="text-xs text-slate-500 mt-3">
                                Mit einem eigenen Benutzernamen kannst du Mitspieler direkt als Freunde hinzufügen.
                            </p>
                        )}
                    </div>

                    {/* Spielekatalog */}
                    <div className="lg:col-span-2 space-y-6">
                        <div className="bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-xl">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                                <h3 className="text-xl font-bold flex items-center gap-2"><Play className="text-pink-400" /> Spielekatalog</h3>
                                {isHost ? (
                                    <button
                                        onClick={() => updateLobbyStatus(null, null, { settings: { ...currentLobby.settings, globalLeaderboard: !currentLobby.settings.globalLeaderboard } })}
                                        className={`flex w-full sm:w-auto items-center justify-center gap-2 text-sm px-3 py-2 rounded-lg border transition-colors ${currentLobby.settings?.globalLeaderboard ? 'text-green-400 border-green-500/30 bg-green-500/10 hover:bg-green-500/20' : 'text-slate-400 border-slate-700 bg-slate-900 hover:bg-slate-800'}`}
                                    >
                                        <Settings size={14} /> <span>Globales Scoring {currentLobby.settings?.globalLeaderboard ? 'an' : 'aus'}</span>
                                    </button>
                                ) : (
                                    <div className={`flex w-full sm:w-auto items-center justify-center gap-2 text-sm px-3 py-2 rounded-lg border ${currentLobby.settings?.globalLeaderboard ? 'text-green-400 border-green-500/30 bg-green-500/10' : 'text-slate-400 border-slate-700 bg-slate-900'}`}>
                                        <Trophy size={14} /> <span>Globales Scoring {currentLobby.settings?.globalLeaderboard ? 'an' : 'aus'}</span>
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <GameCard
                                    title="Stadt Land Fluss"
                                    desc="Der Klassiker. Teste dein Wissen unter Zeitdruck!"
                                    color="purple"
                                    isHost={isHost}
                                    onClick={() => updateLobbyStatus('GAME_IN_PROGRESS', 'STADT_LAND_FLUSS', { gameState: createInitialGameState('STADT_LAND_FLUSS') })}
                                />
                                <GameCard
                                    title="Codenames"
                                    desc="Top-Secret! Finde alle deine Agenten."
                                    color="red"
                                    isHost={isHost}
                                    onClick={() => updateLobbyStatus('GAME_IN_PROGRESS', 'CODENAMES', { gameState: createInitialGameState('CODENAMES') })}
                                />
                                <GameCard
                                    title="Werwolf"
                                    desc="Das Dorf schläft ein... Finde die Verräter!"
                                    color="indigo"
                                    isHost={isHost}
                                    onClick={() => updateLobbyStatus('GAME_IN_PROGRESS', 'WERWOLF', { gameState: createInitialGameState('WERWOLF') })}
                                />
                                <GameCard
                                    title="Wer bin ich?"
                                    desc="Der Party-Klassiker. Finde heraus, wer du bist!"
                                    color="yellow"
                                    isHost={isHost}
                                    onClick={() => updateLobbyStatus('GAME_IN_PROGRESS', 'WER_BIN_ICH', { gameState: createInitialGameState('WER_BIN_ICH') })}
                                />
                                <GameCard
                                    title="Imposter"
                                    desc="Entlarve den Verräter, bevor er dein Geheimnis erfährt!"
                                    color="emerald"
                                    isHost={isHost}
                                    onClick={() => updateLobbyStatus('GAME_IN_PROGRESS', 'IMPOSTER', { gameState: createInitialGameState('IMPOSTER') })}
                                />
                                <GameCard
                                    title="Sprücheklopfer"
                                    desc="Füll die Lücke im Satz — der beste Spruch gewinnt."
                                    color="pink"
                                    isHost={isHost}
                                    onClick={() => updateLobbyStatus('GAME_IN_PROGRESS', 'SPRUECHE_KLOPFER', { gameState: createInitialGameState('SPRUECHE_KLOPFER') })}
                                />
                                <GameCard
                                    title="Activity"
                                    desc="Zeichnen, Pantomime, Erklären — im Team zum Ziel."
                                    color="orange"
                                    isHost={isHost}
                                    onClick={() => updateLobbyStatus('GAME_IN_PROGRESS', 'ACTIVITY', { gameState: createInitialGameState('ACTIVITY') })}
                                />
                                <GameCard
                                    title="Tabu"
                                    desc="Erklären ohne verbotene Wörter — die Gegner buzzern mit."
                                    color="cyan"
                                    isHost={isHost}
                                    onClick={() => updateLobbyStatus('GAME_IN_PROGRESS', 'TABU', { gameState: createInitialGameState('TABU') })}
                                />
                                <GameCard
                                    title="Jeopardy"
                                    desc="Kategorien, Punkte, Buzzer — wer weiß am meisten?"
                                    color="amber"
                                    isHost={isHost}
                                    onClick={() => updateLobbyStatus('GAME_IN_PROGRESS', 'JEOPARDY', { gameState: createInitialGameState('JEOPARDY') })}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Hilfskomponente für die Spiele-Karten
function GameCard({ title, desc, color, isHost, onClick }) {
    const colorMap = {
        purple: 'text-purple-300 hover:border-purple-500 border-slate-700 bg-slate-900/50 hover:bg-slate-900',
        red: 'text-red-400 hover:border-red-500 border-slate-700 bg-slate-900/50 hover:bg-slate-900',
        indigo: 'text-indigo-400 hover:border-indigo-500 border-slate-700 bg-slate-900/50 hover:bg-slate-900',
        yellow: 'text-yellow-400 hover:border-yellow-500 border-slate-700 bg-slate-900/50 hover:bg-slate-900',
        emerald: 'text-emerald-400 hover:border-emerald-500 border-slate-700 bg-slate-900/50 hover:bg-slate-900',
        pink: 'text-pink-400 hover:border-pink-500 border-slate-700 bg-slate-900/50 hover:bg-slate-900',
        orange: 'text-orange-400 hover:border-orange-500 border-slate-700 bg-slate-900/50 hover:bg-slate-900',
        cyan: 'text-cyan-400 hover:border-cyan-500 border-slate-700 bg-slate-900/50 hover:bg-slate-900',
        amber: 'text-amber-400 hover:border-amber-500 border-slate-700 bg-slate-900/50 hover:bg-slate-900'
    };

    return (
        <div
            className={`p-5 rounded-2xl border-2 transition-all ${isHost ? 'cursor-pointer ' + colorMap[color] : 'border-slate-700 bg-slate-900/30 opacity-70'}`}
            onClick={isHost ? onClick : undefined}
        >
            <h4 className={`font-bold text-lg mb-1 ${colorMap[color].split(' ')[0]}`}>{title}</h4>
            <p className="text-sm text-slate-400 mb-4">{desc}</p>
            {isHost ? (
                <span className={`text-xs font-bold uppercase flex items-center gap-1 ${colorMap[color].split(' ')[0]}`}>
          Starten <ArrowRight size={14} />
        </span>
            ) : (
                <span className="text-xs text-slate-500">Warten auf Host...</span>
            )}
        </div>
    );
}
