import type { ReactNode } from 'react';
import { Info, Sparkles } from 'lucide-react';
import SetupShell, { Choice, MoreRules, SetupSection, Stepper } from '../components/SetupShell';
import { SECONDARY } from '../components/ui';
import { WERWOLF_ROLES } from '../constants/gameData';
import { roleMax, totalRoles, type Role, type RoleCounts, type Rules } from './werwolfLogic';

const ACCENT = 'bg-indigo-600 text-white';
const MODE_OPTIONS = [['MULTI', 'Jeder sein Handy'], ['SINGLE', 'Ein Handy']] as const;
const VOTE_OPTIONS = [[false, 'In echt'], [true, 'Am Handy']] as const;
const RULE_OPTIONS = [['witchSelfHeal', 'Hexe darf sich selbst heilen'], ['amorFirstNightOnly', 'Amor nur in der ersten Nacht']] as const;
const ROLES = Object.values(WERWOLF_ROLES) as { id: Role; name: string; color: string; short: string; from?: number }[];

/** Einstellungen beider Werwolf-Modi. Mit `single` ist es „Ein Handy“, nur dort gibt es eine Mitspielerliste. */
export default function WerwolfSetup({ isHost, people, myKey, narratorKey, onNarrator, roleCounts, autoRoles, onRoles, blockReason, rules, onRules, onSwitchMode, onStart, single }: {
    isHost: boolean;
    /** Alle am Tisch, auch der Erzähler. */
    people: { key: string; name: string }[];
    myKey: string;
    narratorKey: string | null;
    onNarrator: (key: string) => void;
    roleCounts: RoleCounts;
    /** Die Rollen folgen der Spielerzahl, der Host hat nichts geändert. */
    autoRoles: boolean;
    /** null = wieder der Spielerzahl folgen. */
    onRoles: (next: RoleCounts | null) => void;
    blockReason: string | null;
    rules: Rules;
    onRules: (next: Rules) => void;
    onSwitchMode: () => void;
    onStart: () => void;
    single?: { roster: ReactNode };
}) {
    const mode = single ? 'SINGLE' : 'MULTI';
    const needed = Math.max(0, people.length - 1);
    const total = totalRoles(roleCounts);

    return (
        <SetupShell game="WERWOLF" accent={ACCENT} isHost={isHost} blockReason={blockReason} onStart={onStart}>
            <SetupSection title="Spielmodus" hint={single && 'Das Handy geht für die Rollen reihum, danach behält es der Erzähler.'}>
                <Choice options={MODE_OPTIONS} value={mode} onChange={(next) => next !== mode && onSwitchMode()} accent={ACCENT} />
            </SetupSection>

            {single?.roster}

            <SetupSection title="Erzähler" hint="Leitet das Spiel und bekommt keine Rolle.">
                <div className="[overflow-wrap:anywhere]">
                    <Choice
                        options={people.map((p) => [p.key, p.key === myKey ? `${p.name} (Du)` : p.name] as const)}
                        value={narratorKey ?? ''}
                        onChange={onNarrator}
                        accent={ACCENT}
                    />
                </div>
            </SetupSection>

            <SetupSection title={<>Rollen <span className={`ml-1 tabular-nums ${total === needed ? 'text-green-400' : 'text-amber-300'}`}>{total} / {needed}</span></>}>
                {!autoRoles && (
                    <button type="button" onClick={() => onRoles(null)} className={`${SECONDARY} mb-3 flex items-center gap-2`}>
                        <Sparkles size={18} aria-hidden /> Vorschlag für {needed} Mitspieler
                    </button>
                )}
                <ul className="space-y-2">
                    {ROLES.map((role) => (
                        <li key={role.id} className="flex items-start justify-between gap-3">
                            {/* details statt Knopf: Die Einstellungen sind für Mitspieler gesperrt, erklären lassen dürfen sie sich trotzdem. */}
                            <details className="min-w-0 flex-1">
                                <summary aria-label={`Was macht die Rolle ${role.name}?`} className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                                    <span className={`font-bold ${role.color}`}>{role.name}</span>
                                    <Info size={18} aria-hidden className="shrink-0 text-slate-400" />
                                </summary>
                                <p className="pb-2 text-slate-300">{role.short}</p>
                                {role.from && <p className="pb-2 text-sm text-slate-400">Empfohlen ab {role.from} Mitspielern</p>}
                            </details>
                            <Stepper
                                label={role.name}
                                value={roleCounts[role.id] ?? 0}
                                min={0}
                                max={roleMax(role.id)}
                                onChange={(n) => onRoles({ ...roleCounts, [role.id]: n })}
                            />
                        </li>
                    ))}
                </ul>
            </SetupSection>

            {!single && (
                <SetupSection title="Abstimmung">
                    <Choice options={VOTE_OPTIONS} value={!!rules.phoneVote} onChange={(phoneVote: boolean) => onRules({ ...rules, phoneVote })} accent={ACCENT} />
                </SetupSection>
            )}

            <MoreRules>
                <SetupSection title="Sonderregeln" hint={!rules.amorFirstNightOnly && 'Amor darf jede Nacht ein neues Paar verlieben.'}>
                    <Choice
                        options={RULE_OPTIONS}
                        value={RULE_OPTIONS.map(([key]) => key).filter((key) => rules[key])}
                        onChange={(on: string[]) => onRules({ ...rules, witchSelfHeal: on.includes('witchSelfHeal'), amorFirstNightOnly: on.includes('amorFirstNightOnly') })}
                        accent={ACCENT}
                    />
                </SetupSection>
            </MoreRules>
        </SetupShell>
    );
}
