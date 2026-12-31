# „Mit Google anmelden“ vorbereitet

**Was:** Knopf beim Anmelden und Registrieren, danach einmal den Benutzernamen wählen. Gäste behalten ihren Platz in der Lobby. Sichtbar erst mit
`VITE_GOOGLE_LOGIN=true`.

**Warum:** Ein Account ohne Passwort.

**Folgen**
- Migration `20261231200000_google_login.sql` **vor** dem Einschalten von Google in Supabase anwenden, sonst sind Accounts übernehmbar.
  Sie läuft auch mit der bisherigen App.
- `enable_manual_linking` ist in `supabase/config.toml` jetzt an, wirksam erst nach `config push` oder im Dashboard.
- Einrichtung Schritt für Schritt: [google-login.md](../google-login.md).

**Geprüft:** Hook- und Komponententests, `scripts/verify-google-login.sql`. **Offen:** der echte Ablauf mit Google und die Rückkehr in die App vom
iPhone-Home-Bildschirm, beides erst nach der Einrichtung prüfbar.
