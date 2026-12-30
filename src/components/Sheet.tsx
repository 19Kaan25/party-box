import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** Fenster über der App. Schließt per ✕, Escape und Tipp daneben; ohne `onClose` gar nicht. */
export default function Sheet({ label, onClose, children }: { label: string; onClose?: () => void; children: ReactNode }) {
    const panel = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose?.(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    return (
        // Auf dem Handy oben: Die Tastatur verdeckt sonst die Eingabefelder.
        <div className="fixed inset-0 z-[100] flex items-start justify-center p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:items-center">
            <div data-testid="sheet-backdrop" className="absolute inset-0 bg-slate-950/70" onClick={onClose} />
            <div
                ref={panel} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}
                className="relative flex max-h-full w-full max-w-md flex-col rounded-3xl bg-slate-800 text-slate-100 shadow-2xl focus:outline-none sm:max-h-[88vh]"
            >
                {onClose && (
                    <button onClick={onClose} aria-label="Schließen" className="absolute right-2 top-2 z-10 flex size-11 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-700">
                        <X size={22} />
                    </button>
                )}
                {children}
            </div>
        </div>
    );
}
