import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, Minus, Plus, Square, SquareCheck } from 'lucide-react';
import { GAMES } from '../constants/games';

/** Rahmen der Spieleinstellungen: Spielname oben, Startknopf mit Hinweis immer sichtbar unten. */
export default function SetupShell({ game, accent, isHost, blockReason, onStart, everyone, children }: {
    game: string;
    /** Farbe des Spiels für den Startknopf, dieselbe wie bei `Choice`. */
    accent: string;
    isHost: boolean;
    /** Was zum Starten noch fehlt. */
    blockReason?: string | null;
    onStart: () => void;
    /** Was auch Mitspieler bedienen dürfen, zum Beispiel Spielhilfe oder eigenes Team. Alles andere ist für sie gesperrt. */
    everyone?: ReactNode;
    children: ReactNode;
}) {
    const info = GAMES.find((g) => g.key === game)!;
    const reasonId = useId();
    return (
        <div className="flex min-h-dvh flex-col bg-slate-900 text-white">
            <div className="mx-auto w-full max-w-2xl flex-1 px-4 pb-6 pt-20 sm:px-6">
                <h2 className="mb-2 flex items-center gap-3 font-display text-4xl font-extrabold">
                    <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${info.tile} ${info.ink}`}><info.icon size={26} /></span>
                    {info.title}
                </h2>
                {everyone}
                <fieldset disabled={!isHost} className="min-w-0 divide-y divide-slate-800">{children}</fieldset>
            </div>
            <div className="sticky bottom-0 z-30 border-t border-slate-700 bg-slate-900 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
                <div className="mx-auto max-w-2xl px-4 text-center sm:px-6">
                    {isHost ? (
                        <>
                            <p id={reasonId} role="status" className={blockReason ? 'mb-2 text-sm text-amber-300' : 'sr-only'}>{blockReason}</p>
                            <button
                                onClick={onStart}
                                disabled={!!blockReason}
                                aria-describedby={blockReason ? reasonId : undefined}
                                className={`min-h-14 w-full rounded-2xl text-lg font-bold disabled:bg-slate-700 disabled:text-slate-400 ${accent} ${PRESS}`}
                            >
                                Spiel starten
                            </button>
                        </>
                    ) : <p className="py-2 text-slate-300">Der Host wählt aus und startet.</p>}
                </div>
            </div>
        </div>
    );
}

export function SetupSection({ title, hint, action, children }: {
    title: ReactNode;
    hint?: ReactNode;
    /** Rechts neben dem Titel, zum Beispiel `AllOrNone`. */
    action?: ReactNode;
    children?: ReactNode;
}) {
    const id = useId();
    return (
        <div role="group" aria-labelledby={id} className="py-5">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h3 id={id} className="font-bold">{title}</h3>
                {action}
            </div>
            {children}
            {hint && <p className="mt-2 text-sm text-slate-400">{hint}</p>}
        </div>
    );
}

/** Der Bereich klappt ganz unten auf, ohne Scrollen läge er unsichtbar hinter der Leiste mit dem Startknopf. */
function showOpened({ currentTarget }: { currentTarget: HTMLDetailsElement }) {
    if (!currentTarget.open) return;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    currentTarget.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
}

/** Selten geänderte Regeln, eingeklappt. Mitspieler können sie auch aufklappen. */
export function MoreRules({ children }: { children: ReactNode }) {
    return (
        <details className="group scroll-mt-20" onToggle={showOpened}>
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between py-3 font-bold [&::-webkit-details-marker]:hidden">
                Weitere Regeln
                <ChevronDown size={20} className="text-slate-400 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="divide-y divide-slate-800">{children}</div>
        </details>
    );
}

/** Auswahl zum Antippen. Ist `value` eine Liste, geht mehreres gleichzeitig (mit Kästchen, an und aus gleich breit). */
export function Choice<T extends string | number | boolean>({ options, value, onChange, accent, grid }: {
    options: readonly (readonly [T, string, ...unknown[]])[];
    value: T | T[];
    onChange: (next: never) => void;
    accent: string;
    /** Zwei gleich breite Spalten für lange Listen. Bei ungerader Anzahl füllt der letzte Eintrag die Zeile. */
    grid?: boolean;
}) {
    const multi = Array.isArray(value);
    return (
        <div className={grid ? 'grid grid-cols-2 gap-2' : 'flex flex-wrap gap-2'}>
            {options.map(([key, label]) => {
                const on = multi ? value.includes(key) : value === key;
                const Box = on ? SquareCheck : Square;
                const next = !multi ? key : on ? value.filter((v) => v !== key) : [...value, key];
                return (
                    <button
                        key={String(key)}
                        type="button"
                        aria-pressed={on}
                        onClick={() => onChange(next as never)}
                        className={`flex min-h-11 items-center gap-1.5 rounded-xl font-medium ${grid ? 'px-3 text-left text-[15px] leading-tight last:odd:col-span-full max-[400px]:text-sm' : 'px-4'} ${on ? accent : 'bg-slate-800 text-slate-300 enabled:hover:bg-slate-700'} ${PRESS}`}
                    >
                        {multi && <Box size={18} className={`shrink-0 ${grid ? '' : '-ml-1'}`} />}{label}
                    </button>
                );
            })}
        </div>
    );
}

/** Alles an oder alles aus, für lange Mehrfachauswahlen. */
export function AllOrNone<T extends string | number>({ all, value, onChange }: { all: T[]; value: T[]; onChange: (next: T[]) => void }) {
    const button = `min-h-11 rounded-xl px-3 font-medium text-slate-300 enabled:hover:bg-slate-800 disabled:text-slate-500 ${PRESS}`;
    return (
        <div className="-my-2 flex shrink-0">
            <button type="button" onClick={() => onChange(all)} disabled={value.length === all.length} className={button}>Alle</button>
            <button type="button" onClick={() => onChange([])} disabled={value.length === 0} className={button}>Keine</button>
        </div>
    );
}

/** Sekunden: gängige Werte zum Antippen oder eine eigene Zahl. Gespeichert wird nur, was zwischen `min` und `max` liegt. */
export function SecondsChoice({ options, value, min, max, onChange, accent }: {
    options: number[]; value: number; min: number; max: number; onChange: (next: number) => void; accent: string;
}) {
    const custom = !options.includes(value);
    const [draft, setDraft] = useState<string | null>(null); // nur während des Tippens
    return (
        <div className="flex flex-wrap gap-2">
            <Choice options={options.map((s) => [s, s === 0 ? 'Aus' : `${s} s`] as const)} value={value} onChange={onChange} accent={accent} />
            <label className={`flex min-h-11 items-center gap-2 rounded-xl py-1 pl-4 pr-3 font-medium ${custom ? accent : 'bg-slate-800 text-slate-300'}`}>
                Eigene
                <input
                    type="text"
                    inputMode="numeric"
                    maxLength={String(max).length}
                    aria-label={`Eigene Zeit in Sekunden, ${min} bis ${max}`}
                    placeholder={`${min}–${max}`}
                    value={draft ?? (custom ? value : '')}
                    onChange={(e) => {
                        const text = e.target.value.replace(/\D/g, '');
                        setDraft(text);
                        if (+text >= min && +text <= max) onChange(+text);
                    }}
                    onBlur={() => {
                        const next = Math.max(min, Math.min(max, Number(draft)));
                        if (draft && next !== value) onChange(next);
                        setDraft(null);
                    }}
                    className="w-20 rounded-lg bg-slate-950 px-2 py-1.5 text-center text-base text-white placeholder:text-slate-400"
                />
                s
            </label>
        </div>
    );
}

export function Stepper({ value, min, max, step = 1, onChange, label, text = value }: {
    value: number; min: number; max: number; step?: number; onChange: (next: number) => void; label: string;
    /** Anzeige statt der Zahl, zum Beispiel „∞“. */
    text?: ReactNode;
}) {
    const button = `flex size-11 items-center justify-center rounded-xl bg-slate-800 enabled:hover:bg-slate-700 disabled:text-slate-500 ${PRESS}`;
    return (
        <div className="flex items-center gap-2">
            <button type="button" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label={`${label} verringern`} className={button}><Minus size={18} /></button>
            <span className="min-w-12 text-center text-xl font-bold tabular-nums whitespace-nowrap">{text}</span>
            <button type="button" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label={`${label} erhöhen`} className={button}><Plus size={18} /></button>
        </div>
    );
}

const PRESS = 'transition-[background-color,scale] duration-150 enabled:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
