import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import type { Database } from '../lib/database.types';
import { parseHandle } from '../lib/handle';
import { sendPush, type PushResult } from '../lib/sendPush';
import { isStaleSession, type ErrorLike } from './useAuth';

type RpcReturns<N extends keyof Database['public']['Functions']> = Database['public']['Functions'][N]['Returns'];
/** Ein Eintrag aus list_friends(): Freund oder offene Anfrage (direction). */
export type Friend = RpcReturns<'list_friends'>[number];
export type RecentPlayer = RpcReturns<'list_recent_players'>[number];
export type LobbyInvite = RpcReturns<'list_my_invites'>[number];
export type JoinRequest = RpcReturns<'list_my_join_requests'>[number];

/** Nur waehrend der Freunde-Reiter offen ist. last_seen_at aendert sich alle
 *  45 Sekunden pro Freund und laesst sich per postgres_changes nicht auf eine
 *  Liste filtern -- also nachladen statt abonnieren, aber nur solange
 *  jemand hinschaut. */
const POLL_MS = 10_000;

/** Wie lange eine Lobby-Einladungs-Rueckmeldung (z. B. "bereits eingeladen")
 *  neben dem betroffenen Freund stehen bleibt, bevor sie von selbst
 *  verschwindet. */
const INVITE_ERROR_MS = 4_000;

/** RPC-Tokens -> deutsche Meldungen, gleiche Machart wie in useLobby.js. */
function mapFriendError(err: ErrorLike): string {
    const msg = err?.message || '';
    if (isStaleSession(err)) return 'Deine Sitzung war ungültig. Bitte lade die Seite neu.';
    if (msg.includes('NO_USERNAME')) return 'Lege zuerst deinen eigenen Benutzernamen fest.';
    if (msg.includes('USER_NOT_FOUND')) return 'Diesen Benutzernamen gibt es nicht. Achte auf den Code hinter dem #.';
    if (msg.includes('CANNOT_FRIEND_SELF')) return 'Das bist du selbst.';
    if (msg.includes('ALREADY_FRIENDS')) return 'Ihr seid bereits befreundet.';
    if (msg.includes('REQUEST_PENDING')) return 'Deine Anfrage läuft schon.';
    if (msg.includes('REQUEST_NOT_FOUND')) return 'Diese Anfrage gibt es nicht mehr.';
    if (msg.includes('NOT_THE_RECIPIENT')) return 'Deine eigene Anfrage kannst du nicht annehmen.';
    if (msg.includes('NOT_A_MEMBER')) return 'Du bist in keiner Lobby.';
    if (msg.includes('NOT_FRIENDS')) return 'Einladen geht nur bei bestätigter Freundschaft.';
    if (msg.includes('ALREADY_INVITED')) return 'Die Einladung ging gerade erst raus.';
    if (msg.includes('ALREADY_IN_LOBBY')) return 'Diese Person ist schon in der Lobby.';
    if (msg.includes('FRIEND_NOT_IN_LOBBY')) return 'Diese Person ist gerade in keiner Lobby.';
    if (msg.includes('ALREADY_REQUESTED')) return 'Die Anfrage ging gerade erst raus.';
    if (msg.includes('GAME_IN_PROGRESS')) return 'Dort läuft schon ein Spiel.';
    if (msg.includes('NOT_AUTHENTICATED')) return 'Sitzung abgelaufen. Bitte lade die Seite neu.';
    return 'Da ist etwas schiefgelaufen. Bitte versuche es erneut.';
}

/** Eine eigene Einladung oder Beitrittsanfrage. `push` ist null, solange der Versand laeuft. */
export interface Outgoing { at: number; push: PushResult | null }
/** So lange sperrt der Server dieselbe Einladung bzw. Anfrage. */
const RESEND_MS = 10_000;
export const isFresh = (entry: Outgoing | undefined, now = Date.now()) => !!entry && now - entry.at < RESEND_MS;

/** Einladung, die ein Ja auf die eigene Beitrittsanfrage ist: da muss man nicht noch einmal zusagen. */
const ANSWER_MS = 10 * 60_000;
export const answeredInvite = (invites: LobbyInvite[], joinAsked: Record<string, Outgoing>, now = Date.now()) =>
    invites.find((i) => joinAsked[i.from_user] && now - joinAsked[i.from_user].at < ANSWER_MS);

export default function useFriends(
    user: { id: string } | null | undefined,
    lobbyId: string | null,
    panelOpen: boolean,
    /** Wer in der eigenen Lobby sitzt. */
    memberIds: string[] = [],
) {
    const [friends, setFriends] = useState<Friend[]>([]);
    const [invites, setInvites] = useState<LobbyInvite[]>([]);
    const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
    const [recent, setRecent] = useState<RecentPlayer[]>([]);
    const [invited, setInvited] = useState<Record<string, Outgoing>>({});
    const [joinAsked, setJoinAsked] = useState<Record<string, Outgoing>>({});
    const [error, setError] = useState('');
    // Rueckmeldung zu einer Lobby-Einladung, pro Ziel-Freund statt global --
    // sonst haengt "bereits eingeladen" noch am Freunde-Reiter, wenn man
    // laengst zurueck in der Lobby ist (der geteilte error-State wird dort
    // ebenfalls angezeigt, siehe LobbyWaitingScreen). Verschwindet von
    // selbst nach INVITE_ERROR_MS.
    const [inviteErrors, setInviteErrors] = useState<Record<string, string>>({});
    const inviteErrorTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
    const [busy, setBusy] = useState(false);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        // Dieselbe Objekt-Referenz wie inviteErrorTimers.current -- neue
        // Timer, die nach dem Mount dazukommen, landen also trotzdem hier
        // und werden beim Unmount mit aufgeraeumt.
        const timers = inviteErrorTimers.current;
        return () => {
            mounted.current = false;
            Object.values(timers).forEach(clearTimeout);
        };
    }, []);

    const setInviteError = useCallback((otherId: string, message: string) => {
        setInviteErrors((prev) => ({ ...prev, [otherId]: message }));
        clearTimeout(inviteErrorTimers.current[otherId]);
        inviteErrorTimers.current[otherId] = setTimeout(() => {
            if (!mounted.current) return;
            setInviteErrors((prev) => {
                const next = { ...prev };
                delete next[otherId];
                return next;
            });
        }, INVITE_ERROR_MS);
    }, []);

    // "Eingeladen" gilt nur fuer die Lobby, in die eingeladen wurde.
    const [invitedLobby, setInvitedLobby] = useState(lobbyId);
    if (invitedLobby !== lobbyId) {
        setInvitedLobby(lobbyId);
        setInvited({});
    }

    // Wer beigetreten ist, hat die Einladung verbraucht: Geht er wieder, darf man ihn sofort neu einladen.
    const memberKey = memberIds.join();
    const [seenMembers, setSeenMembers] = useState(memberKey);
    if (seenMembers !== memberKey) {
        setSeenMembers(memberKey);
        setInvited((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => !memberIds.includes(id))));
    }

    const refresh = useCallback(async () => {
        if (!user?.id) return;
        const [f, i, j] = await Promise.all([
            supabase.rpc('list_friends'),
            supabase.rpc('list_my_invites'),
            supabase.rpc('list_my_join_requests'),
        ]);
        if (!mounted.current) return;
        if (!f.error) setFriends(f.data || []);
        if (!i.error) setInvites(i.data || []);
        if (!j.error) setJoinRequests(j.data || []);
    }, [user?.id]);

    // Realtime auf die Struktur (Anfrage kam rein, Einladung kam rein). Damit
    // stimmt der Zaehler am Profil-Knopf auch bei geschlossenem Reiter.
    useEffect(() => {
        if (!user?.id) return undefined;
        refresh();

        const channel = supabase
            .channel(`friends:${user.id}`)
            .on('postgres_changes',
                { event: '*', schema: 'public', table: 'friendships', filter: `user_low=eq.${user.id}` },
                refresh)
            .on('postgres_changes',
                { event: '*', schema: 'public', table: 'friendships', filter: `user_high=eq.${user.id}` },
                refresh)
            .on('postgres_changes',
                { event: '*', schema: 'public', table: 'lobby_invites', filter: `to_user=eq.${user.id}` },
                refresh)
            .on('postgres_changes',
                { event: '*', schema: 'public', table: 'lobby_join_requests', filter: `to_user=eq.${user.id}` },
                refresh)
            // Realtime liefert Verpasstes nicht nach: nach jedem (Wieder-)Verbinden und beim
            // Zurueckkommen (Displaysperre, Tipp auf eine Mitteilung) selbst nachladen.
            .subscribe((status) => { if (status === 'SUBSCRIBED') refresh(); });
        const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
        document.addEventListener('visibilitychange', onVisible);

        return () => {
            document.removeEventListener('visibilitychange', onVisible);
            supabase.removeChannel(channel);
        };
    }, [user?.id, refresh]);

    // Wer online oder in einer Lobby ist, meldet kein Realtime-Ereignis: beim Oeffnen, bei jedem
    // Kommen und Gehen in der Lobby und dann regelmaessig nachladen, nur bei offenem Reiter.
    useEffect(() => {
        if (!panelOpen || !user?.id) return undefined;
        refresh();
        const timer = setInterval(refresh, POLL_MS);
        return () => clearInterval(timer);
    }, [panelOpen, user?.id, refresh, memberKey]);

    // Mit friends als Ausloeser: Wer gerade eine Anfrage bekam, verschwindet aus der Liste.
    useEffect(() => {
        if (!panelOpen || !user?.id) return;
        supabase.rpc('list_recent_players').then(({ data, error: err }) => {
            if (mounted.current && !err) setRecent(data || []);
        });
    }, [panelOpen, user?.id, friends]);

    const run = useCallback(async (fn: () => PromiseLike<{ error: ErrorLike }>): Promise<boolean> => {
        setBusy(true);
        setError('');
        try {
            const { error: err } = await fn();
            if (err) { setError(mapFriendError(err)); return false; }
            await refresh();
            return true;
        } finally {
            setBusy(false);
        }
    }, [refresh]);

    const sendRequest = useCallback(async (handleText: string) => {
        const parsed = parseHandle(handleText);
        if (!parsed) {
            setError('Darin steht kein Name wie Kaan#1234.');
            return false;
        }
        return run(async () => {
            const res = await supabase.rpc('send_friend_request', {
                p_username: parsed.username,
                p_discriminator: parsed.discriminator,
            });
            const sent = res.data as { status?: string; other?: string } | null;
            // 'accepted': die Gegenseite hatte schon angefragt, da gibt es nichts mitzuteilen.
            if (!res.error && sent?.other && sent.status !== 'accepted') sendPush('friend_request', sent.other);
            return res;
        });
    }, [run]);

    const respond = useCallback((otherId: string, accept: boolean) => run(
        () => supabase.rpc('respond_friend_request', { p_other: otherId, p_accept: accept })
    ), [run]);

    const removeFriend = useCallback((otherId: string) => run(
        () => supabase.rpc('remove_friend', { p_other: otherId })
    ), [run]);

    /** Einladung oder Beitrittsanfrage: Meldungen stehen beim jeweiligen Freund, nicht global. */
    const ask = useCallback(async (
        kind: 'invite' | 'join_request',
        otherId: string,
        call: () => PromiseLike<{ error: ErrorLike }>,
    ) => {
        const setEntry = kind === 'invite' ? setInvited : setJoinAsked;
        setBusy(true);
        try {
            const { error: err } = await call();
            if (err) { setInviteError(otherId, mapFriendError(err)); return false; }
            const at = Date.now();
            setEntry((prev) => ({ ...prev, [otherId]: { at, push: null } }));
            // Neu zeichnen, damit der Knopf nach der Sperre von selbst wieder frei wird.
            setTimeout(() => { if (mounted.current) setEntry((prev) => ({ ...prev })); }, RESEND_MS);
            sendPush(kind, otherId).then((push) => {
                if (mounted.current) setEntry((prev) => ({ ...prev, [otherId]: { at, push } }));
            });
            return true;
        } finally {
            setBusy(false);
        }
    }, [setInviteError]);

    const inviteToLobby = useCallback(async (otherId: string) => {
        if (!lobbyId) { setInviteError(otherId, 'Du bist in keiner Lobby.'); return false; }
        return ask('invite', otherId, () => supabase.rpc('invite_friend_to_lobby', { p_lobby: lobbyId, p_to_user: otherId }));
    }, [ask, lobbyId, setInviteError]);

    const declineInvite = useCallback((inviteId: string) => run(
        () => supabase.rpc('decline_invite', { p_invite: inviteId })
    ), [run]);

    const requestToJoin = useCallback((otherId: string) => ask(
        'join_request', otherId, () => supabase.rpc('request_to_join_lobby', { p_to_user: otherId })
    ), [ask]);

    const respondJoinRequest = useCallback((requestId: string, accept: boolean) => run(
        () => supabase.rpc('respond_join_request', { p_request: requestId, p_accept: accept })
    ), [run]);

    const grouped = useMemo(() => ({
        accepted: friends.filter((f) => f.direction === 'accepted'),
        incoming: friends.filter((f) => f.direction === 'incoming'),
        outgoing: friends.filter((f) => f.direction === 'outgoing'),
    }), [friends]);

    return {
        friends: grouped.accepted,
        incoming: grouped.incoming,
        outgoing: grouped.outgoing,
        invites,
        joinRequests,
        // Was am Profil-Knopf einen Punkt verdient: fremde Anfragen,
        // Einladungen und Beitrittsanfragen. Eigene offene Anfragen zaehlen
        // nicht mit.
        badgeCount: grouped.incoming.length + invites.length + joinRequests.length,
        error,
        setError,
        recent,
        inviteErrors,
        invited,
        joinAsked,
        busy,
        refresh,
        sendRequest,
        respond,
        removeFriend,
        inviteToLobby,
        declineInvite,
        requestToJoin,
        respondJoinRequest,
    };
}
