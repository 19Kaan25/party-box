# „Mit Google anmelden“ einrichten

Der Code ist fertig, der Knopf bleibt unsichtbar, bis `VITE_GOOGLE_LOGIN=true` gesetzt ist. Die Reihenfolge ist wichtig:
**erst die Migration, dann Google in Supabase.** Umgekehrt könnte jemand mit einer fremden Gmail-Adresse deren Besitzer in seinen
Account holen (Abschnitt „Technik“). Erst alles mit dem Dev-Projekt, dann am iPhone testen, dann Produktion.

## 1. Migration auf Dev

```bash
pnpm exec supabase db push --remote
```

Es muss `20261231200000_google_login.sql` dabei sein.

## 2. Google Cloud Console (einmal, kostenlos)

1. https://console.cloud.google.com öffnen, oben links auf die Projektauswahl, **Neues Projekt**, Name `PartyBox`, **Erstellen**, dann das Projekt auswählen.
2. https://console.cloud.google.com/auth/overview öffnen, **Jetzt starten**. App-Name `PartyBox`, deine Support-E-Mail, Zielgruppe **Extern**,
   Kontakt-E-Mail, zustimmen, **Erstellen**. Kein Logo hochladen, das löst eine Prüfung durch Google aus.
3. Links **Zielgruppe**, dann **App veröffentlichen** und bestätigen. PartyBox fragt nur Name, Bild und E-Mail ab, dafür verlangt Google keine Prüfung.
4. Links **Clients**, **Client erstellen**, Anwendungstyp **Webanwendung**, Name `PartyBox Web`.
   - **Autorisierte JavaScript-Quellen:** `https://party-box-mu.vercel.app`, `https://party-box-45d2b.web.app`, `http://localhost:5173`
   - **Autorisierte Weiterleitungs-URIs**, genau so:
     - `https://bncyydrhptuctposjftw.supabase.co/auth/v1/callback` (Dev)
     - `https://wlgvwpkqtiymlpctgufb.supabase.co/auth/v1/callback` (Produktion)
5. **Erstellen**. **Client-ID** und **Clientschlüssel** in den Passwortmanager kopieren, der Schlüssel ist später nicht mehr sichtbar.
   Er gehört nur ins Supabase-Dashboard, nie in eine Datei, zu Vercel oder in einen Chat.

## 3. Supabase-Dashboard, Dev-Projekt

1. https://supabase.com/dashboard/project/bncyydrhptuctposjftw/auth/providers öffnen (**Authentication**, **Sign In / Providers**).
2. **Allow manual linking** einschalten, **Save changes**.
3. In der Liste **Google** aufklappen, **Enable Sign in with Google** ein, Client-ID und Clientschlüssel einfügen, **Save**. Die übrigen Schalter bleiben aus.
4. **Authentication**, **URL Configuration**, **Redirect URLs**: `http://localhost:5173` muss dort stehen. Für den Test am iPhone zusätzlich die
   Adresse eintragen, die `pnpm dev --host` bei „Network“ zeigt, z. B. `http://192.168.178.20:5173`. Ändert sich die Adresse, hier nachtragen.

## 4. Lokal testen

In `.env.development.local` eine Zeile ergänzen, dann `pnpm dev --host` neu starten:

```
VITE_GOOGLE_LOGIN=true
```

Am Computer:

1. Als Gast eine Lobby erstellen, **Registrieren**, **Mit Google anmelden**: zurück in derselben Lobby, der Benutzername ist vorgeschlagen.
2. Abmelden, als Gast eine neue Lobby, wieder **Mit Google anmelden** mit demselben Konto: Google erscheint kurz zweimal, danach sitzt der alte Account in der Lobby.
3. Mit einem **zweiten** Gmail-Konto, das hier noch nie über Google angemeldet war: Account mit Passwort und dieser Gmail-Adresse anlegen, abmelden,
   dann **Mit Google anmelden** mit diesem Konto. Es muss „Zu deiner Google-Adresse gibt es schon einen Account“ kommen.

**Am iPhone, das entscheidet über den Start:** PartyBox über die Netzwerkadresse zum Home-Bildschirm hinzufügen, **von dort** öffnen, einer Lobby
beitreten, **Mit Google anmelden**.

| Was passiert | Bedeutung |
|---|---|
| Du bist wieder in der App (ohne Safari-Leiste) und angemeldet, auch nach dem Schließen und Öffnen | Alles gut, weiter mit Schritt 5 |
| PartyBox erscheint angemeldet in einem Fenster mit „Fertig“, die App dahinter ist noch Gast oder aus der Lobby geflogen | Nicht live schalten, Claude Bescheid geben |

## 5. Produktion

Erst nach dem Merge und dem iPhone-Test, in dieser Reihenfolge:

1. `pnpm exec supabase db push --remote=wlgvwpkqtiymlpctgufb`
2. Schritt 3 für https://supabase.com/dashboard/project/wlgvwpkqtiymlpctgufb/auth/providers wiederholen, mit derselben Client-ID und demselben Schlüssel.
   Unter **Redirect URLs** müssen `https://party-box-mu.vercel.app` und `https://party-box-45d2b.web.app` stehen.
3. **Vercel:** Projekt öffnen, **Settings**, **Environment Variables**, **Add**. Key `VITE_GOOGLE_LOGIN`, Value `true`, nur **Production**, **Save**.
   Danach **Deployments**, beim obersten auf die drei Punkte, **Redeploy**. Ohne neuen Build ändert sich nichts.
4. **Firebase:** im Hauptordner in `.env.production.local` die Zeile `VITE_GOOGLE_LOGIN=true` ergänzen und wie immer deployen (CLAUDE.md, „Hosting“).

**Wieder abschalten:** Variable löschen und neu deployen, der Knopf ist weg. Wer nur Google hat, kommt dann nicht mehr hinein, außer er setzt über
„Passwort vergessen“ ein Passwort.

## Technik

- **Ablauf:** `loginWithGoogle` in `useAuth.ts` ruft `linkIdentity`, der Gast wird zum Account mit derselben `auth.uid()`. Gehört das Google-Konto schon
  zu einem Account, kommt die Seite mit `identity_already_exists` zurück. Dann holt sie das Token für den Platz (`begin_lobby_handoff`), legt es in den
  `localStorage` und geht mit `signInWithOAuth` noch einmal zu Google. `finish_lobby_handoff` läuft nach der Rückkehr, bevor die neue Identität gilt.
- **Übernahme über die E-Mail:** Supabase verknüpft automatisch über gleiche bestätigte E-Mails, und hier gilt jede E-Mail ungeprüft als bestätigt.
  Der Trigger `guard_oauth_identity` auf `auth.identities` lässt Google deshalb nur an Gäste und ganz neue Nutzer.
- **Übernahme über einen verschickten Link:** Ein Gast könnte den Link zum Verknüpfen weitergeben. Der Trigger beendet deshalb alle Sitzungen von vor dem
  Verknüpfen, und `set_account_email` verlangt eine lebende Sitzung.
- **Grenze:** Google nachträglich mit einem Passwort-Account verbinden geht nicht.
- `enable_manual_linking` steht in `supabase/config.toml`. Client-ID und Schlüssel stehen nur im Dashboard: Zeigt `config push` beim
  Vergleich an, dass Google ausgeschaltet würde, abbrechen.
