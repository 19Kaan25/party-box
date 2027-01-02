---
paths:
  - "src/games/Imposter*"
  - "src/games/Werwolf*"
  - "src/games/imposterWords.ts"
  - "src/games/ImposterScreens.tsx"
  - "src/constants/imposterCategories.ts"
  - "src/components/RosterPanel.jsx"
  - "src/utils/roster.ts"
---

## Einzelgerät-Modi: Imposter und Werwolf

`ImposterEngine.jsx` und `WerwolfEngine.jsx` sind Weichen auf `gameState.settings.mode`:

- **`'MULTI'` (Voreinstellung)** — der bisherige Ablauf, jeder spielt auf seinem Gerät.
- **`'SINGLE'`** — ein Handy wandert reihum
  ([ImposterSingleDevice.jsx](../../src/games/ImposterSingleDevice.jsx),
  [WerwolfSingleDevice.jsx](../../src/games/WerwolfSingleDevice.jsx)).
  Alle anderen Lobby-Mitglieder sehen nur "Spiel läuft…".

Die Einstellungen beider Modi stehen je Spiel in einer Datei: [ImposterSetup.tsx](../../src/games/ImposterSetup.tsx),
[WerwolfSetup.tsx](../../src/games/WerwolfSetup.tsx).

Beide teilen sich [RosterPanel](../../src/components/RosterPanel.jsx): Lobby-Mitglieder sind
vorbelegt, Gäste ohne Account ergänzbar, Reihenfolge per Pointer-Drag (kein HTML5-DnD —
mobile Browser feuern kein `dragstart`). Gäste haben `userId === null` und bekommen
deshalb nie globale Punkte.

Zustandshaltung im Einzelgerät-Modus: **lokaler State zuerst, Server hinterher.** Jeder
Schritt setzt sofort den React-State — ein weitergereichtes Handy darf nicht auf einen
Roundtrip warten — und spiegelt ihn danach nach `gameState.sd`. Beim Mounten wird der
lokale State aus `gameState.sd` vorbelegt: lädt der Host mitten in der Runde neu, geht es
genau dort weiter. `gameState.phase` (`'SETUP'` / `'SINGLE_RUNNING'`) trägt den
Nicht-Host-Schirm und die jeweilige Modus-Weiche. Die `sd`-Form ist pro Spiel eigen —
Imposter: `step, roster, round, revealIndex, revealStage, votedOutKey, guessed,
sessionUsed, summary`; Werwolf: `step, roster, narratorKey, roleCounts, rules,
revealIndex, revealStage, game` (Details: [docs/CODEMAPS/games.md](../../docs/CODEMAPS/games.md) „gameState je Spiel“).

Dass damit auch das Geheimwort bei allen Clients liegt, ist bewusst in Kauf genommen —
genau wie im Mehrgeräte-Modus (siehe CLAUDE.md, „Stand der Supabase-Migration“: Klartext-Geheimnisse sind im
Freundeskreis akzeptiert).

**Falle:** Ein Patch mit `status: 'LOBBY_WAITING'` beendet die `games`-Zeile und verwirft
alle `gameState`-Keys desselben Patches. "Nächste Runde" und "Einstellungen ändern" dürfen
die Lobby deshalb nie anfassen, sonst ist die Mitspielerliste weg.

**Imposter-spezifisch:**

- **Nichts verraten:** Jede Karte ist gleich aufgebaut und gefärbt (`CardFace` in [ImposterScreens.tsx](../../src/games/ImposterScreens.tsx)) und nur offen,
  solange der Finger draufliegt ([HoldCard](../../src/components/HoldCard.tsx), auch von Werwolf genutzt). Kein Text außerhalb der Karte hängt von der Rolle ab.
  Groß steht das Geheimwort oder „Imposter“, das Hilfswort nur klein darunter, sonst hält man es für das Geheimwort.
- **Jedes Wort hat ein Hilfswort** ([imposterCategories.ts](../../src/constants/imposterCategories.ts)): genau ein Wort, das auch zu anderen Begriffen passt
  und nicht im Geheimwort steckt. Eigene Wörter sind `{ word, hint }`, alte ohne Hilfswort nur ein Text (`ownWords`).
- Beim Raten kommt das Wort erst auf Knopfdruck: Ist der Host selbst Imposter, kennt er es nicht.

**Werwolf-spezifisch:** Der Erzähler wird im Setup bestimmt und bekommt keine Rolle; die
Rollenanzahl muss exakt der Mitspielerzahl entsprechen. Ohne Änderung des Hosts (`roleCounts` null) passt sie sich an.

- **Eine Erzähler-Ansicht für beide Modi:** [WerwolfNarrator.tsx](../../src/games/WerwolfNarrator.tsx), die Regeln in
  [werwolfLogic.ts](../../src/games/werwolfLogic.ts) (Zustand rein, neuer Zustand raus, geprüft von `werwolfLogic.test.ts`).
  Ein Schritt pro Bildschirm: „Vorlesen“, wen man antippt, unten ein Knopf, der sagt, was passiert („Ben ist das Opfer“).
  Neue Rollen bekommen einen eigenen Schritt, keine zusätzlichen Knöpfe auf einem vorhandenen.
- Rollen stehen nur unter „Rollen“ (dort auch Korrekturen). „Zurück“ nimmt Tipps zurück, das Gedächtnis dafür ist lokal.
- **Erst ansagen, dann zeigen:** Was passiert, setzt `news`. Handys zeigen Tote und Jäger-Schuss erst nach `announced`
  (`visibleDead`), das Ergebnis erst mit `over`, nicht schon mit `winner`. Bis dahin geht „Zurück“.
- **Nichts verraten:** Rollenkarten haben alle dieselbe Farbe ([WerwolfRoleCard.tsx](../../src/games/WerwolfRoleCard.tsx)), vorgelesene Texte
  hängen nie davon ab, was der Tisch nicht weiß (leere Tränke). So etwas steht im `hint`. Wer wach war, schläft über `closing` ein.
  Texte an die Werwölfe laufen über `pack(einzahl, mehrzahl)`, Rollentexte in `gameData.js` passen für einen wie für mehrere.
  Angezeigt werden sie immer über `roleInfo` ([werwolfRoles.ts](../../src/games/werwolfRoles.ts)), das sie an die Sonderregeln anpasst.
- Neue Rolle: `Role` und Text in `gameData.js` (`description` = Karte, `short` = Vorlesen und i), Schritt in `buildNightSteps`, Seite in `pointsFor`.
- Abstimmung am Handy (`rules.phoneVote`, nur MULTI): Stimmen in `gameState.votes`, Auswertung mit `closeBallot` und `tally`.
- Opfer sterben erst am Morgen (`nextStep`). Liebespaar- und Jäger-Ketten laufen in `kill` automatisch, ein sterbender
  Jäger blockiert alles Weitere, auch die Siegprüfung, denn sein Schuss kann das Ergebnis noch drehen.
- „Jeder sein Handy“ speichert denselben `Game`-Typ in `gameState.game`, „Ein Handy“ in `gameState.sd.game`.

Punkte (`pointsFor`): Sieger **5**, Liebespaar und Gerber **8**, Erzähler immer **2** — in beiden Modi identisch.
