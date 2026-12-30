import React from 'react';

const GUEST_BUTTON = 'min-h-10 rounded-xl px-3 text-sm font-bold text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-white';

/** Oben rechts: Gäste sehen Anmelden/Registrieren, sonst der eigene Name mit rotem Punkt für Neues. */
export default function AuthMenu({ authLogic, onOpenProfile, onOpenAuth, badgeCount = 0, friendRequestCount = 0, inviteCount = 0 }) {
    const { user, userData } = authLogic;
    if (!user) return null;

    const initial = (userData?.username || userData?.name || 'S').charAt(0).toUpperCase();
    // Der Knopf zeigt den dauerhaften Benutzernamen, nicht den frei
    // getippten Anzeigenamen -- daran erkennt man den eigenen Account und
    // damit auch, was man Freunden zum Hinzufuegen nennt.
    const label = userData?.handle ?? 'Benutzername festlegen';

    return (
        <div className="absolute top-4 right-4 z-50">
            <div className="flex items-center gap-2 bg-slate-800/80 backdrop-blur-md px-2 py-1.5 rounded-2xl border border-slate-700 shadow-xl">
                {user.isAnonymous ? (
                    <>
                        <button onClick={() => onOpenAuth('login')} className={GUEST_BUTTON}>Anmelden</button>
                        <div className="h-5 w-px bg-slate-600" />
                        <button onClick={() => onOpenAuth('register')} className={GUEST_BUTTON}>Registrieren</button>
                    </>
                ) : (
                    <button
                        // Direkt in den Reiter, der etwas Neues hat -- sonst ist
                        // der rote Punkt ein Hinweis ohne Ziel. Freundschafts-
                        // anfragen vor Lobby-Einladungen, falls beides ansteht.
                        onClick={() => onOpenProfile(
                            friendRequestCount > 0 ? 'freunde' : inviteCount > 0 ? 'einladungen' : 'profil'
                        )}
                        className="flex items-center gap-3 hover:bg-slate-700/50 pr-4 pl-1 py-1 rounded-xl transition-colors relative"
                    >
                        <div className="relative shrink-0">
                            {userData?.photoURL ? (
                                <img src={userData.photoURL} alt="Avatar" className="w-8 h-8 rounded-full object-cover border border-slate-600" />
                            ) : (
                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center font-bold text-sm text-white">
                                    {initial}
                                </div>
                            )}
                            {badgeCount > 0 && (
                                <span className="absolute -top-1 -right-1 min-w-4.5 h-4.5 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-slate-800">
                                    {badgeCount}
                                </span>
                            )}
                        </div>
                        <span className={`text-sm font-bold font-mono ${userData?.handle ? 'text-white' : 'text-amber-400'}`}>
                            {userData ? label : 'Lade...'}
                        </span>
                    </button>
                )}
            </div>

        </div>
    );
}
