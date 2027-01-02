import { useState, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import SetupShell, { AllOrNone, Choice, MoreRules, SetupSection, Stepper } from '../components/SetupShell';
import { FIELD, ICON } from '../components/ui';
import { IMPOSTER_CATEGORIES } from '../constants/imposterCategories';
import { db, doc, updateDoc } from '../lib/firestoreBridge';
import type { LegacyPatch, LobbyView } from '../lib/legacyPatch';
import { buildWordPool, maxImposters, ownWords, type ImposterSettings } from './imposterWords';

const ACCENT = 'bg-emerald-700 text-white';
const MODE_OPTIONS = [['MULTI', 'Jeder sein Handy'], ['SINGLE', 'Ein Handy']] as const;
const HINT_OPTIONS = [['word', 'Hilfswort'], ['category', 'Kategorie'], ['none', 'Nichts']] as const;
const CATEGORY_OPTIONS = [
    ...Object.values(IMPOSTER_CATEGORIES).map((c) => [c.id, c.name] as const),
    ['custom', 'Eigene Wörter'] as const,
];
const MIN_PLAYERS = 3;

/** Einstellungen beider Imposter-Modi. Mit `roster` (Mitspielerliste) ist es „Ein Handy“. */
export default function ImposterSetup({ lobby, isHost, people, onSwitchMode, onStart, roster }: {
    lobby: LobbyView;
    isHost: boolean;
    /** Wie viele mitspielen: die Lobby oder die Liste. */
    people: number;
    onSwitchMode: () => void;
    onStart: () => void;
    roster?: ReactNode;
}) {
    const settings = (lobby.gameState.settings ?? {}) as ImposterSettings;
    const words = ownWords(lobby.customImposterWords).map(({ word, hint }) => ({ word, hint }));
    // Ältere Lobbys haben noch Kategorien gewählt, die es nicht mehr gibt.
    const selected = (settings.selectedCategories ?? []).filter((id) => CATEGORY_OPTIONS.some(([key]) => key === id));
    const [draft, setDraft] = useState({ word: '', hint: '' });
    const own = { word: draft.word.trim(), hint: draft.hint.trim() };

    const mode = roster ? 'SINGLE' : 'MULTI';
    const max = maxImposters(people);
    const imposterCount = Math.min(settings.imposterCount || 1, max);
    const chance = settings.allImposterChance ?? 0;
    const poolSize = buildWordPool(selected, words).length;

    const save = async (patch: LegacyPatch) => {
        if (isHost) await updateDoc(doc(db, 'lobbies', lobby.id), patch);
    };
    const choose = (key: keyof ImposterSettings) => (value: unknown) => save({ [`gameState.settings.${key}`]: value });

    const addWord = async () => {
        if (!own.word || !own.hint) return;
        await save({
            // Ganze Liste statt arrayUnion: Das vergleicht Objekte nicht nach Inhalt. Dasselbe Wort bekommt das neue Hilfswort.
            customImposterWords: [...words.filter((w) => w.word !== own.word), own],
            ...(!selected.includes('custom') && { 'gameState.settings.selectedCategories': [...selected, 'custom'] }),
        });
        setDraft({ word: '', hint: '' });
    };

    let blockReason = null;
    if (people < MIN_PLAYERS) blockReason = `Ihr braucht mindestens ${MIN_PLAYERS} Mitspieler.${roster ? '' : ' Mit „Ein Handy“ könnt ihr Gäste ergänzen.'}`;
    else if (selected.length === 0) blockReason = 'Wähle mindestens eine Kategorie.';
    else if (poolSize === 0) blockReason = 'Lege unter „Weitere Regeln“ eigene Wörter an oder wähle eine andere Kategorie.';

    return (
        <SetupShell game="IMPOSTER" accent={ACCENT} isHost={isHost} blockReason={blockReason} onStart={onStart}>
            <SetupSection title="Spielmodus" hint={roster && 'Das Handy geht reihum, jeder deckt seine Karte auf.'}>
                <Choice options={MODE_OPTIONS} value={mode} onChange={(next) => next !== mode && onSwitchMode()} accent={ACCENT} />
            </SetupSection>

            {roster}

            <SetupSection title="Anzahl Imposter">
                <Stepper label="Anzahl Imposter" value={imposterCount} min={1} max={max} onChange={choose('imposterCount')} />
            </SetupSection>

            <SetupSection title="Der Imposter sieht">
                <Choice options={HINT_OPTIONS} value={settings.imposterHint ?? 'word'} onChange={choose('imposterHint')} accent={ACCENT} />
            </SetupSection>

            <SetupSection
                title={`Kategorien (${poolSize} Wörter)`}
                action={<AllOrNone all={CATEGORY_OPTIONS.map(([key]) => key)} value={selected} onChange={choose('selectedCategories')} />}
            >
                <Choice grid options={CATEGORY_OPTIONS} value={selected} onChange={choose('selectedCategories')} accent={ACCENT} />
            </SetupSection>

            <MoreRules>
                <SetupSection title="Zufällig sind alle Imposter" hint="So oft gibt es kein Geheimwort. Das erfahrt ihr erst bei der Auflösung.">
                    <Stepper
                        label="Zufällig sind alle Imposter"
                        value={chance}
                        min={0}
                        max={95}
                        step={5}
                        text={chance ? `${chance} %` : 'Aus'}
                        onChange={choose('allImposterChance')}
                    />
                </SetupSection>

                <SetupSection
                    title="Eigene Wörter"
                    hint={words.length > 0 && !selected.includes('custom') && 'Sie zählen erst, wenn bei den Kategorien „Eigene Wörter“ gewählt ist.'}
                >
                    <div className="flex gap-2">
                        {([['word', 'Eigenes Wort', 'Wort'], ['hint', 'Hilfswort dazu', 'Hilfswort']] as const).map(([key, label, placeholder]) => (
                            <input
                                key={key}
                                type="text"
                                aria-label={label}
                                value={draft[key]}
                                maxLength={40}
                                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                                onKeyDown={(e) => { if (e.key === 'Enter') addWord(); }}
                                placeholder={placeholder}
                                className={FIELD}
                            />
                        ))}
                        <button type="button" onClick={addWord} disabled={!own.word || !own.hint} aria-label="Wort hinzufügen" className={`${ICON} h-12 bg-slate-800`}>
                            <Plus size={20} />
                        </button>
                    </div>
                    {words.length > 0 && (
                        <ul className="mt-3 flex flex-wrap gap-2">
                            {words.map(({ word, hint }) => (
                                <li key={word} className="flex max-w-full items-center rounded-xl bg-slate-800 pl-3">
                                    <span className="min-w-0 py-2 leading-tight [overflow-wrap:anywhere]">{word}<span className="block text-sm text-slate-400">{hint}</span></span>
                                    <button
                                        type="button"
                                        onClick={() => save({ customImposterWords: words.filter((w) => w.word !== word) })}
                                        aria-label={`Wort ${word} löschen`}
                                        className={ICON}
                                    >
                                        <Trash2 size={18} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </SetupSection>
            </MoreRules>
        </SetupShell>
    );
}
