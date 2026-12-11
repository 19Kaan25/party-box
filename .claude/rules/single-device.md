---
paths:
  - "src/games/Imposter*"
  - "src/games/Werwolf*"
  - "src/games/imposterWords.js"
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

**Werwolf-spezifisch:** Der Erzähler wird im Setup bestimmt und bekommt keine Rolle; die
Rollenanzahl muss exakt der Mitspielerzahl entsprechen. Das Dashboard führt streng durch
die Nachtschritte (`buildNightSteps` überspringt tote Rollen), Liebespaar- und Jäger-Ketten
laufen in `killPlayers` automatisch, ein sterbender Jäger blockiert per Overlay alles
Weitere — auch die Siegprüfung, denn sein Schuss kann das Ergebnis noch drehen.
Punkte: Sieger **5**, Liebespaar **8**, Erzähler immer **2** — in beiden Modi identisch.
