import { useEffect, useRef, useState } from 'react';
import { Timer } from 'lucide-react';
import { SecondsChoice } from '../components/SetupShell';
import { SECONDARY } from '../components/ui';
import { beep, unlockAudio } from '../utils/sound';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Restzeit für Diskussion oder Anklagen. Nur zur Orientierung: Läuft sie ab, piept es, mehr passiert nicht. */
export default function WerwolfTimer() {
    const [open, setOpen] = useState(false);
    const [seconds, setSeconds] = useState(60);
    const [endsAt, setEndsAt] = useState<number | null>(null);
    const [left, setLeft] = useState(0);
    const box = useRef<HTMLDivElement>(null);

    // Auf kleinen Handys läge der Startknopf sonst unter der Leiste.
    useEffect(() => { if (open) box.current?.scrollIntoView?.({ block: 'center' }); }, [open]);

    useEffect(() => {
        if (endsAt === null) return;
        const tick = setInterval(() => {
            const rest = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
            setLeft(rest);
            if (rest > 0) return;
            clearInterval(tick);
            beep(660, 600, 'sine');
        }, 250);
        return () => clearInterval(tick);
    }, [endsAt]);

    const start = () => {
        unlockAudio();
        setLeft(seconds);
        setEndsAt(Date.now() + seconds * 1000);
    };
    const stop = () => { setEndsAt(null); setOpen(false); };

    if (!open) return <button onClick={() => setOpen(true)} className={`${SECONDARY} flex items-center gap-2`}><Timer size={18} aria-hidden /> Timer stellen</button>;

    return (
        <div ref={box} className="space-y-3 rounded-2xl border border-slate-600 bg-slate-900 p-3">
            {endsAt === null
                ? <SecondsChoice options={[30, 60, 120]} value={seconds} min={5} max={900} onChange={setSeconds} accent="bg-orange-700 text-white" />
                : <p role="timer" className="text-center font-display text-5xl font-extrabold tabular-nums">{left > 0 ? clock(left) : 'Zeit ist um'}</p>}
            <div className="flex gap-2">
                <button onClick={start} className={`${SECONDARY} flex-1`}>{endsAt === null ? 'Timer starten' : 'Neu starten'}</button>
                <button onClick={stop} className={`${SECONDARY} flex-1`}>{endsAt === null ? 'Doch nicht' : 'Timer beenden'}</button>
            </div>
        </div>
    );
}
