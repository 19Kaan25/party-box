import { useState } from 'react';
import { Check, X, SkipForward, Minus, Plus, Eye, Users } from 'lucide-react';
import type { Clue } from './jeopardyLogic';

/** Lösung für Moderator bzw. Wertenden: Antwort und weitere zulässige Antworten. */
export function Solution({ clue }: { clue: Clue }) {
    return (
        <div className="rounded-2xl border-2 border-green-500/50 bg-green-500/10 p-4">
            <p className="text-xs uppercase tracking-wider text-green-300 mb-1 flex items-center gap-1"><Eye size={14} /> Lösung</p>
            <p className="text-2xl font-black text-green-200 break-words">{clue.answer}</p>
            {clue.accept && clue.accept.length > 0 && (
                <p className="text-sm text-green-300/80 mt-1">Zählt auch: {clue.accept.join(', ')}</p>
            )}
        </div>
    );
}

/** Richtig / Falsch für die eine Person, die gerade wertet. */
export function RulingButtons({ label, onRule, disabled }: { label: string; onRule: (correct: boolean) => void; disabled?: boolean }) {
    return (
        <div>
            <p className="text-sm text-slate-300 mb-2 text-center">Antwort von <b>{label}</b>:</p>
            <div className="grid grid-cols-2 gap-3">
                <button onClick={() => onRule(true)} disabled={disabled} className="bg-green-600 hover:bg-green-500 disabled:opacity-40 rounded-2xl py-4 text-lg font-bold flex items-center justify-center gap-2">
                    <Check size={22} /> Richtig
                </button>
                <button onClick={() => onRule(false)} disabled={disabled} className="bg-red-600 hover:bg-red-500 disabled:opacity-40 rounded-2xl py-4 text-lg font-bold flex items-center justify-center gap-2">
                    <X size={22} /> Falsch
                </button>
            </div>
        </div>
    );
}

/** Reinrufen (Fernseher): Der Moderator tippt an, wer zuerst gerufen hat, auch mehrere nacheinander. */
export function ShoutButtons({ sides, onShout }: { sides: { key: string; name: string; bg: string }[]; onShout: (side: string) => void }) {
    if (sides.length === 0) return null;
    return (
        <div role="group" aria-label="Wer war zuerst?" className="bg-slate-800 rounded-3xl p-4 border border-slate-700">
            <p className="text-sm text-slate-300 mb-2 text-center">Wer hat zuerst gerufen?</p>
            <div className="grid grid-cols-2 gap-2">
                {sides.map((s) => (
                    <button key={s.key} onClick={() => onShout(s.key)} className={`${s.bg} rounded-2xl py-3 px-2 font-bold truncate active:scale-95`}>{s.name}</button>
                ))}
            </div>
        </div>
    );
}

/** Kleine Taste: wer ist in welchem Team? */
export function TeamsButton({ teams }: { teams: { key: string; name: string; text: string; members: string }[] }) {
    const [open, setOpen] = useState(false);
    return (
        <div>
            <button onClick={() => setOpen(!open)} aria-expanded={open} className="mx-auto px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-600 text-sm font-bold flex items-center gap-1.5">
                <Users size={14} /> Teams
            </button>
            {open && (
                <div role="region" aria-label="Teams" className="mt-2 rounded-2xl bg-slate-800 border border-slate-600 p-3 space-y-1.5">
                    {teams.map((t) => <p key={t.key}><b className={t.text}>{t.name}:</b> {t.members}</p>)}
                </div>
            )}
        </div>
    );
}

export function SkipClueButton({ onSkip }: { onSkip: () => void }) {
    return (
        <button onClick={onSkip} className="w-full text-sm text-slate-400 underline flex items-center justify-center gap-1 py-2">
            <SkipForward size={14} /> Frage ohne Punkte auflösen
        </button>
    );
}

function ScoreRow({ label, labelCls, score, onSet }: { label: string; labelCls: string; score: number; onSet: (value: number) => void }) {
    const [text, setText] = useState<string | null>(null);
    const commit = () => {
        if (text == null) return;
        const value = Math.round(Number(text));
        if (Number.isFinite(value)) onSet(value);
        setText(null);
    };
    return (
        <div className="flex items-center gap-2">
            <span className={`flex-1 min-w-0 truncate font-bold ${labelCls}`}>{label}</span>
            <button onClick={() => onSet(score - 100)} aria-label={`${label}: 100 Punkte abziehen`} className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center">
                <Minus size={16} />
            </button>
            <input
                type="number"
                inputMode="numeric"
                aria-label={`Punkte ${label}`}
                value={text ?? String(score)}
                onChange={(e) => setText(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                className="w-24 bg-slate-900 border border-slate-700 rounded-xl px-2 py-2 text-center font-mono"
            />
            <button onClick={() => onSet(score + 100)} aria-label={`${label}: 100 Punkte dazu`} className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center">
                <Plus size={16} />
            </button>
        </div>
    );
}

/** Punktestand von Hand korrigieren (nur Moderator). */
export function ScoreEditor({ order, scores, nameOf, textOf, onSet }: {
    order: string[];
    scores: Record<string, number>;
    nameOf: (team: string) => string;
    textOf: (team: string) => string;
    onSet: (team: string, value: number) => void;
}) {
    return (
        <div className="bg-slate-800 rounded-3xl p-4 border border-slate-700 space-y-2">
            <p className="text-sm font-bold text-slate-300">Punkte bearbeiten</p>
            {order.map((k) => (
                <ScoreRow key={k} label={nameOf(k)} labelCls={textOf(k)} score={scores[k] || 0} onSet={(v) => onSet(k, v)} />
            ))}
        </div>
    );
}
