# Jeopardy: Fehler vom ersten Familienabend

**Was:**
- **Antwort in der letzten Sekunde:** Ist die Zeit des Teams am Zug um, zählt nichts mehr von selbst als falsch. Es steht „Zeit ist um“, und wer wertet, tippt in Ruhe „Richtig“ oder „Falsch“. Erst danach dürfen die anderen buzzern.
- Beim Abstauben bleibt es bei 8 Sekunden. Zum Antippen hat der Wertende danach 5 statt 2 Sekunden.
- **Keine doppelten Fragen:** Jedes Handy merkt sich gezeigte Fragen, die nächste Partie zieht andere. Eine Frage kommt erst wieder, wenn es für das Feld keine neue mehr gibt (nach 4 Partien mit derselben Kategorie).

**Warum:** Der Knopf „Richtig“ war ab 0 Sekunden gesperrt, 1,5 Sekunden später wurde automatisch „falsch“ verbucht. Punkte mussten danach von Hand korrigiert werden.

**Folgen:**
- Keine Migration. Wertet niemand, wartet das Spiel; Moderator und Host können die Frage weiterhin ohne Punkte auflösen.
- Das Gedächtnis liegt auf dem Gerät des Hosts. Startet ein anderer die nächste Partie, zählt, was dessen Handy gesehen hat.

**Nicht hier behoben:** Gäste hießen „Weg“. Die Namen lagen in der Partie vollständig vor. Die Firebase-Seite lief noch auf dem Stand vom 19.12. (ohne Gäste) und muss neu deployt werden.

**Geprüft:** `pnpm verify`, neue Tests zuerst rot.
