import { Bookmark, Circle, Skull, Square } from 'lucide-react';
import type { BoardCard, Color } from './codenamesLogic';

const COLOR: Record<Color, { label: string; card: string; Icon?: typeof Circle }> = {
    red: { label: 'rot', card: 'bg-red-700 text-white', Icon: Circle },
    blue: { label: 'blau', card: 'bg-blue-700 text-white', Icon: Square },
    neutral: { label: 'neutral', card: 'bg-stone-300 text-slate-900' },
    black: { label: 'Attentäter', card: 'bg-black text-white ring-2 ring-inset ring-white', Icon: Skull },
};

/** Ungefähre Breite in em (fett), ein „m“ ist gut doppelt so breit wie ein „i“. */
const widthOf = (text: string) => [...text].reduce((sum, c) => sum + (/[mwMW]/.test(c) ? 0.98 : /[iljtfrI1.']/.test(c) ? 0.42 : /\p{Lu}/u.test(c) ? 0.76 : 0.64), 0);
/** So groß, dass der längste Wortteil in eine Zeile passt. Unter 11,5 px wird es nicht kleiner, dann trennt der Browser das Wort. */
const fontSize = (word: string) => `clamp(11.5px, calc(92cqw / ${Math.max(...word.split(/[\s-]/).map(widthOf)).toFixed(2)}), 1.5rem)`;

interface Props {
    board: BoardCard[];
    revealed: Record<number, unknown>;
    /** Chefs und die Auswertung sehen alle Farben, sonst nur die der aufgedeckten Karten. */
    showAll: boolean;
    /** Aufgedeckte treten zurück, damit der Chef sieht, was noch offen ist. */
    fadeRevealed?: boolean;
    selected?: number | null;
    onSelect?: (card: number) => void;
    /** Kartennummer → Namen, die sie vorgemerkt haben. */
    marks?: Record<number, string[]>;
    myMarks?: number[];
    onMark?: (card: number) => void;
}

export default function CodenamesBoard({ board, revealed, showAll, fadeRevealed, selected, onSelect, marks = {}, myMarks = [], onMark }: Props) {
    return (
        <div role="group" aria-label="Spielfeld" className="grid flex-1 auto-rows-fr grid-cols-5 gap-1.5 sm:gap-3">
            {board.map(({ word, color }, i) => {
                const open = !!revealed[i];
                const seen = open || showAll;
                const { label, card, Icon } = COLOR[color];
                const names = open ? [] : marks[i] ?? [];
                const marked = myMarks.includes(i);
                return (
                    <div key={i} className="@container relative min-h-16 sm:min-h-20">
                        <button
                            type="button"
                            disabled={!onSelect || open}
                            aria-pressed={onSelect && !open ? selected === i : undefined}
                            aria-label={[word, seen && label, open && fadeRevealed !== undefined && 'aufgedeckt'].filter(Boolean).join(', ')}
                            onClick={() => onSelect?.(i)}
                            className={`flex size-full items-center justify-center rounded-xl px-0.5 text-center font-bold leading-tight transition-[background-color,scale] duration-150 enabled:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${seen ? card : 'bg-slate-700 text-white enabled:hover:bg-slate-600'} ${open && fadeRevealed ? 'line-through opacity-35' : ''} ${selected === i ? 'outline-3 outline-offset-1 outline-white' : ''}`}
                        >
                            {seen && Icon && <Icon size={12} aria-hidden className="absolute left-1.5 top-1.5" fill={color === 'black' ? 'none' : 'currentColor'} />}
                            <span style={{ fontSize: fontSize(word) }} className="min-w-0 max-w-full hyphens-auto break-words">{word}</span>
                        </button>
                        {onMark && !open && (
                            <button
                                type="button"
                                aria-pressed={marked}
                                aria-label={`${word} vormerken`}
                                onClick={() => onMark(i)}
                                className="absolute right-0 top-0 flex size-8 items-start justify-end rounded-xl p-1.5 focus-visible:outline-2 focus-visible:outline-white"
                            >
                                <Bookmark size={15} aria-hidden fill={marked ? 'currentColor' : 'none'} className={marked ? 'text-amber-300' : 'text-slate-300'} />
                            </button>
                        )}
                        {names.length > 0 && (
                            <p className="pointer-events-none absolute inset-x-1 bottom-1 flex justify-center gap-0.5">
                                <span className="sr-only">Vorgemerkt von {names.join(', ')}</span>
                                {names.map((name, n) => (
                                    <span key={n} aria-hidden className="min-w-4 rounded-full bg-amber-300 px-1 text-center text-[10px] font-bold leading-4 text-slate-900">{name.slice(0, 2)}</span>
                                ))}
                            </p>
                        )}
                    </div>
                );
            })}
        </div>
    );
}
