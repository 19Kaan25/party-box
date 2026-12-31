import { useState, type ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import SetupShell, { AllOrNone, Choice, MoreRules, SetupSection, Stepper } from '../components/SetupShell';
import { FIELD, ICON } from '../components/ui';
import { IMPOSTER_CATEGORIES } from '../constants/gameData';
import { arrayUnion, db, doc, updateDoc } from '../lib/firestoreBridge';
import type { LegacyPatch, LobbyView } from '../lib/legacyPatch';
import { buildWordPool, maxImposters } from './imposterWords';

const ACCENT = 'bg-emerald-700 text-white';
const MODE_OPTIONS = [['MULTI', 'Jeder sein Handy'], ['SINGLE', 'Ein Handy']] as const;
const HINT_OPTIONS = [['none', 'Nichts'], ['category', 'Kategorie']] as const;
const CATEGORY_OPTIONS = [
    // Weiches Trennzeichen: „Alltagsgegenstände“ passt auf schmalen Handys nicht in eine Spalte.
    ...Object.values(IMPOSTER_CATEGORIES).map((c) => [c.id, c.name.replace('Alltags', 'Alltags\u00AD')] as const),
    ['custom', 'Eigene Wörter'] as const,
];
const MIN_PLAYERS = 3;

interface Settings { imposterCount?: number; allImposterChance?: number; selectedCategories?: string[]; imposterHint?: string }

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
    const settings = (lobby.gameState.settings ?? {}) as Settings;
    const words = lobby.customImposterWords as string[];
    const selected = settings.selectedCategories ?? [];
    const [draft, setDraft] = useState('');

    const mode = roster ? 'SINGLE' : 'MULTI';
    const max = maxImposters(people);
    const imposterCount = Math.min(settings.imposterCount || 1, max);
    const chance = settings.allImposterChance ?? 0;
    const poolSize = buildWordPool(selected, words).length;

    const save = async (patch: LegacyPatch) => {
        if (isHost) await updateDoc(doc(db, 'lobbies', lobby.id), patch);
    };
    const choose = (key: keyof Settings) => (value: unknown) => save({ [`gameState.settings.${key}`]: value });

    const addWord = async () => {
        const word = draft.trim();
        if (!word) return;
        if (!words.includes(word)) {
            await save({
                customImposterWords: arrayUnion(word),
                ...(!selected.includes('custom') && { 'gameState.settings.selectedCategories': [...selected, 'custom'] }),
            });
        }
        setDraft('');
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

                <SetupSection title="Der Imposter sieht">
                    <Choice options={HINT_OPTIONS} value={settings.imposterHint || 'none'} onChange={choose('imposterHint')} accent={ACCENT} />
                </SetupSection>

                <SetupSection
                    title="Eigene Wörter"
                    hint={words.length > 0 && !selected.includes('custom') && 'Sie zählen erst, wenn bei den Kategorien „Eigene Wörter“ gewählt ist.'}
                >
                    <div className="flex gap-2">
                        <input
                            type="text"
                            aria-label="Eigenes Wort"
                            value={draft}
                            maxLength={40}
                            onChange={(e) => setDraft(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') addWord(); }}
                            placeholder="Wort hinzufügen..."
                            className={FIELD}
                        />
                        <button type="button" onClick={addWord} disabled={!draft.trim()} aria-label="Wort hinzufügen" className={`${ICON} h-12 bg-slate-800`}>
                            <Plus size={20} />
                        </button>
                    </div>
                    {words.length > 0 && (
                        <ul className="mt-3 flex flex-wrap gap-2">
                            {words.map((word) => (
                                <li key={word} className="flex max-w-full items-center rounded-xl bg-slate-800 pl-3">
                                    <span className="min-w-0 [overflow-wrap:anywhere]">{word}</span>
                                    <button
                                        type="button"
                                        onClick={() => save({ customImposterWords: words.filter((w) => w !== word) })}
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
