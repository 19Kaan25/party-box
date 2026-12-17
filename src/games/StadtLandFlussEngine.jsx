import React, { useState, useEffect, useRef } from 'react';
import { doc, updateDoc } from '../lib/firestoreBridge';
import { Settings, Dices, List, Trash2, Plus, X, ThumbsDown, ThumbsUp, Files, Trophy, ChevronLeft, ChevronRight } from 'lucide-react';

import GameHeader from '../components/GameHeader';
import { ALPHABET } from '../utils/helpers';
import { Chips, Section, TeamSection } from './ActivitySetup';
import { TeamToken } from './ActivityBoard';
import { TEAM_INFO, teamLayout } from './activityUi';
import { dealTeams, rankOf, globalPointsFor } from './activityLogic';
import { createRestartGameState } from '../constants/gameSetup';
import { scoreRound, teamRound, placeNewcomers, deciders, sideOf, pickLetter, canFinish } from './slfLogic';

const MIN_TEAM_PLAYERS = 4;
const MODE_OPTIONS = [['SOLO', 'Jeder gegen jeden'], ['TEAMS', 'Teams']];
const REFEREE_OPTIONS = [['VOTE', 'Alle stimmen ab'], ['HOST', 'Host entscheidet']];
const BALANCE_OPTIONS = [[true, 'An'], [false, 'Aus']];
const ACCENT = 'bg-purple-600 border-purple-500';

export default function StadtLandFlussEngine({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby, onlineIds }) {
  const { gameState, players, id: lobbyCode } = lobby;
  const nameOf = (id) => players.find(p => p.id === id)?.name || '?';
  const [localAnswers, setLocalAnswers] = useState({});

  const [newCatInput, setNewCatInput] = useState('');
  const [showCatModal, setShowCatModal] = useState(false);
  const [modalSelectedCats, setModalSelectedCats] = useState([]);

  // Setup-Werte liegen schon vor dem Spielstart im gemeinsamen Zustand. So
  // sehen alle Geraete live dieselbe Konfiguration; nur der Host darf sie
  // veraendern.
  const setupDraft = gameState.setup || {};
  const setupRounds = String(setupDraft.rounds ?? gameState.maxRounds ?? 3);
  const setupTimer = String(setupDraft.timer ?? gameState.timerLimit ?? 90);
  const setupCategories = setupDraft.categories || gameState.categories || ['Stadt', 'Land', 'Fluss'];
  const excludedLetters = setupDraft.excludedLetters || gameState.excludedLetters || [];
  const canTeams = players.length >= MIN_TEAM_PLAYERS;
  const setupMode = canTeams ? (setupDraft.mode || 'SOLO') : 'SOLO';
  const setupReferee = setupDraft.referee || 'VOTE';
  const setupBalance = setupDraft.balance ?? true;
  const referee = gameState.referee || 'VOTE';
  const layout = teamLayout(players, { teamCount: setupDraft.teamCount ?? 2, teams: setupDraft.teams || {} });

  // Laufende Partie: Teams stehen fest (null = Jeder gegen jeden)
  const teams = gameState.mode === 'TEAMS' ? (gameState.teams || null) : null;

  let teamBlockReason = null;
  if (setupMode === 'TEAMS' && layout.unassigned.length > 0) teamBlockReason = `Noch nicht in einem Team: ${layout.unassigned.map(nameOf).join(', ')} — „Neu mischen" oder antippen.`;
  else if (setupMode === 'TEAMS' && layout.teamKeys.some(k => layout.teams[k].length < 2)) teamBlockReason = 'Jedes Team braucht mindestens 2 Personen.';

  const setMode = (mode) => {
    updateSetup('mode', mode);
    // Beim ersten Wechsel auf Teams gleich gemischt einteilen, statt alle "ohne Team" zu zeigen
    if (mode === 'TEAMS' && layout.unassigned.length === layout.ids.length) updateSetup('teams', dealTeams(layout.ids, layout.teamCount));
  };

  const randomCategories = [
    // Klassiker
    'Stadt', 'Land', 'Fluss', 'Vorname', 'Nachname', 'Tier', 'Pflanze', 'Beruf',
    'Farbe', 'Körperteil', 'Kleidungsstück', 'Hobby', 'Sportart', 'Instrument',
    'Band oder Musiker', 'Promi', 'Film', 'Serie', 'Buch', 'Marke', 'Automarke',
    'Lebensmittel', 'Obst', 'Gemüse', 'Gericht', 'Getränk', 'Süßigkeit',

    // Popkultur, Internet und Gegenwart
    'App oder Website', 'Videospiel', 'Streamingserie', 'Podcast', 'Content Creator',
    'Internet-Meme', 'Jugendwort', 'KI-Tool', 'Superheld', 'Bösewicht',
    'Fiktive Figur', 'Festival', 'Fußballer', 'Schauspieler', 'Sänger',

    // Reisen und Alltag
    'Reiseziel', 'Sehenswürdigkeit', 'Insel', 'Gebirge', 'Sprache', 'Währung',
    'Schulfach', 'Haushaltsgegenstand', 'Küchenutensil', 'Pizzabelag', 'Eissorte',
    'Cocktail', 'Geschenkidee', 'Date-Idee', 'Party-Motto',

    // Kreative Party-Kategorien
    'Grund für Verspätung', 'Ausrede', 'Grund für eine Kündigung', 'Red Flag',
    'Green Flag', 'Etwas Peinliches', 'Was im Kühlschrank liegt',
    'Was man nachts macht', 'Ding im Urlaub', 'Schlechte Geschenkidee',
    'Was man auf keiner Hochzeit sagen sollte', 'Name einer Garagenband',
    'Tatwaffe', 'Tatort', 'Mordmotiv', 'Fluchtfahrzeug'
  ];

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

  const addRandomCategory = () => {
    if (!isHost) return;
    const available = randomCategories.filter(c => !setupCategories.includes(c));
    if (available.length === 0) return;
    // eslint-disable-next-line react-hooks/purity -- nur im Klick-Handler, nicht beim Rendern
    updateSetup('categories', [...setupCategories, available[Math.floor(Math.random() * available.length)]]);
  };

  const addCategory = (e) => {
    e.preventDefault();
    const cat = newCatInput.trim();
    if (cat && !setupCategories.includes(cat)) {
      updateSetup('categories', [...setupCategories, cat]);
      setNewCatInput('');
    }
  };

  const removeCategory = (cat) => updateSetup('categories', setupCategories.filter(c => c !== cat));

  const toggleModalCat = (cat) => {
    if (modalSelectedCats.includes(cat)) setModalSelectedCats(modalSelectedCats.filter(c => c !== cat));
    else setModalSelectedCats([...modalSelectedCats, cat]);
  };

  const confirmModalCats = () => {
    const newCats = modalSelectedCats.filter(c => !setupCategories.includes(c));
    updateSetup('categories', [...setupCategories, ...newCats]);
    setShowCatModal(false);
    setModalSelectedCats([]);
  };

  const toggleLetter = (letter) => {
    if (excludedLetters.includes(letter)) updateSetup('excludedLetters', excludedLetters.filter(l => l !== letter));
    else updateSetup('excludedLetters', [...excludedLetters, letter]);
  };


  const startGame = async () => {
    if (setupCategories.length === 0) return alert('Bitte wähle mindestens eine Kategorie.');
    if (teamBlockReason) return alert(teamBlockReason);

    let finalRounds = parseInt(setupRounds, 10);
    if (isNaN(finalRounds) || finalRounds < 1) finalRounds = 3;

    let finalTimer = parseInt(setupTimer, 10);
    if (isNaN(finalTimer)) finalTimer = 90;
    finalTimer = Math.max(30, Math.min(240, finalTimer));

    const letter = pickLetter(excludedLetters, []);
    const lobbyRef = doc(db, 'lobbies', lobbyCode);

    await updateDoc(lobbyRef, {
      'gameState.categories': setupCategories,
      'gameState.maxRounds': finalRounds,
      'gameState.timerLimit': finalTimer,
      'gameState.currentRound': 1,
      'gameState.excludedLetters': excludedLetters,
      'gameState.letter': letter,
      'gameState.usedLetters': [letter],
      'gameState.mode': setupMode,
      'gameState.referee': setupReferee,
      'gameState.balance': setupBalance,
      'gameState.teams': setupMode === 'TEAMS' ? layout.teams : null,
      'gameState.gameScores': {},
      'gameState.teamScores': {},
      'gameState.phase': 'STARTING',
      // eslint-disable-next-line react-hooks/purity -- startGame/nextRound laufen nur per Klick, nicht beim Rendern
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
    return (
        <div className="min-h-screen bg-slate-900 text-white flex flex-col items-center justify-center p-4 sm:p-6 relative">
          <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} absolute={true} />

          {isHost && showCatModal && (
              <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                <div className="bg-slate-800 p-6 rounded-3xl w-full max-w-lg border border-slate-700 shadow-2xl">
                  <div className="flex justify-between items-center mb-6">
                    <h4 className="text-xl font-bold">Kategorien auswählen</h4>
                    <button onClick={() => setShowCatModal(false)} className="text-slate-400 hover:text-white"><X size={24} /></button>
                  </div>
                  <div className="flex flex-wrap gap-2 mb-8 max-h-[50vh] overflow-y-auto pr-2">
                    {randomCategories.map(c => (
                        <button key={c} onClick={() => toggleModalCat(c)} className={`px-4 py-2 rounded-xl border text-sm transition-all ${modalSelectedCats.includes(c) ? 'bg-purple-600 border-purple-500 text-white shadow-lg shadow-purple-900/30' : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}`}>{c}</button>
                    ))}
                  </div>
                  <div className="flex justify-end gap-3">
                    <button onClick={() => setShowCatModal(false)} className="px-5 py-2.5 rounded-xl font-medium text-slate-300 hover:bg-slate-700 transition-colors">Abbrechen</button>
                    <button onClick={confirmModalCats} className="bg-purple-600 hover:bg-purple-500 text-white px-6 py-2.5 rounded-xl font-bold transition-all shadow-lg">Hinzufügen</button>
                  </div>
                </div>
              </div>
          )}

          <h2 className="text-4xl font-bold mb-2 text-purple-400 mt-8">Stadt Land Fluss</h2>

          {!isHost && <p className="mt-4 text-sm text-slate-500">Live-Ansicht – der Host nimmt die Einstellungen vor.</p>}
          <fieldset disabled={!isHost} className={`w-full max-w-3xl mt-6 ${!isHost ? 'opacity-60' : ''}`}>
              <div className="w-full bg-slate-800 rounded-3xl p-6 border border-slate-700 shadow-xl">
                <h3 className="text-xl font-bold mb-4 flex items-center gap-2"><Settings size={20} className="text-indigo-400" /> Spieleinstellungen</h3>

                <Section
                  title="Spielmodus"
                  hint={!canTeams
                    ? `Teams gibt es erst ab ${MIN_TEAM_PLAYERS} Spielern.`
                    : setupMode === 'TEAMS'
                      ? 'Jeder schreibt auf seinem Handy, die Punkte des Teams werden addiert. Gleiche Wörter im eigenen Team zählen auch als doppelt — sprecht euch leise ab.'
                      : 'Jeder spielt für sich.'}
                >
                  {canTeams && <Chips options={MODE_OPTIONS} value={setupMode} onChange={setMode} active={ACCENT} />}
                </Section>
                <Section
                  title="Wer entscheidet, was nicht zählt?"
                  hint={setupReferee === 'HOST'
                    ? 'Ein Tipp des Hosts reicht — auch bei der eigenen Antwort. Am besten mit einem Host, dem alle vertrauen.'
                    : 'Alle außer dem Verfasser stimmen ab, auch das eigene Team. Rausfliegen braucht mehr als die Hälfte aller Spieler — bei gleich großen Teams also mindestens einen aus dem eigenen Team.'}
                >
                  <Chips options={REFEREE_OPTIONS} value={setupReferee} onChange={(v) => updateSetup('referee', v)} active={ACCENT} />
                </Section>
                {setupMode === 'TEAMS' && (
                  <>
                    <TeamSection players={players} layout={layout} isHost={isHost} updateSetup={updateSetup} accent={ACCENT} />
                    <Section
                      title="Ausgleich bei ungleich großen Teams"
                      hint={setupBalance
                        ? 'Ein kleineres Team bekommt für jeden fehlenden Spieler seinen eigenen Durchschnitt dazu.'
                        : 'Aus: Es zählt nur die Summe — z. B. wenn bewusst 2 Starke gegen 3 spielen sollen.'}
                    >
                      <Chips options={BALANCE_OPTIONS} value={setupBalance} onChange={(v) => updateSetup('balance', v)} active={ACCENT} />
                    </Section>
                  </>
                )}
                {isHost && teamBlockReason && <p className="text-sm text-amber-400 mb-4">{teamBlockReason}</p>}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                  <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700">
                    <label className="block text-sm font-medium text-slate-400 mb-2">Anzahl der Runden</label>
                    <input type="text" inputMode="numeric" value={setupRounds} onChange={(e) => updateSetup('rounds', e.target.value.replace(/\D/g, ''))} className="w-full bg-slate-800 border border-slate-600 rounded-xl px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-purple-500" placeholder="3"/>
                  </div>

                  <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700">
                    <label className="block text-sm font-medium text-slate-400 mb-2">Timer (Sekunden)</label>
                    <input type="text" inputMode="numeric" value={setupTimer} onChange={(e) => updateSetup('timer', e.target.value.replace(/\D/g, ''))} className="w-full bg-slate-800 border border-slate-600 rounded-xl px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-purple-500" placeholder="90"/>
                    <p className="text-xs text-slate-500 mt-1">Zwischen 30s und 240s</p>
                  </div>

                  <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700">
                    <label className="block text-sm font-medium text-slate-400 mb-2">Ausgeschlossen ({excludedLetters.length})</label>
                    <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto">
                      {ALPHABET.map(l => (
                          <button key={l} onClick={() => toggleLetter(l)} className={`w-7 h-7 flex items-center justify-center rounded text-xs font-bold transition-colors ${excludedLetters.includes(l) ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>{l}</button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mb-6 bg-slate-900/50 p-4 rounded-xl border border-slate-700">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end mb-4 gap-2">
                    <label className="block text-sm font-medium text-slate-400">Kategorien ({setupCategories.length})</label>
                    <div className="flex flex-wrap gap-2">
                      <button onClick={addRandomCategory} className="text-xs flex items-center gap-1 bg-purple-600/20 text-purple-400 hover:bg-purple-600/40 px-3 py-1.5 rounded-lg transition-colors"><Dices size={14} /> Zufall</button>
                      <button onClick={() => setShowCatModal(true)} className="text-xs flex items-center gap-1 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/40 px-3 py-1.5 rounded-lg transition-colors"><List size={14} /> Aus Liste</button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 mb-4">
                    {setupCategories.map(cat => (
                        <div key={cat} className="flex items-center gap-2 bg-slate-800 border border-slate-600 px-3 py-1.5 rounded-lg text-sm">
                          <span>{cat}</span>
                          <button onClick={() => removeCategory(cat)} className="text-red-400 hover:text-red-300"><Trash2 size={14} /></button>
                        </div>
                    ))}
                  </div>

                  <form onSubmit={addCategory} className="flex gap-2">
                    <input type="text" value={newCatInput} onChange={(e) => setNewCatInput(e.target.value)} placeholder="Neue Kategorie..." className="flex-grow bg-slate-800 border border-slate-600 rounded-xl px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"/>
                    <button type="submit" className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-xl flex items-center gap-1 transition-colors"><Plus size={18} /> <span className="hidden sm:inline">Hinzufügen</span></button>
                  </form>
                </div>

                <div className="flex gap-4 w-full">
                  <button onClick={() => updateLobbyStatus('LOBBY_WAITING', null, { gameState: {} })} className="w-1/3 bg-slate-700 hover:bg-slate-600 text-white px-4 py-4 rounded-2xl font-bold transition-all active:scale-95">Zurück</button>
                  <button onClick={startGame} className="w-2/3 bg-purple-600 hover:bg-purple-500 text-white px-4 py-4 rounded-2xl font-bold text-xl shadow-lg transition-all active:scale-95">Spiel starten</button>
                </div>
              </div>
          </fieldset>
        </div>
    );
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
