import { ShieldCheck, UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { HousekeepingTask } from '../types';
import type { Room } from '../../reservations/types';
import {
  ROOM_STATUT_BADGE_VARIANT,
  ROOM_STATUT_LABEL,
  TASK_STATUT_BADGE_VARIANT,
  TASK_STATUT_LABEL,
} from '../utils/labels';

interface HousekeepingTaskRowProps {
  room: Room;
  task: HousekeepingTask;
  permissions?: string[] | null;
  onShowHistory: () => void;
  onAssign: () => void;
  onStart: () => void;
  onComplete: () => void;
  onValidate: () => void;
  onRefuse: () => void;
  onCancel: () => void;
  onReopen: () => void;
  onTaskHistory: () => void;
  disabled?: boolean;
}

export function HousekeepingTaskRow({
  room,
  task,
  permissions,
  onShowHistory,
  onAssign,
  onStart,
  onComplete,
  onValidate,
  onRefuse,
  onCancel,
  onReopen,
  onTaskHistory,
  disabled,
}: HousekeepingTaskRowProps) {
  const hasWrite = permissions?.includes('housekeeping:write');
  const hasControl = permissions?.includes('housekeeping:control');
  const hasRead = permissions?.includes('housekeeping:read');
  const awaitingInspection = task.statut === 'TERMINEE';
  const busyReason = disabled ? 'Mise à jour de la tâche en cours' : undefined;

  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_minmax(130px,auto)] items-center gap-2 border-b border-[#E6E0D4] px-4 py-3 text-sm transition-colors last:border-b-0 md:grid-cols-[80px_1fr_170px_180px] md:py-2.5',
        awaitingInspection
          ? 'border-l-4 border-l-[#C29B59] bg-[#FAF8F4]/80 hover:bg-[#FAF8F4]'
          : 'bg-white hover:bg-[#FAF8F4]/50',
      )}
    >
      <button
        type="button"
        onClick={onShowHistory}
        className="focus-visible:ring-ring rounded text-left font-bold text-[#141C2F] tabular-nums outline-none hover:text-[#1E2D6B] hover:underline focus-visible:ring-2"
        aria-label={`Voir l’historique de la chambre ${room.numero}`}
      >
        {room.numero}
      </button>
      <span className="col-start-1 row-start-2 flex flex-wrap items-center gap-2 text-xs text-[#535C6E] md:col-start-2 md:row-start-1">
        <span>{room.roomType.nom}</span>
        <Badge
          variant={TASK_STATUT_BADGE_VARIANT[task.statut]}
          className={cn(
            'text-[10px]',
            awaitingInspection &&
              'border-[#C29B59]/50 bg-[#C29B59]/15 text-[#8A672C]',
          )}
        >
          {awaitingInspection && (
            <ShieldCheck className="size-3 text-[#9A7534]" />
          )}
          {TASK_STATUT_LABEL[task.statut]}
        </Badge>
        {task.assignedUser && (
          <span className="inline-flex max-w-[140px] items-center gap-1 truncate text-xs font-medium text-[#141C2F]">
            <UserRound className="size-3 shrink-0 text-[#535C6E]/70" />
            <span className="truncate">{task.assignedUser.nom}</span>
          </span>
        )}
      </span>
      <span className="col-start-1 row-start-3 md:col-start-3 md:row-start-1">
        <Badge variant={ROOM_STATUT_BADGE_VARIANT[room.statut]}>
          {ROOM_STATUT_LABEL[room.statut]}
        </Badge>
      </span>
      <span className="col-start-2 row-span-3 row-start-1 flex flex-wrap justify-end gap-1.5 md:col-start-4 md:row-span-1">
        {task.statut === 'A_FAIRE' && hasWrite && (
          <>
            <Button
              size="sm"
              variant="outline"
              onClick={onAssign}
              disabled={disabled}
              disabledReason={busyReason}
            >
              Affecter
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={onCancel}
              disabled={disabled}
              disabledReason={busyReason}
            >
              Annuler
            </Button>
          </>
        )}
        {task.statut === 'AFFECTEE' && hasWrite && (
          <>
            <Button
              size="sm"
              variant="default"
              onClick={onStart}
              disabled={disabled}
              disabledReason={busyReason}
            >
              Démarrer
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={onAssign}
              disabled={disabled}
              disabledReason={busyReason}
            >
              Réaffecter
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={onCancel}
              disabled={disabled}
              disabledReason={busyReason}
            >
              Annuler
            </Button>
          </>
        )}
        {task.statut === 'EN_COURS' && hasWrite && (
          <Button
            size="sm"
            variant="default"
            onClick={onComplete}
            disabled={disabled}
            disabledReason={busyReason}
          >
            Terminer
          </Button>
        )}
        {task.statut === 'TERMINEE' && hasControl && (
          <>
            <Button
              size="sm"
              variant="default"
              onClick={onValidate}
              disabled={disabled}
              disabledReason={busyReason}
            >
              Valider
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={onRefuse}
              disabled={disabled}
              disabledReason={busyReason}
            >
              Refuser
            </Button>
          </>
        )}
        {task.statut === 'VALIDEE' && hasRead && (
          <Button
            size="sm"
            variant="outline"
            onClick={onTaskHistory}
            disabled={disabled}
            disabledReason={busyReason}
          >
            Historique
          </Button>
        )}
        {task.statut === 'VALIDEE' && hasControl && (
          <Button
            size="sm"
            variant="outline"
            onClick={onReopen}
            disabled={disabled}
            disabledReason={busyReason}
          >
            Réouvrir
          </Button>
        )}
        {task.statut === 'ANNULEE' && hasRead && (
          <Button
            size="sm"
            variant="outline"
            onClick={onTaskHistory}
            disabled={disabled}
            disabledReason={busyReason}
          >
            Historique
          </Button>
        )}
      </span>
    </div>
  );
}
