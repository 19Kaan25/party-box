import type { ReactNode } from 'react';
import { ArrowRight, VenetianMask } from 'lucide-react';
import { SECONDARY } from '../components/ui';
import { imposterHint, type HintMode } from './imposterWords';

/* Bildschirme, die „Jeder sein Handy“ und „Ein Handy“ gemeinsam haben. */

export const GO = 'min-h-14 w-full rounded-2xl bg-emerald-700 px-4 text-lg font-bold text-white transition-[background-color,scale] duration-150 hover:bg-emerald-600 enabled:active:scale-[0.97] disabled:bg-slate-700 disabled:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';
const LABEL = 'mb-2 text-sm font-bold text-slate-400';

/** Inhalt unter dem Spielmenü, Knöpfe immer sichtbar am unteren Rand. */
export function Screen({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
    return (
        <div className="flex min-h-dvh flex-col bg-slate-900 text-white">
            <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-4 pb-6 pt-20 text-center">{children}</div>
            {actions && (
                <div className="sticky bottom-0 z-30 border-t border-slate-700 bg-slate-900 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
                    <div className="mx-auto flex max-w-md flex-col gap-2 px-4 text-center">{actions}</div>
                </div>
            )}
        </div>
    );
}

/**
 * Groß steht, wer man ist: das Geheimwort oder „Imposter“. Das Hilfswort bleibt klein, sonst hält man es für das Geheimwort.
 * Aufbau und Farben sind bei jeder Rolle gleich, denn eine andere Karte sähe man vom Nachbarplatz aus.
 */
export function CardFace({ imposter, mode, round }: {
    imposter: boolean;
    mode?: HintMode;
    round: { word?: string | null; hint?: string; categoryName?: string };
}) {
    return (
        <span className="flex flex-col items-center gap-3">
            <span className="font-display text-4xl font-extrabold text-white [overflow-wrap:anywhere]">{imposter ? 'Imposter' : round.word}</span>
            <span className="text-xl text-slate-200 [overflow-wrap:anywhere]">{imposter ? imposterHint(mode, round) : 'Das ist das Geheimwort'}</span>
        </span>
    );
}

/** Neues Wort, neue Rollen: wenn jemand das Wort nicht kennt oder geht. */
export function RedealButton({ onRedeal, disabled }: { onRedeal: () => void; disabled?: boolean }) {
    return (
        <button
            type="button"
            disabled={disabled}
            onClick={() => { if (window.confirm('Neues Wort und neue Rollen austeilen?')) onRedeal(); }}
            className={SECONDARY}
        >
            Neu austeilen
        </button>
    );
}

/** Der Gewählte rät laut. Erst danach kommt das Wort: Ist der Host selbst Imposter, kennt er es nicht. */
export function GuessScreen({ name, word, shown, isHost, onShow, onResult }: {
    name: string; word: string; shown: boolean; isHost: boolean; onShow: () => void; onResult: (correct: boolean) => void;
}) {
    return (
        <Screen
            actions={!isHost ? undefined : shown ? (
                <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => onResult(true)} className={GO}>Richtig</button>
                    <button type="button" onClick={() => onResult(false)} className={`${SECONDARY} min-h-14 text-lg`}>Falsch</button>
                </div>
            ) : <button type="button" onClick={onShow} className={GO}>Wort aufdecken</button>}
        >
            <div className="my-auto">
                <VenetianMask size={56} className="mx-auto mb-4 text-emerald-300" />
                <h2 className="font-display text-4xl font-extrabold [overflow-wrap:anywhere]">{name}</h2>
                <p className="mt-1 text-xl font-bold">ist Imposter!</p>
                {shown ? (
                    <div className="mt-8">
                        <p className={LABEL}>Geheimwort</p>
                        <p className="font-display text-4xl font-extrabold text-emerald-300 [overflow-wrap:anywhere]">{word}</p>
                    </div>
                ) : <p className="mt-8 text-lg text-slate-300">Rate jetzt laut das Geheimwort. Du hast einen Versuch.</p>}
            </div>
        </Screen>
    );
}

export function ResultScreen({ round, mode, people, imposters, votedOut, caught, guessedCorrect, tieBreak, votes, points, actions }: {
    round: { word?: string | null; hint?: string; categoryName?: string };
    mode?: HintMode;
    people: { key: string; name: string }[];
    imposters: string[];
    votedOut?: string | null;
    caught?: boolean;
    guessedCorrect?: boolean | null;
    tieBreak?: boolean;
    /** Wer wen gewählt hat, nur wenn jeder am eigenen Handy abstimmt. */
    votes?: Record<string, string>;
    points: { key: string; name: string; points: number }[];
    actions: ReactNode;
}) {
    const nameOf = (key?: string | null) => people.find((p) => p.key === key)?.name ?? 'Unbekannt';
    const everyone = people.length > 0 && imposters.length === people.length;
    const heading = everyone ? 'Alle waren Imposter'
        : !caught ? 'Imposter entkommen'
            : imposters.length > 1 ? `1 von ${imposters.length} Impostern gefunden` : 'Imposter gefunden';
    const cast = people.filter((p) => votes?.[p.key]);
    return (
        <Screen actions={actions}>
            <div>
                <h2 className={`font-display text-4xl font-extrabold ${caught && !everyone ? 'text-emerald-300' : 'text-red-400'}`}>{heading}</h2>
                <p className="mt-2 text-slate-300 [overflow-wrap:anywhere]">
                    Gewählt: <strong className="text-white">{nameOf(votedOut)}</strong>{tieBreak && ' (Los nach Gleichstand)'}
                    {guessedCorrect && ', hat das Wort erraten'}
                </p>
            </div>

            <div className="rounded-3xl bg-slate-800 p-5">
                {round.word ? (
                    <>
                        <p className={LABEL}>Geheimwort</p>
                        <p className="font-display text-4xl font-extrabold [overflow-wrap:anywhere]">{round.word}</p>
                        {(mode ?? 'word') === 'word' && round.hint && <p className="mt-2 text-slate-300">Hilfswort: {round.hint}</p>}
                    </>
                ) : <p className="text-xl font-bold">Es gab kein Geheimwort.</p>}
            </div>

            {!everyone && (
                <div>
                    <h3 className={LABEL}>Imposter</h3>
                    <p className="text-xl font-bold [overflow-wrap:anywhere]">{imposters.map(nameOf).join(', ')}</p>
                </div>
            )}

            {cast.length > 0 && (
                <div>
                    <h3 className={LABEL}>Stimmen</h3>
                    <ul aria-label="Stimmen" className="space-y-1">
                        {cast.map((p) => (
                            <li key={p.key} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                                <span className="text-right text-slate-300 [overflow-wrap:anywhere]">{p.name}</span>
                                <ArrowRight size={16} aria-label="wählte" className="text-slate-400" />
                                <span className="text-left font-bold [overflow-wrap:anywhere]">{nameOf(votes![p.key])}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {points.length > 0 && (
                <div>
                    <h3 className={LABEL}>Punkte</h3>
                    <ul className="space-y-1">
                        {points.map((entry) => (
                            <li key={entry.key} className="flex justify-between gap-3">
                                <span className="text-left [overflow-wrap:anywhere]">{entry.name}</span>
                                <span className="font-bold text-yellow-400">+{entry.points}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </Screen>
    );
}

/** Host-Knöpfe unter dem Ergebnis. */
export function NextRound({ onNext, disabled, onSettings, onFinish }: { onNext: () => void; disabled?: boolean; onSettings: () => void; onFinish: () => void }) {
    return (
        <>
            <button type="button" onClick={onNext} disabled={disabled} className={GO}>Nächste Runde</button>
            <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={onSettings} className={SECONDARY}>Einstellungen</button>
                <button type="button" onClick={onFinish} className={SECONDARY}>Zur Lobby</button>
            </div>
        </>
    );
}
