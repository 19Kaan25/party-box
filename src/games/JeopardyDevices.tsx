import { useState } from 'react';
import { Settings, X } from 'lucide-react';
import { Chips, Section } from './ActivitySetup';
import { assignDevice, type Devices, type Steal } from './jeopardyLogic';
import type { LobbyPlayer } from '../lib/legacyPatch';

const ACCENT = 'bg-amber-600 border-amber-500';
const STEAL_OPTIONS: [Steal, string, string][] = [
    ['SHOUT', 'Reinrufen', 'Wer es weiß, ruft. Der Moderator tippt an, wer zuerst war (± die Hälfte, 10 Sekunden, nach jeder falschen Antwort neu).'],
    ['BUZZ', 'Buzzer am Handy', 'Zusätzlich braucht jedes Team ein eigenes Handy, bei „Jeder gegen jeden“ jeder Spieler (± die Hälfte, 5 Sekunden). Fernseher- und Moderator-Handy können nicht buzzern.'],
    ['NONE', 'Ohne Abstauben', 'Nach einer falschen Antwort kommt sofort die Lösung.'],
];

interface PickerProps extends Devices { players: LobbyPlayer[]; onAssign: (next: Devices) => void }

/** Welches Handy zeigt das Brett, welches bedient? Die Rollen tauschen, wenn man das andere wählt. */
export function DevicePickers({ players, tvId, moderatorId, onAssign }: PickerProps) {
    const options = players.map((p) => [p.id, p.name]);
    const pick = (role: 'tv' | 'moderator') => (id: string) => onAssign(assignDevice({ tvId, moderatorId }, role, id));
    return (
        <>
            <div role="group" aria-label="Fernseher-Handy">
                <Section title="Fernseher-Handy" hint="Zeigt nur das Spiel und wird per AirPlay oder Bildschirmübertragung auf den Fernseher gebracht. Sein Besitzer kann trotzdem mitspielen.">
                    <Chips options={options} value={tvId} onChange={pick('tv')} active={ACCENT} />
                </Section>
            </div>
            <div role="group" aria-label="Moderator-Handy">
                <Section title="Moderator-Handy" hint="Tippt die Felder an, sieht Frage und Lösung und wertet.">
                    <Chips options={options} value={moderatorId} onChange={pick('moderator')} active={ACCENT} />
                </Section>
            </div>
        </>
    );
}

/** `gaps`: Namen der Seiten ohne eigenes Buzzer-Handy. */
export function StealPicker({ steal, gaps, onChange }: { steal: Steal; gaps: string[]; onChange: (steal: Steal) => void }) {
    return (
        <Section title="Abstauben nach falscher Antwort" hint={STEAL_OPTIONS.find(([k]) => k === steal)?.[2]}>
            <Chips options={STEAL_OPTIONS} value={steal} onChange={onChange} active={ACCENT} />
            {steal === 'BUZZ' && gaps.length > 0 && <p className="text-sm text-amber-400 mt-2">Noch kein Handy zum Buzzern: {gaps.join(', ')}</p>}
        </Section>
    );
}

/** Nur für den Host im laufenden Spiel: Geräte und Abstauben ändern. Fehlt ein Gerät, steht sie sofort offen. */
export function DevicePanel({ steal, gaps, onSteal, ...devices }: PickerProps & { steal: Steal; gaps: string[]; onSteal: (steal: Steal) => void }) {
    const [open, setOpen] = useState(false);
    const here = (id: string | null) => devices.players.some((p) => p.id === id);
    const missing = !here(devices.tvId) ? 'Fernseher-Handy' : !here(devices.moderatorId) ? 'Moderator-Handy' : null;

    if (!open && !missing) {
        return (
            <button onClick={() => setOpen(true)} aria-label="Geräte ändern" title="Geräte ändern" className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-400 hover:text-white">
                <Settings size={18} />
            </button>
        );
    }
    return (
        <div className="w-full max-w-lg max-h-[85dvh] overflow-y-auto bg-slate-800 text-white rounded-3xl p-4 border border-slate-600 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-3">
                <p className="font-bold">{missing ? `Das ${missing} fehlt. Wer übernimmt?` : 'Geräte ändern'}</p>
                {!missing && <button onClick={() => setOpen(false)} aria-label="Schließen" className="p-2 text-slate-400 hover:text-white"><X size={18} /></button>}
            </div>
            <DevicePickers {...devices} />
            <StealPicker steal={steal} gaps={gaps} onChange={onSteal} />
        </div>
    );
}
