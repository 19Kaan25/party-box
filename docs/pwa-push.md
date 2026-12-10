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

## Push-Benachrichtigungen (Kurz)

Web Push (VAPID), bewusst **kein** Firebase Cloud Messaging — Firebase wurde in
Phase 0b gerade erst entfernt (s. CLAUDE.md, „Stand der Supabase-Migration“). Einziger Auslöser bisher:
eine Lobby-Einladung an einen Freund, der laut `list_friends()` gerade nicht
online ist.

- **Opt-in pro Nutzer**, unabhängig vom Einladen: Reiter „Profil" im
  Profil-Modal, `usePushNotifications.ts` (Berechtigung + Abo, zeigt selbst
  nichts an) speichert das Abo über `save_push_subscription()`. Ohne
  `VITE_VAPID_PUBLIC_KEY` bleibt `supported` `false`, kein Fehler — die
  Einladung fällt dann einfach auf den normalen „Einladungen"-Reiter zurück.
- **iOS-Einschränkung:** Web Push funktioniert dort NUR für eine zum
  Home-Bildschirm hinzugefügte App (`display-mode: standalone`), nicht im
  normalen Safari-Tab. `ProfileModal.jsx` zeigt in diesem Fall einen Hinweis
  statt des Aktivieren-Knopfs (`useInstallPrompt().isIOS && !isStandalone`).
- **Ablauf beim Einladen:** Ist der Freund offline, öffnet
  [FriendsPanel.jsx](../src/components/friends/FriendsPanel.jsx) statt eines
  sofortigen `inviteToLobby()`-Aufrufs eine kleine Box mit Standardtext oder
  freiem Feld. Absenden legt zuerst ganz normal die `lobby_invites`-Zeile an,
  danach ruft [sendInvitePush.ts](../src/lib/sendInvitePush.ts)
  `/api/send-invite-push` auf — schlägt der Push-Versand fehl, bleibt die
  Einladung trotzdem gültig, `sendInvitePush()` wirft deshalb nie.
- **Der Versand läuft ausschließlich über Vercel** (`api/send-invite-push.js`,
  braucht `SUPABASE_SERVICE_ROLE_KEY` + `VAPID_PRIVATE_KEY`, beide ohne
  `VITE_`-Präfix und nur im Vercel-Dashboard gesetzt). Die Firebase-Hosting-
  Kopie hat keine eigenen Functions — ihr Client ruft denselben Vercel-
  Endpunkt über die volle URL auf (`VITE_API_BASE_URL`), das macht ihn zu
  einer Cross-Origin-Anfrage, daher die CORS-Behandlung dort. Autorisiert wird
  **nicht** über die Origin (reine Browser-Bremse), sondern serverseitig:
  Access-Token echt? Existiert wirklich eine `lobby_invites`-Zeile für genau
  dieses Aufrufer/Ziel-Paar? Erst dann wird gesendet.
- Tote Abos (Push-Dienst antwortet 404/410, z. B. nach Berechtigungsentzug)
  räumt `api/send-invite-push.js` bei jedem Versandversuch selbst aus
  `push_subscriptions` auf.
