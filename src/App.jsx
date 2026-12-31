import React, { useEffect, useRef, useState } from 'react';

import useAuth from './hooks/useAuth';
import useLobby from './hooks/useLobby';
import useFriends, { answeredInvite } from './hooks/useFriends';
import { copyText } from './lib/clipboard';
import usePushNotifications from './hooks/usePushNotifications';

import AuthSheet from './components/auth/AuthSheet';
import ProfileModal from './components/auth/ProfileModal';
import RequestCards from './components/friends/RequestCards';
import InstallBanner from './components/InstallBanner';
import HostOfflineBanner from './components/lobby/HostOfflineBanner';
import GameRouter from './components/GameRouter';

const APP_VERSION = "v1.1.0";

export default function App() {
  const authLogic = useAuth();
  const { user, userData, loading: authLoading } = authLogic;

  // Initiale Orchestrierung der ausgelagerten Kern-Logik
  const lobbyLogic = useLobby(user, userData, authLogic.updateUserProfile, authLogic.authActionLoading);

  // Das Entwicklungslabor kann alle isolierten iframe-Sitzungen mit einem
  // einzigen Befehl in dieselbe Lobby verschieben. join_lobby verlaesst eine
  // bisherige Lobby serverseitig atomar, deshalb braucht das Labor keine
  // Sonderrechte und verhaelt sich wie ein echter Lobby-Wechsel.
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const params = new URLSearchParams(window.location.search);
    const slot = params.get('testSession')?.match(/^spieler-(\d+)$/)?.[1];
    if (!slot) return undefined;

    const handleLabCommand = async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== 'PARTYBOX_DEV_JOIN_LOBBY') return;

      const code = String(event.data.lobbyCode || '').toUpperCase().trim();
      const ok = lobbyLogic.lobbyCode === code
        ? true
        : await lobbyLogic.handleJoinLobby(null, code);

      event.source?.postMessage({
        type: 'PARTYBOX_DEV_JOIN_RESULT',
        requestId: event.data.requestId,
        slot: Number(slot),
        ok,
      }, event.origin);
    };

    window.addEventListener('message', handleLabCommand);
    return () => window.removeEventListener('message', handleLabCommand);
  }, [lobbyLogic]);

  // Globale UI-States
  const [copied, setCopied] = useState(false);
  const [profileTab, setProfileTab] = useState(null);   // null = Dialog zu
  // { view, then }: Anmelden/Registrieren, danach optional weiter in einen Profil-Reiter. null = zu.
  // Beim Start steht in error nur, warum die Rückkehr von Google gescheitert ist.
  const [auth, setAuth] = useState(() => (authLogic.error ? { view: 'login' } : null));
  const push = usePushNotifications(user);

  // Freunde- und Einladungen-Reiter pollen nur, solange einer von beiden
  // offen ist -- Freunde fuer den Online-Status, Einladungen dafuer, dass
  // eine inzwischen abgelaufene Einladung auch ohne Neuladen verschwindet.
  const memberIds = lobbyLogic.currentLobby?.players.map((p) => p.id) ?? [];
  const friendsLogic = useFriends(user, lobbyLogic.lobbyId, profileTab === 'freunde' || profileTab === 'einladungen', memberIds);

  const { joinLobby } = lobbyLogic;
  const { refresh, invites, joinAsked } = friendsLogic;
  const inGame = lobbyLogic.currentLobby?.status === 'GAME_IN_PROGRESS';

  /** Einladung annehmen: null = beigetreten, sonst der Grund, den die Karte anzeigt. */
  const acceptInvite = async (invite, nickname) => {
    const failed = await joinLobby(invite.lobby_code, nickname);
    await refresh();
    return failed;
  };

  // Wer selbst angefragt hat, ist mit dem Ja sofort drin. Scheitert das, bleibt die Karte stehen.
  const autoJoined = useRef(new Set());
  useEffect(() => {
    const invite = !inGame && answeredInvite(invites, joinAsked);
    // Jede Anfrage zählt einmal: Wer wieder geht und neu eingeladen wird, entscheidet selbst.
    const asked = invite && `${invite.from_user}:${joinAsked[invite.from_user].at}`;
    if (!asked || autoJoined.current.has(asked)) return;
    autoJoined.current.add(asked);
    joinLobby(invite.lobby_code).then((failed) => { if (!failed) setProfileTab(null); return refresh(); });
  }, [invites, joinAsked, inGame, joinLobby, refresh]);

  // Globale Ladezustände. Der Installations-Hinweis haengt bewusst auch hier
  // dran: er soll unabhaengig von Anmeldung und Lobby erscheinen, und gerade
  // wer die Seite zum ersten Mal oeffnet, sieht diese Zwischenschirme.
  if (authLoading) {
    return (
        <>
          <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-400 animate-pulse">
            Lade Sitzung...
          </div>
          <InstallBanner />
        </>
    );
  }

  if (!user) {
    return (
        <>
          <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
            Lade Authentifizierung...
          </div>
          <InstallBanner />
        </>
    );
  }

  // Globale UI-Handler
  const handleCopy = async () => {
    if (!lobbyLogic.lobbyCode || !await copyText(lobbyLogic.lobbyCode)) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const uiProps = {
    copied,
    handleCopy,
    openProfile: setProfileTab,
    openAuth: (view) => setAuth({ view }),
    // Einladen und Freunde brauchen einen Account: Gäste registrieren sich zuerst und landen dann dort.
    openFriends: () => (user.isAnonymous ? setAuth({ view: 'register', then: 'freunde' }) : setProfileTab('freunde')),
    badgeCount: friendsLogic.badgeCount,
    // Getrennt von badgeCount (der Summe): AuthMenu muss wissen, WELCHER
    // Reiter etwas Neues hat, um dorthin statt blind zu "Freunde" zu oeffnen.
    friendRequestCount: friendsLogic.incoming.length,
    inviteCount: friendsLogic.invites.length + friendsLogic.joinRequests.length,
  };

  return (
      <>
        {/* Globales Profil-Overlay */}
        {profileTab && (
            <ProfileModal
                authLogic={authLogic}
                friendsLogic={friendsLogic}
                inLobby={!!lobbyLogic.lobbyId}
                memberIds={memberIds}
                push={push}
                initialTab={profileTab}
                onClose={() => setProfileTab(null)}
                onAcceptInvite={async (invite, nickname) => {
                  const failed = await acceptInvite(invite, nickname);
                  // Angenommen -> die Lobby wechselt, das Modal soll den Blick
                  // darauf nicht verstellen.
                  if (!failed) setProfileTab(null);
                  return failed;
                }}
            />
        )}

        {(auth || authLogic.recoveryMode || authLogic.needsUsername) && (
            <AuthSheet
                authLogic={authLogic}
                nickname={lobbyLogic.playerName}
                view={authLogic.recoveryMode ? 'recovery' : authLogic.needsUsername ? 'name' : auth.view}
                onView={(view) => setAuth((prev) => ({ ...prev, view }))}
                onClose={() => { setAuth(null); authLogic.setError(null); }}
                onDone={() => { setAuth(null); if (auth?.then) setProfileTab(auth.then); }}
            />
        )}

        {/* Zentrales Routing für Lobby und Minispiele */}
        <GameRouter
            authLogic={authLogic}
            lobbyLogic={lobbyLogic}
            friendsLogic={friendsLogic}
            uiProps={uiProps}
        />

        <HostOfflineBanner
            lobby={lobbyLogic.currentLobby}
            userId={user.uid}
            onlineIds={lobbyLogic.onlineIds}
            onClaim={lobbyLogic.claimHost}
        />

        <RequestCards
            invites={invites}
            incoming={friendsLogic.incoming}
            joinRequests={friendsLogic.joinRequests}
            inLobby={!!lobbyLogic.lobbyId}
            inGame={inGame}
            onAcceptInvite={acceptInvite}
            onDeclineInvite={friendsLogic.declineInvite}
            onRespondFriend={friendsLogic.respond}
            onRespondJoin={friendsLogic.respondJoinRequest}
        />

        <InstallBanner />

        {/* Globale App-Version */}
        <div className="fixed bottom-2 right-2 text-[10px] text-slate-600/50 font-mono z-[60] pointer-events-none">
          {APP_VERSION}
        </div>
      </>
  );
}
