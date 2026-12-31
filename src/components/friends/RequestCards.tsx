import { useState, type FormEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Friend, JoinRequest, LobbyInvite } from '../../hooks/useFriends';
import type { JoinError } from '../../hooks/useLobby';

interface Props {
    invites: LobbyInvite[];
    incoming: Friend[];
    joinRequests: JoinRequest[];
    inLobby: boolean;
    inGame: boolean;
    /** null = beigetreten. */
    onAcceptInvite: (invite: LobbyInvite, nickname?: string) => Promise<JoinError | null>;
    onDeclineInvite: (id: string) => void;
    onRespondFriend: (id: string, accept: boolean) => void;
    onRespondJoin: (id: string, accept: boolean) => void;
}

/**
 * Einladungen und Anfragen als Karten am unteren Rand, egal auf welchem Bildschirm.
 * Im laufenden Spiel nur Einladungen: Anfragen haben Zeit und stehen im Profil.
 */
export default function RequestCards({
    invites, incoming, joinRequests, inLobby, inGame, onAcceptInvite, onDeclineInvite, onRespondFriend, onRespondJoin,
}: Props) {
    const [later, setLater] = useState<string[]>([]);
    // Nacheinander, sonst verdecken mehrere Karten auf dem Handy die Knöpfe darunter.
    const friends = inGame ? [] : incoming.filter((f) => !later.includes(f.id)).slice(0, 1);
    const joins = inGame ? [] : joinRequests;
    if (!invites.length && !friends.length && !joins.length) return null;

    return (
        <div data-bottom-banner className="fixed bottom-4 right-4 z-[90] flex max-h-[70dvh] w-88 max-w-[calc(100vw-2rem)] flex-col gap-2 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            {invites.map((inv) => (
                <InviteCard key={inv.id} invite={inv} inLobby={inLobby} onAccept={onAcceptInvite} onDecline={onDeclineInvite} />
            ))}
            {joins.map((r) => <JoinCard key={r.id} request={r} onRespond={onRespondJoin} />)}
            {friends.map((f) => (
                <Card key={f.id} text={<><b>{f.username}#{f.discriminator}</b> möchte dich als Freund hinzufügen.</>}
                    dismiss="Später" onDismiss={() => setLater((ids) => [...ids, f.id])}>
                    <button onClick={() => onRespondFriend(f.id, true)} className={ACCEPT}>Annehmen</button>
                </Card>
            ))}
        </div>
    );
}

const ACCEPT = 'min-h-11 w-full rounded-xl bg-violet-600 px-4 font-bold text-white transition-[background-color,scale] duration-150 hover:bg-violet-500 active:scale-[0.97] disabled:bg-slate-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white';

function Card({ text, dismiss, onDismiss, children }: { text: ReactNode; dismiss: string; onDismiss: () => void; children: ReactNode }) {
    return (
        <section className="shrink-0 rounded-2xl border border-slate-600 bg-slate-800 p-4 text-slate-100 shadow-xl">
            <div className="mb-3 flex items-start gap-2">
                <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">{text}</p>
                <button onClick={onDismiss} aria-label={dismiss} title={dismiss} className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-slate-700">
                    <X size={20} />
                </button>
            </div>
            {children}
        </section>
    );
}

export function JoinCard({ request, onRespond }: { request: JoinRequest; onRespond: Props['onRespondJoin'] }) {
    return (
        <Card text={<><b>{request.username}</b> möchte in deine Lobby.</>} dismiss="Ablehnen" onDismiss={() => onRespond(request.id, false)}>
            <button onClick={() => onRespond(request.id, true)} className={ACCEPT}>Reinlassen</button>
        </Card>
    );
}

export function InviteCard({ invite, inLobby, onAccept, onDecline }: {
    invite: LobbyInvite; inLobby: boolean; onAccept: Props['onAcceptInvite']; onDecline: Props['onDeclineInvite'];
}) {
    const [error, setError] = useState<JoinError | null>(null);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);

    const join = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        try {
            setError(await (error?.needsName ? onAccept(invite, name.trim()) : onAccept(invite)));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card
            text={<>
                <b>{invite.username}</b> lädt dich in die Lobby <span className="font-mono font-bold">{invite.lobby_code}</span> ein.
                {inLobby && <span className="block text-sm text-slate-300">Du verlässt dafür deine Lobby.</span>}
            </>}
            dismiss="Ablehnen"
            onDismiss={() => onDecline(invite.id)}
        >
            <form onSubmit={join}>
                {error && <p role="alert" className="mb-2 text-sm text-red-300">{error.message}</p>}
                {error?.needsName && (
                    <input
                        aria-label="Nickname" placeholder="Anderer Nickname" value={name} onChange={(e) => setName(e.target.value)}
                        maxLength={20} autoFocus autoComplete="nickname"
                        className="mb-2 h-11 w-full rounded-xl border border-slate-600 bg-slate-900 px-3 text-white focus:outline-none focus:ring-2 focus:ring-violet-400"
                    />
                )}
                <button type="submit" disabled={busy || (error?.needsName && !name.trim())} className={ACCEPT}>Beitreten</button>
            </form>
        </Card>
    );
}
