import { Ban, ChevronRight, Plus, UserRound } from 'lucide-react';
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

// Direction 1 — Makarim Palace : lignes structurées blanches avec liseré statut
// à gauche pour une lecture horizontale aérée (plein écran et fenêtre flottante).
const HK_ROW_ACCENT: Record<StatutChambre, string> = {
  LIBRE_PROPRE:
    'border-l-4 border-l-emerald-600 bg-white hover:bg-[#FAF8F4]/70',
  RESERVEE: 'border-l-4 border-l-sky-600 bg-white hover:bg-[#FAF8F4]/70',
  OCCUPEE: 'border-l-4 border-l-[#1E2D6B] bg-white hover:bg-[#FAF8F4]/70',
  DEPART_PREVU: 'border-l-4 border-l-indigo-500 bg-white hover:bg-[#FAF8F4]/70',
  A_NETTOYER:
    'border-l-4 border-l-amber-500 bg-amber-50/25 hover:bg-amber-50/50',
  EN_NETTOYAGE:
    'border-l-4 border-l-violet-600 bg-violet-50/20 hover:bg-violet-50/40',
  EN_MAINTENANCE:
    'border-l-4 border-l-rose-600 bg-rose-50/25 hover:bg-rose-50/45',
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
      <div className="rounded-2xl border border-[#E6E0D4] bg-white py-12 text-center shadow-[0_2px_10px_-4px_rgba(30,45,107,0.06)]">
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
            className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[0_2px_10px_-4px_rgba(30,45,107,0.06)]"
            aria-label={floorLabel(etage)}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="h-4 w-1 rounded-full bg-[#C29B59]"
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

            <div className="divide-y divide-[#E6E0D4]/70">
              {rooms.map((room) => {
                const task = taskByRoomId.get(room.id);
                const maintenance = maintenanceByRoomId.get(room.id);
                const canCreateTask =
                  hasWrite && !task && room.statut === 'A_NETTOYER';
                const awaitingInspection = task?.statut === 'TERMINEE';

                return (
                  <div
                    key={room.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onRoomClick(room)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onRoomClick(room);
                      }
                    }}
                    className={cn(
                      'focus-visible:ring-ring/50 flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset',
                      awaitingInspection
                        ? 'border-l-4 border-l-[#C29B59] bg-[#FAF8F4]/70 hover:bg-[#FAF8F4]'
                        : HK_ROW_ACCENT[room.statut],
                    )}
                  >
                    <div className="flex min-w-[210px] items-center gap-3">
                      <div className="flex min-w-[110px] flex-col">
                        <span className="text-base font-bold tracking-tight text-[#141C2F] tabular-nums">
                          {room.numero}
                        </span>
                        <span className="text-xs text-[#535C6E]">
                          {room.roomType.nom}
                        </span>
                      </div>
                      <Badge variant={ROOM_STATUT_BADGE_VARIANT[room.statut]}>
                        {ROOM_STATUT_LABEL[room.statut]}
                      </Badge>
                    </div>

                    <div className="flex min-w-[180px] flex-1 flex-wrap items-center gap-2.5 text-xs">
                      {task && (
                        <div className="flex flex-wrap items-center gap-2">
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
                          <span className="inline-flex items-center gap-1.5 text-[#535C6E]">
                            <UserRound className="size-3.5 shrink-0 text-[#535C6E]/70" />
                            <span>
                              {task.assignedUser?.nom ?? 'Aucun agent affecté'}
                            </span>
                          </span>
                        </div>
                      )}
                      {maintenance && (
                        <div className="border-destructive/30 bg-destructive/5 text-destructive inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium">
                          <Ban className="size-3 shrink-0" />
                          <span>Bloquant · {maintenance.typePanne}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {canCreateTask && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="border-[#E6E0D4] bg-[#FAF8F4] text-[#1E2D6B] hover:border-[#1E2D6B]/40 hover:bg-[#1E2D6B] hover:text-white"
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
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-[#535C6E] hover:bg-[#1E2D6B]/5 hover:text-[#1E2D6B]"
                        onClick={(event) => {
                          event.stopPropagation();
                          onRoomClick(room);
                        }}
                      >
                        Détails
                        <ChevronRight className="size-3.5" />
                      </Button>
                    </div>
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
