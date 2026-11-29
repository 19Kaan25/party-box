# Activity-Prüfbogen

Erzeugt aus der blinden Bewertung (3 unabhängige Sonnet-Bewerter pro Begriff, Median der geschätzten Ratezeit).
Stufe **relativ je Darstellungsart**: leichteste 35 % = 3, schwerste 30 % = 5 (nach mittlerer geschätzter Ratezeit). Grenzen: Zeichnen 3 unter 13 s, 5 ab 23 s; Pantomime 3 unter 14 s, 5 ab 27 s; Erklären 3 unter 18 s, 5 ab 27 s. „↑“ = aus Stufe 4 nachgerückt, damit jede Kategorie mindestens 10 pro Stufe hat. Maßstab: [Leitfaden](activity-karten-leitfaden.md).

**So prüfst du:** Streiche, was raus soll (~~Wort~~), oder schreib die gewünschte Stufe oder Kategorie dahinter. Ich übernehme das dann in die JSON-Dateien.

## Zahlen

| | Zuhause | Essen | Berufe | Unterwegs | Tiere | Natur & Wetter | Sport | Freizeit & Feste |
|---|---|---|---|---|---|---|---|---|
| Zeichnen (3/4/5) | 24/12/13 | 20/13/18 | 10/13/16 | 11/16/22 | 21/17/19 | 24/16/16 | 19/20/18 | 34/36/22 |
| Pantomime (3/4/5) | 22/10/10 | 16/17/10 | 10/26/18 | 12/14/22 | 30/23/20 | 11/17/18 | 32/20/17 | 17/17/18 |
| Erklären (3/4/5) | 29/12/10 | 19/12/10 | 15/19/10 | 11/24/17 | 28/10/17 | 10/10/23 | 14/24/20 | 17/20/39 |

Gesamt 1297 Begriffe (Bestand 732, neu 565), entfernt 208.
Von den 238 alten 5ern sind nach der Neubewertung 36× Stufe 3, 97× Stufe 4, 105× Stufe 5.

## 1. Grenzfälle (Bewerter uneinig oder einer hält den Begriff für unbekannt)

- **Spatz** · Zeichnen · Tiere · Stufe 5 (45/40/40 s) · Sperling/Vogel-Synonyme; Streit mit Vogel/Sperling
- **Trauerweide** · Zeichnen · Natur & Wetter · Stufe 5 (35/40/30 s) · Grenzfall, Baumart; Grenzfall Bekanntheit
- **Schlitten** · Zeichnen · Sport · Stufe 3 (10/10/10 s)
- **Segelboot** · Zeichnen · Freizeit & Feste · Stufe 3 (8/8/8 s)
- **Gottesanbeterin** · Pantomime · Tiere · Stufe 5 (45/40/45 s) · Fachwort, Geste unklar; Grenzfall Bekanntheit
- **Eisstockschießen** · Pantomime · Sport · Stufe 5 (40/35/40 s) · Curling als Verwechslung; regional, mit Curling verwechselbar
- **Siebenschläfer** · Erklären · Tiere · Stufe 5 (45/50/45 s) · Grenzfall Bekanntheit; zu selten, Wetterregel
- **Fjord** · Erklären · Natur & Wetter · Stufe 5 (40/35/45 s) · Grenzfall Bekanntheit; Fachwort, Norwegen verboten
- **Völlerei** · Zeichnen · Essen · Stufe 5 (40/35/35 s)
- **Häutung** · Zeichnen · Tiere · Stufe 5 (35/35/40 s) · Begriff vielen unklar, Schlange zeichnen
- **Schwarm** · Zeichnen · Tiere · Stufe 5 (45/25/40 s) · Fisch, Vogel oder Schwarm Verehrter
- **Umsteigen** · Erklären · Sport · Stufe 4 (10/20/30 s)
- **Zeitumstellung** · Erklären · Unterwegs · Stufe 5 (40/40/40 s)

## 2. Entfernt (zur Kontrolle, Rettung möglich)

**unbekannt** (36): Dromedar (Z), Nashornkäfer (Z), Barista (P), Wasserschwein (P), Seekuh (P), Schaffner (E), Metzger (E), Klempner (E), Wertstoffhof (E), Axolotl (E), Stalaktit (E), Kranich (E), Yak (E), Wiedehopf (E), Kormoran (E), Bussard (E), Quokka (E), Tundra (E), Okapi (E), Souffleur (E), Vernissage (E), Monopoly (E), Statist (E), Metronom (E), Trockenzeit (Z), Hausfrieden (Z), Revier (Z), Herdentrieb (Z), Erosion (Z), Sportlerlatein (E), Gute Stube (E), Ungeziefer (P), Lieblingsessen (P), Stammgericht (P), Schwarm (P), Nutztier (P)

**trocken** (172): Überstunden (Z), Arbeitslosigkeit (Z), Fastenzeit (Z), Wartenummer (Z), Regenzeit (Z), Wohnungsübergabe (Z), Arbeitsvertrag (Z), Windstille (Z), Luftfeuchtigkeit (Z), Klimawandel (Z), Stellenanzeige (Z), Spielstand (Z), Schichtarbeit (Z), Gleichstand (Z), Verlängerung (Z), Gehalt (Z), Gartenzaun (Z), Probezeit (Z), Aufwärmen (Z), Ausbildung (Z), Hausordnung (Z), Artenschutz (Z), Nebenkosten (Z), Besuch (Z), Mietvertrag (Z), Gehege (Z), Rückreise (Z), Heimspiel (Z), Vorspeise (Z), Verfallsdatum (Z), Dienstreise (Z), Praktikum (Z), Appetit (Z), Nachtschicht (Z), Raubtier (Z), Heizung (Z), Sekretärin (Z), Gartenhaus (Z), Hausmannskost (Z), Bewerbung (Z), Mitfahrgelegenheit (Z), Gästezimmer (Z), Rente (Z), Naturschutz (Z), Arbeitszeugnis (Z), Treppe (Z), Teamgeist (Z), Umleitung (Z), Mieterhöhung (Z), Sonnenschirm (Z), Gemütlichkeit (Z), Tau (Z), Nebenjob (Z), Kaltfront (Z), Sieb (Z), Fahrkarte (Z), Morgengrauen (Z), Nahrungskette (Z), Brutzeit (Z), Jahreszeit (E), Meisterschaft (E), Trainingslager (E), Dienstreise (E), Vorspiel (E), Futternapf (E), Krankmeldung (E), Sonnenwende (E), Hügel (E), Trainingsanzug (E), Waldsterben (E), Meer (E), Fahrkarte (E), Probezeit (E), Gehalt (E), Luftfeuchtigkeit (E), Brutzeit (E), Naturschutz (E), Sauerstoff (E), Gefieder (E), Nutztier (E), Regenzeit (E), Herbst (E), Frühling (E), Laub (E), Dämmerung (E), Arbeitsvertrag (E), Schichtarbeit (E), Verabredung (E), Rückreise (E), Haustier (E), Nebenjob (E), Klimawandel (E), Gras (E), Praktikum (E), Backofen (E), Leckerei (E), Sättigung (E), Stehlampe (E), Bettdecke (E), Putzlappen (E), Spülmaschine (E), Wäschekorb (E), Sauberkeit (E), Zimmerlautstärke (E), Ordnung (E), Nestwärme (E), Fensterbank (E), Hausschlüssel (E), Hausputz (E), Schimmel (P), Sportverein (P), Trockenheit (P), Haustier (P), Umleitung (P), Hausmannskost (P), Beerdigung (P), Kantine (P), Überstunden (P), Rudel (P), Wochenende (P), Abstieg (P), Herde (P), Sudoku (P), Heizung aufdrehen (P), Führerschein (P), Jahreszeit (P), Abendbrot (P), Dienstreise (P), Schlagloch (P), Untermieter (P), Gardinen aufhängen (P), Raubtier (P), Nebenjob (P), Krankmeldung (P), Sportunterricht (P), Wäsche waschen (P), Feiertag (P), Hausordnung (P), Tee kochen (P), Verlängerung (P), Dachboden (P), Kochbuch (P), Wasserschaden (P), Staub wischen (P), Brückentag (P), Vorfahrt (P), Klimawandel (P), Mietvertrag (P), Trainingslager (P), Gästezimmer (P), Unkraut jäten (P), Tischreservierung (P), Arbeitsvertrag (P), Schichtarbeit (P), Bestellung (P), Mahlzeit (P), Mindesthaltbarkeitsdatum (P), Windstille (P), Kündigung (P), Fahrverbot (P), Putzplan (P), Schneeschmelze (P), Stromrechnung (P), Artenschutz (P), Trinken (P), Gegenverkehr (P), Besprechung (P), Vorspeise (P), Nebenkosten (P), Aussterben (P), Arbeitslosigkeit (P), Probezeit (P)

## 3. Alle Begriffe

Stufe-5-Listen zuerst ansehen, dort steckt das ursprüngliche Problem. „(alt N)“ = Bestand mit früherer Stufe.

### Zeichnen

**Zuhause**
- 5: Frühjahrsputz, Frühstück im Bett (alt 5), Hausarrest, Mitbewohner, Nachbar, Nachtruhe, Rohrbruch im Keller (alt 5), Ruhestörung, Spülmaschine einräumen (alt 5), Stromausfall beim Abendessen (alt 5), Unordnung, Verschlafen, Wäscheberg bügeln (alt 5)
- 4: Ausschlafen, Bügelbrett (alt 4), Dachboden, Hochbett, Kronleuchter, Liegestuhl, Mittagsschlaf, Schubkarre (alt 4), Sperrmüll, Umzugskarton (alt 5), Wäscheständer (alt 4), Waschmaschine (alt 4)
- 3: Badewanne, Balkon, Besen (alt 3), Bett (alt 3), Brille (alt 3), Eimer (alt 3), Fenster (alt 3), Fernseher (alt 3), Fliegenklatsche, Gießkanne (alt 4), Haus (alt 3), Kamm (alt 3), Kühlschrank (alt 4), Lampe (alt 3), Rasenmäher, Schlüssel (alt 3), Sofa (alt 3), Staubsauger (alt 4), Stuhl (alt 3), Tisch (alt 3), Tür (alt 3), Uhr (alt 3), Vorhang, Zahnbürste (alt 3)

**Essen**
- 5: Abendbrot, Diät, Dönerspieß (alt 4), Fast Food, Geschmack, Heißhunger, Kantine, Lasagne, Lebensmittelvergiftung, Magenknurren, Nachtisch, Restaurantbesuch (alt 5), Reste essen, Schlemmen, Sodbrennen, Sonntagsbraten, Völlerei, Zuckerschock
- 4: Bäckerei (alt 4), Croissant, Currywurst, Kaffeemaschine (alt 4), Mittagessen, Nudelholz (alt 4), Pfannkuchen, Pfeffermühle, Pommes mit Ketchup (alt 4), Reibe, Spaghetti mit Soße (alt 5), Toaster (alt 4), Waffeleisen
- 3: Apfel (alt 3), Banane (alt 3), Brezel, Brot (alt 3), Brötchen, Cocktail, Ei (alt 3), Eistüte (alt 4), Gabel (alt 3), Hamburger (alt 4), Käse (alt 3), Kochtopf (alt 4), Messer (alt 3), Pizza (alt 3), Sandwich, Spiegelei (alt 4), Sushi, Tasse (alt 3), Wassermelone (alt 3), Weinflasche

**Berufe**
- 5: Beförderung, Betriebsausflug, Feierabend, Förster, Gehaltserhöhung, Heimarbeit, Kaffeepause im Büro (alt 5), Kündigung, Mittagspause, Müllabfuhr am Morgen (alt 5), Pizzabote (alt 5), Schaffner, Schneider, Streik, Vorstellungsgespräch, Zahnarztbesuch (alt 5)
- 4: Bademeister, Barkeeper, Bauer, Friseursalon (alt 5), Homeoffice, Jäger, Maler auf Leiter (alt 5), Mechaniker, Metzger, Polizist bei Kontrolle (alt 5), Rettungsschwimmer, Schäfer, Wissenschaftler
- 3: Angler, Astronaut, Detektiv ↑, Feuerwehrmann ↑ (alt 4), Fotograf, Kapitän ↑, Putzfrau ↑, Richter ↑, Soldat ↑, Tierarzt ↑

**Unterwegs**
- 5: Autobahnstau (alt 5), Bahnstreik, Behördengang, Busfahrt im Regen (alt 5), Fahrradreparatur am Straßenrand (alt 5), Fahrstuhl steckt fest (alt 5), Falschparker mit Strafzettel (alt 5), Flugangst, Gepäckverlust, Kassenschlange (alt 5), Passkontrolle, Pauschalurlaub, Reisefieber, Rushhour, Schlussverkauf, Schwarzfahren, Stadtrundfahrt, Verspätung, Vorfahrt, Wegbeschreibung, Wocheneinkauf, Wochenmarkt (alt 5)
- 4: Bagger (alt 4), Bahnhof (alt 5), Baustelle (alt 5), Einbahnstraße, Flughafen (alt 5), Führerschein, Krankenwagen (alt 4), Müllauto (alt 4), Parkverbot, Sackgasse, Schulbus (alt 5), Straßenbahn (alt 4), Supermarkt (alt 4), Tankstelle (alt 5), Umzugswagen (alt 5), Zebrastreifen (alt 4)
- 3: Ampel (alt 4), Auto (alt 3), Briefumschlag (alt 3), Bus (alt 4), Einkaufswagen (alt 4), Fahrrad (alt 3), Hochhaus (alt 4), Hubschrauber (alt 4), Motorrad, Tunnel, Zug (alt 4)

**Tiere**
- 5: Aussterben, Beute, Biber (alt 4), Dachs (alt 3), Falke (alt 4), Fuchs im Hühnerstall (alt 5), Fütterung, Haustier, Häutung, Krähe (alt 3), Leopard (alt 4), Raupe wird Schmetterling (alt 5), Reh (alt 3), Rudel, Schwarm, Spatz (alt 3), Truthahn (alt 3), Wespennest (alt 4), Zugvögel im Herbst (alt 5)
- 4: Bär klaut Honig (alt 5), Bienenstock (alt 5), Eichhörnchen sammelt Nüsse (alt 5), Flusspferd (alt 4), Huhn (alt 3), Krabbe (alt 3), Kühe auf Weide (alt 5), Lama (alt 4), Qualle (alt 5), Schäfer mit Schafherde (alt 5), Stachelschwein (alt 5), Streichelzoo, Tierheim, Tukan (alt 3), Vogelnest (alt 4), Walross (alt 5), Winterschlaf
- 3: Affe auf Palme (alt 5), Ente (alt 3), Eule (alt 4), Hai (alt 4), Haifischflosse (alt 4), Hirsch (alt 4), Igel (alt 3), Katze jagt Maus (alt 5), Kuh (alt 3), Küken (alt 3), Marienkäfer (alt 3), Maus (alt 3), Nashorn (alt 5), Pfau (alt 5), Schildkröte (alt 5), Schnecke (alt 3), Schwein (alt 3), Spinnennetz (alt 4), Wal (alt 4), Wurm (alt 3), Zebra (alt 4)

**Natur & Wetter**
- 5: Aprilwetter, Bergsee mit Spiegelung (alt 5), Dämmerung, Dschungel (alt 5), Eiszeit, Erderwärmung, Gänseblümchen (alt 3), Gletscher (alt 5), Herbstwald mit Pilzen (alt 5), Jahreszeit, Schwüle, Steinlawine (alt 4), Sturmflut, Tarnung, Tauwetter, Trauerweide (alt 4)
- 4: Eisberg (alt 5), Flut, Frühling, Gewitter über Feld (alt 5), Herbst, Hitzewelle, Höhle (alt 4), Hütte im Schnee (alt 5), Kirschbaum (alt 4), Löwenzahn (alt 3), Polarlicht, Sturm auf See (alt 5), Tannenzapfen (alt 3), Tulpe (alt 4), Vollmondnacht (alt 5), Waldbrand (alt 5)
- 3: Baum (alt 3), Berg (alt 4), Blatt (alt 3), Blitz (alt 4), Blume (alt 3), Fliegenpilz (alt 5), Gewitterwolke (alt 4), Insel mit Palme (alt 5), Kaktus (alt 4), Mond (alt 3), Palme (alt 4), Regenbogen (alt 4), Regenschirm (alt 3), Rose (alt 3), Schneeflocke (alt 3), Schneemann (alt 4), Sonne (alt 3), Sonnenblume (alt 4), Sonnenuntergang am Meer (alt 5), Stern (alt 3), Sternschnuppe (alt 5), Tannenbaum (alt 3), Vulkan (alt 4), Wolke (alt 3)

**Sport**
- 5: Abstieg, Anpfiff, Auswechslung, Doping, Dressur, Ersatzbank, Fußballstadion (alt 5), Halbzeit, Meisterschaft, Niederlage, Schlusspfiff, Schummeln, Skatepark, Spielverderber, Sportunterricht, Trainingslager, Verletzungspause, Weltrekord
- 4: Bergsteiger (alt 5), Boxring, Eisbahn, Eishockeyspiel (alt 5), Elfmeter beim Fußball (alt 5), Federball (alt 3), Golfplatz, Pferderennen (alt 5), Rennstrecke, Rollschuh (alt 3), Rote Karte, Schach (alt 4), Schwebebalken, Siegerpodest, Skipiste, Skispringer im Flug (alt 5), Spielkonsole (alt 4), Sprungbrett, Tennisplatz, Zieleinlauf
- 3: Ball (alt 3), Basketball (alt 3), Basketballkorb (alt 4), Bumerang (alt 4), Dartscheibe (alt 4), Fußball (alt 3), Fußballtor, Hantel (alt 3), Jojo (alt 3), Kletterwand, Pokal (alt 3), Schlitten (alt 3), Schlittschuhe (alt 4), Skateboard (alt 4), Skifahrer (alt 4), Spielkarten (alt 3), Tennisschläger (alt 3), Tischtennisplatte (alt 4), Würfel (alt 3)

**Freizeit & Feste**
- 5: Abschied, Durst, Entspannung, Filmdreh am Set (alt 5), Geburtstagsständchen, Karaoke-Abend (alt 5), Karnevalsumzug (alt 5), Kater, Kinovorstellung (alt 5), Kostümparty (alt 5), Nachtschwärmer, Ohrwurm, Partystimmung, Picknick im Park (alt 5), Sonntagsspaziergang, Spieleabend, Tanzabend im Club (alt 5), Urlaubsstimmung, Weihnachtsfeier (alt 5), Weihnachtsmarkt (alt 4), Wiedersehen, Wochenende
- 4: Achterbahn (alt 4), Autogramm, Ballerina, Bescherung, Campingplatz (alt 5), Dudelsack (alt 4), Filmabend, Flöte (alt 3), Geburtstagsfeier (alt 5), Geige (alt 3), Gitarrist am Straßenrand (alt 5), Grillparty im Garten (alt 5), Gruppenfoto, Gute Laune, Halloween-Party (alt 5), Heiligabend, Hochzeitstorte anschneiden (alt 5), Hüpfburg (alt 4), Karussell (alt 4), Kino (alt 3), Konzert (alt 5), Musiker, Notenschlüssel (alt 3), Ritterturnier (alt 5), Schatzsuche auf Insel (alt 5), Schlittenfahrt im Schnee (alt 5), Schneeballschlacht (alt 4), Schwimmbad (alt 4), Sommerferien, Strandkorb (alt 4), Straßenmusikant, Trompete (alt 4), Überraschungsparty, Wanderstiefel (alt 4), Weihnachtsmann mit Schlitten (alt 5), Zeltlager am See (alt 5)
- 3: Angel (alt 4), Buch (alt 3), Clown, Cowboy, Drachen (alt 3), Fahne (alt 3), Fernglas (alt 3), Geburtstagstorte (alt 5), Geschenk (alt 3), Gitarre (alt 3), Kamera (alt 3), Klavier (alt 3), Kopfhörer (alt 3), Krone (alt 3), Lagerfeuer (alt 4), Lebkuchenhaus (alt 4), Luftballon (alt 3), Mikrofon (alt 4), Pirat, Piratenschiff (alt 5), Riesenrad (alt 4), Ritterburg (alt 4), Sandburg am Strand (alt 5), Schatzkarte (alt 4), Schaukel (alt 3), Segelboot (alt 5), Trommel (alt 4), Wasserrutsche (alt 4), Weihnachtsbaum (alt 4), Wunderkerze (alt 4), Zauberer mit Hase (alt 5), Zauberhut (alt 3), Zelt (alt 3), Zirkusclown (alt 5)

### Pantomime

**Zuhause**
- 5: Bücherregal einräumen (alt 4), Frühjahrsputz, Nachtruhe, Rauchmelder, Ruhestörung, Schlüssel vergessen (alt 5), Sperrmüll, Spinnweben, Steuererklärung (alt 5), Umziehen (alt 5)
- 4: Ausschlafen, Betten beziehen (alt 3), Einbruch, Möbel aufbauen (alt 5), Müll rausbringen (alt 4), Pflanze umtopfen, Tapezieren (alt 5), Tisch decken (alt 4), Wäsche aufhängen (alt 3), Wohnung putzen (alt 4)
- 3: Abwaschen (alt 3), Bad putzen, Bett machen (alt 4), Bild aufhängen, Bügeln (alt 3), Duschen (alt 3), Fenster putzen (alt 4), Geschirr spülen (alt 3), Glühbirne wechseln, Haare kämmen (alt 3), Hände waschen (alt 3), Holz hacken, Mittagsschlaf, Nagel einschlagen, Rasen mähen (alt 4), Schlafen (alt 3), Schuhe binden (alt 4), Staubsaugen (alt 3), Treppensteigen (alt 3), Tür öffnen (alt 3), Wäsche falten (alt 3), Zähneputzen (alt 3)

**Essen**
- 5: Appetit, Buffet, Diät, Fast Food, Geschmack, Lebensmittelvergiftung, Nachtisch, Sodbrennen, Spiegelei braten ↑ (alt 4), Vegetarier
- 4: Brot schneiden (alt 3), Frühstücken (alt 3), Heißhunger, Kaffee kochen (alt 4), Kuchen backen (alt 3), Müsli essen (alt 4), Orange auspressen, Pizza backen (alt 4), Salat schneiden (alt 4), Spaghetti essen (alt 4), Spaghetti kochen (alt 4), Speisekarte, Suppe löffeln (alt 4), Sushi essen, Teig kneten (alt 5), Völlegefühl, Zwiebeln schneiden (alt 5)
- 3: Banane schälen, Bier zapfen, Brötchen schmieren, Eier aufschlagen, Eis lecken, Essen (alt 3), Flasche öffnen, Fleisch grillen, Kartoffeln schälen, Käse reiben, Kaugummi kauen, Kochen (alt 3), Nüsse knacken, Pfannkuchen wenden, Pfeffer mahlen, Wein einschenken

**Berufe**
- 5: Beförderung, Bewerbungsgespräch (alt 5), Feierabend, Gehaltserhöhung, Hausmeister (alt 5), Homeoffice, Kfz-Mechaniker (alt 5), Mittagspause, Praktikant, Rettungssanitäter (alt 5), Ruhestand, Schlüsseldienst, Straßenmusiker (alt 5), Streik, Stuntman (alt 5), Taxifahrer (alt 4), Zirkusdirektor (alt 5), Zugbegleiter
- 4: Arzt (alt 4), Bäcker (alt 3), Bankräuber (alt 5), Bauarbeiter (alt 5), Busfahrer (alt 4), Fensterputzer (alt 5), Gärtner (alt 3), Kapitän, Kassiererin (alt 4), Kellner (alt 3), Krankenschwester (alt 3), Lehrer (alt 3), Maler (alt 4), Metzger, Müllmann (alt 5), Paketbote (alt 4), Pilot (alt 5), Schäfer, Schneider, Schornsteinfeger (alt 5), Schreiner (alt 4), Seiltänzer (alt 5), Soldat, Taschendieb (alt 5), Tierarzt, Verkehrspolizist (alt 5)
- 3: Clown, Detektiv ↑, Dirigent (alt 4), Fotograf, Friseur (alt 4), Koch (alt 4), Masseur ↑, Taucher ↑ (alt 5), Zahnarzt ↑ (alt 4), Zauberer (alt 4)

**Unterwegs**
- 5: Ausweiskontrolle, Auto abschleppen, Autowaschanlage (alt 5), Einbahnstraße, Fahrstuhl (alt 5), Flohmarkt, Flughafenkontrolle (alt 5), Geldautomat (alt 5), Gepäck aufgeben (alt 5), Heimweg, Panne, Parkplatz suchen (alt 5), Reisebüro (alt 4), Reisefieber, Rushhour, Sackgasse, Schwarzfahren, Stau (alt 5), Straßenbahn fahren (alt 4), Verspätung, Wohnungsbesichtigung (alt 5), Zugausfall
- 4: Bremsen, Bus fahren (alt 3), Einkaufen (alt 3), Fahrkarte kontrollieren, Geblitzt werden, Kofferraum beladen, Landkarte lesen, Reifen wechseln (alt 5), Rollstuhl fahren, Rolltreppe fahren (alt 5), Schiff fahren, Schlange stehen, Tasche packen (alt 4), Taxi rufen
- 3: Anschnallen, Autofahren (alt 3), Fahrrad aufpumpen, Fahrrad fahren (alt 4), Hupen, Kinderwagen schieben, Koffer tragen, Motorrad fahren, Roller fahren, Ruderboot fahren, Tanken, Trampen

**Tiere**
- 5: Chamäleon (alt 5), Fellwechsel, Fuchs (alt 3), Futternapf, Gans (alt 3), Gottesanbeterin (alt 5), Gürteltier (alt 5), Hirschkäfer (alt 4), Hummer (alt 4), Kolibri (alt 5), Möwe (alt 3), Pelikan (alt 5), Rabe (alt 3), Seelöwe (alt 4), Seepferdchen (alt 5), Tierheim, Tierpark, Vogelgrippe, Wellensittich (alt 4), Zugvogel
- 4: Adler (alt 4), Biene (alt 4), Eisbär (alt 4), Erdmännchen (alt 4), Gepard (alt 4), Kobra (alt 4), Krebs (alt 3), Kuckuck (alt 4), Mücke (alt 4), Nilpferd (alt 3), Orang-Utan (alt 4), Papagei (alt 3), Raupe (alt 5), Schaf (alt 3), Schwan (alt 4), Skorpion (alt 5), Stinktier (alt 5), Strauß (alt 4), Taube (alt 3), Tiger (alt 3), Tintenfisch (alt 5), Winterschlaf, Ziege (alt 3)
- 3: Affe (alt 3), Bär (alt 4), Delfin (alt 5), Elefant (alt 3), Esel (alt 3), Faultier (alt 5), Fisch (alt 3), Flamingo (alt 5), Frosch (alt 3), Gassi gehen, Giraffe (alt 4), Gorilla (alt 5), Hahn (alt 4), Hase (alt 3), Hund (alt 3), Kamel (alt 3), Känguru (alt 4), Kaninchen (alt 4), Katze (alt 3), Krokodil (alt 4), Löwe (alt 3), Panda (alt 4), Pferd (alt 4), Pinguin (alt 4), Schlange (alt 3), Schmetterling (alt 4), Spinne (alt 4), Stier (alt 5), Vogel (alt 3), Wolf (alt 3)

**Natur & Wetter**
- 5: Badesee, Dämmerung, Dürre (alt 5), Ebbe und Flut (alt 5), Frühling, Hagel (alt 5), Herbststurm (alt 5), Hitzewelle, Hochwasser (alt 5), Mondfinsternis, Nebel (alt 4), Nieselregen, Sandsturm (alt 5), Sommer, Sonnenschein (alt 3), Überschwemmung, Wasserfall (alt 4), Wetterbericht
- 4: Blätter fallen (alt 5), Erdbeben (alt 5), Frost, Gewitter (alt 4), Glatteis, Lawine (alt 5), Pilze sammeln, Pusteblume, Schnee (alt 3), Schneesturm (alt 5), Sonnenaufgang, Sturm (alt 4), Tornado (alt 5), Vollmond, Vulkanausbruch (alt 5), Winter, Wüste (alt 5)
- 3: Baum fällen (alt 3), Blume gießen (alt 3), Blume pflücken, Blumen riechen, Frieren, Laub rechen, Regen (alt 3), Schneeball werfen, Schneeengel, Schneemann bauen, Wind (alt 3)

**Sport**
- 5: Auswechslung, Curling (alt 5), Doping, Drachenfliegen (alt 5), Eisklettern (alt 5), Eisstockschießen (alt 5), Halbzeit, Hammerwerfen (alt 5), Rugby (alt 4), Schach spielen (alt 4), Schachmatt, Siegerehrung, Siegerpodest, Synchronschwimmen (alt 5), Unentschieden, Wasserball (alt 4), Weltmeisterschaft
- 4: Badminton (alt 4), Bungeejumping (alt 5), Eigentor, Eishockey spielen (alt 3), Eiskunstlauf (alt 5), Fallschirmspringen (alt 4), Hürdenlauf (alt 4), Kegeln (alt 3), Kugelstoßen (alt 4), Marathonlauf (alt 4), Medaille, Platzverweis, Pokern (alt 4), Schattenboxen (alt 5), Seitenstich, Skispringen (alt 5), Stabhochsprung (alt 5), Sumo-Ringer (alt 5), Turmspringen (alt 4), Turnen (alt 3)
- 3: Basketball spielen (alt 3), Bergsteigen (alt 5), Bodybuilder (alt 5), Bogenschießen (alt 5), Bowling (alt 4), Boxen (alt 3), Elfmeter, Fechten (alt 5), Fußball spielen (alt 3), Gewichte heben (alt 3), Golf (alt 4), Joggen (alt 3), Kanufahren (alt 4), Klettern (alt 3), Reiten (alt 3), Rennen (alt 3), Rote Karte, Rudern (alt 4), Schlittschuhlaufen (alt 4), Schwimmen (alt 3), Seilspringen (alt 4), Skifahren (alt 3), Snowboarden (alt 3), Speerwerfen (alt 4), Surfen (alt 4), Tauziehen (alt 5), Tennis (alt 4), Tischtennis (alt 3), Torwart (alt 5), Trampolinspringen (alt 4), Volleyball (alt 3), Yoga (alt 3)

**Freizeit & Feste**
- 5: Diashow, Einweihungsparty, Festival, Feuerwerk (alt 5), Filmabend, Flamenco tanzen (alt 4), Hochzeitstanz (alt 5), Karneval feiern (alt 4), Kartentrick zeigen (alt 4), Kneipe, Kung-Fu-Film (alt 5), Museum, Spieleabend, Stammtisch, Taufe, Theater, Urlaub, Urlaubsende
- 4: Autogramm, Breakdance (alt 5), Cheerleader (alt 4), Dudelsack spielen (alt 4), Fotoalbum, Geburtstag feiern (alt 3), Grillabend, Halloween, Karaoke (alt 4), Opernsänger (alt 5), Ostereier suchen (alt 3), Rockstar (alt 5), Schlitten fahren (alt 3), Walzer tanzen (alt 4), Zeitlupe, Zeitung lesen (alt 3), Zelten (alt 3)
- 3: Angeln (alt 3), Applaus, Ballett (alt 5), Fernsehen (alt 3), Fotografieren (alt 3), Geige spielen (alt 3), Gitarre spielen (alt 3), Jonglieren (alt 4), Lesen (alt 3), Malen (alt 3), Pianist, Sandburg bauen, Singen (alt 3), Sonnenbaden, Tanzen (alt 3), Telefonieren (alt 3), Wandern (alt 3)

### Erklären

**Zuhause**
- 5: Geschirrtuch ↑ (alt 3), Hotel Mama, Kleiderbügel ↑ (alt 5), Lieblingsplatz, Nachbarschaft, Plattenspieler (alt 5), Putzfimmel, Reißverschluss ↑ (alt 5), Staubfänger, Sturmfreie Bude
- 4: Abstellkammer, Ausschlafen, Duschvorhang, Ersatzschlüssel, Gartenzwerg (alt 5), Hundehütte, Kabelsalat, Kehrschaufel (alt 3), Kleiderschrank (alt 3), Regal (alt 3), Stromausfall, Wäscheklammer (alt 5)
- 3: Aquarium, Briefkasten (alt 3), Bügeleisen (alt 5), Fernbedienung (alt 5), Fotoalbum, Fußmatte, Handtuch (alt 4), Handy (alt 3), Hängematte (alt 5), Hausschuhe (alt 4), Keller, Kerze (alt 3), Klobürste, Kopfkissen (alt 3), Liegestuhl, Mülltonne (alt 4), Nachttisch, Schlüsselbund, Seife (alt 3), Spiegel (alt 3), Taschenlampe (alt 4), Teppich (alt 3), Toilette (alt 3), Türklingel, Umzug, Waschbecken (alt 3), Wäscheberg, Wecker (alt 3), Zahnpasta (alt 3)

**Essen**
- 5: Fingerfood, Kalorien, Kartoffelschäler ↑ (alt 4), Katerfrühstück, Lieferdienst (alt 5), Meerrettich, Resteessen, Schnellkochtopf (alt 5), Tischgebet ↑, Tischmanieren
- 4: Dosenöffner (alt 5), Flaschenöffner, Gewürzgurke, Knoblauch, Mundgeruch, Naschen, Salzstreuer (alt 3), Schneebesen (alt 4), Senf, Teebeutel, Thermoskanne, Topflappen (alt 3)
- 3: Bratwurst, Eiswürfel (alt 3), Fondue, Grillen (alt 3), Honig (alt 3), Kaffee (alt 3), Korkenzieher, Kürbis (alt 3), Lebkuchen, Löffel (alt 3), Mikrowelle (alt 4), Müsli, Pfanne (alt 3), Plätzchen, Popcorn (alt 3), Schokolade (alt 3), Strohhalm, Wasserkocher (alt 4), Zuckerwatte

**Berufe**
- 5: Bewerbung, Gehaltserhöhung, Gerichtsvollzieher (alt 5), Kündigung, Pförtner (alt 5), Ruhestand, Steuerberater (alt 5), Streik, Synchronsprecher (alt 5), Überstunden
- 4: Apotheker (alt 4), Bademeister, Bibliothekar, Elektriker (alt 4), Förster, Hausarzt (alt 4), Homeoffice, Kaffeepause, Kassierer (alt 4), Kollege, Maurer (alt 4), Mechaniker, Metzger, Optiker (alt 4), Schuster, Tierarzt, Tischler, Vorstellungsgespräch, Zollbeamter (alt 5)
- 3: Astronaut, Chef, Clown, Dachdecker (alt 5), Detektiv, Feuerwehr (alt 4), Fotograf, Kapitän, Pfarrer, Polizist, Postbote (alt 4), Richter, Schaffner, Schneider, Soldat

**Unterwegs**
- 5: Fundbüro (alt 5), Fußgängerzone (alt 5), Heimweg, Heißluftballon, Mitfahrgelegenheit, Pannenhilfe, Parkscheibe (alt 5), Pfandflasche (alt 5), Rushhour, Sackgasse, Sonderangebot, Standesamt (alt 5), Verspätung, Vorfahrt, Wegbeschreibung, Zeitumstellung, Zwischenstopp
- 4: Abschleppdienst, Aufzug (alt 4), Bahnsteig (alt 4), Briefmarke (alt 3), Fahrkartenautomat (alt 5), Gepäckausgabe, Kreisverkehr (alt 4), Kreuzung, Landkarte, Notaufnahme (alt 5), Parkhaus (alt 4), Parkplatz, Parkplatzsuche, Radarfalle, Reifenpanne, Reisepass (alt 4), Roller, Schwarzfahren, Stadtrundfahrt, Tunnel, U-Bahn, Umleitung, Verkehrsschild, Warteschlange
- 3: Bibliothek (alt 4), Bushaltestelle, Eisdiele (alt 3), Hupe, Kofferraum, Leuchtturm (alt 4), Motorrad, Rolltreppe (alt 5), Schiff, Taxi, Wohnwagen

**Tiere**
- 5: Aussterben, Eisvogel (alt 5), Herde, Hornisse (alt 4), Jaguar (alt 3), Luchs (alt 4), Marder (alt 3), Maulkorb, Narwal (alt 5), Otter (alt 4), Puma (alt 4), Rotkehlchen (alt 3), Rudel, Schwarm, Siebenschläfer (alt 5), Wiesel (alt 3), Zugvogel
- 4: Alpaka (alt 3), Glühwürmchen (alt 4), Hummel (alt 5), Libelle (alt 4), Murmeltier (alt 5), Ratte, Raubtier, Seehund ↑ (alt 4), Seeigel (alt 5), Tierheim
- 3: Ameise (alt 3), Ameisenbär (alt 5), Eichhörnchen (alt 4), Eidechse, Elch, Fledermaus (alt 4), Gassigehen, Geier, Hamster (alt 3), Hyäne, Kakerlake, Katzenklo, Krake, Krallen, Mammut (alt 5), Maulwurf (alt 3), Meerschweinchen, Regenwurm, Rentier (alt 3), Seestern (alt 4), Specht (alt 4), Storch (alt 4), Tierarztbesuch, Waschbär (alt 4), Welpe, Wespe, Wildschwein (alt 3), Winterschlaf

**Natur & Wetter**
- 5: Aprilwetter, Bernstein (alt 5), Ebbe (alt 5), Efeu (alt 3), Eiszeit, Ernte, Fjord (alt 5), Klatschmohn (alt 4), Monsun (alt 5), Moos, Morgentau (alt 3), Nachtfrost, Narzisse (alt 3), Naturkatastrophe, Schlucht (alt 5), Schneeglöckchen (alt 4), Schneeschmelze, Seerose (alt 3), Sonnenfinsternis (alt 4), Tauwetter, Treibsand (alt 4), Wattenmeer (alt 5), Windstille
- 4: Düne (alt 4), Eichel (alt 4), Fluss, Geysir (alt 5), Korallenriff (alt 5), Nordlicht (alt 5), Regenwald (alt 4), Savanne (alt 5), Sonnenaufgang, Wurzel
- 3: Apfelbaum (alt 3), Brennnessel ↑ (alt 4), Hitzewelle ↑, Oase (alt 5), Pfütze (alt 3), Pilz (alt 4), Sand, Strand (alt 3), Wald (alt 3), Wiese (alt 3)

**Sport**
- 5: Abstieg, Außenseiter, Bouldern (alt 5), Doping, Ersatzbank, Fairplay, Gegentor, Heimspiel, Heimvorteil, Kartenspiel (alt 4), Kondition, Mannschaftsgeist, Niederlage, Spielfeldrand, Spielstand, Squash (alt 3), Triathlon (alt 5), Unentschieden, Verlängerung, Weltrekord
- 4: Aufwärmen, Biathlon (alt 5), Billard (alt 4), Dart (alt 3), Elfmeterschießen (alt 5), Fußballschuhe, Halbzeit, Handball (alt 3), Inliner (alt 4), Kajak (alt 4), Kniebeuge, Memory (alt 3), Minigolf (alt 5), Murmeln (alt 3), Radrennen, Ringen, Rodeln (alt 4), Schiedsrichter (alt 5), Schnorcheln (alt 5), Segeln (alt 4), Sessellift, Surfbrett, Turnbeutel, Umsteigen
- 3: Boxhandschuh, Fahrradhelm, Frisbee (alt 3), Handstand, Hula-Hoop, Laufband, Liegestütze, Medaille, Purzelbaum, Puzzle (alt 4), Stoppuhr, Tauchen (alt 4), Trampolin (alt 3), Trillerpfeife

**Freizeit & Feste**
- 5: Abspann (alt 5), Akkordeon (alt 4), Ausgelassenheit, Betriebsfeier, Drehbuch (alt 5), Entspannung, Festtagsstimmung, Fotoautomat (alt 4), Hochzeit (alt 3), Hochzeitsreise, Hörbuch (alt 4), Kasperltheater (alt 4), Katerstimmung, Kreuzworträtsel (alt 4), Lagerfeuerlied, Lampenfieber (alt 4), Lieblingslied, Lieblingsserie, Luftgitarre (alt 5), Marionette (alt 5), Maskenball (alt 5), Musical (alt 4), Nervenkitzel, Ohrwurm, Oktoberfest (alt 4), Open-Air-Konzert (alt 5), Partystimmung, Schnitzeljagd (alt 4), Sonntagsausflug, Spielverderber, Spoiler, Stammkneipe, Stummfilm (alt 5), Tanzkurs (alt 4), Trickfilm (alt 4), Trinkgeld (alt 5), Wandertag, Wochenende, Zeitreise
- 4: Adventskranz (alt 3), Disco (alt 3), Freibad (alt 4), Gruppenfoto, Jahrmarkt (alt 5), Karneval (alt 3), Kerzenlicht, Kostüm, Laterne, Musiker, Orchester (alt 4), Pfadfinder (alt 4), Picknick (alt 3), Saxofon (alt 5), Schlagzeug (alt 3), Tagebuch, Tänzer, Zaubertrick (alt 4), Zeitlupe, Zirkus (alt 4)
- 3: Cowboy, Diskokugel, Geburtstag (alt 3), Grillparty, Kinofilm, Konfetti (alt 3), Nikolaus, Osterhase, Ostern (alt 3), Sandburg (alt 3), Seifenblasen (alt 3), Silvester (alt 3), Tamburin, Theater, Tretboot, Videospiel, Weihnachten (alt 3)

