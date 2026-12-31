import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import SetupShell, { Choice, MoreRules, SetupSection, Stepper } from '../components/SetupShell';
import { SECONDARY } from '../components/ui';
import { WERWOLF_ROLES } from '../constants/gameData';
import { roleMax, totalRoles, type Role, type RoleCounts, type Rules } from './werwolfLogic';

const ACCENT = 'bg-indigo-600 text-white';
const MODE_OPTIONS = [['MULTI', 'Jeder sein Handy'], ['SINGLE', 'Ein Handy']] as const;
const RULE_OPTIONS = [['witchSelfHeal', 'Hexe darf sich selbst heilen'], ['amorFirstNightOnly', 'Amor nur in der ersten Nacht']] as const;
const ROLES = Object.values(WERWOLF_ROLES) as { id: Role; name: string; color: string }[];

/** Einstellungen beider Werwolf-Modi. Mit `single` ist es „Ein Handy“, nur dort gibt es Mitspielerliste und Sonderregeln. */
export default function WerwolfSetup({ isHost, people, myKey, narratorKey, onNarrator, roleCounts, autoRoles, onRoles, blockReason, onSwitchMode, onStart, single }: {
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
    onSwitchMode: () => void;
    onStart: () => void;
    single?: { roster: ReactNode; rules: Rules; onRules: (next: Rules) => void };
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
                        <li key={role.id} className="flex items-center justify-between gap-3">
                            <span className={`font-bold ${role.color}`}>{role.name}</span>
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

            {single && (
                <MoreRules>
                    <SetupSection title="Sonderregeln" hint={!single.rules.amorFirstNightOnly && 'Amor darf jede Nacht ein neues Paar verlieben.'}>
                        <Choice
                            options={RULE_OPTIONS}
                            value={RULE_OPTIONS.map(([key]) => key).filter((key) => single.rules[key])}
                            onChange={(on: string[]) => single.onRules({ witchSelfHeal: on.includes('witchSelfHeal'), amorFirstNightOnly: on.includes('amorFirstNightOnly') })}
                            accent={ACCENT}
                        />
                    </SetupSection>
                </MoreRules>
            )}
        </SetupShell>
    );
}
