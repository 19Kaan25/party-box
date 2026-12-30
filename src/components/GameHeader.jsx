import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Home, LogOut, Menu, RotateCcw, X } from 'lucide-react';

const GlobalGameHeaderContext = createContext(false);

/** Unterdrueckt die alten, phasenweise eingebauten Header der Engines. */
export function GlobalGameHeaderProvider({ children }) {
    return (
        <GlobalGameHeaderContext.Provider value={true}>
            {children}
        </GlobalGameHeaderContext.Provider>
    );
}

/** Klappt erst nach etwas Scrollen ein und erst ganz oben wieder aus, sonst flackert es an der Grenze. */
function useScrolledDown() {
    const [down, setDown] = useState(() => window.scrollY > 24);
    useEffect(() => {
        const update = () => setDown((was) => window.scrollY > (was ? 8 : 24));
        window.addEventListener('scroll', update, { passive: true });
        return () => window.removeEventListener('scroll', update);
    }, []);
    return down;
}

/** Schwebender Knopf, dessen Text beim Scrollen einfährt; das Symbol bleibt. */
function HeaderButton({ icon, label, compact, ...props }) {
    return (
        <button
            type="button"
            data-compact={compact}
            className="pointer-events-auto flex h-11 items-center rounded-2xl border border-slate-600 bg-slate-900 px-3 text-sm font-bold text-white shadow-lg shadow-slate-950/50 transition-[background-color,scale] duration-150 hover:bg-slate-800 active:scale-[0.97] disabled:opacity-50"
            {...props}
        >
            {icon}
            <span className={`grid transition-[grid-template-columns,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${compact ? 'grid-cols-[0fr] opacity-0' : 'grid-cols-[1fr]'}`}>
                <span className="min-w-0 overflow-hidden whitespace-nowrap"><span className="pl-2">{label}</span></span>
            </span>
        </button>
    );
}

const GameHeader = ({
    isHost,
    leaveLobby,
    updateLobbyStatus,
    global = false,
    onReturnToLobby,
    onRestart,
    inSetup = false,
    previousStep = null,   // { label, run }: Schritt zurück innerhalb der Einstellungen
}) => {
    const globallyManaged = useContext(GlobalGameHeaderContext);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const compact = useScrolledDown();
    const menuRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const onPointer = (event) => { if (!menuRef.current?.contains(event.target)) setOpen(false); };
        const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
        document.addEventListener('pointerdown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    // Die Engines enthalten noch viele historische GameHeader-Aufrufe. Sobald
    // GameRouter den globalen Header bereitstellt, duerfen sie nichts doppeln.
    if (globallyManaged && !global) return null;

    const run = async (action) => {
        setBusy(true);
        try {
            await action?.();
            setOpen(false);
        } finally {
            setBusy(false);
        }
    };

    const handleReturnToLobby = () => {
        const message = isHost
            ? 'Spiel für alle beenden und zur Lobby zurückkehren? Nicht verteilte Punkte gehen verloren.'
            : 'Zur Lobbyansicht zurückkehren? Das Spiel läuft für die anderen weiter und du kannst wieder einsteigen.';
        // In den Einstellungen gibt es noch nichts zu verlieren, der Host geht ohne Nachfrage zurück.
        if ((isHost && inSetup) || window.confirm(message)) run(onReturnToLobby || (() => (
            isHost
                ? updateLobbyStatus('LOBBY_WAITING', null, { gameState: {} })
                : leaveLobby()
        )));
    };

    const handleRestart = () => {
        if (!window.confirm('Laufende Runde verwerfen und für alle zu den Spieleinstellungen zurückkehren? Nicht verteilte Punkte gehen verloren.')) return;
        run(onRestart);
    };

    const handleMainMenu = () => {
        const hostNote = isHost
            ? ' Ein anderer Spieler wird automatisch Partyleiter und kann das laufende Spiel fortsetzen.'
            : '';
        if (!window.confirm(`Lobby verlassen und zum Hauptmenü zurückkehren?${hostNote}`)) return;
        run(leaveLobby);
    };

    // Rueckfall fuer eine Engine, die ausserhalb des Routers gerendert wuerde.
    if (!global) {
        return (
            <div className="fixed right-4 top-4 z-[80]">
                <button
                    onClick={isHost ? handleReturnToLobby : handleMainMenu}
                    className="flex items-center gap-1 rounded-lg border border-red-500/20 bg-slate-900/90 px-3 py-1.5 text-sm text-red-400 shadow-lg backdrop-blur-sm hover:text-red-300"
                >
                    {isHost ? <Home size={16} /> : <LogOut size={16} />}
                    {isHost ? 'Zur Lobby' : 'Zum Hauptmenü'}
                </button>
            </div>
        );
    }

    return (
        <div className="pointer-events-none fixed inset-x-3 top-3 z-[80] flex items-start justify-between sm:inset-x-6 sm:top-4">
            {inSetup ? (
                <HeaderButton
                    icon={<ArrowLeft size={18} />}
                    label={previousStep?.label ?? 'Lobby'}
                    compact={compact}
                    aria-label={previousStep ? `Zurück: ${previousStep.label}` : 'Zur Lobby'}
                    disabled={busy}
                    onClick={previousStep ? () => run(previousStep.run) : handleReturnToLobby}
                />
            ) : <span />}

            <div ref={menuRef} className="flex flex-col items-end">
                <HeaderButton
                    icon={open ? <X size={18} /> : <Menu size={18} />}
                    label="Spielmenü"
                    compact={compact && !open}
                    aria-label="Spielmenü"
                    aria-expanded={open}
                    onClick={() => setOpen((value) => !value)}
                />

                {open && (
                    <div className="pointer-events-auto mt-2 w-[min(19rem,calc(100vw-1.5rem))] origin-top-right overflow-hidden rounded-2xl border border-slate-600 bg-slate-900 p-2 shadow-xl shadow-slate-950/60 transition-[opacity,scale] duration-150 ease-out starting:scale-95 starting:opacity-0 motion-reduce:transition-none">
                        {isHost && !inSetup && (
                            <button
                                type="button"
                                disabled={busy}
                                onClick={handleRestart}
                                className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                            >
                                <RotateCcw size={19} className="mt-0.5 shrink-0 text-amber-400" />
                                <span>
                                    <span className="block font-bold">Zu den Spieleinstellungen</span>
                                    <span className="block text-xs text-slate-400">Runde für alle neu aufsetzen</span>
                                </span>
                            </button>
                        )}

                        <button
                            type="button"
                            disabled={busy}
                            onClick={handleReturnToLobby}
                            className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                        >
                            <Home size={19} className="mt-0.5 shrink-0 text-purple-400" />
                            <span>
                                <span className="block font-bold">Zurück zur Lobby</span>
                                <span className="block text-xs text-slate-400">
                                    {isHost ? 'Spiel für alle beenden' : 'Spiel läuft für die anderen weiter'}
                                </span>
                            </span>
                        </button>

                        <button
                            type="button"
                            disabled={busy}
                            onClick={handleMainMenu}
                            className="flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left text-red-300 hover:bg-red-950/40 disabled:opacity-50"
                        >
                            <LogOut size={19} className="mt-0.5 shrink-0" />
                            <span>
                                <span className="block font-bold">Zum Hauptmenü</span>
                                <span className="block text-xs text-red-300/70">Lobby vollständig verlassen</span>
                            </span>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default GameHeader;
