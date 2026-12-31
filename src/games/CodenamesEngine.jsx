import React, { useState } from 'react';
import { doc, updateDoc } from '../lib/firestoreBridge';

import GameHeader from '../components/GameHeader';
import { CODENAMES_WORDS } from '../constants/gameData';
import { shuffleArray } from '../utils/helpers';
import CodenamesSetup from './CodenamesSetup';
import { currentTeams, joinPatch } from './codenamesLogic';

const randomStartingTeam = () => (Math.random() < 0.5 ? 'red' : 'blue');

export default function CodenamesEngine({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby }) {
  const { gameState, players, id: lobbyCode } = lobby;
  
  const [clueWord, setClueWord] = useState('');
  const [clueCount, setClueCount] = useState(1);
  const pinnedWords = gameState.pinnedWords || [];
  const customWords = gameState.customWords || [];

  const lineup = currentTeams(gameState, players);

  const joinTeam = (team, chief) => updateDoc(doc(db, 'lobbies', lobbyCode), joinPatch(user.uid, team, chief));

  const saveWords = async (words) => {
    if (!isHost) return;
    await updateDoc(doc(db, 'lobbies', lobbyCode), Object.fromEntries(
      Object.entries(words).map(([key, value]) => [`gameState.${key}`, value])
    ));
  };

  const generateBoard = async () => {
    if (!isHost) return;
    const startingTeam = randomStartingTeam();
    const otherTeam = startingTeam === 'red' ? 'blue' : 'red';
    
    const colors = [
      ...Array(9).fill(startingTeam),
      ...Array(8).fill(otherTeam),
      ...Array(7).fill('neutral'),
      'black'
    ];
    const shuffledColors = shuffleArray(colors);
    
    let allAvailable = [...CODENAMES_WORDS.map(w=>w.toUpperCase()), ...customWords].filter(w => !pinnedWords.includes(w));
    allAvailable = shuffleArray(allAvailable);
    
    let finalWords = [...pinnedWords];
    const needed = 25 - finalWords.length;
    finalWords = [...finalWords, ...allAvailable.slice(0, needed)];
    finalWords = shuffleArray(finalWords);
    
    const board = finalWords.map((word, i) => ({
      id: i,
      word: word,
      color: shuffledColors[i],
      isRevealed: false
    }));

    const lobbyRef = doc(db, 'lobbies', lobbyCode);
    await updateDoc(lobbyRef, {
      'gameState.phase': 'PLAYING',
      // Ab hier liest das Spiel nur noch teams und spymasters, nicht mehr die Einzeleinträge.
      'gameState.teams': lineup.teams,
      'gameState.spymasters': lineup.spymasters,
      'gameState.board': board,
      'gameState.turn': `${startingTeam.toUpperCase()}_SPYMASTER`,
      'gameState.currentClue': null,
      'gameState.winner': null,
      'gameState.startingTeam': startingTeam,
      'gameState.customWords': customWords
    });
  };

  const submitClue = async () => {
    if (!clueWord.trim()) return;
    
    let parsedCount = parseInt(clueCount, 10);
    if (isNaN(parsedCount) || parsedCount < 1) parsedCount = 1;
    if (parsedCount > 9) parsedCount = 9;

    const currentTeam = gameState.turn.split('_')[0].toLowerCase();
    const lobbyRef = doc(db, 'lobbies', lobbyCode);
    await updateDoc(lobbyRef, {
      'gameState.currentClue': { word: clueWord.trim(), count: parsedCount, guessesLeft: parsedCount + 1 },
      'gameState.turn': `${currentTeam.toUpperCase()}_OPERATIVE`
    });
    setClueWord('');
    setClueCount(1);
  };

  const endTurn = async () => {
    const currentTeam = gameState.turn.split('_')[0].toLowerCase();
    const nextTeam = currentTeam === 'red' ? 'blue' : 'red';
    const lobbyRef = doc(db, 'lobbies', lobbyCode);
    await updateDoc(lobbyRef, {
      'gameState.turn': `${nextTeam.toUpperCase()}_SPYMASTER`,
      'gameState.currentClue': null
    });
  };

  const guessWord = async (cardIndex) => {
    const card = gameState.board[cardIndex];
    if (card.isRevealed) return;

    const currentTeam = gameState.turn.split('_')[0].toLowerCase();
    const nextTeam = currentTeam === 'red' ? 'blue' : 'red';
    
    let newBoard = [...gameState.board];
    newBoard[cardIndex] = { ...card, isRevealed: true };

    let newTurn = gameState.turn;
    let newClue = gameState.currentClue ? { ...gameState.currentClue } : null;
    let winner = null;

    if (card.color === 'black') {
      winner = nextTeam;
    } else if (card.color === currentTeam) {
      if (newClue) {
        newClue.guessesLeft -= 1;
        if (newClue.guessesLeft <= 0) {
          newTurn = `${nextTeam.toUpperCase()}_SPYMASTER`;
          newClue = null;
        }
      }
    } else {
      newTurn = `${nextTeam.toUpperCase()}_SPYMASTER`;
      newClue = null;
    }

    if (!winner) {
      const redLeft = newBoard.filter(c => c.color === 'red' && !c.isRevealed).length;
      const blueLeft = newBoard.filter(c => c.color === 'blue' && !c.isRevealed).length;
      if (redLeft === 0) winner = 'red';
      if (blueLeft === 0) winner = 'blue';
    }

    const lobbyRef = doc(db, 'lobbies', lobbyCode);
    await updateDoc(lobbyRef, {
      'gameState.board': newBoard,
      'gameState.turn': newTurn,
      'gameState.currentClue': newClue,
      ...(winner && { 'gameState.phase': 'REVIEW', 'gameState.winner': winner })
    });
  };

  const myTeam = gameState.teams?.red.includes(user.uid) ? 'red' : (gameState.teams?.blue.includes(user.uid) ? 'blue' : null);
  const myRole = (gameState.spymasters?.red === user.uid || gameState.spymasters?.blue === user.uid) ? 'SPYMASTER' : 'OPERATIVE';
  const turnTeam = gameState.turn?.split('_')[0]?.toLowerCase();
  const turnRole = gameState.turn?.split('_')[1];
  const activeIds = new Set(players.map((player) => player.id));
  const activeTurnTeam = (gameState.teams?.[turnTeam] || []).filter((id) => activeIds.has(id));
  const activeTurnSpymaster = activeIds.has(gameState.spymasters?.[turnTeam])
    ? gameState.spymasters?.[turnTeam]
    : null;
  const activeTurnActors = turnRole === 'SPYMASTER'
    ? (activeTurnSpymaster ? [activeTurnSpymaster] : [])
    : activeTurnTeam.filter((id) => id !== activeTurnSpymaster);
  // Verlaesst der einzige zustaendige Spieler die Partie, darf der neue bzw.
  // verbleibende Host den Zug retten. Ohne diesen Notweg waere Codenames bis
  // zu einem kompletten Abbruch blockiert.
  const isRecoveryController = isHost && !!gameState.turn && activeTurnActors.length === 0;
  const isMyTurn = (
    gameState.turn?.startsWith(myTeam?.toUpperCase()) && gameState.turn?.endsWith(myRole)
  ) || isRecoveryController;
  const canActAsSpymaster = myRole === 'SPYMASTER' || (isRecoveryController && turnRole === 'SPYMASTER');
  const canActAsOperative = myRole === 'OPERATIVE' || (isRecoveryController && turnRole === 'OPERATIVE');

  // BOARD_SETUP schreibt nur noch eine ältere App-Version, der zweite Schritt ist entfallen.
  if (gameState.phase === 'TEAM_SETUP' || gameState.phase === 'BOARD_SETUP') {
    return (
      <CodenamesSetup
        players={players}
        me={user.uid}
        isHost={isHost}
        lineup={lineup}
        pinnedWords={pinnedWords}
        customWords={customWords}
        onJoin={joinTeam}
        onWords={saveWords}
        onStart={generateBoard}
      />
    );
  }

  if (gameState.phase === 'PLAYING') {
    const currentTeam = gameState.turn.split('_')[0].toLowerCase();
    const currentRole = gameState.turn.split('_')[1];
    const redLeft = gameState.board?.filter(c => c.color === 'red' && !c.isRevealed).length || 0;
    const blueLeft = gameState.board?.filter(c => c.color === 'blue' && !c.isRevealed).length || 0;

    return (
      <div className="min-h-screen bg-slate-900 text-white p-2 sm:p-8 flex flex-col items-center relative">
        <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} absolute={false} maxWidthClass="max-w-5xl" />
        
        <div className="w-full max-w-5xl flex flex-col sm:flex-row justify-between items-center gap-4 mb-6 bg-slate-800 p-4 rounded-2xl border border-slate-700 shadow-lg">
          <div className="w-full sm:w-auto flex items-center justify-center">
            <div className={`w-full sm:w-auto text-center px-4 py-2.5 rounded-xl font-bold text-sm sm:text-base shadow-inner ${currentTeam === 'red' ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'}`}>
              ZUG: TEAM {currentTeam === 'red' ? 'ROT' : 'BLAU'} ({currentRole === 'SPYMASTER' ? 'GEHEIMDIENSTCHEF' : 'ERMITTLER'})
            </div>
          </div>
          <div className="w-full sm:w-auto flex justify-center gap-6 font-mono text-lg sm:text-xl font-bold bg-slate-900/60 px-6 py-2.5 rounded-xl border border-slate-700/50">
            <span className="text-red-500 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]"></span> ROT: {redLeft}
            </span>
            <span className="text-blue-500 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]"></span> BLAU: {blueLeft}
            </span>
          </div>
        </div>

        {isRecoveryController && (
          <p className="w-full max-w-5xl mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm font-bold text-amber-300">
            Der zuständige Spieler ist nicht mehr im Spiel. Du übernimmst diesen Zug als Partyleiter.
          </p>
        )}

        <div className="w-full max-w-5xl mb-6 bg-slate-800 p-6 rounded-2xl border border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
          {gameState.currentClue ? (
            <div className="flex flex-wrap items-center gap-4 w-full">
              <span className="text-slate-400 font-medium">Hinweis:</span>
              <span className="text-xl sm:text-2xl font-black tracking-widest uppercase bg-slate-900 px-4 py-2 rounded-lg border border-slate-700">{gameState.currentClue.word}</span>
              <span className="text-xl sm:text-2xl font-black bg-slate-900 px-4 py-2 rounded-lg border border-slate-700">{gameState.currentClue.count}</span>
              <span className="ml-auto text-sm text-slate-400">Verbleibende Tipps: <b className="text-white">{gameState.currentClue.guessesLeft}</b></span>
              {isMyTurn && canActAsOperative && (
                <button onClick={endTurn} className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2 rounded-lg sm:ml-4 transition-colors font-medium">Zug beenden</button>
              )}
            </div>
          ) : (
            <div className="w-full flex items-center justify-center text-slate-400">
              {currentRole === 'SPYMASTER' ? 'Der Geheimdienstchef überlegt...' : 'Warte auf Hinweis...'}
            </div>
          )}

          {isMyTurn && canActAsSpymaster && !gameState.currentClue && (
             <div className="flex flex-col gap-3 w-full sm:w-80 mt-4 sm:mt-0">
               <input type="text" value={clueWord} onChange={(e) => setClueWord(e.target.value)} placeholder="Dein Hinweiswort" className="bg-slate-900 border border-slate-700 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-slate-500 w-full"/>
               <div className="flex items-center gap-3">
                 <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg overflow-hidden shrink-0 h-12">
                   <button onClick={() => setClueCount(Math.max(1, clueCount - 1))} className="w-12 h-full flex items-center justify-center bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors font-bold text-2xl">-</button>
                   <div className="w-10 font-bold text-white text-center text-lg">{clueCount}</div>
                   <button onClick={() => setClueCount(Math.min(9, clueCount + 1))} className="w-12 h-full flex items-center justify-center bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors font-bold text-2xl">+</button>
                 </div>
                 <button onClick={submitClue} className="bg-green-600 hover:bg-green-500 text-white px-4 rounded-lg font-bold transition-colors flex-grow h-12">Senden</button>
               </div>
             </div>
          )}
        </div>

        <div className="w-full max-w-5xl grid grid-cols-5 gap-2 sm:gap-4 flex-grow">
          {(gameState.board || []).map((card, idx) => {
            const isSpymaster = canActAsSpymaster;
            const isInteractive = isMyTurn && canActAsOperative && !card.isRevealed && gameState.currentClue;
            let cardBg = 'bg-slate-700 hover:bg-slate-600 border-slate-600';
            let textColor = 'text-white';
            
            if (card.isRevealed) {
              if (card.color === 'red') { cardBg = 'bg-red-500 border-red-600 shadow-inner'; }
              if (card.color === 'blue') { cardBg = 'bg-blue-500 border-blue-600 shadow-inner'; }
              if (card.color === 'neutral') { cardBg = 'bg-amber-100 border-amber-200'; textColor = 'text-slate-800'; }
              if (card.color === 'black') { cardBg = 'bg-slate-950 border-black shadow-inner'; }
            } else if (isSpymaster) {
              if (card.color === 'red') { cardBg = 'bg-red-950/80 border-red-900/50'; textColor = 'text-red-200'; }
              if (card.color === 'blue') { cardBg = 'bg-blue-950/80 border-blue-900/50'; textColor = 'text-blue-200'; }
              if (card.color === 'neutral') { cardBg = 'bg-amber-900/30 border-amber-900/50'; textColor = 'text-amber-100/70'; }
              if (card.color === 'black') { cardBg = 'bg-slate-900 border-slate-700'; textColor = 'text-slate-400'; }
            }

            return (
              <button key={idx} onClick={() => isInteractive && guessWord(idx)} disabled={!isInteractive}
                className={`relative flex items-center justify-center p-2 sm:p-4 rounded-xl border-2 font-bold text-[10px] sm:text-lg uppercase tracking-wider transition-all break-words ${cardBg} ${textColor} ${isInteractive ? 'cursor-pointer hover:scale-[1.02] active:scale-95 shadow-lg shadow-white/5 border-white/30' : 'cursor-default'} ${card.isRevealed ? 'opacity-90' : ''}`}
              >
                {card.isRevealed && card.color === 'black' && <span className="absolute text-3xl sm:text-4xl opacity-50">☠️</span>}
                <span className="z-10 text-center break-words w-full overflow-hidden">{card.word}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (gameState.phase === 'REVIEW') {
    const winnerColor = gameState.winner;
    const isWin = winnerColor === myTeam;

    const returnToLobby = async () => {
      if (lobby.settings.globalLeaderboard && winnerColor) {
        const winningTeamIds = gameState.teams[winnerColor] || [];
        let newPlayers = [...players].map(p => {
          if (winningTeamIds.includes(p.id)) {
            return { ...p, globalScore: p.globalScore + 5 }; // +5 Punkte für Sieg
          }
          return p;
        });
        await updateLobbyStatus('LOBBY_WAITING', null, { players: newPlayers, gameState: {} });
      } else {
        await updateLobbyStatus('LOBBY_WAITING', null, { gameState: {} });
      }
    };

    return (
      <div className="min-h-screen bg-slate-900 text-white p-8 flex flex-col items-center justify-center relative">
        <GameHeader isHost={isHost} leaveLobby={leaveLobby} updateLobbyStatus={updateLobbyStatus} absolute={true} hideHostButton={true} />
        <h2 className="text-4xl sm:text-5xl font-black mb-4 uppercase tracking-widest text-center">
          {winnerColor === 'red' ? <span className="text-red-500">Team Rot</span> : <span className="text-blue-500">Team Blau</span>} gewinnt!
        </h2>
        {myTeam && (
          <p className={`text-2xl mb-8 text-center ${isWin ? 'text-green-400' : 'text-slate-500'}`}>
            {isWin ? 'Glückwunsch, Agent!' : 'Mission gescheitert.'}
          </p>
        )}
        <div className="w-full max-w-3xl grid grid-cols-5 gap-2 mb-10 opacity-70">
          {(gameState.board || []).map((card, idx) => {
            let cardBg = 'bg-slate-700';
            if (card.color === 'red') cardBg = 'bg-red-500 text-white';
            if (card.color === 'blue') cardBg = 'bg-blue-500 text-white';
            if (card.color === 'neutral') cardBg = 'bg-amber-100 text-slate-800';
            if (card.color === 'black') cardBg = 'bg-slate-950 text-white';

            return <div key={idx} className={`flex items-center justify-center p-2 rounded-lg text-[10px] sm:text-xs font-bold uppercase text-center break-words ${cardBg}`}>{card.word}</div>;
          })}
        </div>
        {isHost && (
          <button onClick={returnToLobby} className="bg-slate-700 hover:bg-slate-600 text-white px-8 py-4 rounded-xl font-bold shadow-lg transition-all active:scale-95 text-lg">
            Zurück zur Lobby
          </button>
        )}
      </div>
    );
  }

  return null;
}
