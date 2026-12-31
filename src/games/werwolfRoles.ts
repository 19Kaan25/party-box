import { WERWOLF_ROLES } from '../constants/gameData';
import type { Role, Rules } from './werwolfLogic';

interface RoleInfo { id: Role; name: string; color: string; bg: string; short: string; description: string; from?: number }
export const ROLES = WERWOLF_ROLES as Record<Role, RoleInfo>;

/** Rolle mit Texten, die zu den Sonderregeln passen. Karte, Einführung und Einstellungen lesen nur von hier. */
export function roleInfo(role: Role, rules: Rules): RoleInfo {
    const info = ROLES[role];
    if (role === 'SEHERIN' && rules.seerExactRole) {
        return {
            ...info,
            short: 'Zeigt jede Nacht auf eine Person und erfährt ihre genaue Rolle.',
            description: 'Zeige jede Nacht auf eine Person. Der Erzähler zeigt dir stumm ihre genaue Rolle. Nutze dein Wissen, ohne dich sofort zu verraten.',
        };
    }
    if (role === 'HEXE') {
        return {
            ...info,
            short: info.short + (rules.witchOnePotion ? ' Sie darf nur einen Trank pro Nacht nehmen.' : ''),
            description: info.description + (rules.witchOnePotion ? ' Pro Nacht geht nur ein Trank.' : '') + (rules.witchSelfHeal ? '' : ' Dich selbst kannst du nicht retten.'),
        };
    }
    return info;
}
