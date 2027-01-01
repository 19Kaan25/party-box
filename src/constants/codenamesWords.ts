/**
 * Wortpakete für Codenames. Regeln (Länge, Dopplungen) prüft codenamesWords.test.ts.
 *
 * „Klassisch“ ist aus der Wortliste des Codenames-Wikis übertragen und ergänzt, nicht wörtlich übersetzt:
 * https://codenames.miraheze.org/wiki/Category:Core_Word, Lizenz CC BY-SA 4.0
 * (https://creativecommons.org/licenses/by-sa/4.0/). Das Paket „Klassisch“ steht deshalb unter derselben Lizenz.
 * Die anderen Pakete sind selbst geschrieben.
 *
 * Ein Wort darf in mehreren Paketen stehen („Hammer“), `buildBoard` nimmt es trotzdem nur einmal.
 */
const list = (text: string) => text.split(',').map((word) => word.trim());

export interface WordPack { id: string; label: string; words: string[] }

export const WORD_PACKS: WordPack[] = [
    {
        id: 'KLASSISCH', label: 'Klassisch', words: list(`
        Absatz, Absturz, Adler, Affe, Agent, Ägypten, Alarm, Alibi, Alpen, Ampel, Angel, Anker, Anzug, Apfel, Arm,
        Arzt, Asche, Atlantis, Atlas, Auflauf, Auge, Ausschnitt, Axt, Bad, Bahn, Ball, Banane, Band, Bank, Bär,
        Barren, Bart, Bass, Batterie, Bauer, Baum, Becken, Berlin, Besen, Bett, Biene, Bier, Bild, Birne, Blase,
        Blatt, Blei, Blitz, Block, Blume, Blut, Blüte, Bock, Boden, Bogen, Bombe, Börse, Botschaft, Boxer, Braten,
        Bremse, Brett, Brief, Brille, Brot, Bruch, Brücke, Brunnen, Buch, Bügel, Bühne, Bulle, Burg, Bus, Chef, Chip,
        Clown, Code, Cowboy, Dach, Dame, Daumen, Decke, Detektiv, Diamant, Dichtung, Dinosaurier, Drache, Drossel,
        Druck, Dschungel, Dusche, Ecke, Ei, Eis, Eisen, Elefant, Elf, Engel, Ente, Erde, Esel, Eule, Europa, Fach,
        Faden, Fahne, Falke, Falle, Farbe, Fass, Faust, Feder, Feige, Feld, Fell, Fenster, Feuer, Figur, Film,
        Finger, Fisch, Flasche, Fleck, Fliege, Flöte, Flügel, Flugzeug, Fluss, Folie, Frosch, Fuchs, Funke, Fuß,
        Futter, Gabel, Gang, Garten, Gefängnis, Geist, Gericht, Gift, Gipfel, Gitarre, Glas, Glocke, Gold, Golf,
        Grab, Gummi, Hafen, Hahn, Hai, Haken, Hals, Hammer, Hand, Harz, Hase, Haube, Haus, Heft, Helm, Hering, Herz,
        Hexe, Himmel, Hof, Höhle, Hollywood, Honig, Horn, Hotel, Hund, Hut, Igel, Insel, Island, Jäger, Jaguar,
        Joker, Kabel, Käfer, Kaffee, Kaiser, Kaktus, Kamera, Kamm, Kanal, Kanone, Kapelle, Kapitän, Kapsel, Karte,
        Karussell, Käse, Kasse, Kater, Kegel, Keks, Keller, Kerze, Kessel, Kette, Kiefer, Kirche, Kirsche, Kissen,
        Kiwi, Klammer, Klasse, Klavier, Klee, Kleid, Klippe, Knie, Knochen, Knopf, Knoten, Koch, Koffer, Kohle,
        Komet, Kompass, König, Konzert, Kopf, Korb, Korn, Kran, Kranz, Krater, Krebs, Kreis, Kreuz, Krokodil, Krone,
        Kröte, Kuchen, Kugel, Kuss, Kutsche, Labor, Lack, Laden, Lager, Laser, Laster, Läufer, Lawine, Leine, Leiter,
        Licht, Liebe, Linie, Linse, Loch, Löffel, London, Löwe, Luft, Mafia, Magazin, Magnet, Mandel, Märchen, Marke,
        Mars, Masche, Maschine, Maske, Mast, Mauer, Maulwurf, Maus, Meister, Melone, Messe, Messer, Mexiko, Mine,
        Mond, Monster, Mühle, Mumie, Mund, Münze, Muschel, Mutter, Nacht, Nadel, Nagel, Nase, Nerv, Nest, Netz,
        Niete, Ninja, Note, Nuss, Oase, Ohr, Oktopus, Öl, Olymp, Oper, Orange, Orden, Organ, Palme, Panzer, Papagei,
        Papier, Paris, Park, Pass, Pate, Pause, Pech, Pendel, Perle, Pfeife, Pfeil, Pferd, Pflaster, Pfund, Pilot,
        Pilz, Pinguin, Pirat, Planet, Platte, Platz, Pol, Pony, Post, Presse, Punkt, Puppe, Pyramide, Qualle, Quark,
        Quartett, Quelle, Rad, Rahmen, Rakete, Rasen, Rauch, Raum, Raupe, Regen, Reifen, Riegel, Riese, Ring, Rippe,
        Ritter, Robbe, Roboter, Rock, Rolle, Rom, Rose, Rost, Rücken, Russland, Sack, Salat, Salz, Sand, Sarg,
        Satellit, Sattel, Säule, Schach, Schale, Schalter, Schatten, Schatz, Schaukel, Scheibe, Schein, Schere,
        Schiene, Schiff, Schild, Schimmel, Schirm, Schlange, Schlauch, Schleife, Schloss, Schlüssel, Schnecke,
        Schnee, Schokolade, Schraube, Schuppen, Schuss, Schwamm, Schwarm, Schwein, Schwert, See, Segel, Sirene,
        Skelett, Sohle, Soldat, Sonne, Speck, Sphinx, Spiegel, Spiel, Spieß, Spinne, Spion, Spitze, Spritze, Sprung,
        Spur, Stachel, Stahl, Stamm, Star, Stärke, Stein, Stempel, Stern, Steuer, Stich, Stiefel, Stift, Stimme,
        Stock, Stoff, Stollen, Strahl, Strand, Strauß, Streich, Strom, Strudel, Stück, Sturm, Tafel, Takt, Tank,
        Tanz, Tasche, Taste, Tau, Taube, Taucher, Tee, Tempel, Teufel, Thron, Tiger, Titel, Toast, Tokio, Ton, Tor,
        Traube, Traum, Treppe, Tresor, Trommel, Tropfen, Tunnel, Tür, Turm, Ufo, Uhr, Umschlag, Vampir, Verband,
        Virus, Vogel, Vorhang, Vulkan, Waage, Waffel, Wagen, Wal, Wald, Wand, Wanze, Wasser, Wecker, Wein, Welle,
        Wetter, Wiege, Wikinger, Wind, Winter, Wirbel, Wolf, Wolke, Würfel, Wurm, Wurzel, Wüste, Zahn, Zeiger, Zelle,
        Zelt, Ziel, Zirkus, Zitrone, Zoll, Zombie, Zucker, Zug, Zunge, Zwerg, Zwiebel, Zylinder
        `),
    },
    {
        id: 'MARVEL', label: 'Marvel', words: list(`
        Abspann, Adamantium, Ameise, Ant-Man, Anzug, Asgard, Augenklappe, Avengers, Black Panther, Black Widow,
        Blade, Blitz, Bogen, Bruder, Bucky, Captain America, Captain Marvel, Civil War, Comic, Daredevil, Deadpool,
        Doctor Doom, Doctor Octopus, Doctor Strange, Donner, Drax, Endgame, Erfinder, Falcon, Fantastic Four,
        Fotograf, Galaxie, Gamora, Ghost Rider, Green Goblin, Groot, Guardians, Hammer, Handschuh, Hawkeye, Hela,
        Hexe, Hulk, Hydra, Infinity War, Infinity-Stein, Iron Man, Jarvis, Kassette, Killmonger, Kostüm, Kralle,
        Labor, Loki, Magneto, Maske, Miles Morales, Milliardär, Mjölnir, Multiversum, Mutant, Mysterio, Mystique,
        Nebula, Netz, New York, Nick Fury, Odin, Pepper Potts, Pfeil, Portal, Professor X, Rache, Raumschiff,
        Reaktor, Red Skull, Rocket, Rollstuhl, Rüstung, Schild, Schnipsen, Schurke, Serum, Shuri, Silver Surfer,
        Spider-Man, Spinne, Stan Lee, Star-Lord, Superheld, Superkraft, Tante May, Tesseract, Thanos, Thor, Thron,
        Titan, Turm, Ultron, Umhang, Venom, Vibranium, Vision, Wakanda, Wanda, War Machine, Waschbär, Wolverine, Wut,
        X-Men, Zauberer, Zeitreise, Zepter
        `),
    },
    {
        id: 'SPORT', label: 'Sport', words: list(`
        Abfahrt, Abseits, Ass, Aufschlag, Auszeit, Badminton, Barren, Baseball, Basketball, Biathlon, Billard,
        Bowling, Boxen, Boxenstopp, Bundesliga, Curling, Darts, Delfin, Derby, Doping, Eckball, Eishockey, Elfmeter,
        Ersatzbank, Fahrrad, Fan, Fechten, Finale, Flanke, Formel 1, Foul, Freibad, Freistoß, Fußball, Golf, Gong,
        Grätsche, Halbzeit, Handball, Handstand, Hantel, Hattrick, Helm, Hochsprung, Hürde, Judo, Kapitän, Karate,
        Keeper, Klettern, Kniebeuge, Knockout, Korb, Kugelstoßen, Kurve, La Ola, Latte, Liegestütz, Marathon, Matte,
        Medaille, Messi, Muhammad Ali, Muskelkater, Netz, Olympia, Pelé, Pfeife, Pirouette, Pokal, Purzelbaum, Rasen,
        Reiten, Rekord, Ring, Ronaldo, Rote Karte, Rudern, Rugby, Salto, Sattel, Satz, Schach, Schal, Schiri,
        Schläger, Schwalbe, Schwarzgurt, Schwimmen, Segeln, Seil, Skateboard, Skispringen, Slalom, Snowboard,
        Speerwurf, Sprint, Sprungbrett, Stadion, Staffel, Startschuss, Stoppuhr, Stürmer, Sumo, Super Bowl, Surfen,
        Tennis, Tischtennis, Tor, Tour de France, Trainer, Trampolin, Triathlon, Tribüne, Trikot, Turnen, Umkleide,
        Usain Bolt, Videobeweis, Volleyball, Weltmeister, Yoga, Ziellinie
        `),
    },
    {
        id: 'POPKULTUR', label: 'Popkultur', words: list(`
        ABBA, Aladdin, Among Us, Arielle, Asterix, Avatar, Bambi, Barbie, Batman, Beatles, Beyoncé, Billie Eilish,
        Bösewicht, Boyband, Breaking Bad, Chewbacca, Cliffhanger, Controller, Darth Vader, Disney, Donald Duck,
        Dragonball, Drehbuch, Dumbledore, Ed Sheeran, Elsa, Elvis, Eminem, Emoji, Endgegner, Festival, Forrest Gump,
        Fortnite, Friends, Game Boy, Game of Thrones, Gandalf, Garfield, Godzilla, Gollum, Grinch, Harry Potter,
        Hashtag, Hobbit, Hogwarts, Hollywood, Indiana Jones, Influencer, Instagram, James Bond, Jedi, Joker,
        Jurassic Park, Karaoke, King Kong, Lady Gaga, Lara Croft, Lego, Level, Madonna, Matrix, Meme,
        Michael Jackson, Micky Maus, Minecraft, Minions, Mordor, Mr. Bean, Naruto, Nemo, Netflix, Ohrwurm, One Piece,
        Oscar, Pac-Man, Paparazzi, Pikachu, Pinocchio, Playlist, Podcast, Pokémon, Popcorn, Queen, Quidditch,
        Rihanna, Robin, Rocky, Roter Teppich, Sailor Moon, Scooby-Doo, Selfie, Sherlock, Shrek, Simba, Simpsons,
        Sims, Snoopy, Sonic, South Park, Spoiler, SpongeBob, Spotify, Squid Game, Star Wars, Stranger Things,
        Super Mario, Superman, Tamagotchi, Taylor Swift, Terminator, Tetris, TikTok, Titanic, Todesstern, Trailer,
        Twilight, Vampir, Voldemort, WhatsApp, Wunderlampe, Yoda, Yoshi, YouTube, Zauberstab, Zelda, Zombie
        `),
    },
    {
        id: 'DEUTSCHLAND', label: 'Deutschland', words: list(`
        Abendbrot, Abitur, Adler, Aldi, Ampelmann, Autobahn, Bahnsteig, Bayern, Beethoven, Berliner, Bier, Bismarck,
        Blasmusik, Blitzer, Bremen, Brezel, Brötchen, Brückentag, Brüder Grimm, Bundeswehr, Christkind, Currywurst,
        Dackel, Deich, Dirndl, Döner, Dresden, Eiche, Einstein, Faust, Feierabend, Finanzamt, Fischmarkt, Flohmarkt,
        Frankfurt, Gartenzwerg, Gelber Sack, Glühwein, Goethe, Grundgesetz, Gummibär, Gutenberg, Hamburg, Handtuch,
        Hauptstadt, Hausordnung, Helene Fischer, Käfer, Kanzler, Karneval, Kartoffel, Kirmes, Knödel, Köln,
        Kuckucksuhr, Leberkäse, Lebkuchen, Lederhose, Leipzig, Luther, Maibaum, Mallorca, Mauerfall, Maultasche,
        Moin, Möwe, Mülltonne, München, Nena, Nikolaus, Nordsee, Oktoberfest, Osterhase, Ostsee, Papierkram, Pfand,
        Playmobil, Pommes, Porsche, Pumuckl, Radler, Rammstein, Rapunzel, Rasenmäher, Reeperbahn, Reichstag, Rhein,
        Rotkäppchen, Ruhrpott, Sandale, Sauerkraut, Schäferhund, Schiller, Schlager, Schnitzel, Schultüte,
        Schwarzwald, Servus, Spargel, Sparkasse, Spätzle, Spezi, Sprudel, Stammtisch, Stasi, Stau, Stollen,
        Strandkorb, Sylt, Tagesschau, Tatort, Tempolimit, Trabi, Traumschiff, Verspätung, Volkswagen, Wacken,
        Wattenmeer, Wildschwein, Winnetou, Zugspitze
        `),
    },
];
export const DEFAULT_PACKS = ['KLASSISCH'];
