# PWA und Push — Details

Ausgelagert aus der CLAUDE.md, Inhalt unverändert. Die zwei harten PWA-Regeln stehen weiterhin in der CLAUDE.md.

## PWA (Kurz)

Installierbar über `public/manifest.json` + die `apple-*`-Meta-Tags in
`index.html` (iOS liest das Manifest nicht). Service Worker via
`vite-plugin-pwa` in [vite.config.js](../vite.config.js), `registerType: 'autoUpdate'`,
Strategie **`injectManifest`** (nicht `generateSW`) mit eigener [src/sw.js](../src/sw.js) —
`generateSW` erlaubt keine eigenen Event-Listener, und `push`/`notificationclick`
(s. u.) brauchen genau das.

Zwei Regeln, die nicht verhandelbar sind:

- **Precache nur Build-Artefakte**, kein `index.html`, kein `navigateFallback`,
  **kein `runtimeCaching`**. Ein gecachter Lobby- oder Spielzustand wäre nicht
  veraltet, sondern falsch. Supabase-REST, Realtime-WebSocket und `/api/*`
  laufen unverändert am Service Worker vorbei. Preis: offline startet die App nicht.
  Gilt unverändert auch nach dem Umstieg auf `injectManifest` — `src/sw.js` ruft
  `precacheAndRoute()` mit genau derselben Dateiliste auf, Push kommt als
  unabhängiger Event-Listener dazu, rührt das Caching nicht an.
- **Icons nur über [scripts/generate-icons.mjs](../scripts/generate-icons.mjs)**
  neu erzeugen (`node scripts/generate-icons.mjs [quelle]`) — die
  Maskable-Varianten brauchen mehr Rand als die normalen und müssen gemeinsam
  entstehen. Quelle ist derzeit `public/icon.png` und für 512 px zu klein.

Details und die Falle „altes Startbildschirm-Symbol repariert sich nicht":
[docs/known-issues.md](known-issues.md) §6–8.

## Push-Mitteilungen (Kurz)

Web Push (VAPID), bewusst **kein** Firebase Cloud Messaging. Anlässe: Lobby-Einladung, Freundschaftsanfrage,
Beitrittsanfrage, immer, auch wenn die Person online ist (wer die App wegwischt, gilt noch 90 Sekunden als online).

- **Einschalten:** `usePushNotifications.ts` (in `App.jsx`), Anzeige `PushCard.tsx`: nach dem Registrieren und in der
  Freundesliste einmalig (`push-card-dismissed`), im Profil immer. Nur mit Account. Ist die Erlaubnis da, erneuert der Hook
  das Abo bei jedem Start still, auch nach einem Wechsel des VAPID-Schlüssels. Ohne `VITE_VAPID_PUBLIC_KEY` erscheint nichts.
- **Abmelden** nimmt das Gerät mit (`removeSubscription`), sonst kämen Mitteilungen des alten Accounts weiter an.
- **iPhone:** Web Push geht nur vom Home-Bildschirm, nicht im Safari-Tab. Die App dort hat einen eigenen Speicher:
  Man muss sich darin noch einmal anmelden.
- **Versand:** `useFriends` legt erst die Zeile an, dann ruft [sendPush.ts](../src/lib/sendPush.ts) `/api/send-push`. Das
  Ergebnis (`sent`, `no_device`, `failed`) steht beim Freund. Es wirft nie: Die Einladung gilt auch ohne Mitteilung.
- **Nur über Vercel** (`api/send-push.js`, braucht `SUPABASE_SERVICE_ROLE_KEY` und `VAPID_PRIVATE_KEY`). Firebase hat kein
  `/api`: Der Build dort braucht `VITE_API_BASE_URL` und `VITE_VAPID_PUBLIC_KEY`, lokal aus `.env.production.local`
  (gitignored). Ohne sie antwortet Firebase mit der Startseite und Status 200, das gilt als Fehler.
- **Erlaubt** ist der Versand nur mit echtem Access-Token und einer höchstens 2 Minuten alten Zeile von genau diesem Absender
  an genau dieses Ziel. Den Text baut der Server. Die Origin (CORS) ist kein Schutz.
- Tote Abos (404/410) löscht die Funktion. Andere Ablehnungen stehen als „Push abgelehnt“ in den Vercel-Logs.
- Ein Tipp auf die Mitteilung holt die App nach vorn; sie lädt dabei nach und zeigt die Karte (`RequestCards`).
- Der Test der Funktion liegt in `src/test/sendPushApi.test.ts`: In `api/` würde Vercel ihn als Funktion ausliefern.
