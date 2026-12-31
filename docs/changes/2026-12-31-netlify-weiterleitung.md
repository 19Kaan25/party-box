# Netlify leitet auf Vercel weiter

**Was:** `netlify.toml` schickt jede Adresse von party-box-by-kaan.netlify.app per 301 an https://party-box-mu.vercel.app/.

**Warum:** Dort lag eine alte Version, die auf die Produktionsdatenbank zugriff. Alte Links sollen weiter funktionieren.

**Folgen:** Netlify baut nur noch, wenn sich `netlify.toml` ändert. Wer die Netlify-Version als App installiert hat, meldet sich auf
Vercel neu an. Firebase bleibt: Eine Weiterleitung würde installierte iPhone-Apps und ihre Mitteilungen stören.
