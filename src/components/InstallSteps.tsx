import type { ReactNode } from 'react';
import { Ellipsis, EllipsisVertical, Menu, Share, SquarePlus } from 'lucide-react';

/** PartyBox auf den Home-Bildschirm legen. iPhone: Safari ab iOS 26, Android: Chrome. Stand 12/2026. */
export default function InstallSteps({ ios }: { ios: boolean }) {
    const steps: ReactNode[] = ios ? [
        <>Tippe in Safari neben der Adresse auf <Menu {...ICON} aria-label="Menü" /> oder <Ellipsis {...ICON} aria-label="Mehr" />, dann auf <Share {...ICON} /> „Teilen“.</>,
        <>Tippe auf „Mehr anzeigen“, dann auf <SquarePlus {...ICON} /> „Zum Home-Bildschirm“.</>,
        <>Lass „Als Web-App öffnen“ an und tippe auf „Hinzufügen“.</>,
    ] : [
        <>Tippe in Chrome neben der Adresse auf <EllipsisVertical {...ICON} aria-label="Menü" />.</>,
        <>Wähle „Installieren und Verknüpfung erstellen“, dann „Installieren“.</>,
    ];
    return (
        <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-300 marker:font-bold marker:text-slate-400">
            {steps.map((step, i) => <li key={i} className="pl-1">{step}</li>)}
        </ol>
    );
}

const ICON = { size: 16, className: 'inline -mt-0.5 text-sky-400' };
