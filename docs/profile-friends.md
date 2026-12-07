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
zweite entsteht. `removeAvatar()` in [useAuth.js](../src/hooks/useAuth.js)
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

## Freunde, Einladungen, Beitrittsanfragen

- **Freundschaft aus der Lobby heraus:** `LobbyWaitingScreen` zeigt pro Mitspieler mit
  Benutzernamen einen `UserPlus`-Knopf, sobald keine Beziehung (Freund/eingehend/ausgehend)
  besteht — `send_friend_request` läuft dann direkt aus der Spielerliste, ohne Umweg über
  das Profil-Menü.
- **Lobby-Einladungen:** eigener Reiter „Einladungen" im Profil-Modal
  ([InvitesPanel.jsx](../src/components/friends/InvitesPanel.jsx)), getrennt vom Reiter
  „Freunde" — beide hatten sich vorher einen kombinierten Badge geteilt, jetzt zeigt jeder
  Reiter nur seine eigene Zahl (`ProfileModal.jsx`). `AuthMenu` öffnet beim Klick auf den
  Avatar-Badge gezielt den Reiter mit etwas Neuem (Freundschaftsanfragen vor Einladungen).
  Laufen serverseitig nach 24 h ab (`list_my_invites()` filtert, `purge-old-invites` räumt
  stündlich auf) — rein clientseitiges Ausblenden reicht nicht, weil `useFriends.js` ohne
  ein DB-Ereignis oder offenes Panel nicht von selbst neu lädt. Rückmeldungen zu einer
  Lobby-Einladung (z. B. „bereits eingeladen") hängen **pro Ziel-Freund**
  (`useFriends.js`: `inviteErrors`), nicht am geteilten `error`-State — sonst blieb die
  Meldung sichtbar, nachdem man den Freunde-Reiter längst verlassen hatte. Verschwindet
  nach 4 s von selbst. Eine unbeantwortete eigene Einladung blockiert nach 2 Minuten
  keinen erneuten Versuch mehr (`invite_friend_to_lobby`).
- **Beitrittsanfragen:** Kehrseite der Lobby-Einladung — wer selbst in keiner (oder einer
  anderen) Lobby sitzt, fragt einen Freund, der schon drin ist, ob er beitreten darf
  (`request_to_join_lobby`, Button in [FriendsPanel.jsx](../src/components/friends/FriendsPanel.jsx)
  sobald `p.in_lobby`). Nimmt der Freund an, entsteht daraus **keine** direkte Beitritts-Aktion,
  sondern dieselbe `lobby_invites`-Zeile wie bei einer normalen Einladung
  (`respond_join_request`) — der Anfragende sieht sie im bereits bestehenden
  „Einladungen"-Reiter und nimmt sie über den unveränderten Weg an. Eigene Tabelle
  `lobby_join_requests`, 2-Stunden-Aufräumjob (kürzer als die 24 h der Einladungen selbst,
  s. o. — eine spontane Anfrage veraltet schneller als eine ausgesprochene Einladung).
