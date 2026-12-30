# Einladen über Freunde, Account ohne E-Mail, Mitteilungen repariert

**Was**
- Der Einladungslink ist weg. „Einladen“ öffnet die Freundesliste, ein Tipp lädt ein. Ohne Account führt der Weg über die Registrierung.
- Registrieren in zwei Schritten ohne Pflicht-E-Mail, Anmelden mit `Name#1234` oder E-Mail. E-Mail im Profil nachtragbar und entfernbar.
- Mitteilungen bei jeder Einladung, Freundschafts- und Beitrittsanfrage; der Einladende sieht, ob sie ankam.
- Freunde per Name, eingefügter Nachricht, QR-Code oder „Zuletzt zusammen gespielt“.
- Installationsanleitung auf iOS 26/27 und das heutige Chrome-Menü gebracht.
- Einladungen und Anfragen als Karten. Scheitert der Beitritt, steht dort der Grund; ein vergebener Name lässt sich dort ändern.

**Warum:** Der Link öffnete am iPhone den Browser statt der App. Mitteilungen gingen nur an Freunde, die als offline galten, auf
Firebase gar nicht, und Fehler blieben unsichtbar.

**Folgen**
- Migrationen `20261230120000_lobby_handoff.sql`, `20261230200000_friends_and_name_login.sql`,
  `20261231120000_lobby_status_and_remove_email.sql` und `20261231180000_invite_again.sql` **vor** dem Merge auf Dev und Produktion anwenden. Sie ergänzen nur, die bisherige App läuft damit weiter.
- `supabase/config.toml` kennt jetzt Vercel und Firebase als Ziel für „Passwort vergessen“; wirksam erst nach `config push`.
- Abweichung vom Plan: Das Anmelden per Name prüft die Datenbank (`login_email`) statt einer Vercel-Funktion. So geht das Passwort
  nur an Supabase, und es funktioniert auch lokal und auf Firebase.
- Neues Paket `qr` (Erzeugen und Lesen, ohne eigene Abhängigkeiten).

**Geprüft:** Komponenten- und Hook-Tests, `scripts/verify-friends-login.sql`, `e2e/account.spec.ts` (ganzer Ablauf). Echte
Mitteilungen und die Kamera nur auf echten Handys prüfbar.
