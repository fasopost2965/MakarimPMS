import { Clock, ShieldCheck, UserRound } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { HousekeepingTask } from '../types';
import { ORIGINE_LABEL, formatTime } from '../utils/labels';
import { HousekeepingTaskActions } from './HousekeepingTaskActions';

interface Props {
  tasks: HousekeepingTask[];
  permissions?: string[] | null;
  updatingTaskId: number | null;
  onValidate: (task: HousekeepingTask) => void;
  onRefuse: (task: HousekeepingTask) => void;
  onTaskHistory: (task: HousekeepingTask) => void;
}

const noop = () => {};

// DESIGN-008 — bandeau « Contrôle gouvernante » repris du prototype
// PrototypeHousekeepingA : toujours visible dès qu'une tâche TERMINEE
// existe (jamais caché derrière un clic), quelle que soit la vue active
// (mission §8 du prototype). Réutilise HousekeepingTaskActions — statut
// des tâches ici toujours TERMINEE, donc seuls Valider/Refuser [control]
// et Historique [read] peuvent s'afficher.
export function HousekeepingControlQueue({
  tasks,
  permissions,
  updatingTaskId,
  onValidate,
  onRefuse,
  onTaskHistory,
}: Props) {
  if (tasks.length === 0) return null;

  return (
    <Card className="overflow-hidden border-[#C29B59]/60 bg-[#FAF8F4] shadow-[0_6px_20px_-10px_rgba(194,155,89,0.35)]">
      <div className="h-1 w-full bg-[#C29B59]" aria-hidden="true" />
      <CardContent className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-[#C29B59]/40 bg-[#C29B59]/15 text-[#9A7534]"
            >
              <ShieldCheck className="size-4" />
            </span>
            <h2 className="font-serif text-base font-semibold tracking-tight text-[#141C2F] tabular-nums">
              Contrôle gouvernante — {tasks.length}{' '}
              {tasks.length > 1 ? 'chambres' : 'chambre'} en attente
            </h2>
          </div>
          <span className="rounded-full border border-[#C29B59]/40 bg-white px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#8A672C] uppercase">
            Inspection requise
          </span>
        </div>
        <div className="flex flex-col gap-2">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E6E0D4] border-l-4 border-l-[#C29B59] bg-white px-3.5 py-2.5 shadow-[0_1px_4px_-1px_rgba(20,28,47,0.05)]"
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#141C2F] tabular-nums">
                    Chambre {task.room.numero}
                  </span>
                  <Badge
                    variant={
                      task.origine === 'REPRISE' ? 'warning' : 'secondary'
                    }
                    className="text-[11px]"
                  >
                    {ORIGINE_LABEL[task.origine]}
                  </Badge>
                </div>
                <span className="flex items-center gap-1.5 text-xs text-[#535C6E]">
                  <UserRound className="size-3.5 text-[#C29B59]" />
                  Agent :{' '}
                  <strong className="font-medium text-[#141C2F]">
                    {task.assignedUser?.nom ?? 'Aucun agent affecté'}
                  </strong>
                </span>
                <span className="flex items-center gap-1.5 text-xs text-[#535C6E] tabular-nums">
                  <Clock className="size-3.5 text-[#535C6E]/70" />
                  Terminée à {formatTime(task.completedAt)}
                </span>
              </div>
              <HousekeepingTaskActions
                task={task}
                permissions={permissions}
                disabled={updatingTaskId === task.id}
                onAssign={noop}
                onStart={noop}
                onComplete={noop}
                onValidate={() => onValidate(task)}
                onRefuse={() => onRefuse(task)}
                onCancel={noop}
                onReopen={noop}
                onTaskHistory={() => onTaskHistory(task)}
                historyLabel="Historique"
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
