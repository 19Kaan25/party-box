import { useState, type FormEvent } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import SetupShell, { Choice, MoreRules, SecondsChoice, SetupSection } from '../components/SetupShell';
import { WORD_PACKS } from '../constants/codenamesWords';
import type { LobbyPlayer } from '../lib/legacyPatch';
import { TeamToken } from './ActivityBoard';
import { MAX_PINNED, MAX_WORD, MIN_PLAYERS, TEAMS, TEAM_NAMES, startBlock, withoutTeam, wordKey, type Lineup, type Setup, type Team } from './codenamesLogic';

const ACCENT = 'bg-red-700 text-white';
const CATALOG = [...new Set(WORD_PACKS.flatMap((pack) => pack.words))];
const PACK_OPTIONS = WORD_PACKS.map((pack) => [pack.id, pack.label] as const);
/** 0 = aus. */
const SECOND_OPTIONS = [0, 60, 120, 180];
const ON_OFF = [[false, 'Aus'], [true, 'An']] as const;
const SHOWN = 50;
const TEAM_STYLE: Record<Team, { border: string; text: string; mine: string }> = {
    red: { border: 'border-red-500', text: 'text-red-400', mine: 'bg-red-700 text-white' },
    blue: { border: 'border-blue-500', text: 'text-blue-400', mine: 'bg-blue-700 text-white' },
};
const PILL = 'flex min-h-11 min-w-0 items-center gap-2 rounded-xl px-3 text-left font-medium';
const FIELD = 'min-h-11 w-full min-w-0 rounded-xl border border-slate-700 bg-slate-950 px-3 text-base text-white placeholder:text-slate-400';

interface Props {
    players: LobbyPlayer[];
    me: string;
    isHost: boolean;
    lineup: Lineup;
    packs: string[];
    setup: Setup;
    pinnedWords: string[];
    customWords: string[];
    onJoin: (team: Team, chief: boolean) => void;
    onSetup: (key: keyof Setup, value: string[] | number | boolean) => void;
    onWords: (words: { pinnedWords?: string[]; customWords?: string[] }) => void;
    onStart: () => void;
}

export default function CodenamesSetup({ players, me, isHost, lineup, packs, setup, pinnedWords, customWords, onJoin, onSetup, onWords, onStart }: Props) {
    const [search, setSearch] = useState('');
    const [draft, setDraft] = useState('');
    const full = pinnedWords.length >= MAX_PINNED;
    const found = [...customWords, ...CATALOG].filter((w) => wordKey(w).includes(wordKey(search))).slice(0, SHOWN);

    const togglePin = (word: string) => {
        if (pinnedWords.includes(word)) onWords({ pinnedWords: pinnedWords.filter((w) => w !== word) });
        else if (!full) onWords({ pinnedWords: [...pinnedWords, word] });
    };
    const addWord = (e: FormEvent) => {
        e.preventDefault();
        const text = draft.trim();
        const word = text.charAt(0).toLocaleUpperCase('de-DE') + text.slice(1);
        setDraft('');
        if (!word || [...customWords, ...CATALOG].some((w) => wordKey(w) === wordKey(word))) return;
        onWords({ customWords: [...customWords, word], ...(!full && { pinnedWords: [...pinnedWords, word] }) });
    };
    const removeWord = (word: string) => onWords({
        customWords: customWords.filter((w) => w !== word),
        pinnedWords: pinnedWords.filter((w) => w !== word),
    });

    return (
        <SetupShell
            game="CODENAMES"
            accent={ACCENT}
            isHost={isHost}
            blockReason={startBlock(players, lineup) ?? (packs.length === 0 ? 'Wählt mindestens ein Wortpaket.' : null)}
            onStart={onStart}
            everyone={<TeamPicker players={players} me={me} isHost={isHost} lineup={lineup} onJoin={onJoin} />}
        >
            <SetupSection title="Wortpakete">
                <Choice options={PACK_OPTIONS} value={packs} onChange={(next: string[]) => onSetup('packs', next)} accent={ACCENT} grid />
            </SetupSection>
            <MoreRules>
                <SetupSection title="Zeit für den Chef" hint="Ist sie um, piept es nur.">
                    <SecondsChoice options={SECOND_OPTIONS} value={setup.chiefSeconds ?? 0} min={10} max={900} onChange={(s) => onSetup('chiefSeconds', s)} accent={ACCENT} />
                </SetupSection>
                <SetupSection title="Zeit für die Ermittler" hint="Ist sie um, endet der Zug.">
                    <SecondsChoice options={SECOND_OPTIONS} value={setup.agentSeconds ?? 0} min={10} max={900} onChange={(s) => onSetup('agentSeconds', s)} accent={ACCENT} />
                </SetupSection>
                <SetupSection title="Expertenhinweise" hint="0 heißt: Keins unserer Wörter passt dazu. ∞ hilft, offene Wörter aus früheren Zügen nachzuholen. Bei beiden gibt es keine Höchstzahl.">
                    <Choice options={ON_OFF} value={setup.expertClues ?? false} onChange={(on: boolean) => onSetup('expertClues', on)} accent={ACCENT} />
                </SetupSection>
                <SetupSection title={`Wörter anpinnen (${pinnedWords.length}/${MAX_PINNED})`} hint="Angepinnte Wörter kommen sicher vor, der Rest ist zufällig. Paket Klassisch nach dem Codenames-Wiki (codenames.miraheze.org), CC BY-SA 4.0.">
                    <form onSubmit={addWord} className="mb-2 flex gap-2">
                        <input
                            type="text" aria-label="Eigenes Wort" placeholder="Eigenes Wort" maxLength={MAX_WORD}
                            value={draft} onChange={(e) => setDraft(e.target.value)} className={FIELD}
                        />
                        <button type="submit" aria-label="Eigenes Wort hinzufügen" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-slate-800 enabled:hover:bg-slate-700"><Plus size={20} /></button>
                    </form>
                    <div className="relative mb-3">
                        <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
                        <input
                            type="text" aria-label="Wörter suchen" placeholder="Wörter suchen"
                            value={search} onChange={(e) => setSearch(e.target.value)} className={`${FIELD} pl-10`}
                        />
                    </div>
                    <div className="grid max-h-72 grid-cols-2 content-start gap-2 overflow-y-auto">
                        {found.map((word) => {
                            const on = pinnedWords.includes(word);
                            return (
                                <span key={word} className="flex min-w-0">
                                    <button
                                        type="button" aria-pressed={on} disabled={!on && full} onClick={() => togglePin(word)}
                                        className={`${PILL} flex-1 break-all ${customWords.includes(word) ? 'rounded-r-none' : ''} ${on ? ACCENT : 'bg-slate-800 text-slate-300 enabled:hover:bg-slate-700'}`}
                                    >
                                        {word}
                                    </button>
                                    {customWords.includes(word) && (
                                        <button type="button" aria-label={`Wort ${word} löschen`} onClick={() => removeWord(word)} className="ml-px flex min-h-11 w-11 shrink-0 items-center justify-center rounded-r-xl bg-slate-800 text-slate-300 enabled:hover:bg-slate-700"><Trash2 size={18} /></button>
                                    )}
                                </span>
                            );
                        })}
                        {found.length === 0 && <p className="col-span-2 text-sm text-slate-400">Keine Wörter gefunden.</p>}
                    </div>
                </SetupSection>
                {pinnedWords.length > 0 && (
                    <SetupSection title="Angepinnt">
                        <div className="flex flex-wrap gap-2">
                            {pinnedWords.map((word) => (
                                <button key={word} type="button" aria-label={`${word} lösen`} onClick={() => togglePin(word)} className={`${PILL} max-w-full break-all bg-slate-800 text-slate-300 enabled:hover:bg-slate-700`}>
                                    {word}<X size={16} className="shrink-0 text-slate-400" />
                                </button>
                            ))}
                        </div>
                    </SetupSection>
                )}
            </MoreRules>
        </SetupShell>
    );
}

/** Jeder teilt nur sich selbst ein, deshalb auch für Mitspieler bedienbar. */
function TeamPicker({ players, me, isHost, lineup: { teams, spymasters }, onJoin }: Pick<Props, 'players' | 'me' | 'isHost' | 'lineup' | 'onJoin'>) {
    const nameOf = (id: string) => `${players.find((p) => p.id === id)?.name ?? '?'}${id === me ? ' (Du)' : ''}`;
    // Beim Host steht dasselbe schon über dem Startknopf, sobald genug Spieler da sind.
    const missing = isHost && players.length >= MIN_PLAYERS ? [] : withoutTeam(players, teams);
    return (
        <div className="border-b border-slate-800">
            <SetupSection title="Teams" hint="Der Chef sieht die Farben und gibt Hinweise, die Ermittler raten.">
                <div className="grid grid-cols-2 gap-2">
                    {TEAMS.map((team) => {
                        const style = TEAM_STYLE[team];
                        const agents = teams[team].filter((id) => id !== spymasters[team]);
                        const mine = !teams[team].includes(me) ? null : spymasters[team] === me ? 'chief' : 'agent';
                        const roleButton = (role: 'chief' | 'agent', title: string) => {
                            const label = mine === role ? `Du bist ${title}` : `${title} werden`;
                            return (
                                <button
                                    type="button"
                                    aria-label={`${label}, ${TEAM_NAMES[team]}`}
                                    onClick={() => mine !== role && onJoin(team, role === 'chief')}
                                    className={`min-h-11 rounded-xl px-1 text-sm font-medium ${mine === role ? style.mine : 'bg-slate-700 text-white hover:bg-slate-600'}`}
                                >
                                    {label}
                                </button>
                            );
                        };
                        return (
                            <div key={team} role="group" aria-label={TEAM_NAMES[team]} className={`flex min-w-0 flex-col gap-2 rounded-2xl border-2 bg-slate-800/60 p-2.5 ${style.border}`}>
                                <p className={`flex items-center gap-1.5 font-bold ${style.text}`}>
                                    <TeamToken team={team} size={16} letter={undefined} /> {TEAM_NAMES[team]}
                                    <span className="ml-auto tabular-nums text-slate-300">{teams[team].length}</span>
                                </p>
                                <div className="min-w-0 flex-1 break-words text-sm">
                                    <p className="text-slate-400">Chef</p>
                                    <p className="mb-2 font-bold">{spymasters[team] ? nameOf(spymasters[team]) : '–'}</p>
                                    <p className="text-slate-400">Ermittler</p>
                                    {agents.length === 0 && <p>–</p>}
                                    {agents.map((id) => <p key={id}>{nameOf(id)}</p>)}
                                </div>
                                {roleButton('chief', 'Chef')}
                                {roleButton('agent', 'Ermittler')}
                            </div>
                        );
                    })}
                </div>
                {missing.length > 0 && <p className="mt-3 break-words text-sm text-amber-300">Noch in keinem Team: {missing.join(', ')}</p>}
            </SetupSection>
        </div>
    );
}
