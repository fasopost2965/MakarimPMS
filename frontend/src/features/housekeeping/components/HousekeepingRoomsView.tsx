import { Ban, Plus, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { MaintenanceTicket } from '../../maintenance/types';
import type { Room, StatutChambre } from '../../reservations/types';
import type { HousekeepingTask } from '../types';
import {
  ROOM_STATUT_BADGE_VARIANT,
  ROOM_STATUT_LABEL,
  TASK_STATUT_BADGE_VARIANT,
  TASK_STATUT_LABEL,
  floorLabel,
} from '../utils/labels';

// Direction 1 — Makarim Palace : cartes blanches bordure sable #E6E0D4 avec
// liseré statut distinct pour une lisibilité immédiate sans surcharge pastel.
const HK_CARD_ACCENT: Record<StatutChambre, string> = {
  LIBRE_PROPRE:
    'border-[#E6E0D4] border-l-4 border-l-emerald-600 bg-white hover:border-emerald-500/70',
  RESERVEE:
    'border-[#E6E0D4] border-l-4 border-l-sky-600 bg-white hover:border-sky-500/70',
  OCCUPEE:
    'border-[#E6E0D4] border-l-4 border-l-[#1E2D6B] bg-white hover:border-[#1E2D6B]/60',
  DEPART_PREVU:
    'border-[#E6E0D4] border-l-4 border-l-indigo-500 bg-white hover:border-indigo-400',
  A_NETTOYER:
    'border-amber-300/80 border-l-4 border-l-amber-500 bg-amber-50/25 hover:border-amber-500',
  EN_NETTOYAGE:
    'border-violet-200/90 border-l-4 border-l-violet-600 bg-violet-50/20 hover:border-violet-400',
  EN_MAINTENANCE:
    'border-rose-300/80 border-l-4 border-l-rose-600 bg-rose-50/30 hover:border-rose-500',
};

export interface RoomsFloorGroup {
  etage: number | null;
  rooms: Room[];
}

interface Props {
  groupedByFloor: RoomsFloorGroup[];
  taskByRoomId: Map<number, HousekeepingTask>;
  maintenanceByRoomId: Map<number, MaintenanceTicket>;
  hasWrite: boolean;
  disabled?: boolean;
  onRoomClick: (room: Room) => void;
  onCreateTask: (room: Room) => void;
}

// DESIGN-008 — cartes cliquables groupées par étage, reprises du
// prototype PrototypeHousekeepingA : clic → RoomContextModal (géré par le
// parent, jamais un second modal chambre). Seul ajout par rapport au
// prototype (pur exploratoire, données mock) : un bouton « Créer une
// tâche » pour une chambre A_NETTOYER sans tâche active — fonctionnalité
// réelle de l'ancien écran de production (HousekeepingTaskCreateDialog),
// absente du prototype mais nécessaire pour ne pas régresser.
export function HousekeepingRoomsView({
  groupedByFloor,
  taskByRoomId,
  maintenanceByRoomId,
  hasWrite,
  disabled,
  onRoomClick,
  onCreateTask,
}: Props) {
  if (groupedByFloor.length === 0) {
    return (
      <div className="rounded-xl border border-[#E6E0D4] bg-white py-12 text-center shadow-[0_2px_10px_-4px_rgba(30,45,107,0.06)]">
        <p className="text-sm text-[#535C6E]">
          Aucune chambre ne correspond aux filtres.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {groupedByFloor.map(({ etage, rooms }) => {
        const cleanCount = rooms.filter(
          (r) => r.statut === 'LIBRE_PROPRE',
        ).length;
        const totalCount = rooms.length;
        const completionPct =
          totalCount > 0 ? Math.round((cleanCount / totalCount) * 100) : 0;

        return (
          <section
            key={etage ?? 'sans-etage'}
            className="flex flex-col gap-3"
            aria-label={floorLabel(etage)}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] pb-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-1 rounded-full bg-[#C29B59]"
                />
                <h2 className="font-serif text-sm font-semibold tracking-tight text-[#141C2F]">
                  {floorLabel(etage)}
                </h2>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-medium text-[#535C6E] tabular-nums">
                  {cleanCount}/{totalCount}{' '}
                  {cleanCount > 1 ? 'propres' : 'propre'}
                </span>
                <div
                  className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-[#E6E0D4] sm:block"
                  aria-hidden="true"
                >
                  <div
                    className="h-full rounded-full bg-[#1E2D6B] transition-all duration-300"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {rooms.map((room) => {
                const task = taskByRoomId.get(room.id);
                const maintenance = maintenanceByRoomId.get(room.id);
                const canCreateTask =
                  hasWrite && !task && room.statut === 'A_NETTOYER';
                const awaitingInspection = task?.statut === 'TERMINEE';

                return (
                  // Un <div role="button"> plutôt qu'un <button> imbriqué :
                  // ce dernier contient conditionnellement un vrai <button>
                  // (« Créer une tâche »), et un bouton interactif dans un
                  // bouton interactif est un DOM invalide (violation HTML5,
                  // constatée en QA live — casse la cible de clic et
                  // l'arbre d'accessibilité). Clavier préservé (Enter/Espace).
                  <div
                    key={room.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onRoomClick(room)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onRoomClick(room);
                      }
                    }}
                    className={cn(
                      'focus-visible:ring-ring/50 flex cursor-pointer flex-col gap-2 rounded-xl border p-3.5 text-left shadow-[0_1px_4px_-1px_rgba(20,28,47,0.06)] transition-all duration-150 hover:-translate-y-px hover:shadow-[0_6px_16px_-8px_rgba(30,45,107,0.18)] focus-visible:ring-3 focus-visible:outline-none',
                      awaitingInspection
                        ? 'border-[#C29B59] border-l-4 border-l-[#C29B59] bg-[#FAF8F4]/70 hover:border-[#C29B59]'
                        : HK_CARD_ACCENT[room.statut],
                    )}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-base font-bold tracking-tight text-[#141C2F] tabular-nums">
                        {room.numero}
                      </span>
                      <Badge variant={ROOM_STATUT_BADGE_VARIANT[room.statut]}>
                        {ROOM_STATUT_LABEL[room.statut]}
                      </Badge>
                    </div>
                    <span className="text-xs text-[#535C6E]">
                      {room.roomType.nom}
                    </span>
                    {task && (
                      <div className="flex flex-col gap-1.5 border-t border-[#E6E0D4]/80 pt-2 text-xs">
                        <Badge
                          variant={TASK_STATUT_BADGE_VARIANT[task.statut]}
                          className={cn(
                            'w-fit',
                            awaitingInspection &&
                              'border-[#C29B59]/50 bg-[#C29B59]/15 text-[#8A672C]',
                          )}
                        >
                          {TASK_STATUT_LABEL[task.statut]}
                        </Badge>
                        <span className="flex items-center gap-1 truncate text-[#535C6E]">
                          <UserRound className="size-3 shrink-0 text-[#535C6E]/70" />
                          <span className="truncate">
                            {task.assignedUser?.nom ?? 'Aucun agent affecté'}
                          </span>
                        </span>
                      </div>
                    )}
                    {maintenance && (
                      <div className="border-destructive/30 text-destructive flex items-center gap-1 border-t pt-2 text-xs font-medium">
                        <Ban className="size-3 shrink-0" />
                        <span className="truncate">
                          Bloquant · {maintenance.typePanne}
                        </span>
                      </div>
                    )}
                    {canCreateTask && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-auto border-[#E6E0D4] bg-[#FAF8F4] text-[#1E2D6B] hover:border-[#1E2D6B]/40 hover:bg-[#1E2D6B] hover:text-white"
                        disabled={disabled}
                        disabledReason={
                          disabled
                            ? 'Une action est déjà en cours sur une tâche'
                            : undefined
                        }
                        onClick={(event) => {
                          event.stopPropagation();
                          onCreateTask(room);
                        }}
                      >
                        <Plus className="size-3.5" />
                        Créer une tâche
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
