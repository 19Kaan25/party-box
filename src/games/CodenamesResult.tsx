import { RotateCcw, Trophy } from 'lucide-react';
import { SECONDARY } from '../components/ui';
import CodenamesBoard from './CodenamesBoard';
import { TEAM_NAMES, otherTeam, type BoardCard, type Round } from './codenamesLogic';

/** Ende der Partie: Sieger, Grund und das aufgelöste Spielfeld. */
export default function CodenamesResult({ board, round, isHost, onFinish }: {
    board: BoardCard[]; round: Round; isHost: boolean; onFinish: (again: boolean) => void;
}) {
    const winner = round.winner!;
    return (
        <div className="flex min-h-dvh flex-col bg-slate-900 text-white">
            <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-2 pb-6 pt-16 sm:px-6">
                <div className="text-center">
                    <h2 className={`font-display text-4xl font-extrabold ${winner === 'red' ? 'text-red-400' : 'text-blue-400'}`}>{TEAM_NAMES[winner]} gewinnt!</h2>
                    <p className="mt-2 text-slate-300">
                        {round.reason === 'black'
                            ? `${TEAM_NAMES[otherTeam(winner)]} hat den Attentäter aufgedeckt.`
                            : `Alle Karten von ${TEAM_NAMES[winner]} sind aufgedeckt.`}
                    </p>
                </div>
                <CodenamesBoard board={board} revealed={round.revealed} showAll />
                {isHost ? (
                    <div className="mx-auto flex w-full max-w-sm flex-col gap-2">
                        <button onClick={() => onFinish(true)} className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-red-700 text-lg font-bold text-white hover:bg-red-600">
                            <RotateCcw size={18} aria-hidden /> Nochmal
                        </button>
                        <button onClick={() => onFinish(false)} className={`${SECONDARY} flex items-center justify-center gap-2`}>
                            <Trophy size={18} aria-hidden /> Zurück zur Lobby
                        </button>
                    </div>
                ) : <p className="text-center text-slate-300">Der Host entscheidet, wie es weitergeht.</p>}
            </div>
        </div>
    );
}
