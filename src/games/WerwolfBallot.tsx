import { tally, type Game } from './werwolfLogic';

/** Ergebnis der Abstimmung am Handy, für alle gleich: Stimmen je Person und wer wen gewählt hat. */
export default function WerwolfBallot({ game, nameOf }: { game: Game; nameOf: (key: string) => string }) {
    const { ballot } = game;
    if (!ballot?.votes) return null;
    const raven = !ballot.runoff && game.raven;
    return (
        <section aria-label="Ergebnis der Abstimmung" className="space-y-3 rounded-2xl border border-slate-600 bg-slate-900 p-4 [overflow-wrap:anywhere]">
            <ul className="space-y-1 text-lg">
                {tally(game).counts.map(({ key, votes }) => (
                    <li key={key} className="flex justify-between gap-3">
                        <b>{nameOf(key)}{raven === key && <span className="font-normal text-slate-300"> (2 vom Raben)</span>}</b>
                        <b className="tabular-nums">{votes}</b>
                    </li>
                ))}
            </ul>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-slate-300">
                {Object.entries(ballot.votes).map(([voter, key]) => <li key={voter}>{nameOf(voter)}: {key ? nameOf(key) : 'Enthaltung'}</li>)}
            </ul>
        </section>
    );
}
