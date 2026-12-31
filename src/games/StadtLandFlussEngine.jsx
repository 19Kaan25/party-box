import React, { useState, useEffect, useRef } from 'react';
import { doc, updateDoc } from '../lib/firestoreBridge';
import { ThumbsDown, ThumbsUp, Files, Trophy, ChevronLeft, ChevronRight } from 'lucide-react';

import GameHeader from '../components/GameHeader';
import SlfSetup from './SlfSetup';
import { TeamToken } from './ActivityBoard';
import { TEAM_INFO } from './activityUi';
import { rankOf, globalPointsFor } from './activityLogic';
import { createRestartGameState } from '../constants/gameSetup';
import { scoreRound, teamRound, placeNewcomers, deciders, sideOf, pickLetter, canFinish, slfSetup } from './slfLogic';

export default function StadtLandFlussEngine({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby, onlineIds }) {
  const { gameState, players, id: lobbyCode } = lobby;
  const nameOf = (id) => players.find(p => p.id === id)?.name || '?';
  const [localAnswers, setLocalAnswers] = useState({});

  // Setup-Werte liegen schon vor dem Spielstart im gemeinsamen Zustand. So
  // sehen alle Geraete live dieselbe Konfiguration; nur der Host darf sie
  // veraendern.
  const setup = slfSetup(gameState, players.length);
  const referee = gameState.referee || 'VOTE';

  // Laufende Partie: Teams stehen fest (null = Jeder gegen jeden)
  const teams = gameState.mode === 'TEAMS' ? (gameState.teams || null) : null;

  useEffect(() => {
    if (gameState.phase === 'STARTING') setLocalAnswers({});
  }, [gameState.phase]);

  // Synchronized Start Logic
  const [startingCountdown, setStartingCountdown] = useState(3);
  useEffect(() => {
    if (gameState.phase === 'STARTING') {
      const interval = setInterval(() => {
        const remaining = Math.ceil((gameState.startTimestamp - Date.now()) / 1000);
        if (remaining <= 0) {
          clearInterval(interval);
          if (isHost) {
            updateDoc(doc(db, 'lobbies', lobbyCode), {
              'gameState.phase': 'PLAYING',
              'gameState.playingStartTime': Date.now()
            });
          }
        } else {
          setStartingCountdown(remaining);
        }
      }, 100);
      return () => clearInterval(interval);
    }
  }, [gameState.phase, gameState.startTimestamp, isHost, lobbyCode, db]);

  // Triggers end of round for everyone instantly
  const triggerRoundEnd = async () => {
    if (gameState.phase !== 'PLAYING') return;
    const lobbyRef = doc(db, 'lobbies', lobbyCode);
    await updateDoc(lobbyRef, {
      'gameState.phase': 'SUBMITTING'
    });
  };

  const endRound = async () => {
    await updateDoc(doc(db, 'lobbies', lobbyCode), {
      'gameState.phase': 'REVIEW',
      'gameState.votes': {},
      'gameState.reviewIndex': 0
    });
  };

  // Synchronized Playing Timer
  const [timeLeft, setTimeLeft] = useState(gameState.timerLimit || 90);
  useEffect(() => {
    if (gameState.phase === 'PLAYING' && gameState.playingStartTime) {
      setTimeLeft(gameState.timerLimit);
      const interval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - gameState.playingStartTime) / 1000);
        const remaining = Math.max(0, (gameState.timerLimit || 90) - elapsed);
        setTimeLeft(remaining);

        // Host automatically ends round when time runs out
        if (remaining <= 0 && isHost) {
          triggerRoundEnd();
        }
      }, 250);
      return () => clearInterval(interval);
    }
  }, [gameState.phase, gameState.playingStartTime, gameState.timerLimit, isHost]);

  // Submitting Phase: Everyone pushes answers automatically when phase turns to SUBMITTING
  const localAnswersRef = useRef(localAnswers);
  useEffect(() => {
    localAnswersRef.current = localAnswers;
  }, [localAnswers]);

  useEffect(() => {
    if (gameState.phase === 'SUBMITTING') {
      const lobbyRef = doc(db, 'lobbies', lobbyCode);
      // Auto-submit local data
      updateDoc(lobbyRef, {
        [`gameState.answers.${user.uid}`]: localAnswersRef.current
      });

      // Host waits 2.5s for everyone to sync, then moves to REVIEW
      if (isHost) {
        const timer = setTimeout(() => {
          endRound();
        }, 2500);
        return () => clearTimeout(timer);
      }
    }
  }, [gameState.phase, isHost, lobbyCode, db, user.uid]);

  const updateSetup = (key, value) => {
    if (!isHost) return;
    updateDoc(doc(db, 'lobbies', lobbyCode), { [`gameState.setup.${key}`]: value });
  };

  const startGame = async (teamsAtStart) => {
    if (!isHost) return;
    const letter = pickLetter(setup.excludedLetters, []);
    const lobbyRef = doc(db, 'lobbies', lobbyCode);

    await updateDoc(lobbyRef, {
      'gameState.categories': setup.categories,
      'gameState.maxRounds': setup.rounds,
      'gameState.timerLimit': setup.timer,
      'gameState.currentRound': 1,
      'gameState.excludedLetters': setup.excludedLetters,
      'gameState.letter': letter,
      'gameState.usedLetters': [letter],
      'gameState.mode': setup.mode,
      'gameState.referee': setup.referee,
      'gameState.balance': setup.balance,
      'gameState.teams': teamsAtStart,
      'gameState.gameScores': {},
      'gameState.teamScores': {},
      'gameState.phase': 'STARTING',
      'gameState.startTimestamp': Date.now() + 4000,
      'gameState.answers': {},
      'gameState.votes': {}
    });
  };

  // Rundenpunkte festschreiben (Host): Spieler und, im Teammodus, Teams mit eingefrorenem Faktor
  const roundTotalsPatch = () => {
    const { total, teamResult } = scoreCurrentRound();
    const gameScores = { ...(gameState.gameScores || {}) };
    Object.entries(total).forEach(([id, pts]) => { gameScores[id] = (gameScores[id] || 0) + pts; });
    const patch = { 'gameState.gameScores': gameScores };
    if (teams) {
      const teamScores = { ...(gameState.teamScores || {}) };
      Object.entries(teamResult).forEach(([k, r]) => { teamScores[k] = (teamScores[k] || 0) + r.score; });
      patch['gameState.teamScores'] = teamScores;
    }
    return patch;
  };

  const nextRound = async () => {
    const usedLetters = gameState.usedLetters || [];
    const letter = pickLetter(gameState.excludedLetters || [], usedLetters);
    const lobbyRef = doc(db, 'lobbies', lobbyCode);

    await updateDoc(lobbyRef, {
      ...roundTotalsPatch(),
      ...(teams ? { 'gameState.teams': placeNewcomers(teams, players.map(p => p.id)) } : {}),
      'gameState.currentRound': gameState.currentRound + 1,
      'gameState.letter': letter,
      'gameState.usedLetters': [...usedLetters, letter],
      'gameState.phase': 'STARTING',
      // eslint-disable-next-line react-hooks/purity -- startGame/nextRound laufen nur per Klick, nicht beim Rendern
      'gameState.startTimestamp': Date.now() + 4000,
      'gameState.answers': {},
      'gameState.votes': {}
    });
  };

  // Eine Stimme pro Person und Antwort, jeder schreibt nur seinen eigenen Pfad:
  // gleichzeitiges Abstimmen kann so keine fremde Stimme überschreiben.
  const myVote = (author, ci) => gameState.votes?.[author]?.[ci]?.[user.uid] ?? null;
  const castVote = (author, ci, vote) => {
    updateDoc(doc(db, 'lobbies', lobbyCode), {
      [`gameState.votes.${author}.${ci}.${user.uid}`]: myVote(author, ci) === vote ? null : vote
    });
  };

  // Stimmberechtigt: wer diese Runde abgegeben hat und gerade da ist (leere Presence = noch unbekannt, alle)
  const isPresent = (id) => !onlineIds || onlineIds.size === 0 || onlineIds.has(id);
  const voterPool = Object.keys(gameState.answers || {}).filter(isPresent);

  const scoreCurrentRound = () => {
    const answers = gameState.answers || {};
    const result = scoreRound({
      categories: gameState.categories || [],
      letter: gameState.letter || '',
      answers,
      votes: gameState.votes || {},
      voters: voterPool,
      referee,
      host: lobby.hostId,
    });
    const teamResult = teams ? teamRound({ total: result.total, teams, submitted: Object.keys(answers), balance: gameState.balance ?? true }) : null;
    return { ...result, teamResult };
  };

  if (gameState.phase === 'SETUP') {
    return <SlfSetup players={players} setup={setup} isHost={isHost} updateSetup={updateSetup} onStart={startGame} />;
  }

  // Countdown view right before the round officially starts
  if (gameState.phase === 'STARTING') {
    return (
        <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4">
          <h2 className="text-3xl sm:text-4xl font-bold mb-6 text-slate-400">Runde {gameState.currentRound} startet in...</h2>
          <div className="text-8xl sm:text-9xl font-black text-transparent bg-clip-text bg-gradient-to-br from-purple-400 to-pink-500 animate-pulse drop-shadow-[0_0_20px_rgba(168,85,247,0.5)]">
            {startingCountdown > 0 ? startingCountdown : 'LOS!'}
          </div>
        </div>
    );
  }

  // During the game (answering)
  if (gameState.phase === 'PLAYING') {
    const finishable = canFinish(localAnswers, gameState.categories || [], gameState.letter || '');
    return (
        <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8 relative">
          <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} absolute={false} maxWidthClass="max-w-2xl" />
          <div className="max-w-2xl mx-auto">
            <div className="flex justify-between items-center mb-6">
              <div className="inline-block bg-slate-800 border border-slate-700 px-4 py-1.5 rounded-full text-slate-400 text-sm font-medium">
                Runde {gameState.currentRound} von {gameState.maxRounds}
              </div>

              {/* Countdown Timer Display */}
              <div className={`text-2xl font-black tabular-nums tracking-wider px-4 py-1.5 rounded-lg border ${timeLeft <= 10 ? 'text-red-400 border-red-500/50 bg-red-500/10 animate-pulse' : 'text-slate-200 border-slate-700 bg-slate-800'}`}>
                {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}
              </div>
            </div>

            <div className="text-center mb-6">
              <p className="text-slate-400 font-medium uppercase tracking-widest text-sm mb-2">Der Buchstabe ist</p>
              <div className="w-28 h-28 sm:w-32 sm:h-32 mx-auto bg-gradient-to-br from-purple-500 to-pink-500 rounded-3xl flex items-center justify-center text-6xl sm:text-7xl font-black shadow-2xl shadow-purple-900/40">
                {gameState.letter}
              </div>
            </div>

            <div className="space-y-4 bg-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-700 shadow-xl">
              {(gameState.categories || []).map((category) => (
                  <div key={category}>
                    <label className="block text-sm font-medium text-slate-400 mb-1 pl-1">{category}</label>
                    <input
                        type="text"
                        value={localAnswers[category] || ''}
                        onChange={(e) => setLocalAnswers({...localAnswers, [category]: e.target.value})}
                        placeholder={`${gameState.letter}...`}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all text-lg"
                    />
                  </div>
              ))}

              {/* Erst klickbar, wenn alles ausgefüllt ist — so beendet niemand die Runde aus Versehen */}
              <button
                  onClick={triggerRoundEnd}
                  disabled={!finishable}
                  className="w-full mt-6 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-400 disabled:shadow-none disabled:active:scale-100 text-white font-bold py-4 px-4 rounded-xl transition-all active:scale-95 shadow-lg shadow-green-900/20"
              >
                Fertig! (Beendet Runde für alle)
              </button>
              {!finishable && <p className="text-xs text-slate-500 text-center mt-2">Erst alle Felder mit {gameState.letter} ausfüllen.</p>}
            </div>
          </div>
        </div>
    );
  }

  // Grace period to sync all answers to the server
  if (gameState.phase === 'SUBMITTING') {
    return (
        <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4">
          <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-purple-500 mb-6"></div>
          <h2 className="text-3xl font-bold text-slate-200 mb-2">Runde beendet!</h2>
          <p className="text-slate-400 text-center">Eingaben werden synchronisiert...<br/>Bitte warten.</p>
        </div>
    );
  }

  // Abstimmung Kategorie für Kategorie (der Host blättert, alle sehen dasselbe);
  // reviewIndex === Anzahl Kategorien ist die Rundenwertung.
  if (gameState.phase === 'REVIEW') {
    const categories = gameState.categories || [];
    const { total, cells, teamResult } = scoreCurrentRound();
    const isLastRound = gameState.currentRound >= gameState.maxRounds;
    const reviewIndex = Math.min(gameState.reviewIndex ?? 0, categories.length);
    const teamOrder = teams ? Object.keys(teams) : [];
    const playerOrder = (id) => { const i = players.findIndex(p => p.id === id); return i < 0 ? players.length : i; };
    const authors = Object.keys(cells).sort((a, b) =>
      (teamOrder.indexOf(sideOf(a, teams)) - teamOrder.indexOf(sideOf(b, teams))) || (playerOrder(a) - playerOrder(b)));
    const goTo = (i) => { if (isHost) updateDoc(doc(db, 'lobbies', lobbyCode), { 'gameState.reviewIndex': i }); };
    const nameTag = (id) => (
      <span className="flex items-center gap-1.5">
        {teams && <TeamToken team={sideOf(id, teams)} size={12} />}{nameOf(id)}{id === user.uid && ' (Du)'}
      </span>
    );

    if (reviewIndex < categories.length) {
      const ci = reviewIndex;
      const isLastCat = ci === categories.length - 1;

      return (
        <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8 relative">
          <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} absolute={false} maxWidthClass="max-w-2xl" />
          <div className="max-w-2xl mx-auto">
            <div className="flex justify-between items-center mb-4">
              <span className="bg-slate-800 border border-slate-700 px-4 py-1.5 rounded-full text-slate-400 text-sm font-medium">
                Runde {gameState.currentRound}/{gameState.maxRounds} · Kategorie {ci + 1}/{categories.length}
              </span>
              <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-2xl font-black">{gameState.letter}</span>
            </div>
            <h2 className="text-3xl font-bold text-purple-300 mb-1 break-words">{categories[ci]}</h2>
            <p className="text-slate-400 text-sm mb-6">
              {referee === 'HOST'
                ? 'Der Host entscheidet, was nicht zählt. Diskutiert laut!'
                : 'Stimmt ab, was nicht zählt. Über die eigene Antwort stimmt man nicht ab; rausfliegen braucht mehr als die Hälfte von euch.'}
            </p>

            <div className="space-y-3">
              {authors.map(id => {
                const c = cells[id][ci];
                const canVote = !!c.word && deciders(voterPool, [id], referee, lobby.hostId).includes(user.uid);
                const mine = myVote(id, ci);
                let status = null;
                if (c.word && !c.valid) status = c.letterOk ? 'Ungültig' : `Beginnt nicht mit ${gameState.letter}`;
                else if (c.word && !c.letterOk) status = 'Zählt trotz Buchstabe';
                else if (c.duplicate) status = 'Doppelt';

                return (
                  <article key={id} aria-label={nameOf(id)} className="bg-slate-800 p-4 rounded-2xl border border-slate-700">
                    <div className="flex justify-between items-center gap-2 mb-1 text-xs font-medium text-slate-400">
                      {nameTag(id)}
                      {c.word && (
                        <span className={`font-bold px-2 py-0.5 rounded ${c.points > 0 ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                          {c.points > 0 ? `+${c.points}` : '0'}
                        </span>
                      )}
                    </div>
                    <p className={`text-xl font-semibold break-words ${!c.word ? 'text-slate-600' : !c.valid ? 'line-through text-slate-500' : c.duplicate ? 'text-orange-300' : 'text-white'}`}>
                      {c.word || '–'}
                    </p>
                    {status && <p className={`text-xs mt-1 ${c.valid ? 'text-orange-300' : 'text-red-400'}`}>{status}</p>}

                    {canVote && (
                      <div className="flex gap-2 mt-3">
                        {c.letterOk ? (
                          <>
                            <VoteButton active={mine === 'reject'} tone="red" onClick={() => castVote(id, ci, 'reject')}>
                              <ThumbsDown size={16} /> Ungültig <Count n={c.flip} of={c.needed} />
                            </VoteButton>
                            <VoteButton active={mine === 'dup'} tone="orange" onClick={() => castVote(id, ci, 'dup')}>
                              <Files size={16} /> Doppelt <Count n={c.dup} of={c.needed} />
                            </VoteButton>
                          </>
                        ) : (
                          <VoteButton active={mine === 'accept'} tone="green" onClick={() => castVote(id, ci, 'accept')}>
                            <ThumbsUp size={16} /> Zählt doch <Count n={c.flip} of={c.needed} />
                          </VoteButton>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            {isHost ? (
              <div className="mt-8 flex gap-3">
                <button disabled={ci === 0} onClick={() => goTo(ci - 1)} className="w-1/3 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-1">
                  <ChevronLeft size={18} /> Zurück
                </button>
                <button onClick={() => goTo(ci + 1)} className="w-2/3 bg-purple-600 hover:bg-purple-500 text-white py-4 rounded-2xl font-bold flex items-center justify-center gap-1 active:scale-95 transition-all">
                  {isLastCat ? 'Zur Rundenwertung' : `Weiter: ${categories[ci + 1]}`} <ChevronRight size={18} />
                </button>
              </div>
            ) : (
              <p className="mt-8 text-center text-slate-500">Der Host blättert zur nächsten Kategorie.</p>
            )}
          </div>
        </div>
      );
    }

    // Rundenwertung
    const livePlayer = (id) => (gameState.gameScores?.[id] || 0) + (total[id] || 0);
    const liveTeam = (k) => (gameState.teamScores?.[k] || 0) + (teamResult?.[k]?.score || 0);
    const rankedPlayers = [...players].sort((a, b) => livePlayer(b.id) - livePlayer(a.id));
    const rankedTeams = [...teamOrder].sort((a, b) => liveTeam(b) - liveTeam(a));

    const showFinalResults = async () => {
      await updateDoc(doc(db, 'lobbies', lobbyCode), {
        ...roundTotalsPatch(),
        'gameState.phase': 'FINAL_RESULTS'
      });
    };

    return (
        <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8 relative">
          <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} absolute={false} maxWidthClass="max-w-2xl" />
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-8">
              <h2 className="text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-500 mb-2">Runde {gameState.currentRound}</h2>
              <p className="text-slate-400">Punkte dieser Runde{isLastRound ? ' — der Endstand kommt gleich' : ''}</p>
            </div>

            <div className="bg-slate-800 rounded-3xl p-5 border border-slate-700 space-y-3">
              {teams ? teamOrder.map(k => {
                const r = teamResult[k];
                return (
                  <section key={k} aria-label={`Team ${TEAM_INFO[k].label}`} className={`rounded-2xl border-2 ${TEAM_INFO[k].ring} bg-slate-900/50 p-4`}>
                    <div className="flex justify-between items-center mb-2">
                      <span className={`font-bold flex items-center gap-2 ${TEAM_INFO[k].text}`}><TeamToken team={k} size={16} /> Team {TEAM_INFO[k].label}</span>
                      <span className="font-mono font-black text-xl">+{r.score}</span>
                    </div>
                    {r.factor > 1 && (
                      <p className="text-xs text-slate-400 mb-2">
                        {r.sum} Pkt + {Math.round(r.factor * r.active) - r.active} × Ø {(r.sum / r.active).toLocaleString('de-DE', { maximumFractionDigits: 1 })} für fehlende Spieler = {r.score}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2 text-sm">
                      {teams[k].filter(id => id in total).map(id => (
                        <span key={id} className="px-2.5 py-1 rounded-lg bg-slate-800">{nameOf(id)}{id === user.uid && ' (Du)'} <b className="text-slate-300">+{total[id]}</b></span>
                      ))}
                    </div>
                  </section>
                );
              }) : authors.map(id => (
                <div key={id} className="flex justify-between items-center p-3 rounded-xl bg-slate-900/50">
                  <span className="font-medium">{nameOf(id)}{id === user.uid && ' (Du)'}</span>
                  <span className="font-mono font-bold text-lg">+{total[id]}</span>
                </div>
              ))}
            </div>

            {/* Im letzten Durchgang kein Zwischenstand, damit die Spannung bis zum Endergebnis bleibt */}
            {!isLastRound && (
              <div className="mt-6 bg-slate-800 rounded-3xl p-5 border border-slate-700">
                <h3 className="text-lg font-bold mb-3 flex items-center gap-2"><Trophy className="text-yellow-500" size={20} /> Zwischenstand</h3>
                <div className="space-y-2">
                  {teams ? rankedTeams.map(k => (
                    <div key={k} className="flex justify-between items-center p-3 rounded-lg bg-slate-900/50">
                      <span className={`font-medium flex items-center gap-2 ${TEAM_INFO[k].text}`}>
                        <span className="opacity-50">#{rankOf(liveTeam(k), rankedTeams.map(liveTeam))}</span><TeamToken team={k} size={14} /> Team {TEAM_INFO[k].label}
                      </span>
                      <span className="font-mono font-bold text-lg">{liveTeam(k)} Pkt</span>
                    </div>
                  )) : rankedPlayers.map(p => (
                    <div key={p.id} className="flex justify-between items-center p-3 rounded-lg bg-slate-900/50">
                      <span className="font-medium"><span className="opacity-50 mr-2">#{rankOf(livePlayer(p.id), players.map(x => livePlayer(x.id)))}</span>{p.name}{p.id === user.uid && ' (Du)'}</span>
                      <span className="font-mono font-bold text-lg">{livePlayer(p.id)} Pkt</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isHost ? (
                <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
                  <button onClick={() => goTo(categories.length - 1)} className="bg-slate-700 hover:bg-slate-600 text-white px-6 py-3 rounded-xl font-medium flex items-center justify-center gap-1"><ChevronLeft size={18} /> Abstimmung</button>
                  {/* In der letzten Runde ist das Spiel praktisch vorbei, Abbrechen ergibt dort keinen Sinn mehr */}
                  {!isLastRound && (
                    <button onClick={() => { if (window.confirm('Spiel wirklich abbrechen?')) updateLobbyStatus('LOBBY_WAITING', null, { gameState: {} }); }} className="bg-slate-700 hover:bg-slate-600 text-white px-6 py-3 rounded-xl font-medium">Spiel abbrechen</button>
                  )}
                  {isLastRound ? (
                      <button onClick={showFinalResults} className="bg-green-600 hover:bg-green-500 text-white px-8 py-3 rounded-xl font-bold shadow-lg transition-all active:scale-95 text-lg">Zu den Endergebnissen</button>
                  ) : (
                      <button onClick={nextRound} className="bg-purple-600 hover:bg-purple-500 text-white px-6 py-3 rounded-xl font-bold shadow-lg transition-all active:scale-95">Nächste Runde ({gameState.currentRound + 1}/{gameState.maxRounds})</button>
                  )}
                </div>
            ) : (
              <p className="mt-8 text-center text-slate-500">Warte auf Host für die nächste Aktion...</p>
            )}
          </div>
        </div>
    );
  }

  // Endergebnis
  if (gameState.phase === 'FINAL_RESULTS') {
    const finalScores = gameState.gameScores || {};
    const teamScores = gameState.teamScores || {};
    const scoreOf = (p) => finalScores[p.id] || 0;
    const rankedPlayers = [...players].sort((a, b) => scoreOf(b) - scoreOf(a));
    const playerRank = (p) => rankOf(scoreOf(p), players.map(scoreOf));
    const teamKeys = teams ? Object.keys(teams).sort((a, b) => (teamScores[b] || 0) - (teamScores[a] || 0)) : [];
    const teamRank = (k) => rankOf(teamScores[k] || 0, teamKeys.map(t => teamScores[t] || 0));
    // Im Teammodus bekommt jedes Mitglied die globalen Punkte für den Platz seines Teams
    const globalRankOf = (p) => (teams ? (teamKeys.includes(sideOf(p.id, teams)) ? teamRank(sideOf(p.id, teams)) : 0) : playerRank(p));

    const rowStyle = (rank) => {
      if (rank === 1) return 'bg-yellow-500/20 border-yellow-500/50 text-yellow-300 shadow-[0_0_15px_rgba(234,179,8,0.2)]';
      if (rank === 2) return 'bg-slate-300/20 border-slate-300/50 text-slate-200';
      if (rank === 3) return 'bg-orange-600/20 border-orange-600/50 text-orange-300';
      return 'bg-slate-900/50 text-slate-400 border-slate-700/50';
    };

    // Globale Punkte gibt es bei beiden Wegen (Lobby oder neues Spiel), damit keiner verloren geht
    const globalPointsPatch = () => (lobby.settings.globalLeaderboard
      ? { players: players.map(p => ({ ...p, globalScore: p.globalScore + globalPointsFor(globalRankOf(p)) })) }
      : {});
    const distributePointsAndReturnToLobby = () =>
      updateLobbyStatus('LOBBY_WAITING', null, { ...globalPointsPatch(), gameState: {} });
    // Zurück in die Einstellungen dieser Partie (Kategorien, Runden, Teams …), wie der globale Neustart
    const startNewGame = () =>
      updateLobbyStatus(null, null, { ...globalPointsPatch(), gameState: createRestartGameState('STADT_LAND_FLUSS', gameState) });

    return (
        <div className="min-h-screen bg-slate-900 text-white p-4 sm:p-8 relative">
          <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} absolute={false} maxWidthClass="max-w-3xl" hideHostButton={true} />
          <div className="max-w-3xl mx-auto flex flex-col items-center">
            <div className="text-center mb-10 mt-6">
              <h2 className="text-5xl sm:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-r from-yellow-400 to-orange-500 mb-4 tracking-wider uppercase drop-shadow-md">Endergebnisse</h2>
              <p className="text-slate-400 text-lg">Das Spiel ist vorbei! Hier ist die finale Platzierung.</p>
            </div>

            <div className="w-full bg-slate-800 rounded-3xl p-6 sm:p-10 border border-slate-700 shadow-2xl mb-10 space-y-4">
              {teams ? teamKeys.map(k => (
                  <div key={k} className={`p-5 rounded-2xl border transition-all ${rowStyle(teamRank(k))}`}>
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-4">
                        <span className="text-3xl font-black opacity-80 w-10">#{teamRank(k)}</span>
                        <span className="text-xl font-bold flex items-center gap-2"><TeamToken team={k} size={18} /> Team {TEAM_INFO[k].label}</span>
                      </div>
                      <span className="text-2xl font-mono font-black">{teamScores[k] || 0} <span className="text-sm font-medium opacity-70">Pkt</span></span>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3 text-sm text-slate-300">
                      {[...teams[k]].sort((a, b) => (finalScores[b] || 0) - (finalScores[a] || 0)).map(id => (
                        <span key={id} className="px-2.5 py-1 rounded-lg bg-slate-900/60">{nameOf(id)}{id === user.uid && ' (Du)'} · {finalScores[id] || 0}</span>
                      ))}
                    </div>
                  </div>
              )) : rankedPlayers.map((p) => (
                  <div key={p.id} className={`flex justify-between items-center p-5 rounded-2xl border transition-all ${rowStyle(playerRank(p))}`}>
                    <div className="flex items-center gap-4">
                      <span className="text-3xl font-black opacity-80 w-10">#{playerRank(p)}</span>
                      <span className="text-xl font-bold">{p.name} {p.id === user.uid && '(Du)'}</span>
                    </div>
                    <span className="text-2xl font-mono font-black">{scoreOf(p)} <span className="text-sm font-medium opacity-70">Pkt</span></span>
                  </div>
              ))}
              {teams && <p className="text-xs text-slate-500 text-center">Pro Spieler: eigene Punkte ohne Hochrechnung.</p>}
            </div>

            {isHost ? (
                <div className="w-full flex flex-col sm:flex-row gap-3 justify-center">
                  <button onClick={startNewGame} className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white px-10 py-4 rounded-2xl font-bold text-xl shadow-xl transition-all active:scale-95">
                    Neues Spiel
                  </button>
                  <button onClick={distributePointsAndReturnToLobby} className="bg-slate-700 hover:bg-slate-600 text-white px-8 py-4 rounded-2xl font-bold text-lg transition-all active:scale-95">
                    {lobby.settings.globalLeaderboard ? 'Punkte verteilen & ' : ''}Zurück zur Lobby
                  </button>
                </div>
            ) : (
                <p className="text-slate-500 italic text-lg">Warte auf den Host: neues Spiel oder zurück zur Lobby...</p>
            )}
          </div>
        </div>
    );
  }

  return null;
}

const VOTE_TONES = {
  red: 'bg-red-500/20 text-red-300 border-red-500/40',
  green: 'bg-green-500/20 text-green-300 border-green-500/40',
  orange: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
};

/** Große Abstimm-Knöpfe fürs Handy; aktiv = eigene Stimme. */
function VoteButton({ active, tone, onClick, children }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex-1 min-h-11 flex justify-center items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-medium transition-colors ${active ? VOTE_TONES[tone] : 'bg-slate-700/50 text-slate-300 border-transparent hover:bg-slate-600'}`}
    >
      {children}
    </button>
  );
}

/** Stand der Abstimmung, z. B. 1/3 — immer sichtbar, damit jeder weiß, wie viele noch fehlen. */
function Count({ n, of }) {
  return <span className="opacity-80 tabular-nums">{n}/{of}</span>;
}
