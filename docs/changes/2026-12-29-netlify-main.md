# Netlify baut `main` nicht mehr automatisch

**Was:** Neue `netlify.toml` mit einem `ignore`-Befehl, der Builds auf `main` abbricht. Previews für PRs laufen weiter.

**Warum:** Jeder Produktions-Deploy kostet bei Netlify 15 Credits, das Gratis-Kontingent war dadurch schnell aufgebraucht. Previews kosten für den Deploy keine Credits.

**Folgen:** Die Netlify-Seite bleibt auf ihrem Stand, bis Kaan sie von Hand veröffentlicht. Sicher geht das per Build Hook, den bricht `ignore` laut Netlify nie ab. Vercel und Firebase sind nicht betroffen.

**Geprüft:** Befehl lokal mit `main` (Exit 0, Abbruch) und anderen Branches (Exit 1, Build). Das Verhalten bei Netlify zeigt sich erst beim Merge.
