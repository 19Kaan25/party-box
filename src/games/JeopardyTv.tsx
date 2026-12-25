import type { ReactNode } from 'react';
import { Crown, Hourglass, RotateCw } from 'lucide-react';
import { POINTS, cellKey } from './jeopardyLogic';

/**
 * Das Fernseher-Handy: quer, per AirPlay/Bildschirmübertragung gespiegelt. Reine Anzeige aus Props.
 * Alle Größen hängen an der Bildschirmhöhe (dvh), damit es auf Handy und Laptop gleich aussieht.
 * `clue.solution` füllt die Engine erst bei REVEAL, vorher darf hier nichts davon ankommen.
 */
export interface TvSide { key: string; name: string; text: string; ring: string; score: number; token: ReactNode; members: string; rank: number; active: boolean }
export interface TvClue {
    category: string;
    value: number;
    question: string;
    hint?: string;
    solution: string | null;
    seconds: number | null;
    queue: { id: string; name: string; label: string; cls: string }[];
    log: { name: string; text: string; delta: string }[];
}
interface Props {
    sides: TvSide[];
    categories: string[];
    used: Record<string, unknown>;
    banner: { title: string; sub: string; bg: string; token: ReactNode };
    clue: TvClue | null;
    ended: boolean;
    /** Nur beim Host: Geräte ändern bzw. am Ende „Nochmal“. */
    controls: ReactNode;
}

const questionSize = (length: number, small: boolean) => {
    if (length <= 12) return small ? 'text-[16dvh]' : 'text-[30dvh]';
    if (small) return length > 90 ? 'text-[5.5dvh]' : 'text-[7dvh]';
    return length > 120 ? 'text-[7.5dvh]' : length > 60 ? 'text-[9dvh]' : 'text-[11dvh]';
};

function Scores({ sides }: { sides: TvSide[] }) {
    const many = sides.length > 7;
    return (
        <div className={`w-[25vw] shrink-0 min-h-0 grid content-start ${sides.length > 12 ? 'grid-cols-2 gap-[0.6dvh] text-[2.8dvh] leading-none' : many ? 'grid-cols-2 gap-[1dvh] text-[3dvh]' : 'gap-[1dvh] text-[4.5dvh]'}`}>
            {sides.map((s) => (
                <div key={s.key} className={`min-w-0 rounded-[1.5dvh] bg-slate-800 px-[1.2dvh] ${sides.length > 12 ? 'border' : 'border-2'} ${many ? 'py-[0.4dvh]' : 'py-[1dvh] flex items-center gap-[1dvh]'} ${s.active ? s.ring : 'border-slate-700'}`}>
                    {!many && s.token}
                    <p className={`flex-1 min-w-0 truncate font-bold ${s.text}`}>{s.name}</p>
                    <p className="font-mono font-bold">{s.score}</p>
                </div>
            ))}
        </div>
    );
}

function BoardView({ categories, used }: { categories: string[]; used: Record<string, unknown> }) {
    return (
        <div className="flex-1 min-w-0 min-h-0 grid grid-cols-5 grid-rows-[1.2fr_repeat(5,minmax(0,1fr))] gap-[1dvh]">
            {categories.map((name, ci) => (
                <div key={ci} lang="de" className="min-w-0 rounded-[1.5dvh] bg-blue-950 border border-blue-800 px-[0.5dvh] flex items-center justify-center text-center text-[3.4dvh] leading-tight font-bold uppercase break-words hyphens-auto">
                    <span className="min-w-0">{name}</span>
                </div>
            ))}
            {POINTS.map((p, pi) => categories.map((_, ci) => (
                <div key={cellKey(ci, pi)} className={`rounded-[1.5dvh] flex items-center justify-center font-black text-[7dvh] leading-none ${used[cellKey(ci, pi)] ? 'bg-slate-800/40' : 'bg-blue-700 border border-blue-500 text-amber-300'}`}>
                    {used[cellKey(ci, pi)] ? '' : p}
                </div>
            )))}
        </div>
    );
}

function ClueView({ clue }: { clue: TvClue }) {
    const done = clue.solution !== null;
    return (
        <div className="flex-1 min-w-0 min-h-0 rounded-[3dvh] bg-blue-800 border-2 border-blue-500 p-[2dvh] flex flex-col items-center text-center">
            <div className="w-full flex items-center justify-between text-[4.5dvh] text-blue-200 font-bold">
                <span className="truncate">{clue.category} · {clue.value}</span>
                {clue.seconds !== null && (
                    <span className={`shrink-0 font-mono text-[7dvh] leading-none flex items-center gap-[1dvh] ${clue.seconds <= 5 ? 'text-red-300' : 'text-white'}`}>
                        <Hourglass className="w-[5dvh] h-[5dvh]" /> {clue.seconds}
                    </span>
                )}
            </div>
            <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-center gap-[1.5dvh]">
                <p className={`font-bold leading-tight break-words max-w-full ${questionSize(clue.question.length, done || clue.queue.length > 0)}`}>{clue.question}</p>
                {clue.hint && <p className="text-[4dvh] text-blue-200">{clue.hint}</p>}
                {done && <p className="rounded-[2dvh] bg-green-600 px-[3dvh] py-[1dvh] text-[7dvh] leading-tight font-black break-words max-w-full">{clue.solution}</p>}
            </div>
            {clue.queue.length > 0 && (
                <ol aria-label="Buzz-Reihenfolge" className="flex flex-wrap justify-center gap-[1dvh] text-[4dvh]">
                    {clue.queue.map((b, i) => (
                        <li key={b.id} className={`rounded-[1.5dvh] bg-slate-900/70 px-[1.5dvh] ${b.cls}`}>{i + 1}. {b.name} <span className="text-[3dvh]">{b.label}</span></li>
                    ))}
                </ol>
            )}
            {clue.log.length > 0 && (
                <div className="flex flex-wrap justify-center gap-[1dvh] text-[4.5dvh] font-bold">
                    {clue.log.map((e, i) => <p key={i} className={`rounded-[1.5dvh] bg-slate-900/70 px-[1.5dvh] ${e.text}`}>{e.name} <span className="font-mono text-white">{e.delta}</span></p>)}
                </div>
            )}
        </div>
    );
}

function EndView({ sides }: { sides: TvSide[] }) {
    const many = sides.length > 5;
    return (
        <div className="flex-1 min-h-0 flex flex-col items-center gap-[2dvh]">
            <h2 className="text-[10dvh] leading-none font-black uppercase tracking-wider text-amber-400">Endergebnis</h2>
            <div className={`w-full max-w-[85vw] grid gap-[1.2dvh] ${many ? 'grid-cols-2' : ''} ${sides.length > 12 ? 'text-[3.2dvh]' : 'text-[5dvh]'}`}>
                {[...sides].sort((a, b) => a.rank - b.rank).map((s) => (
                    <div key={s.key} className={`min-w-0 rounded-[2dvh] border px-[2dvh] py-[0.8dvh] flex items-center gap-[1.5dvh] ${s.rank === 1 ? 'bg-yellow-500/10 border-yellow-500/50' : 'bg-slate-800 border-slate-700'}`}>
                        <span className="font-black">{s.rank}</span>
                        {s.rank === 1 && <Crown className="w-[5dvh] h-[5dvh] text-yellow-400 shrink-0" />}
                        <span className="flex-1 min-w-0">
                            <span className={`block truncate font-bold ${s.text}`}>{s.name}</span>
                            {s.members && <span className="block truncate text-[3dvh] text-slate-400">{s.members}</span>}
                        </span>
                        <span className="font-mono font-bold text-amber-300">{s.score}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default function JeopardyTv({ sides, categories, used, banner, clue, ended, controls }: Props) {
    return (
        <div className="fixed inset-0 z-40 bg-slate-950 text-white overflow-hidden">
            {/* Hochkant: nur die Anleitung. Eine Web-App kann die Übertragung nicht selbst starten. */}
            <div className="hidden portrait:flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
                <RotateCw size={56} className="text-amber-400" />
                <p className="text-2xl font-black">Dreh das Handy quer</p>
                <p className="text-slate-300 max-w-sm">Dieses Handy zeigt das Spiel auf dem Fernseher. Dreht es sich nicht, schalte die Ausrichtungssperre aus.</p>
                <p className="text-slate-400 text-sm max-w-sm"><b>iPhone:</b> Kontrollzentrum → Bildschirmsynchronisierung → Fernseher wählen.</p>
                <p className="text-slate-400 text-sm max-w-sm"><b>Android:</b> Schnelleinstellungen → Bildschirm übertragen (Smart View, Cast).</p>
            </div>

            <div className="portrait:hidden h-full flex flex-col gap-[1.5dvh] p-[2dvh]">
                {ended ? <EndView sides={sides} /> : (
                    <>
                        {/* Rechts bleibt Platz für das Spielmenü (endet bei 62 px), daher auch die Mindesthöhe. */}
                        <div aria-live="polite" className={`mr-40 min-h-14 rounded-[2dvh] px-[2dvh] py-[1dvh] flex items-center justify-center gap-[1.5dvh] ${banner.bg}`}>
                            {banner.token}
                            <p className="text-[6.5dvh] leading-tight font-black truncate">{banner.title}</p>
                            {banner.sub && <p className="text-[4dvh] font-semibold truncate">{banner.sub}</p>}
                        </div>
                        <div className="flex-1 min-h-0 flex gap-[2dvh]">
                            {clue ? <ClueView clue={clue} /> : <BoardView categories={categories} used={used} />}
                            <Scores sides={sides} />
                        </div>
                    </>
                )}
            </div>
            {controls && <div className="absolute bottom-3 right-3 max-w-[calc(100vw-1.5rem)] flex justify-end">{controls}</div>}
        </div>
    );
}
