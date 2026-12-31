import React, { useEffect } from 'react';
import { db } from '../lib/firestoreBridge';
import { createRestartGameState } from '../constants/gameSetup';

import WelcomeScreen from './lobby/WelcomeScreen';
import LobbyWaitingScreen from './lobby/LobbyWaitingScreen';
import GamePausedScreen from './lobby/GamePausedScreen';
import GameHeader, { GlobalGameHeaderProvider } from './GameHeader';

import CodenamesEngine from '../games/CodenamesEngine';
import StadtLandFlussEngine from '../games/StadtLandFlussEngine';
import WerwolfEngine from '../games/WerwolfEngine';
import WerBinIchEngine from '../games/WerBinIchEngine';
import ImposterEngine from '../games/ImposterEngine';
import FintoEngine from '../games/FintoEngine';
import ActivityEngine from '../games/ActivityEngine';
import TabuEngine from '../games/TabuEngine';
import JeopardyEngine from '../games/JeopardyEngine';

// In diesen Phasen läuft noch keine Partie: Der Kopf zeigt „← Lobby“ statt „Zu den Spieleinstellungen“.
const SETUP_PHASES = ['SETUP', 'TEAM_SETUP', 'BOARD_SETUP'];

export default function GameRouter({ authLogic, lobbyLogic, friendsLogic, uiProps }) {
    const { user } = authLogic;
    const {
        currentLobby,
        playerName,
        setPlayerName,
        errorMsg,
        isHost,
        handleCreateLobby,
        handleJoinLobby,
        leaveLobby,
        updateLobbyStatus,
        kickPlayer,
        promotePlayer
    } = lobbyLogic;

    const { openProfile, openAuth, openFriends, badgeCount, friendRequestCount, inviteCount, copied, handleCopy } = uiProps;

    // Jeder neue Bildschirm beginnt oben, sonst öffnen die Einstellungen dort, wo die Lobby gescrollt war.
    // Phasenwechsel im laufenden Spiel zählen nicht dazu.
    const phase = currentLobby?.gameState?.phase;
    const inSetup = SETUP_PHASES.includes(phase);
    const setupStep = inSetup ? phase : null;
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [currentLobby?.id, currentLobby?.status, currentLobby?.currentGame, setupStep]);

    if (!currentLobby) {
        return (
            <WelcomeScreen
                authLogic={authLogic}
                onOpenProfile={openProfile}
                onOpenAuth={openAuth}
                badgeCount={badgeCount}
                friendRequestCount={friendRequestCount}
                inviteCount={inviteCount}
                errorMsg={errorMsg}
                playerName={playerName}
                setPlayerName={setPlayerName}
                handleCreateLobby={handleCreateLobby}
                handleJoinLobby={handleJoinLobby}
            />
        );
    }

    if (currentLobby.status === 'LOBBY_WAITING') {
        return (
            <LobbyWaitingScreen
                authLogic={authLogic}
                onOpenProfile={openProfile}
                onOpenAuth={openAuth}
                badgeCount={badgeCount}
                friendRequestCount={friendRequestCount}
                inviteCount={inviteCount}
                friendsLogic={friendsLogic}
                onOpenFriends={openFriends}
                currentLobby={currentLobby}
                onlineIds={lobbyLogic.onlineIds}
                copied={copied}
                copyToClipboard={handleCopy}
                leaveLobby={leaveLobby}
                user={user}
                isHost={isHost}
                promotePlayer={promotePlayer}
                kickPlayer={kickPlayer}
                updateLobbyStatus={updateLobbyStatus}
            />
        );
    }

    const optedOut = currentLobby.gameState?.optedOut || {};
    const paused = !!optedOut[user.uid] && !isHost;

    const setOwnParticipation = async (playing) => {
        await updateLobbyStatus(null, null, {
            [`gameState.optedOut.${user.uid}`]: !playing,
        });
    };

    if (paused) {
        return (
            <GamePausedScreen
                lobby={currentLobby}
                user={user}
                onResume={() => setOwnParticipation(true)}
                onLeaveLobby={leaveLobby}
            />
        );
    }

    // Spieler in der Lobbyansicht bleiben Lobby-Mitglieder, zaehlen aber fuer
    // laufende Runden nicht mit. Der Host gilt nach einer Uebernahme immer als
    // aktiv, selbst wenn er vorher pausiert hatte.
    const activePlayers = currentLobby.players.filter(
        (player) => !optedOut[player.id] || player.id === currentLobby.hostId
    );
    const engineLobby = { ...currentLobby, players: activePlayers };

    const engineProps = {
        lobby: engineLobby,
        user,
        isHost,
        db,
        updateLobbyStatus,
        leaveLobby
    };

    let engine;
    switch(currentLobby.currentGame) {
        case 'STADT_LAND_FLUSS': engine = <StadtLandFlussEngine {...engineProps} onlineIds={lobbyLogic.onlineIds} />; break;
        case 'CODENAMES': engine = <CodenamesEngine {...engineProps} />; break;
        case 'WERWOLF': engine = <WerwolfEngine {...engineProps} />; break;
        case 'WER_BIN_ICH': engine = <WerBinIchEngine {...engineProps} />; break;
        case 'IMPOSTER': engine = <ImposterEngine {...engineProps} />; break;
        case 'FINTO': engine = <FintoEngine {...engineProps} />; break;
        // Activity braucht zusaetzlich den Online-Status: ein weggebrochener
        // Darsteller darf den Versuch nicht blockieren.
        case 'ACTIVITY': engine = <ActivityEngine {...engineProps} onlineIds={lobbyLogic.onlineIds} />; break;
        // Tabu ebenso: ein weggebrochener Erklärer wird dem Host angezeigt.
        case 'TABU': engine = <TabuEngine {...engineProps} onlineIds={lobbyLogic.onlineIds} />; break;
        case 'JEOPARDY': engine = <JeopardyEngine {...engineProps} />; break;
        default: engine = <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center">Lade Spiel...</div>;
    }

    const returnToLobby = () => isHost
        ? updateLobbyStatus('LOBBY_WAITING', null, { gameState: {} })
        : setOwnParticipation(false);

    const restartGame = () => updateLobbyStatus('GAME_IN_PROGRESS', currentLobby.currentGame, {
        gameState: createRestartGameState(currentLobby.currentGame, currentLobby.gameState),
    });

    // Codenames richtet in zwei Schritten ein: vom Spielfeld zurück zu den Teams, die Einteilung bleibt.
    const previousStep = isHost && phase === 'BOARD_SETUP'
        ? { label: 'Teams', run: () => updateLobbyStatus(null, null, { 'gameState.phase': 'TEAM_SETUP' }) }
        : null;

    return (
        <GlobalGameHeaderProvider>
            <GameHeader
                global
                isHost={isHost}
                leaveLobby={leaveLobby}
                updateLobbyStatus={updateLobbyStatus}
                onReturnToLobby={returnToLobby}
                onRestart={restartGame}
                inSetup={inSetup}
                previousStep={previousStep}
            />
            <React.Fragment key={`${currentLobby.currentGame}-${currentLobby.gameState?.restartVersion || 0}`}>
                {engine}
            </React.Fragment>
        </GlobalGameHeaderProvider>
    );
}
