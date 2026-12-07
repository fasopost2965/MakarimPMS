import {
  Activity,
  CalendarRange,
  KeyRound,
  Sparkles,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import type { Tab } from '@/App';

export type FloatingModuleId =
  | 'restaurant'
  | 'checkin'
  | 'reservations'
  | 'housekeeping'
  | 'my-activity';

export interface FloatingModuleMeta {
  id: FloatingModuleId;
  title: string;
  shortTitle: string;
  description: string;
  icon: LucideIcon;
  tab: Tab;
  requiredPermission?: string;
}

export const FLOATING_MODULES: FloatingModuleMeta[] = [
  {
    id: 'restaurant',
    title: 'Restaurant & Room Service',
    shortTitle: 'Restaurant',
    description: 'Prise de commande, table terrasse & room service',
    icon: UtensilsCrossed,
    tab: 'restaurant',
    requiredPermission: 'restaurant:write',
  },
  {
    id: 'checkin',
    title: 'Check-in & séjours',
    shortTitle: 'Check-in',
    description: 'Arrivées, départs et gestion des séjours en cours',
    icon: KeyRound,
    tab: 'checkin',
    requiredPermission: 'checkin:read',
  },
  {
    id: 'reservations',
    title: 'Réservations',
    shortTitle: 'Réservations',
    description: 'Planning et création rapide de réservations',
    icon: CalendarRange,
    tab: 'reservations',
    requiredPermission: 'reservations:read',
  },
  {
    id: 'housekeeping',
    title: 'Housekeeping',
    shortTitle: 'Housekeeping',
    description: 'État des chambres et suivi des étages',
    icon: Sparkles,
    tab: 'housekeeping',
    requiredPermission: 'housekeeping:read',
  },
  {
    id: 'my-activity',
    title: 'Mon activité',
    shortTitle: 'Mon activité',
    description: 'Suivi personnel de vos actions et de votre quart',
    icon: Activity,
    tab: 'my-activity',
    requiredPermission: undefined,
  },
];

export const FLOATING_MODULE_MAP: Record<FloatingModuleId, FloatingModuleMeta> =
  Object.fromEntries(FLOATING_MODULES.map((m) => [m.id, m])) as Record<
    FloatingModuleId,
    FloatingModuleMeta
  >;

export function getPermittedFloatingModules(
  permissions: string[] | null,
): FloatingModuleMeta[] {
  if (permissions === null) return [];
  return FLOATING_MODULES.filter(
    (mod) =>
      !mod.requiredPermission || permissions.includes(mod.requiredPermission),
  );
}
