import { useState, type FormEvent } from 'react';
import { Dices, List, Plus, X } from 'lucide-react';
import SetupShell, { AllOrNone, Choice, MoreRules, SecondsChoice, SetupSection, Stepper } from '../components/SetupShell';
import Sheet from '../components/Sheet';
import { FIELD, SECONDARY } from '../components/ui';
import type { LobbyPlayer } from '../lib/legacyPatch';
import { ALPHABET } from '../utils/helpers';
import { dealTeams } from './activityLogic';
import { TeamSection } from './ActivitySetup';
import { teamLayout } from './activityUi';
import { MAX_ROUNDS, MAX_SECONDS, MIN_PLAYERS, MIN_SECONDS, MIN_TEAM_PLAYERS, type SlfSetup as Setup, type Teams } from './slfLogic';

const ACCENT = 'bg-purple-700 text-white';
const MODE_OPTIONS = [['SOLO', 'Jeder gegen jeden'], ['TEAMS', 'Teams']] as const;
const REFEREE_OPTIONS = [['VOTE', 'Alle stimmen ab'], ['HOST', 'Host entscheidet']] as const;
const BALANCE_OPTIONS = [[true, 'An'], [false, 'Aus']] as const;
const SECOND_OPTIONS = [60, 90, 120, 180];
const MAX_CATEGORY = 40;
const SUGGESTIONS = [
    // Klassiker
    'Stadt', 'Land', 'Fluss', 'Vorname', 'Nachname', 'Tier', 'Pflanze', 'Beruf',
    'Farbe', 'Körperteil', 'Kleidungsstück', 'Hobby', 'Sportart', 'Instrument',
    'Band oder Musiker', 'Promi', 'Film', 'Serie', 'Buch', 'Marke', 'Automarke',
    'Lebensmittel', 'Obst', 'Gemüse', 'Gericht', 'Getränk', 'Süßigkeit',

    // Popkultur, Internet und Gegenwart
    'App oder Website', 'Videospiel', 'Streamingserie', 'Podcast', 'Content Creator',
    'Internet-Meme', 'Jugendwort', 'KI-Tool', 'Superheld', 'Bösewicht',
    'Fiktive Figur', 'Festival', 'Fußballer', 'Schauspieler', 'Sänger',

    // Reisen und Alltag
    'Reiseziel', 'Sehenswürdigkeit', 'Insel', 'Gebirge', 'Sprache', 'Währung',
    'Schulfach', 'Haushaltsgegenstand', 'Küchenutensil', 'Pizzabelag', 'Eissorte',
    'Cocktail', 'Geschenkidee', 'Date-Idee', 'Party-Motto',

    // Kreative Party-Kategorien
    'Grund für Verspätung', 'Ausrede', 'Grund für eine Kündigung', 'Red Flag',
    'Green Flag', 'Etwas Peinliches', 'Was im Kühlschrank liegt',
    'Was man nachts macht', 'Ding im Urlaub', 'Schlechte Geschenkidee',
    'Was man auf keiner Hochzeit sagen sollte', 'Name einer Garagenband',
    'Tatwaffe', 'Tatort', 'Mordmotiv', 'Fluchtfahrzeug'
];

const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();

interface Props {
    players: LobbyPlayer[];
    setup: Setup;
    isHost: boolean;
    updateSetup: (key: keyof Setup, value: unknown) => void;
    /** Die Teams der Partie, null = jeder gegen jeden. */
    onStart: (teams: Teams | null) => void;
}

export default function SlfSetup({ players, setup, isHost, updateSetup, onStart }: Props) {
    const [typed, setTyped] = useState('');
    const [listOpen, setListOpen] = useState(false);
    const { categories, excludedLetters } = setup;
    const withTeams = setup.mode === 'TEAMS';
    const layout = teamLayout(players, setup);
    const teams = layout.teams as Teams;
    const unassigned = layout.unassigned as string[];
    const nameOf = (id: string) => players.find((p) => p.id === id)?.name || '?';
    const choose = (key: keyof Setup) => (value: unknown) => updateSetup(key, value);

    let blockReason: string | null = null;
    if (players.length < MIN_PLAYERS) blockReason = `Ihr braucht mindestens ${MIN_PLAYERS} Spieler.`;
    else if (withTeams && unassigned.length > 0) blockReason = `Noch nicht in einem Team: ${unassigned.map(nameOf).join(', ')} — „Neu mischen“ oder antippen.`;
    else if (withTeams && Object.values(teams).some((ids) => ids.length < 2)) blockReason = 'Jedes Team braucht mindestens 2 Personen.';
    else if (categories.length === 0) blockReason = 'Wähle mindestens eine Kategorie.';
    else if (excludedLetters.length >= ALPHABET.length) blockReason = 'Wähle unter „Weitere Regeln“ mindestens einen Buchstaben.';

    const setMode = (mode: Setup['mode']) => {
        updateSetup('mode', mode);
        // Beim ersten Wechsel auf Teams gleich gemischt einteilen, statt alle „ohne Team“ zu zeigen
        if (mode === 'TEAMS' && unassigned.length === players.length) updateSetup('teams', dealTeams(layout.ids, layout.teamCount));
    };

    const has = (name: string) => categories.some(same(name));
    const add = (name: string) => { if (name && !has(name)) updateSetup('categories', [...categories, name]); };
    const submit = (e: FormEvent) => {
        e.preventDefault();
        add(typed.trim());
        setTyped('');
    };
    const addRandom = () => {
        const left = SUGGESTIONS.filter((c) => !has(c));
        add(left[Math.floor(Math.random() * left.length)] ?? '');
    };
    const listed = SUGGESTIONS.filter(has);
    const chooseListed = (next: string[]) => updateSetup('categories', [
        ...categories.filter((c) => !listed.some(same(c)) || next.some(same(c))),
        ...next.filter((c) => !has(c)),
    ]);
    const letters = ALPHABET.filter((l) => !excludedLetters.includes(l));
    const allow = (next: string[]) => updateSetup('excludedLetters', ALPHABET.filter((l) => !next.includes(l)));

    return (
        <>
            <SetupShell game="STADT_LAND_FLUSS" accent={ACCENT} isHost={isHost} blockReason={blockReason} onStart={() => onStart(withTeams ? teams : null)}>
                <SetupSection
                    title="Spielmodus"
                    hint={players.length < MIN_TEAM_PLAYERS
                        ? `Jeder gegen jeden, Teams gibt es ab ${MIN_TEAM_PLAYERS} Spielern.`
                        : withTeams ? 'Jeder schreibt auf seinem Handy, die Punkte des Teams werden addiert. Gleiche Wörter im eigenen Team zählen auch als doppelt, sprecht euch leise ab.' : null}
                >
                    {players.length >= MIN_TEAM_PLAYERS && <Choice options={MODE_OPTIONS} value={setup.mode} onChange={setMode} accent={ACCENT} />}
                </SetupSection>

                {withTeams && <TeamSection players={players} layout={layout} isHost={isHost} updateSetup={updateSetup} accent={ACCENT} />}

                <SetupSection title={`Kategorien (${categories.length})`}>
                    <div className="flex flex-wrap gap-2">
                        {categories.map((cat) => (
                            <button
                                key={cat}
                                type="button"
                                aria-label={`${cat} entfernen`}
                                onClick={() => updateSetup('categories', categories.filter((c) => c !== cat))}
                                className="flex min-h-11 max-w-full items-center gap-2 rounded-xl bg-slate-800 pl-4 pr-3 font-medium enabled:hover:bg-slate-700"
                            >
                                <span className="truncate">{cat}</span><X size={16} className="shrink-0 text-slate-400" />
                            </button>
                        ))}
                    </div>
                    <div className="mt-3 flex gap-2">
                        <button type="button" onClick={() => setListOpen(true)} className={`flex flex-1 items-center justify-center gap-2 ${SECONDARY}`}><List size={18} /> Aus Liste</button>
                        <button type="button" onClick={addRandom} disabled={listed.length === SUGGESTIONS.length} className={`flex flex-1 items-center justify-center gap-2 ${SECONDARY}`}><Dices size={18} /> Zufall</button>
                    </div>
                    <form onSubmit={submit} className="mt-2 flex gap-2">
                        <input type="text" maxLength={MAX_CATEGORY} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Neue Kategorie" aria-label="Neue Kategorie" className={FIELD} />
                        <button type="submit" aria-label="Kategorie hinzufügen" className={`flex shrink-0 items-center ${SECONDARY}`}><Plus size={20} /></button>
                    </form>
                </SetupSection>

                <SetupSection title="Runden">
                    <Stepper label="Runden" value={setup.rounds} min={1} max={MAX_ROUNDS} onChange={choose('rounds')} />
                </SetupSection>

                <SetupSection title="Zeit pro Runde">
                    <SecondsChoice options={SECOND_OPTIONS} value={setup.timer} min={MIN_SECONDS} max={MAX_SECONDS} onChange={choose('timer')} accent={ACCENT} />
                </SetupSection>

                <MoreRules>
                    <SetupSection
                        title="Wer entscheidet, was nicht zählt?"
                        hint={setup.referee === 'HOST'
                            ? 'Ein Tipp des Hosts reicht, auch bei der eigenen Antwort.'
                            : 'Alle außer dem Verfasser stimmen ab, auch das eigene Team. Rausfliegen braucht mehr als die Hälfte aller Spieler.'}
                    >
                        <Choice options={REFEREE_OPTIONS} value={setup.referee} onChange={choose('referee')} accent={ACCENT} />
                    </SetupSection>

                    {withTeams && (
                        <SetupSection
                            title="Ausgleich bei ungleich großen Teams"
                            hint={setup.balance
                                ? 'Ein kleineres Team bekommt für jeden fehlenden Spieler seinen eigenen Durchschnitt dazu.'
                                : 'Es zählt nur die Summe, zum Beispiel wenn bewusst 2 Starke gegen 3 spielen.'}
                        >
                            <Choice options={BALANCE_OPTIONS} value={setup.balance} onChange={choose('balance')} accent={ACCENT} />
                        </SetupSection>
                    )}

                    <SetupSection title={`Buchstaben (${letters.length})`} action={<AllOrNone all={ALPHABET} value={letters} onChange={allow} />}>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5">
                            {ALPHABET.map((l) => {
                                const on = letters.includes(l);
                                return (
                                    <button
                                        key={l}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => allow(on ? letters.filter((x) => x !== l) : [...letters, l])}
                                        className={`h-11 rounded-xl font-bold ${on ? ACCENT : 'bg-slate-800 text-slate-400 line-through'}`}
                                    >
                                        {l}
                                    </button>
                                );
                            })}
                        </div>
                    </SetupSection>
                </MoreRules>
            </SetupShell>

            {isHost && listOpen && (
                <Sheet label="Kategorien aus der Liste" onClose={() => setListOpen(false)}>
                    <h3 className="p-5 pr-14 font-display text-2xl font-extrabold">Kategorien</h3>
                    <div className="min-h-0 overflow-y-auto px-5 pb-2 [&_button]:bg-slate-700 [&_button[aria-pressed=true]]:bg-purple-700">
                        <Choice grid options={SUGGESTIONS.map((c) => [c, c] as const)} value={listed} onChange={chooseListed} accent={ACCENT} />
                    </div>
                    <div className="p-5"><button type="button" onClick={() => setListOpen(false)} className={`min-h-12 w-full rounded-xl font-bold ${ACCENT}`}>Fertig</button></div>
                </Sheet>
            )}
        </>
    );
}
