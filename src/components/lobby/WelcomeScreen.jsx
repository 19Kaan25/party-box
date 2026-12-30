import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import AuthMenu from '../auth/AuthMenu';
import penguin from '../../assets/penguin.webp';
import { clearCodeFromUrl, codeFromUrl } from '../../lib/inviteLink';

const FIELD = 'w-full rounded-xl border border-slate-600 bg-slate-900 px-4 text-white placeholder:text-slate-500 focus:outline-none focus:ring-2';
const BUTTON = 'min-h-13 rounded-xl px-5 font-bold text-white transition-[background-color,scale] duration-150 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

export default function WelcomeScreen({
                                          authLogic,
                                          onOpenProfile,
                                          badgeCount,
                                          friendRequestCount,
                                          inviteCount,
                                          errorMsg,
                                          playerName,
                                          setPlayerName,
                                          handleCreateLobby,
                                          handleJoinLobby
                                      }) {
    const [code, setCode] = useState(() => codeFromUrl());

    const join = async (e) => {
        if (await handleJoinLobby(e, code)) clearCodeFromUrl();
    };

    return (
        <div className="relative flex min-h-dvh flex-col items-center justify-center bg-slate-900 px-5 pb-10 pt-24 text-slate-100 max-sm:in-[body:has([data-bottom-banner])]:pb-48">
            <AuthMenu
                authLogic={authLogic}
                onOpenProfile={onOpenProfile}
                badgeCount={badgeCount}
                friendRequestCount={friendRequestCount}
                inviteCount={inviteCount}
            />

            <main className="w-full max-w-md">
                {/* Der Pinguin steht auf der Kante der Karte. */}
                <div className="flex items-end justify-between gap-2 pl-1 pr-5">
                    <div className="pb-6">
                        <h1 className="font-display text-6xl font-extrabold leading-[0.88] tracking-tight">
                            Party<br /><span className="text-pink-400">Box</span>
                        </h1>
                        <p className="mt-3 text-slate-300">Neun Spiele, jeder am eigenen Handy.</p>
                    </div>
                    <img src={penguin} alt="" width="196" height="259" className="-mb-3 h-40 w-auto shrink-0" />
                </div>

                <div className="rounded-3xl bg-slate-800 p-5 sm:p-6">
                    <label htmlFor="nickname" className="mb-1.5 block font-bold">Dein Nickname</label>
                    <input
                        id="nickname"
                        type="text"
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        placeholder="z.B. PlayerOne"
                        maxLength={20}
                        autoComplete="nickname"
                        className={`${FIELD} h-13 focus:ring-purple-400`}
                    />

                    {errorMsg && (
                        <p role="alert" className="mt-4 flex items-center gap-2 rounded-xl bg-red-500/15 p-3 text-sm text-red-200">
                            <AlertCircle size={18} className="shrink-0" /> {errorMsg}
                        </p>
                    )}

                    <form onSubmit={join} className="mt-6">
                        <label htmlFor="lobby-code" className="mb-1.5 block font-bold">Lobby-Code</label>
                        <div className="flex gap-2">
                            {/* maxLength 4 passend zu public.gen_lobby_code(). */}
                            <input
                                id="lobby-code"
                                type="text"
                                value={code}
                                onChange={(e) => setCode(e.target.value.toUpperCase())}
                                placeholder="z. B. K7RM"
                                maxLength={4}
                                autoComplete="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                className={`${FIELD} h-13 min-w-0 flex-1 font-mono text-2xl font-bold tracking-[0.2em] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal focus:ring-pink-400`}
                            />
                            <button type="submit" className={`${BUTTON} shrink-0 bg-pink-600 hover:bg-pink-500`}>Beitreten</button>
                        </div>
                    </form>
                </div>

                <div className="mt-6 flex flex-col gap-2">
                    <p className="text-balance text-center text-sm text-slate-300">Noch keine Lobby? Mach eine auf und lade die anderen ein.</p>
                    <button type="button" onClick={handleCreateLobby} className={`${BUTTON} w-full bg-violet-600 hover:bg-violet-500`}>
                        Neue Lobby erstellen
                    </button>
                </div>
            </main>
        </div>
    );
}
