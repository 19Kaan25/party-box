import { useState } from 'react';
import { Heart, Loader2, Moon, Skull, Sun, Target } from 'lucide-react';
import WerwolfBallot from './WerwolfBallot';
import { HoldRoleCard } from './WerwolfRoleCard';
import { REASONS, hunterShot, visibleDead, voters, type Game, type Rules, type Votes } from './werwolfLogic';

/** „Jeder sein Handy“: was Mitspieler ohne Erzähler-Rolle sehen. Neuigkeiten erst, wenn der Erzähler sie angesagt hat. */
export default function WerwolfPlayer({ me, people, game, rules, onGame, votes, onVote }: {
    me: string;
    /** Alle mit Rolle, die noch in der Lobby sind. */
    people: { key: string; name: string }[];
    game: Game;
    rules: Rules;
    onGame: (next: Game) => Promise<void>;
    votes?: Votes;
    /** null = Enthaltung */
    onVote: (key: string | null) => void;
}) {
    const [target, setTarget] = useState<string | null>(null);
    const [shooting, setShooting] = useState(false);

    const mine = game.playerState[me];
    if (!mine) return <p className="pt-24 text-center">Lade Rolle...</p>;

    const others = people.filter((p) => p.key !== me);

    if (game.pendingHunter === me && !game.news) {
        const living = others.filter((p) => game.playerState[p.key].alive);
        const shoot = async () => {
            if (shooting) return;
            setShooting(true);
            try {
                await onGame(hunterShot(game, target));
                setTarget(null);
            } catch (err) {
                console.error('Fehler beim Schuss:', err);
            } finally {
                setShooting(false);
            }
        };
        return (
            <div className="mx-auto w-full max-w-md px-4 pb-8 pt-20 text-center">
                <Target size={48} className="mx-auto mb-3 text-amber-400" />
                <h2 className="font-display text-4xl font-extrabold">Letzter Schuss</h2>
                <p className="mb-6 mt-2 text-lg text-slate-300">Du bist tot. Wen nimmst du mit?</p>
                <div className="mb-6 space-y-3">
                    {living.map((p) => (
                        <button
                            key={p.key}
                            onClick={() => setTarget(p.key)}
                            aria-pressed={target === p.key}
                            className={`min-h-14 w-full rounded-2xl border-2 px-3 text-lg font-bold [overflow-wrap:anywhere] ${target === p.key ? 'border-amber-300 bg-amber-700' : 'border-slate-600 bg-slate-800'}`}
                        >
                            {p.name}
                        </button>
                    ))}
                </div>
                <button
                    onClick={shoot}
                    disabled={(living.length > 0 && !target) || shooting}
                    className="flex min-h-14 w-full items-center justify-center rounded-2xl bg-red-600 text-xl font-bold disabled:bg-slate-800 disabled:text-slate-400"
                >
                    {shooting ? <Loader2 className="animate-spin" /> : living.length > 0 ? 'Abschießen' : 'Weiter'}
                </button>
            </div>
        );
    }

    const names = (list: typeof people) => list.map((p) => p.name).join(', ');
    const dead = visibleDead(game, me);
    // Der Günstling kennt die Werwölfe, sie ihn nicht.
    const wolves = mine.role === 'WERWOLF' || mine.role === 'GUENSTLING' ? others.filter((p) => game.playerState[p.key].role === 'WERWOLF') : [];
    const lovers = mine.inLove ? others.filter((p) => game.playerState[p.key].inLove) : [];

    const { ballot } = game;
    const canVote = ballot && !ballot.votes && voters(game).includes(me);
    const myVote = votes?.[me]?.ballot === ballot?.id ? votes?.[me]?.key : undefined;
    const choices = canVote ? [...others.filter((p) => ballot.options.includes(p.key)), { key: null, name: 'Enthaltung' }] : [];

    return (
        <div className="mx-auto w-full max-w-md space-y-5 px-4 pb-8 pt-20">
            <div className="text-center">
                {game.isDay ? <Sun size={44} className="mx-auto mb-2 text-yellow-400" /> : <Moon size={44} className="mx-auto mb-2 text-indigo-300" />}
                <h2 className="font-display text-4xl font-extrabold">{game.isDay ? 'Es ist Tag' : 'Es ist Nacht'}</h2>
                {!game.isDay && <p className="mt-1 text-lg text-slate-300">Handy verdeckt hinlegen, Augen zu.</p>}
            </div>

            {canVote && (
                <section>
                    <h3 className="mb-2 text-center text-xl font-bold">{ballot.runoff ? 'Stichwahl: Wen wollt ihr hängen?' : 'Wen wollt ihr hängen?'}</h3>
                    <div className="grid grid-cols-2 gap-2.5">
                        {choices.map((p) => (
                            <button
                                key={p.key ?? 'none'}
                                onClick={() => onVote(p.key)}
                                aria-pressed={myVote === p.key}
                                className={`min-h-14 rounded-2xl border-2 px-3 text-lg font-bold [overflow-wrap:anywhere] ${myVote === p.key ? 'border-emerald-300 bg-emerald-700' : 'border-slate-600 bg-slate-800'} ${p.key ? '' : 'col-span-2'}`}
                            >
                                {p.name}
                            </button>
                        ))}
                    </div>
                </section>
            )}
            <WerwolfBallot game={game} nameOf={(key) => people.find((p) => p.key === key)?.name ?? 'Unbekannt'} />

            {dead ? (
                <div className="rounded-3xl border-2 border-red-900 bg-red-950/40 p-6 text-center">
                    <Skull size={40} className="mx-auto mb-2 text-red-400" />
                    <h3 className="font-display text-3xl font-extrabold">Du bist tot.</h3>
                    {mine.deathReason && REASONS[mine.deathReason] && <p className="mt-1 text-lg">Du wurdest {REASONS[mine.deathReason]}.</p>}
                    <p className="mt-3 text-slate-300">Verrate nichts und stimme nicht mehr ab. Nachts bleiben die Augen zu.</p>
                </div>
            ) : (
                <HoldRoleCard label="Deine Rolle" role={mine.role} rules={rules}>
                    {wolves.length > 0 && <p className="text-lg font-bold">{mine.role === 'WERWOLF' ? 'Auch Werwolf' : wolves.length > 1 ? 'Werwölfe' : 'Werwolf'}: {names(wolves)}</p>}
                    {lovers.length > 0 && (
                        <div>
                            <p className="text-lg font-bold"><Heart size={18} className="mr-1 inline" />Verliebt in {names(lovers)}</p>
                            <p className="text-slate-200">Stirbt eine Person, stirbt auch die andere. Ihr gewinnt zusammen, wenn nur ihr übrig seid.</p>
                        </div>
                    )}
                </HoldRoleCard>
            )}

            {!dead && mine.noVote && !game.news && <p className="text-center text-lg font-bold text-amber-300">Du darfst nicht mehr abstimmen.</p>}

            <section>
                <h3 className="mb-2 font-bold">Das Dorf</h3>
                <ul className="flex flex-wrap gap-2">
                    {people.map((p) => (
                        <li key={p.key} className={`rounded-xl border px-3 py-1.5 [overflow-wrap:anywhere] ${visibleDead(game, p.key) ? 'border-slate-800 text-slate-400 line-through' : 'border-slate-600 bg-slate-800'}`}>
                            {p.name}{p.key === me && ' (Du)'}
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
