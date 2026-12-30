# Activity: Bedienung und Optik neu

**Was:** Oben steht immer in einem Satz, was gerade passiert und was man selbst tun soll, dazu die Schritte
Wählen, Bereit, Los, Auflösung und ein schmaler Teamstand. Die Stufen 3, 4 und 5 sind als Leicht, Mittel und
Schwer beschrieben, und das Brett zeigt beim Wählen, wo man landen würde. Die Auflösung nennt, wer warum wie weit
zieht und welches Team folgt. Neu sind eine Kurzanleitung (einmal pro Gerät), eine Hilfe mit „Was passiert
gerade?“, ein Zeitbalken, größere Zeichenwerkzeuge und ein Siegerbildschirm. Seltene Einstellungen liegen unter
„Mehr Einstellungen“.

**Warum:** Alles sah gleich wichtig aus, die Stufen waren drei gleiche Knöpfe, und Neulinge wussten nicht, was sie
tun sollten.

**Folgen:** Texte stehen in `activityGuide.ts`, das Kopfband in `ActivityStatus.tsx`. Regeln, Punkte, Timer und
Schema sind unverändert. Der Schiedsrichter sitzt jetzt als Knopf unten auf der Seite statt schwebend.

**Geprüft:** `pnpm verify`, `e2e/activity.spec.ts` (vier Spieler), Bilder aller Rollen in Handygröße.
