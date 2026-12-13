import { ShieldCheck, UserRound, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { MaintenanceTicket } from '../../maintenance/types';
import type { HousekeepingTask } from '../types';
import {
  ORIGINE_LABEL,
  TASK_STATUT_BADGE_VARIANT,
  TASK_STATUT_LABEL,
  formatTime,
} from '../utils/labels';
import { HousekeepingTaskActions } from './HousekeepingTaskActions';

interface Props {
  tasks: HousekeepingTask[];
  maintenanceByRoomId: Map<number, MaintenanceTicket>;
  permissions?: string[] | null;
  updatingTaskId: number | null;
  onAssign: (task: HousekeepingTask) => void;
  onStart: (task: HousekeepingTask) => void;
  onComplete: (task: HousekeepingTask) => void;
  onValidate: (task: HousekeepingTask) => void;
  onRefuse: (task: HousekeepingTask) => void;
  onCancel: (task: HousekeepingTask) => void;
  onReopen: (task: HousekeepingTask) => void;
  onTaskHistory: (task: HousekeepingTask) => void;
}

// DESIGN-008 — table dense reprise du prototype PrototypeHousekeepingA,
// mais avec de vraies actions RBAC-gated (HousekeepingTaskActions) au lieu
// des boutons désactivés du prototype (celui-ci n'appelait jamais aucune
// mutation par construction — voir son commentaire d'isolation).
export function HousekeepingTasksView({
  tasks,
  maintenanceByRoomId,
  permissions,
  updatingTaskId,
  onAssign,
  onStart,
  onComplete,
  onValidate,
  onRefuse,
  onCancel,
  onReopen,
  onTaskHistory,
}: Props) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <table className="w-full min-w-[1100px] text-sm">
        <thead>
          <tr className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold tracking-wider text-[#535C6E] uppercase">
            <th className="px-3.5 py-2.5 text-left">Chambre</th>
            <th className="px-3.5 py-2.5 text-left">Étage</th>
            <th className="px-3.5 py-2.5 text-left">Origine</th>
            <th className="px-3.5 py-2.5 text-left">Statut</th>
            <th className="px-3.5 py-2.5 text-left">Agent</th>
            <th className="px-3.5 py-2.5 text-left">Affectée</th>
            <th className="px-3.5 py-2.5 text-left">Démarrée</th>
            <th className="px-3.5 py-2.5 text-left">Terminée</th>
            <th className="px-3.5 py-2.5 text-left">Maintenance</th>
            <th className="px-3.5 py-2.5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const maintenance = maintenanceByRoomId.get(task.roomId);
            const disabled = updatingTaskId === task.id;
            const awaitingInspection = task.statut === 'TERMINEE';
            return (
              <tr
                key={task.id}
                className={cn(
                  'border-b border-[#E6E0D4]/70 transition-colors last:border-b-0',
                  awaitingInspection
                    ? 'bg-[#FAF8F4]/80 hover:bg-[#FAF8F4]'
                    : 'hover:bg-[#FAF8F4]/40',
                )}
              >
                <td
                  className={cn(
                    'px-3.5 py-2.5 font-bold text-[#141C2F] tabular-nums',
                    awaitingInspection && 'border-l-4 border-l-[#C29B59]',
                  )}
                >
                  {task.room.numero}
                </td>
                <td className="px-3.5 py-2.5 text-[#535C6E] tabular-nums">
                  {task.room.etage != null
                    ? task.room.etage === 0
                      ? 'RDC'
                      : task.room.etage === 1
                        ? '1er étage'
                        : `${task.room.etage}e étage`
                    : '—'}
                </td>
                <td className="px-3.5 py-2.5">
                  <Badge
                    variant={
                      task.origine === 'REPRISE' ? 'warning' : 'secondary'
                    }
                    className="text-[11px]"
                  >
                    {ORIGINE_LABEL[task.origine]}
                  </Badge>
                </td>
                <td className="px-3.5 py-2.5">
                  <Badge
                    variant={TASK_STATUT_BADGE_VARIANT[task.statut]}
                    className={cn(
                      awaitingInspection &&
                        'border-[#C29B59]/50 bg-[#C29B59]/15 text-[#8A672C]',
                    )}
                  >
                    {awaitingInspection && (
                      <ShieldCheck className="size-3 text-[#9A7534]" />
                    )}
                    {TASK_STATUT_LABEL[task.statut]}
                  </Badge>
                </td>
                <td className="px-3.5 py-2.5">
                  {task.assignedUser ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#141C2F]">
                      <UserRound className="size-3.5 text-[#535C6E]/70" />
                      {task.assignedUser.nom}
                    </span>
                  ) : (
                    <span className="text-xs text-[#535C6E] italic">
                      Non affecté
                    </span>
                  )}
                </td>
                <td className="px-3.5 py-2.5 text-[#535C6E] tabular-nums">
                  {formatTime(task.assignedAt)}
                </td>
                <td className="px-3.5 py-2.5 text-[#535C6E] tabular-nums">
                  {formatTime(task.startedAt)}
                </td>
                <td className="px-3.5 py-2.5 text-[#535C6E] tabular-nums">
                  {formatTime(task.completedAt)}
                </td>
                <td className="px-3.5 py-2.5">
                  {maintenance ? (
                    <span className="text-destructive inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium">
                      <Wrench className="size-3" />
                      Bloquant
                    </span>
                  ) : (
                    <span className="text-[#535C6E]/50">—</span>
                  )}
                </td>
                <td className="px-3.5 py-2.5 text-right">
                  <HousekeepingTaskActions
                    task={task}
                    permissions={permissions}
                    disabled={disabled}
                    onAssign={() => onAssign(task)}
                    onStart={() => onStart(task)}
                    onComplete={() => onComplete(task)}
                    onValidate={() => onValidate(task)}
                    onRefuse={() => onRefuse(task)}
                    onCancel={() => onCancel(task)}
                    onReopen={() => onReopen(task)}
                    onTaskHistory={() => onTaskHistory(task)}
                    hideControlActions
                  />
                </td>
              </tr>
            );
          })}
          {tasks.length === 0 && (
            <tr>
              <td
                colSpan={10}
                className="px-3.5 py-12 text-center text-sm text-[#535C6E]"
              >
                Aucune tâche ne correspond aux filtres.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
