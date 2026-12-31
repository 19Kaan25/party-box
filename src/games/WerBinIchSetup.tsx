import { ChevronDown } from 'lucide-react';
import SetupShell, { Choice, SetupSection } from '../components/SetupShell';
import type { LobbyPlayer } from '../lib/legacyPatch';
import { MIN_PLAYERS, type Assignments } from './werBinIchLogic';

const ACCENT = 'bg-yellow-700 text-white';
const MODES = [
    ['POOL', 'Zufälliger Pool', 'Jeder schreibt zwei Begriffe, sie werden zufällig verteilt.'],
    ['TARGETED', 'Gezielte Zuweisung', 'Jeder schreibt heimlich einen Begriff für eine bestimmte Person.'],
] as const;

export default function WerBinIchSetup({ players, isHost, mode, assignments, onMode, onTarget, onStart }: {
    players: LobbyPlayer[];
    isHost: boolean;
    mode: string;
    assignments: Assignments;
    onMode: (mode: string) => void;
    onTarget: (writer: string, target: string) => void;
    onStart: () => void;
}) {
    const enough = players.length >= MIN_PLAYERS;
    return (
        <SetupShell
            game="WER_BIN_ICH"
            accent={ACCENT}
            isHost={isHost}
            blockReason={enough ? null : `Ihr braucht mindestens ${MIN_PLAYERS} Spieler.`}
            onStart={onStart}
        >
            <SetupSection title="Begriffe" hint={MODES.find(([key]) => key === mode)?.[2]}>
                <Choice options={MODES} value={mode} onChange={onMode} accent={ACCENT} />
            </SetupSection>

            {mode === 'TARGETED' && enough && (
                <SetupSection title="Wer schreibt für wen?" hint="Änderst du ein Ziel, tauschen die anderen passend mit.">
                    <div className="space-y-2">
                        {players.map((p) => (
                            <div key={p.id} className="grid grid-cols-2 items-center gap-3">
                                <span className="min-w-0 break-words"><b>{p.name}</b> <span className="text-slate-300">schreibt für</span></span>
                                <span className="relative min-w-0">
                                    <select
                                        aria-label={`${p.name} schreibt für`}
                                        value={assignments[p.id] || ''}
                                        onChange={(e) => onTarget(p.id, e.target.value)}
                                        className="min-h-11 w-full appearance-none truncate rounded-xl border border-slate-700 bg-slate-800 pl-3 pr-9 text-base text-white"
                                    >
                                        {players.filter((target) => target.id !== p.id).map((target) => (
                                            <option key={target.id} value={target.id}>{target.name}</option>
                                        ))}
                                    </select>
                                    <ChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
                                </span>
                            </div>
                        ))}
                    </div>
                </SetupSection>
            )}
        </SetupShell>
    );
}
