import React, { useState } from 'react';
import { doc, updateDoc, arrayUnion } from '../lib/firestoreBridge';
import { Crown } from 'lucide-react';

import HoldCard from '../components/HoldCard';
import ImposterSingleDevice from './ImposterSingleDevice';
import ImposterSetup from './ImposterSetup';
import { CardFace, GO, GuessScreen, NextRound, RedealButton, ResultScreen, Screen } from './ImposterScreens';
import {
    buildWordPool,
    calculateImposterPoints,
    chooseImposterVoteTarget,
    drawRound,
    resolveImposterVote,
} from './imposterWords';

export default function ImposterEngine({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby }) {
    const { gameState, players, id: lobbyCode, customImposterWords = [], usedImposterWords = [] } = lobby;
    // Gegen doppeltes Austeilen: Bis der Server antwortet, steht der alte Bildschirm samt Knopf noch da.
    const [dealing, setDealing] = useState(false);

    if (gameState.settings?.mode === 'SINGLE' || gameState.phase === 'SINGLE_RUNNING') {
        return (
            <ImposterSingleDevice
                key={!isHost && gameState.phase === 'SETUP' ? 'watching' : 'active'}
                lobby={lobby}
                user={user}
                isHost={isHost}
                db={db}
                updateLobbyStatus={updateLobbyStatus}
                leaveLobby={leaveLobby}
            />
        );
    }

    const settings = gameState.settings || {};
    const imposters = gameState.imposters || [];
    const votes = gameState.votes || {};
    const participants = gameState.participants || players;
    // Wer erst während der Runde zurückkommt, hat keine Rolle und stimmt nicht mit ab.
    const active = players.filter((player) => participants.some((p) => p.id === player.id));
    const playing = active.some((player) => player.id === user.uid);
    const gone = participants.filter((p) => !players.some((player) => player.id === p.id));
    const playerIds = active.map((player) => player.id);
    const allImposters = participants.length > 0 && imposters.length === participants.length;
    const scoringOn = !!lobby.settings?.globalLeaderboard;

    const nameOf = (id) => participants.find((player) => player.id === id)?.name
        || players.find((player) => player.id === id)?.name
        || 'Unbekannt';

    const switchToSingleDevice = async () => {
        if (!isHost) return;
        await updateDoc(doc(db, 'lobbies', lobbyCode), {
            'gameState.settings.mode': 'SINGLE',
            'gameState.sd.step': 'SETUP',
        });
    };

    const startGame = async () => {
        if (!isHost || dealing) return;
        setDealing(true);
        const { word, hint, categoryName, imposterKeys } = drawRound({
            playerKeys: players.map((player) => player.id),
            settings,
            pool: buildWordPool(settings.selectedCategories, customImposterWords),
            used: usedImposterWords,
        });
        const starterId = players[Math.floor(Math.random() * players.length)].id;

        await updateLobbyStatus('GAME_IN_PROGRESS', 'IMPOSTER', {
            ...(word && { usedImposterWords: arrayUnion(word) }),
            gameState: {
                ...gameState,
                phase: 'ROLE_REVEAL',
                word,
                hint,
                categoryName,
                imposters: imposterKeys,
                participants: players.map(({ id, name, globalScore }) => ({ id, name, globalScore })),
                starterId,
                votes: {},
                seen: {},
                wordShown: false,
                votedOutId: null,
                summary: null,
                startTime: Date.now()
            }
        });
        // Auch nach einem Fehler wieder frei; kurz warten, weil der neue Stand erst nach der Antwort ankommt.
        setTimeout(() => setDealing(false), 1500);
    };

    const finishRound = async (votedOutId, guessedCorrect = false, tieBreak = false) => {
        const points = calculateImposterPoints(playerIds, imposters, votedOutId, guessedCorrect);
        const caught = imposters.includes(votedOutId);
        const summary = {
            votedOutId,
            caught,
            guessedCorrect: caught ? guessedCorrect : null,
            allImposters,
            tieBreak,
            entries: participants
                .filter((participant) => points[participant.id] > 0)
                .map((participant) => ({
                    id: participant.id,
                    name: participant.name,
                    points: points[participant.id],
                })),
        };
        const additionalData = {
            'gameState.phase': 'RESULT',
            'gameState.votedOutId': votedOutId,
            'gameState.summary': summary,
        };

        if (scoringOn) {
            additionalData.players = players.map((player) => ({
                ...player,
                globalScore: (player.globalScore || 0) + (points[player.id] || 0),
            }));
        }

        await updateLobbyStatus('GAME_IN_PROGRESS', 'IMPOSTER', additionalData);
    };

    const submitVote = async (targetId) => {
        if (!playing || !playerIds.includes(targetId) || targetId === user.uid) return;
        await updateDoc(doc(db, 'lobbies', lobbyCode), {
            [`gameState.votes.${user.uid}`]: targetId
        });
    };

    const resolveVote = async () => {
        if (!isHost) return;
        const result = resolveImposterVote(votes, playerIds, playerIds);
        if (result.voteCount === 0) return;

        const tied = result.tiedKeys.length > 1;
        const votedOutId = chooseImposterVoteTarget(result);
        const caught = imposters.includes(votedOutId);

        if (caught && !allImposters) {
            await updateLobbyStatus('GAME_IN_PROGRESS', 'IMPOSTER', {
                'gameState.phase': 'GUESS',
                'gameState.votedOutId': votedOutId,
                'gameState.tieBreak': tied,
            });
            return;
        }

        await finishRound(votedOutId, false, tied);
    };

    if (gameState.phase === 'SETUP') {
        return (
            <ImposterSetup
                lobby={lobby}
                isHost={isHost}
                people={players.length}
                onSwitchMode={switchToSingleDevice}
                onStart={startGame}
            />
        );
    }

    const goTo = (phase, extra) => updateLobbyStatus('GAME_IN_PROGRESS', 'IMPOSTER', { 'gameState.phase': phase, ...extra });
    const names = (list) => list.map((p) => p.name).join(', ');
    const redeal = <RedealButton onRedeal={startGame} disabled={dealing || players.length < 3} />;
    const notice = gone.length > 0 && (
        <p className="text-amber-300 [overflow-wrap:anywhere]">
            {names(gone)} {gone.length > 1 ? 'sind' : 'ist'} nicht mehr dabei. Am besten neu austeilen.
        </p>
    );
    const waiting = <p className="my-auto text-lg text-slate-300">Du bist ab der nächsten Runde dabei.</p>;
    const markSeen = () => {
        if (gameState.seen?.[user.uid]) return;
        updateDoc(doc(db, 'lobbies', lobbyCode), { [`gameState.seen.${user.uid}`]: true });
    };
    const card = playing ? (
        <HoldCard label="Deine Karte" height="min-h-56" onSeen={markSeen}>
            <CardFace imposter={imposters.includes(user.uid)} mode={settings.imposterHint} round={gameState} />
        </HoldCard>
    ) : waiting;

    if (gameState.phase === 'ROLE_REVEAL') {
        const seenCount = playerIds.filter((id) => gameState.seen?.[id]).length;
        return (
            <Screen actions={isHost && (
                <>
                    <button type="button" onClick={() => goTo('DISCUSSION')} className={GO}>Startspieler anzeigen</button>
                    {redeal}
                </>
            )}
            >
                <h2 className="font-display text-4xl font-extrabold">Karte ansehen</h2>
                {card}
                <p role="status" className="text-slate-300">{seenCount} von {active.length} haben geschaut</p>
                {notice}
            </Screen>
        );
    }

    if (gameState.phase === 'DISCUSSION') {
        return (
            <Screen actions={isHost && (
                <>
                    <button type="button" onClick={() => goTo('VOTING', { 'gameState.votes': {} })} className={GO}>Abstimmung öffnen</button>
                    {redeal}
                </>
            )}
            >
                <div>
                    <Crown size={40} className="mx-auto mb-1 text-yellow-400" />
                    <p className="text-slate-300">Es beginnt</p>
                    <h2 className="font-display text-4xl font-extrabold [overflow-wrap:anywhere]">{nameOf(gameState.starterId)}</h2>
                    <p className="mt-2 text-slate-300">Sagt reihum ein passendes Wort.</p>
                </div>
                {notice}
                {card}
            </Screen>
        );
    }

    if (gameState.phase === 'VOTING') {
        const missing = active.filter((player) => !playerIds.includes(votes[player.id]));
        const voteCount = active.length - missing.length;
        return (
            <Screen actions={isHost && (
                <button type="button" onClick={resolveVote} disabled={voteCount === 0} className={GO}>
                    Auswerten ({voteCount}/{active.length})
                </button>
            )}
            >
                <h2 className="font-display text-4xl font-extrabold">Wer ist Imposter?</h2>
                {notice}
                {playing ? (
                    <div className="space-y-2.5">
                        {active.filter((player) => player.id !== user.uid).map((player) => {
                            const selected = votes[user.uid] === player.id;
                            return (
                                <button
                                    key={player.id}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => submitVote(player.id)}
                                    className={`min-h-14 w-full rounded-2xl border-2 px-3 text-lg font-bold [overflow-wrap:anywhere] ${selected ? 'border-emerald-300 bg-emerald-700' : 'border-slate-600 bg-slate-800'}`}
                                >
                                    {player.name}
                                </button>
                            );
                        })}
                    </div>
                ) : waiting}
                <p role="status" className="text-slate-300 [overflow-wrap:anywhere]">
                    {missing.length > 0 ? `Es fehlen noch: ${names(missing)}` : 'Alle haben abgestimmt'}
                </p>
            </Screen>
        );
    }

    if (gameState.phase === 'GUESS') {
        return (
            <GuessScreen
                name={nameOf(gameState.votedOutId)}
                word={gameState.word}
                shown={!!gameState.wordShown}
                isHost={isHost}
                onShow={() => updateDoc(doc(db, 'lobbies', lobbyCode), { 'gameState.wordShown': true })}
                onResult={(correct) => finishRound(gameState.votedOutId, correct, !!gameState.tieBreak)}
            />
        );
    }

    if (gameState.phase === 'RESULT') {
        const summary = gameState.summary || {};
        return (
            <ResultScreen
                round={gameState}
                mode={settings.imposterHint}
                people={participants.map(({ id, name }) => ({ key: id, name }))}
                imposters={imposters}
                votedOut={summary.votedOutId}
                caught={summary.caught}
                guessedCorrect={summary.guessedCorrect}
                tieBreak={summary.tieBreak}
                votes={votes}
                points={scoringOn ? (summary.entries || []).map(({ id, ...entry }) => ({ key: id, ...entry })) : []}
                actions={isHost ? (
                    <>
                        {players.length < 3 && <p className="text-amber-300">Ihr braucht mindestens 3 Mitspieler.</p>}
                        <NextRound
                            onNext={startGame}
                            disabled={dealing || players.length < 3}
                            onSettings={() => goTo('SETUP')}
                            onFinish={() => updateLobbyStatus('LOBBY_WAITING', null, { gameState: {} })}
                        />
                    </>
                ) : <p className="py-2 text-slate-300">Der Host startet die nächste Runde.</p>}
            />
        );
    }

    return null;
}
