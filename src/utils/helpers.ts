// generateLobbyCode() ist mit Phase 0b entfallen: Codes vergibt jetzt
// public.gen_lobby_code() in der Datenbank, vierstellig aus [A-Z2-9]
// ohne I/O/0/1.

export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split('');

export const getRandomLetter = (): string => ALPHABET[Math.floor(Math.random() * ALPHABET.length)];

/**
 * "vor 3 Std." fuer die Freundesliste. Bewusst per Hand statt mit einer
 * Zusatzbibliothek: es sind vier Faelle, und Intl.RelativeTimeFormat
 * braeuchte trotzdem die Auswahl der passenden Einheit.
 */
export const relativeTimeDe = (iso: string | null | undefined): string => {
  if (!iso) return 'unbekannt';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs)) return 'unbekannt';

  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;

  const std = Math.floor(min / 60);
  if (std < 24) return `vor ${std} Std.`;

  const tage = Math.floor(std / 24);
  if (tage < 30) return tage === 1 ? 'vor 1 Tag' : `vor ${tage} Tagen`;
  return 'vor längerer Zeit';
};

export const shuffleArray = <T>(array: readonly T[]): T[] => {
  const newArr = [...array];
  for (let i = newArr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
  }
  return newArr;
};