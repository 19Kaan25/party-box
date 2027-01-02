import type { ReactNode } from 'react';
import HoldCard from '../components/HoldCard';
import type { Role, Rules } from './werwolfLogic';
import { roleInfo } from './werwolfRoles';

/** Bei jeder Rolle dieselben Farben: Eine rote Karte sähe man vom Nachbarplatz aus. */
export function RoleFace({ role, rules, children }: { role: Role; rules: Rules; children?: ReactNode }) {
    const { name, description } = roleInfo(role, rules);
    return (
        <div className="space-y-3">
            <h3 className="font-display text-3xl font-extrabold text-white">{name}</h3>
            <p className="text-lg leading-relaxed text-slate-200">{description}</p>
            {children}
        </div>
    );
}

export function HoldRoleCard({ label, role, rules, children }: { label: string; role: Role; rules: Rules; children?: ReactNode }) {
    return <HoldCard label={label}><RoleFace role={role} rules={rules}>{children}</RoleFace></HoldCard>;
}
