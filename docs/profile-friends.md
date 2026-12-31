# Profil, Freunde, Einladungen — Details

Ausgelagert aus der CLAUDE.md, Inhalt unverändert.

## Profilbilder: Zuschnitt vor dem Upload, Vorschau überall

`AvatarCropModal.jsx` ersetzt die frühere automatische Verkleinerung
(`resizeToWebp`, proportional + `object-cover` im Kreis, unsichtbar für den
Nutzer, welcher Teil landet wo). Jetzt: kreisförmige Maske, Ziehen zum
Verschieben, Regler zum Zoomen, erst beim Bestätigen wird auf `OUTPUT`
(512 px, s. u.) zugeschnitten. `zoom = 1` entspricht `object-fit: cover` für
den ganzen Kreis. Kein Zuschneide-Paket installiert — reine Pointer-Events +
Canvas, gleiche Machart wie das Drag in `RosterPanel.jsx`.

**512 statt 256 px** (seit [20260808090000_avatar_bucket_size_limit.sql](../supabase/migrations/20260808090000_avatar_bucket_size_limit.sql)):
die Klick-Vorschau in `Avatar.jsx` zeigt das Bild bildschirmfüllend — bei
256 px auf einem Handy sichtbar hochskaliert und verpixelt, obwohl die
Quelle (z. B. ein iPhone-Foto) viel mehr Auflösung hatte. In der kleinen
Darstellung (36–112 px an allen anderen Stellen) fiel das nie auf. Das
Bucket-Limit `avatars.file_size_limit` musste dafür von 256 KB auf 1 MB
mit angehoben werden — war explizit auf die alte, kleinere Auflösung
zugeschnitten.

**Löschen/Ändern räumt sauber auf, ohne eigenes Zutun:** Der Storage-Pfad ist
immer `{user_id}/avatar.webp` (fest, nicht pro Upload versioniert). Ein neuer
Upload läuft mit `upsert: true` — überschreibt exakt diese eine Datei, keine
zweite entsteht. `removeAvatar()` in [useAuth.ts](../src/hooks/useAuth.ts)
löscht die Datei aktiv aus dem Storage, erst danach wird `avatar_path` in der
DB auf `null` gesetzt. Es gibt also nie mehrere Versionen oder verwaiste
Dateien pro Nutzer.

`components/friends/Avatar.jsx` ist die **einzige** Stelle, die ein
Profilbild rendert — Freundesliste, Einladungen, Lobby-Spielerliste,
alle darüber. Klick öffnet eine große Vorschau. Zwei Wege an die
Bild-URL: `person` (roher `avatar_path`, wird intern aufgelöst) oder ein
schon fertiger `url`-Wert (die Lobby hat ihn längst inklusive
Cache-Buster berechnet — `avatarUrl()` ein zweites Mal ohne `updated_at`
aufzurufen würde den Cache-Buster verlieren). `url` gewinnt, wenn beides
übergeben wird.

## Account ohne E-Mail, Anmelden mit Name#1234

- **Registrieren** (`AuthSheet.tsx`): erst `set_username` für den Gast, dann `updateUser({ email, password })`. So steht der
  fertige `Name#1234` schon im Formular, und der Schlüsselbund speichert ihn zum Passwort. Ein Gast kann deshalb kurz einen
  Benutzernamen ohne Account haben: „hat Account“ immer an `!user.isAnonymous` festmachen, nie am Benutzernamen.
- **Ohne E-Mail** bekommt der Account die unsichtbare Adresse `<uid>@konto.partybox.local` (Supabase verlangt eine).
  `ownEmail()` in `useAuth.ts` liefert nur echte Adressen; nur mit einer echten geht „Passwort vergessen“.
- **Anmelden per Name:** RPC `login_email` prüft das Passwort und gibt nur dann die Adresse zurück, danach folgt die normale
  Anmeldung. 10 Fehlversuche sperren den Weg für 15 Minuten (`login_attempts`), mit der E-Mail geht es weiter.
- **E-Mail nachtragen** über RPC `set_account_email`, nicht `auth.updateUser`: das verschickt bei bestehenden Accounts immer eine
  Bestätigungsmail und scheitert an der unsichtbaren Adresse (`email_address_invalid`). Ein leerer Wert entfernt die E-Mail,
  der Account bekommt dann wieder die unsichtbare Adresse.
- **Mit Google** (nur mit `VITE_GOOGLE_LOGIN=true`): Ablauf, Einrichtung und Schutz vor Übernahme in [google-login.md](google-login.md).
- Ein neuer Benutzername bekommt einen neuen Code. Zum Anmelden gilt danach nur noch der neue Name.

## Freunde, Einladungen, Beitrittsanfragen

- **Einladen** in der Lobby öffnet die Freundesliste (`FriendsPanel.tsx`), wer online ist zuerst. Gäste registrieren sich zuerst
  und landen dann dort (`openFriends` in `App.jsx`). Einladungslinks gibt es nicht mehr, ohne Account zählt der Lobby-Code.
- **Hinzufügen:** Name oder eine ganze Nachricht (`parseHandle` sucht den Namen darin), QR-Code (Inhalt `PartyBox Name#1234`,
  Paket `qr`, Scanner als eigenes Bundle, Kamera nur über HTTPS), „Zuletzt zusammen gespielt“ (`list_recent_players`: 30 Tage,
  gleichzeitig in derselben Lobby, nur Accounts, keine Freunde oder offenen Anfragen) oder der Knopf in der Spielerliste.
- **Karten** (`RequestCards.tsx`): Einladungen, Beitritts- und Freundschaftsanfragen erscheinen auf jedem Bildschirm, im laufenden
  Spiel nur Einladungen. Scheitert der Beitritt, steht der Grund auf der Karte, bei vergebenem Namen mit Feld für einen anderen.
- **Einladungen** laufen nach 24 h ab. Dieselbe Person darf nach 10 Sekunden erneut einladen (auch nach einem Nein), Beitrittsanfragen ebenso; lädt jemand anderes ein, wird die
  Einladung übernommen und aufgefrischt (`invite_friend_to_lobby`).
- **Beitrittsanfragen:** Ein Ja legt eine normale Einladung an (`respond_join_request`). Wer in den letzten 10 Minuten selbst
  gefragt hat, tritt damit sofort bei (`answeredInvite`). Anfragen verfallen nach 2 Stunden.
- **Nachladen:** `useFriends` lädt bei jedem `SUBSCRIBED` und beim Zurückkommen in die App, Realtime liefert Verpasstes nicht nach.
  Online und „in einer Lobby“ melden kein Ereignis: Die offene Liste lädt beim Öffnen, bei jedem Kommen und Gehen in der eigenen
  Lobby und alle 10 Sekunden. `in_lobby` kommt aus `lobby_members`, nicht aus dem Herzschlag.
- Meldungen zu einer Einladung hängen am jeweiligen Freund (`inviteErrors`, `invited`), nicht am gemeinsamen `error`.
