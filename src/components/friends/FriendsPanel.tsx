import { lazy, Suspense, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import encodeQR from 'qr';
import { Trash2, X } from 'lucide-react';
import { isFresh, type Friend, type Outgoing } from '../../hooks/useFriends';
import type useFriends from '../../hooks/useFriends';
import type { Push } from '../../hooks/usePushNotifications';
import { parseHandle } from '../../lib/handle';
import { relativeTimeDe } from '../../utils/helpers';
import CopyName from '../auth/CopyName';
import PushCard from '../PushCard';
import { FIELD, ICON, PRIMARY, SECONDARY } from '../ui';
import Avatar from './Avatar';

/** Kleinere Schrift: Name und Knöpfe passen so bei 360 px in eine Zeile. */
const SMALL = `${SECONDARY} text-sm`;

const QrScanner = lazy(() => import('./QrScanner'));

interface Person { id: string; username: string; discriminator: string; avatar_path: string }
const handleOf = (p: Person) => `${p.username}#${p.discriminator}`;

const PUSH_TEXT = { sent: 'Mitteilung geschickt', no_device: 'hat Mitteilungen nicht an', failed: 'Mitteilung kam nicht an' };
const pushText = (entry: Outgoing) => entry.push && PUSH_TEXT[entry.push];

const statusText = (p: Friend, here: boolean) =>
    here ? 'in deiner Lobby' : p.in_lobby ? 'in einer Lobby' : p.online ? 'online' : relativeTimeDe(p.last_seen_at);

interface Props {
    friendsLogic: ReturnType<typeof useFriends>;
    ownHandle: string | null;
    inLobby: boolean;
    /** Wer schon in der eigenen Lobby sitzt. */
    memberIds: string[];
    push: Push;
}

export default function FriendsPanel({ friendsLogic, ownHandle, inLobby, memberIds, push }: Props) {
    const {
        friends, incoming, outgoing, recent, error, setError, busy,
        sendRequest, respond, removeFriend, inviteToLobby, inviteErrors, invited, requestToJoin, joinAsked,
    } = friendsLogic;
    const [input, setInput] = useState('');
    const [sentTo, setSentTo] = useState('');
    const [qr, setQr] = useState<'show' | 'scan' | null>(null);

    // Wer online ist, zuerst; sonst bleibt die Reihenfolge des Servers.
    const sorted = useMemo(() => [...friends].sort((a, b) => Number(b.online) - Number(a.online)), [friends]);

    if (!ownHandle) return <p className="text-slate-300">Lege zuerst im Reiter „Profil“ deinen Benutzernamen fest.</p>;

    const request = async (text: string) => {
        setSentTo('');
        const ok = await sendRequest(text);
        const person = parseHandle(text);
        if (ok && person) setSentTo(`${person.username}#${person.discriminator}`);
        return ok;
    };
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (await request(input)) setInput('');
    };

    return (
        <div className="flex flex-col gap-7">
            <PushCard push={push} once />

            {incoming.length > 0 && (
                <Section title="Anfragen an dich">
                    {incoming.map((p) => (
                        <Row key={p.id} person={p}>
                            <button onClick={() => respond(p.id, true)} disabled={busy} className={SMALL}>Annehmen</button>
                            <button onClick={() => respond(p.id, false)} disabled={busy} aria-label="Ablehnen" title="Ablehnen" className={`-mr-3 ${ICON}`}><X size={20} /></button>
                        </Row>
                    ))}
                </Section>
            )}

            {sorted.length > 0 && (
                <Section title="Freunde">
                    {sorted.map((p) => {
                        const here = memberIds.includes(p.id);
                        const invite = isFresh(invited[p.id]) ? invited[p.id] : null;
                        const asked = isFresh(joinAsked[p.id]) ? joinAsked[p.id] : null;
                        const entry = invite ?? asked;
                        return (
                            <Row key={p.id} person={p} online={p.online}
                                note={statusText(p, here)} result={entry && pushText(entry)} problem={inviteErrors[p.id]}>
                                {inLobby && !here && (
                                    <button onClick={() => inviteToLobby(p.id)} disabled={busy || !!invite} className={`min-w-27 ${SMALL}`}>
                                        {invite ? 'Eingeladen' : 'Einladen'}
                                    </button>
                                )}
                                {!inLobby && p.in_lobby && (
                                    <button onClick={() => requestToJoin(p.id)} disabled={busy || !!asked} className={SMALL}>
                                        {asked ? 'Angefragt' : 'Beitreten'}
                                    </button>
                                )}
                                <button
                                    onClick={() => { if (window.confirm(`${handleOf(p)} wirklich als Freund entfernen?`)) removeFriend(p.id); }}
                                    disabled={busy} aria-label="Freund entfernen" title="Freund entfernen" className={`-mr-3 ${ICON}`}
                                >
                                    <Trash2 size={18} />
                                </button>
                            </Row>
                        );
                    })}
                </Section>
            )}

            <section>
                <form onSubmit={submit}>
                    <label htmlFor="add-friend" className="mb-2 block font-display text-xl font-bold">Freund hinzufügen</label>
                    <div className="flex gap-2">
                        <input
                            id="add-friend" value={input} onChange={(e) => { setInput(e.target.value); setError(''); setSentTo(''); }}
                            placeholder="Name#1234" autoComplete="off" autoCapitalize="none" spellCheck={false} className={FIELD}
                        />
                        <button type="submit" disabled={busy || !input.trim()} className={PRIMARY}>Anfragen</button>
                    </div>
                </form>
                {error && <p role="alert" className="mt-2 text-red-300">{error}</p>}
                {sentTo && <p role="status" className="mt-2 text-green-300">Anfrage an {sentTo} geschickt.</p>}

                <div className="mt-3 grid grid-cols-2 gap-2">
                    <button onClick={() => setQr(qr === 'show' ? null : 'show')} aria-expanded={qr === 'show'} className={SMALL}>Mein QR-Code</button>
                    <button onClick={() => setQr(qr === 'scan' ? null : 'scan')} aria-expanded={qr === 'scan'} className={SMALL}>Code scannen</button>
                </div>
                {qr === 'show' && (
                    <img
                        // Der Text davor erklärt den Code auch jemandem, der ihn mit der normalen Kamera liest.
                        src={`data:image/svg+xml,${encodeURIComponent(encodeQR(`PartyBox ${ownHandle}`, 'svg', { border: 3 }))}`}
                        alt={`QR-Code für ${ownHandle}`} className="mx-auto mt-3 w-full max-w-64 rounded-2xl bg-white"
                    />
                )}
                {qr === 'scan' && (
                    <div className="mt-3">
                        <Suspense fallback={<p className="text-slate-300">Kamera startet…</p>}>
                            <QrScanner onFound={(handle) => { setQr(null); request(handle); }} />
                        </Suspense>
                    </div>
                )}

                <p className="mb-1.5 mt-4 font-bold">Dein Name</p>
                <CopyName handle={ownHandle} />
            </section>

            {recent.length > 0 && (
                <Section title="Zuletzt zusammen gespielt">
                    {recent.map((p) => (
                        <Row key={p.id} person={p} note={relativeTimeDe(p.last_played_at)}>
                            <button onClick={() => request(handleOf(p))} disabled={busy} className={SMALL}>Hinzufügen</button>
                        </Row>
                    ))}
                </Section>
            )}

            {outgoing.length > 0 && (
                <Section title="Gesendete Anfragen">
                    {outgoing.map((p) => (
                        <Row key={p.id} person={p}>
                            <button onClick={() => removeFriend(p.id)} disabled={busy} className={SMALL}>Zurückziehen</button>
                        </Row>
                    ))}
                </Section>
            )}
        </div>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section>
            <h3 className="mb-1 font-display text-xl font-bold">{title}</h3>
            <ul className="divide-y divide-slate-700">{children}</ul>
        </section>
    );
}

function Row({ person, online, note, result, problem, children }: {
    person: Person; online?: boolean; note?: string; result?: string | null; problem?: string; children: ReactNode;
}) {
    return (
        <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2.5">
            <div className="relative shrink-0">
                <Avatar person={person} size="w-10 h-10" />
                {online && <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-slate-800 bg-green-400" />}
            </div>
            {/* basis-0: Lange Namen und Texte brechen hier um, die Knöpfe bleiben daneben. */}
            <div className="min-w-0 grow basis-0 pl-1 leading-tight">
                <p className="font-bold [overflow-wrap:anywhere]">{person.username}<wbr />#{person.discriminator}</p>
                {note && <p className="text-sm text-slate-300">{note}</p>}
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1">{children}</div>
            {result && <p className="basis-full pl-13 text-sm text-slate-300">{result}</p>}
            {problem && <p role="alert" className="basis-full text-sm text-amber-300">{problem}</p>}
        </li>
    );
}
