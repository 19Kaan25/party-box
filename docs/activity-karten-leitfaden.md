# Activity: Leitfaden für Begriffe und Schwierigkeitsstufen

Gilt für `src/constants/activity{Malen,Pantomime,Tabu}.json`. Wer neue Begriffe erzeugt oder
bewertet, liest diese Datei zuerst. Erzeugen und Einstufen sind getrennte Schritte: Wer einen
Begriff vorschlägt, legt nicht selbst die Stufe fest.

## Der Maßstab ist die erwartete Ratezeit

Die Stufe richtet sich danach, wie lange eine gemischte Freundesgruppe mit einem
durchschnittlichen Darsteller braucht, um den Begriff zu erraten. Der Darsteller ist nicht besonders
begabt, aber er gibt sich Mühe. Gezählt wird ab dem Moment, in dem er loslegt.

| Stufe | Ratezeit | Typisch |
|---|---|---|
| **3** | unter 15 s | Ein Bild, eine Geste oder ein Satz reicht, und der erste Tipp sitzt meist. |
| **4** | 15–35 s | Braucht eine Kombination oder einen Umweg. Die ersten Tipps landen daneben, aber in der richtigen Ecke. |
| **5** | 35–60 s und mehr | Es gibt kein direktes Bild und keine typische Geste. Der Darsteller muss den Begriff zerlegen, Teilbegriffe zeigen oder eine kreative Brücke bauen. Ein guter Darsteller schafft es in 60 s. |

**Eingestuft wird fest nach dieser Tabelle, nie nach Anteilen.** Bis 26.12.2026 galten die leichtesten 35 % als Stufe 3 und die
schwersten 30 % als Stufe 5. Dadurch rutschte Leichtes in Stufe 5, nur um den Anteil zu füllen. Heute darf eine Stufe
kleiner sein. Fehlen einer Kategorie Begriffe, kommen neue dazu, die wirklich zu der Stufe passen.

**Der Fünf-Sekunden-Test entscheidet:** Was zeichnet, zeigt oder sagt ein normaler Spieler in den ersten fünf Sekunden, und was ruft das Team dann?
- **3:** Es ruft den Begriff. Man weiß sofort, was man machen muss, und jeder erkennt es („Kontaktlinse einsetzen“, „Schlafwandeln“).
- **4:** Es ruft etwas aus der richtigen Ecke, das genaue Wort braucht einen zweiten Hinweis („Bad putzen“, „Reisefieber“).
- **5:** Für das Wort gibt es keinen fertigen Einstieg. Der Darsteller muss sich einen Weg ausdenken, das Team muss kombinieren („Schwarzfahren“, „Zugabe“).

**Viele Handgriffe machen einen Begriff nicht schwer.** Im Zweifel gilt die leichtere Stufe.

**Zwei weitere Fragen helfen beim Einstufen:**
1. Gibt es ein Wortspiel oder Teilbilder? „Ohrwurm“ (Ohr plus Wurm) und „Reisefieber“ (Koffer plus Thermometer) sind gezeichnet leicht, obwohl sie abstrakt klingen.
2. Gibt es einen näherliegenden Nachbarn, den alle zuerst rufen (Eisbär: „Bär“, Kobra: „Schlange“)? Dann ist es eher eine 4.
   Eine 5 wird es dadurch nie: Was nur durch Verwechslung schwer ist (Krähe, Falke, Puma), ist Glückssache und kommt raus.

**Länge ist kein Maßstab.** „Polizist bei Kontrolle“ ist nicht schwerer als „Polizist“, denn das
Erkennbare ist sofort da, und der Rest kommt von allein. Eine Wortgruppe darf nur eine höhere Stufe
bekommen, wenn ihr Kern selbst schwer darzustellen ist.

## Fairness-Regel (gilt für alle Stufen)

- **Bekanntheit:** Mindestens 90 % einer gemischten deutschen Freundesgruppe (18–60 Jahre)
  kennen den Begriff und würden ihn selbst benutzen. Schwer heißt *schwer darzustellen*, nicht
  *schwer zu wissen*.
- **Raus müssen:** seltene Tiere (Quokka, Okapi, Wiedehopf, Kormoran, Axolotl), Fachwörter
  (Stalaktit, Souffleur, Vernissage), Eigennamen und Marken, regionale Wörter sowie Begriffe, die es
  in mehreren gleich plausiblen Formen gibt, ohne dass eine davon eindeutig ist.
- **Eindeutig ratbar:** Wenn jemand das Gezeigte richtig verstanden hat, sollte er auf genau dieses
  Wort kommen und nicht auf ein gleichwertiges Synonym. „Sofa“ und „Couch“ sind beide in Ordnung,
  das klärt die Runde selbst. „Gesellschaftsspiel“ und „Brettspiel“ dagegen sind ein Streitfall.
- **Höchstens drei Wörter** (das prüft der Validator), Substantive oder einfache Tätigkeiten
  („Zähneputzen“).

## Kriterien je Darstellungsart

### Zeichnen (`activityMalen.json`)

- **3:** ein Gegenstand oder Tier mit unverwechselbarer Form, das man in drei Strichen erkennt.
  *Gut:* Brille, Regenschirm, Schneemann, Fisch, Sonne. *Falsch als 3:* Wiedehopf (unbekannt),
  Krähe (sieht aus wie jeder Vogel, also eher 4), Briefumschlag (gut, aber nicht falsch).
- **4:** ein Gegenstand, der Kontext oder ein Detail braucht, ein Ort, oder eine kurze Szene mit
  klarem Kern.
  *Gut:* Leuchtturm, Tankstelle, Fallschirm, Bahnhof, Igel. *Falsch als 4:* Haus, Auto (zu leicht),
  Sternschnuppe (eher 3, die Form ist eindeutig).
- **5:** ein Zustand, Gefühl, Zeitpunkt oder Vorgang ohne feste Form, oder ein Begriff, den man nur
  über zwei oder drei Teilbilder erschließt.
  *Gut:* Heimweh, Mittagspause, Gerücht, Schlussverkauf, Feierabend, Blinder Passagier.
  *Falsch als 5:* Nashorn, Schildkröte, Geburtstagstorte (alle sofort erkennbar, also 3–4),
  Spaghetti mit Soße (Länge macht keine 5).

### Pantomime (`activityPantomime.json`)

**Auf jeder Stufe gilt: Man muss es mit dem Körper spielen können.** Der Begriff braucht eine Handlung, eine Figur oder eine Situation.
Raus müssen Gegenstände, Orte und Begriffe ohne Handlung („Rauchmelder“, „Futternapf“, „Vegetarier“, „Reisebüro“).

- **3:** eine Tätigkeit oder ein Tier mit einer einzigen, allgemein bekannten Geste.
  *Gut:* Zähneputzen, Schwimmen, Affe, Telefonieren, Boxen. *Falsch als 3:* Krebs, Gans
  (keine eindeutige Geste, eher 4).
- **4:** eine Tätigkeit oder ein Beruf, der eine kurze Abfolge braucht, oder ein Tier, das nur über
  ein Merkmal erkennbar ist.
  *Gut:* Reifen wechseln, Pilot, Bad putzen, Geisterfahrer, Schlüssel vergessen. *Falsch als 4:* Kochen
  (zu leicht), Steuererklärung (das ist eine 5).
- **5:** eine Situation, ein Gefühl oder eine Redewendung ohne fertige Geste, die sich aber als kleine Geschichte oder aus zwei
  Teilen spielen lässt. **Pflicht ist ein Spielweg in einem Satz** (steht im [Prüfbogen](activity-pruefbogen.md)). Wer keinen
  findet, streicht den Begriff.
  *Gut:* Schwarzfahren, Zugabe, Blaumachen, Kabelsalat, Eigentor, Déjà-vu. *Falsch als 5:* Kontaktlinse einsetzen,
  Schlafwandeln (sofort klar, also 3), Notlüge („Lüge“ geht, für „Not“ gibt es keine Geste, also raus).

### Erklären (`activityTabu.json`, mit 5 Tabu-Wörtern)

Die Tabu-Wörter gehören zur Schwierigkeit: Zu bewerten ist die Karte so, wie sie mit genau diesen
fünf verbotenen Wörtern gespielt wird.

- **3:** ein Alltagsbegriff, der sich trotz der Tabu-Wörter mit einem anderen Merkmal sofort eingrenzen
  lässt. *Gut:* Seife, Wecker, Kerze, Popcorn, Trampolin.
- **4:** ein Begriff, bei dem die naheliegenden Merkmale verboten sind, sodass ein Umweg nötig ist, oder
  einer mit nahen Verwechslungskandidaten. *Gut:* Kleiderbügel, Fundbüro, Pfandflasche, Nachttisch.
- **5:** alltagsbekannt, aber abstrakt, oder die Tabu-Wörter nehmen fast jeden direkten Weg weg.
  *Gut:* Gerücht, Geduld, Geborgenheit, Extrawurst, Zwickmühle, Zivilcourage.
  *Falsch als 5:* Quokka, Okapi, Souffleur, Vernissage (unbekannt, das verstößt gegen die Fairness-Regel),
  Bügeleisen, Fernbedienung, Hängematte (leicht, also 3).

## Kategorien

Jede Kategorie ist eine einzige, klar abgegrenzte Sache. Gilt der Begriff für zwei Kategorien, kommt er in
die, an die man beim Raten zuerst denkt.

| Schlüssel | Anzeige | Inhalt |
|---|---|---|
| `zuhause` | Zuhause | Möbel, Haushalt, Bad, Garten, Tätigkeiten daheim |
| `essen` | Essen | Lebensmittel, Gerichte, Getränke, Kochen, Küchengeräte |
| `berufe` | Berufe | Berufe und typische Arbeitssituationen |
| `unterwegs` | Unterwegs | Verkehr, Fahrzeuge, Reisen, Orte in der Stadt, Behörden, Einkaufen |
| `tiere` | Tiere | Tiere, Tierverhalten und Redewendungen mit Tieren („Eselsbrücke“) |
| `natur` | Natur & Wetter | Pflanzen, Landschaft, Wetter, Himmel, Jahreszeiten |
| `sport_spiele` | Sport | Sportarten, Sportgeräte, Spiele (in Tabu mit „Sport & Spiele“ zusammengelegt) |
| `freizeit` | Freizeit & Feste | Hobbys, Musik, Film, Feste, Feiertage, Ausgehen, Gefühle und Zustände im Alltag |

## Mengen

Es gibt **keine Pflichtquote** pro Stufe. Pro Kategorie, Darstellungsart und Stufe müssen mindestens
10 Begriffe vorhanden sein, damit eine Partie mit einer einzelnen gewählten Kategorie nicht ausgeht. Mehr ist
gut, solange jeder Begriff die Fairness-Regel erfüllt. Fehlt etwas, werden gezielt Begriffe für diese Lücke
erzeugt, anstatt Begriffe auf eine andere Stufe zu verschieben.
