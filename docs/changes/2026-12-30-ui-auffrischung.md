# Startbildschirm, Lobby und Navigation aufgefrischt

**Was**
- Aus den Einstellungen aller 9 Spiele führt oben links „← Lobby“ zurück, für den Host ohne Nachfrage. Codenames geht vom
  Spielfeld zurück zu den Teams, Einteilung und Wörter bleiben. „Zu den Spieleinstellungen“ gibt es nur noch im laufenden Spiel.
- Der Knopf „Spielmenü“ klappt beim Runterscrollen auf das Symbol ein. Das Menü schließt mit Escape und bei Tipp daneben.
- Start und Lobby neu gestaltet: Party-Pinguin, Schrift Bricolage Grotesque (liegt in der App), Spiele als Farbkacheln.
- Neu: Einladungslink (`/?lobby=CODE` füllt den Code aus) und Mindestspielerzahl auf den Kacheln.
- Jeder neue Bildschirm beginnt oben; vorher öffneten die Einstellungen an der Scrollposition der Lobby.

**Warum:** „Zurück“ gab es nur in vier Spielen, und das Menü bot in den Einstellungen die Einstellungen an.

**Folgen**
- Der Katalog steht in `src/constants/games.ts`; ein neues Spiel wird dort eingetragen.
- Die Mindestzahl bei Stadt Land Fluss, Codenames, Werwolf und Wer bin ich ist eine Empfehlung, die Spiele sperren dort nicht.
- Wer schon in einer Lobby ist und einen Einladungslink öffnet, bleibt in seiner Lobby.
- Offen: die Einstellungsbildschirme selbst (gemeinsamer Rahmen, Startknopf immer sichtbar).

**Geprüft:** Komponententests, `e2e/navigation.spec.ts` (alle 9 Spiele), Bilder bei 360, 390 und 1280 px.
