import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyText } from '../../lib/clipboard';
import { SECONDARY } from '../ui';

/** Der eigene Name#1234, ein Tipp kopiert ihn. */
export default function CopyName({ handle }: { handle: string }) {
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        if (!await copyText(handle)) return;
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className="flex items-center gap-2 rounded-2xl bg-slate-900 p-2 pl-4">
            <span className="min-w-0 flex-1 font-mono text-xl font-bold text-white [overflow-wrap:anywhere]">{handle}</span>
            <button type="button" onClick={copy} className={`flex shrink-0 items-center gap-2 ${SECONDARY}`}>
                {copied ? <Check size={18} className="text-green-400" /> : <Copy size={18} />} {copied ? 'Kopiert' : 'Kopieren'}
            </button>
        </div>
    );
}
