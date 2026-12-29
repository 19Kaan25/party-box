# Netlify baut nicht mehr automatisch

**Was:** In den Netlify-Einstellungen steht „Build status“ auf „Stopped builds“. Im Repo ändert sich nur der Hinweis in `CLAUDE.md`.

**Warum:** Jeder Produktions-Deploy kostet bei Netlify 15 Credits, das Gratis-Kontingent war dadurch schnell aufgebraucht.

**Folgen:** Kein Netlify-Build nach Merges und keine Netlify-Previews für PRs mehr; Previews liefert weiterhin Vercel. Die Netlify-Seite bleibt auf ihrem Stand, bis Kaan sie von Hand veröffentlicht.
