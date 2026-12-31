import { Ban, Brush, Feather, Lightbulb, MapPinned, Moon, CircleHelp, VenetianMask, Grid3x3, type LucideIcon } from 'lucide-react';
import { MIN_PLAYERS as ACTIVITY_MIN } from '../games/activityLogic';
import { MIN_PLAYERS as FINTO_MIN } from '../games/fintoLogic';
import { MIN_PLAYERS as TABU_MIN } from '../games/tabuLogic';
import { MIN_PEOPLE as WERWOLF_MIN } from '../games/werwolfLogic';

export interface GameInfo {
    key: string;
    title: string;
    desc: string;
    /** Ab wie vielen Leuten es Sinn ergibt, Gäste ohne Handy zählen mit. Nur Anzeige, gesperrt wird im Setup. */
    minPlayers: number;
    icon: LucideIcon;
    /** Kachelfläche und Symbol in der Farbe des Spiels. */
    tile: string;
    ink: string;
}

/** Der Spielekatalog der Lobby, in Anzeigereihenfolge. */
export const GAMES: GameInfo[] = [
    { key: 'STADT_LAND_FLUSS', title: 'Stadt Land Fluss', desc: 'Wörter finden gegen die Zeit', minPlayers: 2, icon: MapPinned, tile: 'bg-purple-500/20', ink: 'text-purple-300' },
    { key: 'CODENAMES', title: 'Codenames', desc: 'Finde alle Agenten deines Teams', minPlayers: 4, icon: Grid3x3, tile: 'bg-red-500/20', ink: 'text-red-300' },
    { key: 'WERWOLF', title: 'Werwolf', desc: 'Das Dorf schläft, die Wölfe nicht', minPlayers: WERWOLF_MIN, icon: Moon, tile: 'bg-indigo-500/25', ink: 'text-indigo-300' },
    { key: 'WER_BIN_ICH', title: 'Wer bin ich?', desc: 'Errate, was auf deiner Stirn steht', minPlayers: 2, icon: CircleHelp, tile: 'bg-yellow-500/15', ink: 'text-yellow-300' },
    { key: 'IMPOSTER', title: 'Imposter', desc: 'Einer kennt das Wort nicht', minPlayers: 3, icon: VenetianMask, tile: 'bg-emerald-500/20', ink: 'text-emerald-300' },
    { key: 'FINTO', title: 'Finto', desc: 'Lüg so, dass es echt klingt', minPlayers: FINTO_MIN, icon: Feather, tile: 'bg-pink-500/20', ink: 'text-pink-300' },
    { key: 'ACTIVITY', title: 'Activity', desc: 'Zeichnen, Pantomime, Erklären', minPlayers: ACTIVITY_MIN, icon: Brush, tile: 'bg-orange-500/20', ink: 'text-orange-300' },
    { key: 'TABU', title: 'Tabu', desc: 'Erklären ohne verbotene Wörter', minPlayers: TABU_MIN, icon: Ban, tile: 'bg-cyan-500/20', ink: 'text-cyan-300' },
    { key: 'JEOPARDY', title: 'Jeopardy', desc: 'Quiz mit Punktebrett und Buzzer', minPlayers: 2, icon: Lightbulb, tile: 'bg-amber-500/15', ink: 'text-amber-300' },
];

export const gameTitle = (key: string | null) => GAMES.find((game) => game.key === key)?.title;
