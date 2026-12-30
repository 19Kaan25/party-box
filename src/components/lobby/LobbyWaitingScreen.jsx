import React, { useState } from 'react';
import { LogOut, Check, Copy, Crown, UserMinus, UserPlus, Share2 } from 'lucide-react';
import AuthMenu from '../auth/AuthMenu';
import Avatar from '../friends/Avatar';
import { createInitialGameState } from '../../constants/gameSetup';
import { GAMES } from '../../constants/games';
import { shareInvite } from '../../lib/inviteLink';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const PRESS = `transition-[background-color,scale] duration-150 active:scale-[0.97] ${FOCUS}`;
const ICON_BUTTON = `flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-700 disabled:opacity-40 ${PRESS}`;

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
    const [linkCopied, setLinkCopied] = useState(false);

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

    const scoring = !!currentLobby.settings?.globalLeaderboard;

    const invite = async () => {
        if (!await shareInvite(currentLobby.id)) return;
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 2000);
    };

    return (
        <div className="relative min-h-dvh bg-slate-900 px-4 pb-12 pt-20 text-slate-100 max-sm:in-[body:has([data-bottom-banner])]:pb-48 sm:px-8">
            <AuthMenu
                authLogic={authLogic}
                onOpenProfile={onOpenProfile}
                badgeCount={badgeCount}
                friendRequestCount={friendRequestCount}
                inviteCount={inviteCount}
            />

            <main className="mx-auto max-w-5xl">
                <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
                    <div>
                        <p className="text-slate-300">Lobby-Code</p>
                        <h2 className="font-mono text-6xl font-bold leading-none tracking-[0.12em] text-white">{currentLobby.id}</h2>
                    </div>
                    <div className="flex w-full gap-2 sm:w-auto">
                        <button onClick={invite} className={`flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 font-bold hover:bg-violet-500 sm:px-5 sm:flex-none ${PRESS}`}>
                            {linkCopied ? <Check size={18} /> : <Share2 size={18} />} {linkCopied ? 'Link kopiert' : 'Einladen'}
                        </button>
                        <button onClick={copyToClipboard} aria-label="Code kopieren" className={`flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-slate-800 px-4 font-bold hover:bg-slate-700 sm:flex-none ${PRESS}`}>
                            {copied ? <Check size={18} className="text-green-400" /> : <Copy size={18} />} {copied ? 'Kopiert' : <>Code<span className="max-sm:hidden"> kopieren</span></>}
                        </button>
                        <button
                            onClick={() => { if(window.confirm('Willst du die Lobby wirklich verlassen?')) leaveLobby(); }}
                            aria-label="Lobby verlassen"
                            title="Lobby verlassen"
                            className={`flex size-12 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-300 hover:bg-red-500/25 ${PRESS}`}
                        >
                            <LogOut size={18} />
                        </button>
                    </div>
                </header>

                <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">
                    {/* Spielerliste */}
                    <section className="lg:col-span-1">
                        <h3 className="mb-3 font-display text-2xl font-bold">Spieler ({currentLobby.players.length})</h3>
                        <ul className="divide-y divide-slate-700/70 rounded-3xl bg-slate-800 px-4 py-1">
                            {/* Der Name behält mindestens 11rem und bricht um statt abzuschneiden;
                                reicht der Platz nicht, rutschen die Knöpfe in die zweite Zeile.
                                Messung und verworfene Alternativen: docs/known-issues.md */}
                            {currentLobby.players.map((p) => {
                                const safeName = p.name || 'Player';
                                const isOnline = !onlineIds || onlineIds.has(p.id);
                                const isMe = p.id === user.uid;
                                return (
                                    <li key={p.id} className="flex flex-wrap items-center gap-x-2 py-2.5">
                                        <div className="flex min-w-0 grow basis-44 items-center gap-3">
                                            <div className="relative shrink-0">
                                                <Avatar url={p.photoURL} label={safeName} size="w-10 h-10" />
                                                {/* Presence: ohne Disconnect-Handling blieb ein
                                                    Spieler nach dem Schliessen des Tabs bisher
                                                    unbemerkt in der Liste stehen. */}
                                                <span
                                                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-slate-800 ${isOnline ? 'bg-green-400' : 'bg-slate-500'}`}
                                                    title={isOnline ? 'online' : 'nicht verbunden'}
                                                />
                                            </div>
                                            <div className="min-w-0 leading-tight">
                                                <span className="font-bold [overflow-wrap:anywhere]">{safeName}</span>
                                                {(isMe || p.isHost || !isOnline) && (
                                                    <span className="flex items-center gap-1 text-sm text-slate-300">
                                                        {p.isHost && <Crown size={14} className="text-yellow-400" />}
                                                        {[p.isHost && 'Host', isMe && 'du', !isOnline && 'nicht verbunden'].filter(Boolean).join(' · ')}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="ml-auto flex min-h-11 shrink-0 items-center">
                                            {scoring && (
                                                <span className="px-1.5 font-bold tabular-nums text-yellow-300 whitespace-nowrap">{p.globalScore} Pkt</span>
                                            )}
                                            {canAddFriend(p) && (
                                                <button
                                                    onClick={() => friendsLogic.sendRequest(`${p.username}#${p.discriminator}`)}
                                                    disabled={friendsLogic.busy}
                                                    className={ICON_BUTTON}
                                                    title={`${p.username}#${p.discriminator} als Freund hinzufügen`}
                                                >
                                                    <UserPlus size={20} />
                                                </button>
                                            )}
                                            {isHost && !isMe && (
                                                <>
                                                    <button onClick={() => promotePlayer(p.id)} className={ICON_BUTTON} title="Zum Partyleiter ernennen">
                                                        <Crown size={20} />
                                                    </button>
                                                    <button onClick={() => kickPlayer(p.id)} className={`${ICON_BUTTON} hover:text-red-300`} title="Spieler rauswerfen">
                                                        <UserMinus size={20} />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>

                        {isHost ? (
                            <button
                                type="button"
                                role="switch"
                                aria-checked={scoring}
                                onClick={() => updateLobbyStatus(null, null, { settings: { ...currentLobby.settings, globalLeaderboard: !scoring } })}
                                className={`mt-3 flex w-full items-center justify-between gap-4 rounded-2xl px-4 py-2 text-left hover:bg-slate-800 ${PRESS}`}
                            >
                                <span>
                                    <span className="block font-bold">Gesamtpunkte</span>
                                    <span className="block text-sm text-slate-300">Punkte aus allen Spielen zusammenzählen</span>
                                </span>
                                <span className={`flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors duration-150 ${scoring ? 'bg-green-500' : 'bg-slate-600'}`}>
                                    <span className={`size-5 rounded-full bg-white transition-transform duration-150 ease-out motion-reduce:transition-none ${scoring ? 'translate-x-5' : ''}`} />
                                </span>
                            </button>
                        ) : scoring && (
                            <p className="mt-3 px-4 text-sm text-slate-300">Gesamtpunkte sind an: Punkte aus allen Spielen zählen zusammen.</p>
                        )}
                        {friendsLogic?.error && (
                            <p role="alert" className="mt-3 px-4 text-sm text-red-300">{friendsLogic.error}</p>
                        )}
                        {!ownHandle && (
                            <p className="mt-3 px-4 text-sm text-slate-400">
                                Mit einem eigenen Benutzernamen kannst du Mitspieler direkt als Freunde hinzufügen.
                            </p>
                        )}
                    </section>

                    {/* Spielekatalog */}
                    <section className="lg:col-span-2">
                        <h3 className="font-display text-2xl font-bold">Spiele</h3>
                        <p className="mb-3 text-slate-300">
                            {isHost ? 'Tippe auf ein Spiel, um es einzurichten.' : 'Der Host sucht gleich ein Spiel aus.'}
                        </p>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {GAMES.map((game) => (
                                <GameCard
                                    key={game.key}
                                    game={game}
                                    onSelect={isHost ? () => updateLobbyStatus('GAME_IN_PROGRESS', game.key, { gameState: createInitialGameState(game.key) }) : null}
                                />
                            ))}
                        </div>
                    </section>
                </div>
            </main>
        </div>
    );
}

/** Der Knopf im Titel spannt sich per after: über die ganze Kachel, so bleibt der Titel eine Überschrift. */
function GameCard({ game, onSelect }) {
    const { title, desc, minPlayers, icon: Icon, tile, ink } = game;
    return (
        <article className={`relative flex min-h-36 flex-col rounded-2xl p-4 max-sm:last:col-span-2 ${tile} ${onSelect ? 'transition-[filter,scale] duration-150 has-[button:active]:scale-[0.97] [@media(hover:hover)]:hover:brightness-125' : ''}`}>
            <Icon size={30} strokeWidth={1.75} className={`mb-3 ${ink}`} aria-hidden="true" />
            <h4 className="font-display text-lg font-bold leading-tight text-white">
                {onSelect ? (
                    <button type="button" onClick={onSelect} className="text-left after:absolute after:inset-0 after:rounded-2xl focus:outline-none focus-visible:after:outline-2 focus-visible:after:outline-white">
                        {title}
                    </button>
                ) : title}
            </h4>
            <p className="mt-1 text-sm leading-snug text-slate-300">{desc}</p>
            <p className={`mt-auto pt-3 text-sm font-medium ${ink}`}>ab {minPlayers} Spielern</p>
        </article>
    );
}
