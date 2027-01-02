# Codemap: Spiele

Stand: 19.12.2026. Regeln je Spiel stehen in `.claude/rules/` und laden beim Arbeiten an den Dateien automatisch.

## Gemeinsamer Rahmen

- **Signatur:** `({ lobby, user, isHost, db, updateLobbyStatus, leaveLobby })`, Activity, Tabu und Stadt Land Fluss zusätzlich `onlineIds`.
- **Auswahl:** `GameRouter.jsx` schaltet per `switch (lobby.currentGame)`; Start und Neustart über
  `createInitialGameState` / `createRestartGameState` in `constants/gameSetup.js`.
- **Schreiben:** über die Bridge (`updateDoc` mit Punkt-Pfaden, `arrayUnion`), Host-Autorität nur clientseitig.
  Phasenwechsel immer über `gameState.phase` oder ein komplettes `gameState` (gemeinsamer Moment, s. CLAUDE.md).
- **Rendern:** `if (gameState.phase === 'X') return (...)`, am Ende `return null`; alle Hooks ganz oben.
- **Reine Logik** gehört in `*Logic.js` mit Test daneben (Vorbild: `tabuLogic.js`, `activityLogic.js`).
- **Anzeige-Konstanten** in `*Ui.js`, weil `.jsx`-Dateien für react-refresh nur Komponenten exportieren dürfen.

## Die neun Spiele

| `currentGame` | Dateien | Min.* | Besonderheit | Regel-Datei |
|---|---|---|---|---|
| `STADT_LAND_FLUSS` | `StadtLandFlussEngine.jsx`, `SlfSetup.tsx`, `slfLogic.ts` | – (Teams ab 4) | synchroner Timer, Abstimmung Kategorie für Kategorie, Teams mit Hochrechnung | [slf](../../.claude/rules/slf.md) |
| `CODENAMES` | `CodenamesEngine.tsx` (schreibt), `CodenamesSetup.tsx`, `CodenamesPlay.tsx` (Spielbildschirm), `CodenamesBoard.tsx` (Karten), `CodenamesResult.tsx`, `codenamesLogic.ts` (Einteilung, Spielfeld, `replay`), Wortpakete in `constants/codenamesWords.ts` | 4 | Teams + Chef, Wortpakete, Vormerken, Zeit auf Wunsch | – |
| `WERWOLF` | `WerwolfEngine.jsx` (Weiche), `WerwolfSingleDevice.jsx`, `WerwolfSetup.tsx` (Einstellungen, beide Modi), `WerwolfNarrator.tsx` (Erzähler, beide Modi), `WerwolfTimer.tsx`, `WerwolfPlayer.tsx` (Handy der Mitspieler), `WerwolfRoleCard.tsx` (Karte zum Gedrückthalten), `WerwolfBallot.tsx` (Ergebnis der Abstimmung am Handy) | `werwolfLogic.ts`, `werwolfRoles.ts` (Rollentexte passend zu den Sonderregeln) | Mehrgeräte oder ein Handy | [single-device](../../.claude/rules/single-device.md) |
| `WER_BIN_ICH` | `WerBinIchEngine.jsx`, `WerBinIchSetup.tsx`, `werBinIchLogic.ts` (Ziel tauschen, Pool verteilen) | 2 | Wörter schreiben, Rangfolge beim Erraten | – |
| `IMPOSTER` | `ImposterEngine.jsx` (Weiche), `ImposterSingleDevice.jsx`, `ImposterSetup.tsx` (Einstellungen) und `ImposterScreens.tsx` (Karte, Raten, Ergebnis) für beide Modi, `imposterWords.ts` | 3 / 2 mit einem Handy | 6 Kategorien mit Hilfswörtern in `constants/imposterCategories.ts` | [single-device](../../.claude/rules/single-device.md) |
| `FINTO` | `FintoEngine.tsx`, `fintoLogic.ts`, `constants/fintoQuestions.json` | 3 | Bluff-Quiz: Lügen erfinden, Wahrheit finden, Timer | [finto](../../.claude/rules/finto.md) |
| `ACTIVITY` | `ActivityEngine.jsx`, `ActivityBoard/Canvas/Panels/Setup.jsx`, `ActivityStatus.tsx` (Kopfband, Teamstand, Zeitbalken), `activityGuide.ts` (Texte je Rolle und Schritt), `activityLogic.js`, `activityUi.js`, `constants/activity*.json` | 3 | Zeichnung über Broadcast-Kanal, nicht im gameState | [activity](../../.claude/rules/activity.md) |
| `TABU` | `TabuEngine.jsx`, `TabuSetup.jsx`, `tabuLogic.js`, `tabuUi.js`, `constants/tabuCards.json` + Activity-Tabu-Karten | 3 | Buzzern der Aufpasser | [tabu](../../.claude/rules/tabu.md) |
| `JEOPARDY` | `JeopardyEngine.tsx`, `JeopardySetup.tsx`, `JeopardyModerator.tsx`, `JeopardyTv.tsx` (Fernsehansicht), `JeopardyDevices.tsx` (Geräteauswahl), `jeopardyLogic.ts`, `jeopardyCatalog.ts`, `constants/jeopardy/*.json` (eine Datei je Kategorie) | 2 (+ Moderator) | zwei Modi (Der Reihe nach / Buzzer), optionaler Moderator mit eigener Ansicht, „Auf Fernseher spielen“ ab 2 Handys mit Gästen | [jeopardy](../../.claude/rules/jeopardy.md) |

\* „–“: keine Mindestzahl im Code erzwungen.

Die Regeln der Einstellungen (Sperren, Grenzen, was beim Start geschrieben wird) halten `*Setup.test.tsx` und `*Engine.setup.test.tsx` fest;
Hilfen dafür: `test/renderSetup.tsx`, `test/engineHarness.tsx`.

Kartendecks und den Jeopardy-Katalog (`scripts/validate-jeopardy.mjs`) prüft `pnpm check:cards` (in `pnpm verify` enthalten).

## gameState je Spiel


Alle Felder werden über Punktpfade geschrieben (`'gameState.phase'`), das Objekt selbst
wird beim Spielstart aus `createInitialGameState()` in `constants/gameSetup.js` initialisiert.

**Stadt Land Fluss** (`StadtLandFlussEngine.jsx`)
Phasen: `SETUP → STARTING → PLAYING → SUBMITTING → REVIEW → (nextRound|FINAL_RESULTS)`
```
setup: { rounds, timer, categories, excludedLetters, mode: 'SOLO'|'TEAMS', referee, balance, teamCount, teams }  (vor dem Start)
categories: string[]         maxRounds: number       timerLimit: number (30–240)
currentRound: number         excludedLetters: string[]  letter: string
usedLetters: string[]        (schon gespielte Buchstaben, keiner doppelt bis alle durch sind)
startTimestamp: number       playingStartTime: number
mode: 'SOLO'|'TEAMS'         teams: { red|blue|green|yellow: uid[] } | null
referee: 'VOTE'|'HOST'       (wer über Ungültig/Doppelt entscheidet)
balance: boolean             (Ausgleich bei ungleichen Teams, Standard true)
answers: { [uid]: { [kategorie]: string } }
votes:   { [autor]: { [kategorieIndex]: { [wähler]: 'reject'|'dup'|'accept'|null } } }
reviewIndex: number          (0…Kategorien-1 = Abstimmung, = Anzahl = Rundenwertung)
gameScores: { [uid]: number }   teamScores: { [team]: number }  (hochgerechnet, pro Runde eingefroren)
```
Wertung in `slfLogic.ts` (`scoreRound`, `teamRound`), Regeln in [slf](../../.claude/rules/slf.md).

**Codenames** (`CodenamesEngine.tsx`)
Phasen: `TEAM_SETUP → PLAYING` (`BOARD_SETUP` und `REVIEW` schreibt nur noch eine ältere App-Version). Das Ende ist keine Phase, sondern folgt aus `moves`.
```
picks: { [uid]: { team, chief } }       (nur Einstellungen: jeder schreibt nur seinen Eintrag, geht `teams` vor)
teams: { red: uid[], blue: uid[] }      spymasters: { red: uid|null, blue: uid|null }
setup: { packs: string[], chiefSeconds, agentSeconds, expertClues }   (Sekunden 0 oder fehlend = ohne Zeit; expertClues = Hinweise mit 0 und ∞)
customWords, pinnedWords, usedWords     (usedWords: in dieser Lobby-Runde schon gespielt, überlebt „Nochmal“)
board: [{ word, color: 'red'|'blue'|'neutral'|'black' }] (25 Karten, ändert sich nach dem Start nicht mehr)
lineup: { teams, spymasters }           (Einteilung ab dem Start; `teams`/`spymasters` liest nur noch der nächste Einstellungsbildschirm)
startingTeam, startedAt
moves: [{ type: 'clue'|'reveal'|'end'|'timeout', turn, … }]
marks: { [uid]: { turn, cards: number[] } }   (vorgemerkt, gilt nur für diesen Zug)
```
**Jede Aktion wird nur per `arrayUnion` an `moves` angehängt**, nie das Spielfeld überschrieben. Der Server reiht gleichzeitige
Aktionen ein, jedes Handy berechnet mit `replay` denselben Stand. `turn` zählt ab 1 bei jedem Teamwechsel: Was zu einem schon
beendeten Zug gehört oder doppelt ankommt, fällt dort heraus. `gameState.moves` gilt als gemeinsamer Moment (`isSyncedMoment`): sonst sähe,
wer zu spät den Attentäter antippt, kurz die Auflösung. `count` null = ∞, bei 0 und ∞ gibt es keine Grenze beim Raten,
sonst Zahl + 1. „Zug beenden“ geht erst nach einer aufgedeckten Karte (Pflicht laut Anleitung; nur der einspringende Host darf sofort).
Läuft die Zeit der Ermittler ab, melden ihre Handys und der Host `timeout`; beim Chef piept es nur.
In den Einstellungen leitet `currentTeams` die Einteilung aus `picks` ab, der Start schreibt sie als `teams`/`spymasters`.
Chef ist, wer in `spymasters.<team>` steht und selbst `chief` gewählt hat: ein Platz je Team, der letzte Schreiber gewinnt.

**Werwolf** (`WerwolfEngine.jsx`)
Zwei Modi über `settings.mode`, `WerwolfEngine.jsx` ist die Weiche.

*Mehrgeräte (`'MULTI'`)* — Phasen `SETUP → PLAYING → FINAL_RESULTS`
```
narrator: uid   game: Game (derselbe Typ wie `sd.game` unten, Schlüssel = uid)
setupNarratorId: uid   setupRoleCounts: { [Rolle]: Anzahl } | null (null = folgt der Spielerzahl)   setupRules: Rules
  (Einstellungen, überleben „Spiel neu starten“)
votes: { [uid]: { ballot, key } }   Stimmen der Handys, außerhalb von game, damit sie sich nicht mit dem Erzähler überschreiben
```
`WerwolfNarrator.tsx` zeigt in beiden Modi dem Erzähler einen Schritt pro Bildschirm, die Regeln dazu
stehen in `werwolfLogic.ts`. Der Jäger (`game.pendingHunter`) kann auch auf seinem eigenen Handy schießen.

*Ein Handy (`'SINGLE'`, `WerwolfSingleDevice.jsx`)* — Phasen `SETUP → SINGLE_RUNNING`,
Fortschritt daneben in `sd`:
```
sd: { step: 'SETUP'|'REVEAL'|'NARRATOR_HANDOFF'|'PLAY'|'RESULT',
      roster: [{ key, name, userId }],  narratorKey,  roleCounts, rules,
      revealIndex, revealStage,
      game: { playerState: { [key]: { role, alive, inLove, deathReason } },
              dayNumber, isDay, stepIndex, witchState, wolfVictim, poisonVictim,
              healed, seerTarget, guarded, lastGuarded, raven, elderHit, saved, spared, ballot,
              recentDeaths, news, lastStep, pendingHunter, firstVictimKey, winner, over } }
```
Der Erzähler steht im `roster`, bekommt aber keinen `playerState`-Eintrag. Nach der
letzten Rollenkarte verdeckt `NARRATOR_HANDOFF` das Dashboard, bis das Handy wieder beim
Erzähler ist. Nachtschritte
werden aus den lebenden Rollen berechnet (`buildNightSteps`), Liebespaar- und Jäger-Ketten
löst `kill` auf (beides in `werwolfLogic.ts`). Sonderrollen gibt es höchstens einmal (`roleMax`), alte höhere Werte macht
`capRoles` zu Dorfbewohnern.

Tag in `stepIndex`: 0 Morgen, 1 Abstimmung, 2 danach. `news` heißt „passiert, aber noch nicht angesagt“: `announced` löscht es,
geht weiter, und erst dann zeigen die Handys die Toten (`visibleDead`). `winner` steht sofort fest, das Ergebnis kommt mit `over`.

**Wer bin ich?** (`WerBinIchEngine.jsx`)
Phasen: `SETUP → INPUT → PLAYING → FINAL_RESULTS`
```
setupMode, setupAssignments  (vor dem Start, bleiben beim Neustart)
mode: 'POOL' | 'TARGETED'    assignments: { [schreiberUid]: zielUid } | null
inputArray: [{ userId, words: string[] }]     (per arrayUnion befüllt)
playerState: { [uid]: { word, guessed, rank } }
nextRank: number             activeTurnId: uid
guessHistory: [{ playerId, rank, previousActiveTurnId }]  (Host-Rückgängig-Stapel)
```

**Imposter** (`ImposterEngine.jsx`)
Zwei Modi, umgeschaltet über `settings.mode`. `ImposterEngine.jsx` ist nur noch die
Weiche; `'SINGLE'` rendert `ImposterSingleDevice.jsx`.

*Mehrgeräte (`mode: 'MULTI'`, Voreinstellung)* — Phasen
`SETUP → ROLE_REVEAL → DISCUSSION → VOTING → GUESS? → RESULT`
```
settings: { imposterCount: 1–Spielerzahl minus 1, allImposterChance?: 0–95 (Prozent), selectedCategories: string[],
            mode: 'MULTI' | 'SINGLE', imposterHint: 'word' | 'category' | 'none' }
word: string | null          imposters: uid[]        votes: { [uid]: uid }
hint, categoryName: string   seen: { [uid]: true }   wordShown: bool (beim Raten aufgedeckt)
participants: [{ id, name, globalScore }]   (wer eine Rolle hat; nur sie stimmen ab)
starterId: uid               votedOutId: uid         summary: object
```

*Ein Handy (`mode: 'SINGLE'`)* — Phasen `SETUP → SINGLE_RUNNING`, der Rundenfortschritt
liegt daneben in `sd`:
```
sd: { step: 'SETUP' | 'REVEAL' | 'ORDER' | 'VOTE' | 'GUESS' | 'RESULT',
      roster: [{ key, name, userId }],   round: { word, hint, categoryName, imposterKeys, startIndex },
      revealIndex, revealStage, votedOutKey,
      sessionUsed: string[], summary }
```
Der Host führt lokal (kein Roundtrip pro Kartendreher) und spiegelt jeden Schritt nach
`sd`; beim Mounten wird der lokale State daraus vorbelegt, ein Reload setzt die Runde also
fort. Nicht-Hosts rendern anhand von `phase === 'SINGLE_RUNNING'` einen "Spiel läuft…"-Schirm
mit Statuszeile aus `sd.step`. Details im Kopfkommentar von `ImposterSingleDevice.jsx`.

`drawRound` (`imposterWords.ts`) lost Wort und Imposter beider Modi aus. Mit `allImposterChance` Prozent sind alle Imposter:
`word` ist `null`, `hint` und `categoryName` trotzdem gesetzt, damit die Karte nichts verrät. Aufgelöst wird das erst im Ergebnis.

**Activity** (`ActivityEngine.jsx`, nachgetragen 17.11.2026)
Phasen: `SETUP → PLAYING → RESULTS`; ein Versuch liegt in `turn` mit eigenen Stufen
`CHOOSE → READY → RUNNING (⇄ PAUSED) → REVEAL`.
```
setup: Rohwerte des Setups (überleben "Spiel neu starten")   cfg: effektive Werte der Partie
three: bool (Drei-Spieler-Modus)   teams: { red|blue|green|yellow: uid[] }   order: teamKey[]
goal: number (Felder + 1)   startType: DRAW|MIME|EXPLAIN (Art auf Feld 0, für alle Teams)
positions: { [team]: number }   skipsLeft: { [team]: number, -1 = ∞ } (nur cfg.skipScope 'GAME')
decks: { [TYPE+Stufe]: { order: index[], ptr } }   actorCount / watchCount / teamWatchCount
falseReports: { [uid]: number }   history: [≤20 Einträge]   appliedN: number   proposal: object|null
turn: { n, team, actor, type, open, difficulty, card (Index), watchers, guesser, stage,
        startAt, endsAt, remainingMs, hold, report: { by, reason, status, votes: { [team]: VIOLATION|OK|REPEAT } },
        reporters, reportLog, result: { n, kind, winner },
        skipsUsed (nur cfg.skipScope 'TURN': Budget cfg.skips pro Zug),
        repeat: true (vom Schiedsrichter wiederholt) }
Der Begriff ist erst nach "Los" + Countdown sichtbar, Tauschen auch erst dann.
```
Die Zeichnung steht NICHT im gameState (Broadcast-Kanal `activity:{code}`).

**Tabu** (`TabuEngine.jsx`, nachgetragen 18.11.2026)
Phasen: `SETUP → PLAYING → RESULTS`; ein Zug liegt in `turn` mit den Stufen
`READY → RUNNING (⇄ PAUSED) → REVIEW` (in REVIEW ggf. erst Klauen, dann Auswertungsliste).
```
setup / cfg wie Activity   solo: bool (Jeder gegen jeden)   members: { [Seite]: uid[] }   order: Seite[]
  (Seite = Team-Schlüssel, bei solo die Spieler-ID — Wertung/Reihenfolge laufen für beide gleich)
deck: index[] (Pool aus poolFor(cfg), einmal beim Start gemischt)   ptr: erst bei der Verbuchung weitergerückt
scores: { [Seite]: number }   stats: { [uid]: erratene Karten als Erklärer }   cycle / cycles: Umlauf
explainCount: { [Seite]: n }   watchCount: { [uid]: n }   appliedN: zuletzt verbuchter Zug
turn: { n, side, explainer, watchers (sehen die Karte), stage, startAt, endsAt, remainingMs, hold,
        results: { [nr]: { r: 'OK'|'SKIP'|'TABU'|null, g? (Ratender), by? (Buzzer), n } }  ← nur der Erklärer
        buzz: { [nr]: { by, n } }   ← Aufpasser; der Erklärer übernimmt nur die aktuelle nr
        shown (Erklärer) / hostShown (Host): Kartenzahl bei Zeitablauf, es zählt das Maximum
        steal: { v: 'OK'|'MISS', n } | null, aborted }
Jeder Wert im Zug trägt die Zugnummer n — verspätete Patches aus dem Vorzug werden ignoriert.
```

**Jeopardy** (`JeopardyEngine.tsx`, 19.12.2026, Fernseher 25.12.2026)
Phasen: `SETUP → PLAYING → END`; in PLAYING ist `clue` null (Brett) oder eine offene Frage mit den Stufen
`WAGER (nur Daily Double) → ANSWER → OPEN → REVEAL`.
```
setup: Rohwerte (Setup-Typ in jeopardyLogic.ts)   cfg: { mode 'TURNS'|'BUZZER', seconds, dailyDouble, negative, moderatorId, solo, tv? }
cfg.tv: { deviceId (Fernseher-Handy), steal 'SHOUT'|'BUZZ'|'NONE', handOver, names: { [id]: Name } }   (nur „Auf Fernseher spielen“; setup.roster hält Gäste)
members: { [Seite]: uid[] }   order: Seite[]   scores: { [Seite]: number }   (Seite wie bei Tabu; der Moderator gehört zu keiner)
board: { cats: Kategorie-id[5], ids: Fragen-id[5][5] (aus dem Pool gezogen), dd: 'ci-pi' | null }   used: { ['ci-pi']: { team | null } }   picker: Seite   n: Fragenzähler
clue: { n, cell 'ci-pi', stage, team (am Zug), openAt, endsAt, tried: Seite[], peek: Seite[], wager, winner, log: [{ team, delta }] }
buzz: { [n]: (uid | Seite)[] }   ← arrayUnion, Reihenfolge = Ankunft beim Server; Seite beim Reinrufen
answerBy: { key 'n:Seite', endsAt } | null   ← 8 s Antwortzeit beim Abstauben, schreibt nur der Wertende
```
Gezeigte Fragen merkt sich jedes Gerät in localStorage `jeopardy-seen-v1`; `buildBoard(…, seen)` zieht daraus Ungesehenes zuerst.


**Finto** (`FintoEngine.tsx`, 19.12.2026, ersetzt Sprücheklopfer)
Phasen: `SETUP → WRITING → VOTING → REVEAL → (WRITING …) → RESULTS`.
```
setup: { rounds 5|8|10, seconds (Knopf oder eigene Eingabe, beim Start auf 5–300 begrenzt) }
round, questionIds: Fragen-id[] (beim Start gezogen), seconds, endsAt (serverNowMs)
answers: { [uid]: Lüge | '' (gepasst) }   votes: { [uid]: Index in options }
options: [{ text, authors: uid[], truth? }]  ← Host mischt einmal beim Wechsel zu VOTING
scores: { [uid]: number }   lastPoints: { [uid]: Punkte der letzten Runde }
```
