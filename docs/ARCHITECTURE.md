# Architektur-Entscheidungen

Warum PartyBox so gebaut ist. Wo die Dinge liegen: [CODEMAPS/architecture.md](CODEMAPS/architecture.md).
Jede Entscheidung mit Grund und Preis; wer eine davon kippt, ergänzt hier den neuen Stand.

## 1. PWA statt App Store

PartyBox läuft im Browser und lässt sich zum Startbildschirm hinzufügen. Keine Expo/React-Native-App,
kein App Store, kein Play Store.

- **Grund:** Freunde im selben Raum treten per 4-stelligem Code bei, ohne Installation. Kostenlos
  (kein Apple-Developer-Konto, keine Store-Prüfung), ein Code-Stand, sofort ausgerollt.
- **Preis:** Push auf iOS nur für die zum Startbildschirm hinzugefügte App ([pwa-push.md](pwa-push.md)), offline startet die App nicht
  (bewusst, s. 6).

## 2. Kostenlos bleiben

Alle Dienste laufen im Gratis-Tarif: Supabase Free, Vercel Hobby, Firebase Hosting Spark, GitHub Actions.

- **Folge:** Supabase pausiert nach 7 Tagen ohne Aktivität → täglicher Keep-Alive (`api/keep-alive.js`).
  Kein zweites Supabase-Cloud-Projekt für Staging, stattdessen **lokales Supabase in Docker**.

## 3. Supabase als einziges Backend, Logik in Postgres

Auth, Datenbank, Realtime, Storage und Cron aus einer Hand. Spielregeln, die schummelsicher sein
müssen, wandern Spiel für Spiel in RPCs (`security definer`) und RLS.

- **Kein eigener Server** (kein NestJS o. ä.): ein weiterer Dienst kostet Geld oder Pflege,
  Postgres-Funktionen reichen für rundenbasierte Partyspiele.
- **Übergang:** Die Engines schreiben noch clientseitig über `legacy_apply_patch` (Firestore-Erbe).
  Plan: [supabase-migration-plan.md](supabase-migration-plan.md) §10.

## 4. Kein Router, kein globaler Store

Vier Hooks in `App.jsx`, Props nach unten, `GameRouter` per `switch`. Die App hat genau einen
Bildschirm-Zustand (Lobby/Spiel), den der Server vorgibt; ein URL-Router hätte nichts zu routen.

## 5. Refetch statt Event-Payload, optimistisch außer bei gemeinsamen Momenten

Jedes Realtime-Event lädt den vollen Zustand neu, damit kein Client aus verpassten oder
umsortierten Events einen falschen Stand baut. Eigene Patches erscheinen sofort, **außer**
Phasenwechseln: Bei Schnelligkeitsspielen sähe der Auslöser sie sonst früher.

## 6. PWA cacht nur Build-Artefakte

Kein `index.html`, kein `runtimeCaching`. Ein gecachter Lobby- oder Spielzustand wäre nicht veraltet,
sondern falsch.

## 7. Zwei Hosting-Ziele, ein Backend

Vercel (automatisch) und Firebase Hosting (manuell, bzw. per Workflow) liefern dasselbe `dist/` aus.
Der Grund für das zweite Ziel ist nicht dokumentiert; wer es abschafft, nimmt die Firebase-Schritte aus RUNBOOK und CI.

## 8. Werkzeuge

- **pnpm + Node 24** (`.nvmrc`, `packageManager`): festes Lockfile, Schutz vor zu frischen Paketen.
- **TypeScript schrittweise:** `lib/`, `hooks/`, `utils/` und neue Dateien; Engines erst beim Neuschreiben.
- **Tests zuerst (TDD), Vitest + Testing Library;** Spiellogik in `*Logic.js`, damit sie ohne DB testbar ist.
- **`pnpm verify`** ist das eine Tor vor jedem Commit und in der CI.
