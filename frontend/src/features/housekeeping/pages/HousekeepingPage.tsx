import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brush,
  Building2,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { cn } from '@/lib/utils';
import {
  listRooms,
  listHousekeepingTasks,
  assignHousekeepingTask,
  startHousekeepingTask,
  completeHousekeepingTask,
  validateHousekeepingTask,
  refuseHousekeepingTask,
  cancelHousekeepingTask,
  reopenHousekeepingTask,
  createHousekeepingTask,
  reportIncident,
} from '../api';
import { listTickets } from '../../maintenance/api';
import { me } from '../../auth/api';
import { RoomContextModal } from '../../dashboard/components/RoomContextModal';
import type { DashboardTarget } from '../../dashboard/pages/DashboardPage';
import { HousekeepingControlQueue } from '../components/HousekeepingControlQueue';
import {
  HousekeepingToolbar,
  ALL_FILTER,
  NO_FLOOR_FILTER,
  type HousekeepingViewMode,
} from '../components/HousekeepingToolbar';
import { HousekeepingRoomsView } from '../components/HousekeepingRoomsView';
import { HousekeepingTasksView } from '../components/HousekeepingTasksView';
import { HousekeepingAssignmentDialog } from '../components/HousekeepingAssignmentDialog';
import { HousekeepingReasonDialog } from '../components/HousekeepingReasonDialog';
import { HousekeepingTaskCreateDialog } from '../components/HousekeepingTaskCreateDialog';
import { HousekeepingTaskHistoryDialog } from '../components/HousekeepingTaskHistoryDialog';
import { HousekeepingIncidentDialog } from '../components/HousekeepingIncidentDialog';
import type { Room } from '../../reservations/types';
import type { MaintenanceTicket } from '../../maintenance/types';
import type { HousekeepingTask } from '../types';

type LoadMode = 'initial' | 'refresh' | 'status-update';

export interface HousekeepingNavigationIntent {
  entityType?: string;
  entityId?: number;
  nonce?: number;
}

function formatFloorPillLabel(etage: number | null): string {
  if (etage === null) return 'Sans étage';
  if (etage === 0) return 'Rez-de-chaussée';
  if (etage === 1) return '1er étage';
  if (etage < 0) return `Sous-sol ${Math.abs(etage)}`;
  return `${etage}e étage`;
}

export function HousekeepingPage({
  permissions,
  onNavigate,
  navigationIntent,
  onClearNavigationIntent,
}: {
  permissions?: string[] | null;
  onNavigate?: (target: DashboardTarget) => void;
  navigationIntent?: HousekeepingNavigationIntent | null;
  onClearNavigationIntent?: () => void;
}) {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [tasks, setTasks] = useState<HousekeepingTask[]>([]);
  const [maintenanceTickets, setMaintenanceTickets] = useState<
    MaintenanceTicket[]
  >([]);

  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsLoadError, setRoomsLoadError] = useState<string | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingTaskId, setUpdatingTaskId] = useState<number | null>(null);

  const [view, setView] = useState<HousekeepingViewMode>('chambres');
  const [search, setSearch] = useState('');
  const [floorFilter, setFloorFilter] = useState(ALL_FILTER);
  const [agentFilter, setAgentFilter] = useState(ALL_FILTER);
  const [statutFilter, setStatutFilter] = useState(ALL_FILTER);

  const requestSequence = useRef(0);

  // Modales
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [createRoom, setCreateRoom] = useState<Room | null>(null);
  const [assignTask, setAssignTask] = useState<HousekeepingTask | null>(null);
  const [reasonTask, setReasonTask] = useState<{
    task: HousekeepingTask;
    action: 'validate' | 'refuse' | 'cancel' | 'reopen';
  } | null>(null);
  // Une erreur précédente ne doit pas apparaître à l'ouverture d'une fenêtre.
  function openReason(
    task: HousekeepingTask,
    action: 'validate' | 'refuse' | 'cancel' | 'reopen',
  ) {
    setActionError(null);
    setReasonTask({ task, action });
  }
  const [historyTask, setHistoryTask] = useState<HousekeepingTask | null>(null);
  // Identité de l'utilisateur connecté : sert uniquement à expliquer d'avance
  // la règle « le contrôleur ne peut pas être l'agent affecté » (le serveur
  // reste l'arbitre). En cas d'échec, aucune pré-vérification n'est faite.
  const [meId, setMeId] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    me()
      .then((u) => {
        if (!cancelled) setMeId(u.id);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const [incidentDialogOpen, setIncidentDialogOpen] = useState(false);
  const [incidentSubmitting, setIncidentSubmitting] = useState(false);
  const [incidentError, setIncidentError] = useState<string | null>(null);

  const hasRead = permissions?.includes('housekeeping:read');
  const hasWrite = permissions?.includes('housekeeping:write') ?? false;
  const hasReportIncident =
    permissions?.includes('housekeeping:report-incident') ?? false;
  const hasMaintenanceRead = permissions?.includes('maintenance:read');

  const loadData = useCallback(
    async (mode: LoadMode) => {
      const requestId = ++requestSequence.current;

      if (mode === 'initial') {
        setRoomsLoading(true);
        setRoomsLoadError(null);
      } else if (mode === 'refresh') {
        setRefreshing(true);
        setRefreshError(null);
      }

      const roomsPromise = listRooms()
        .then((res) => {
          if (requestId === requestSequence.current) setRooms(res);
        })
        .catch((err) => {
          if (requestId === requestSequence.current) {
            const msg =
              err instanceof Error
                ? err.message
                : 'Erreur de chargement des chambres';
            if (mode === 'initial') setRoomsLoadError(msg);
            else throw new Error(`Chambres: ${msg}`);
          }
        });

      const tasksPromise = hasRead
        ? listHousekeepingTasks({ active: true, limit: 100 })
            .then((res) => {
              if (requestId === requestSequence.current) setTasks(res.data);
            })
            .catch((err) => {
              if (requestId === requestSequence.current) {
                const msg =
                  err instanceof Error
                    ? err.message
                    : 'Erreur de chargement des tâches';
                if (mode !== 'initial') throw new Error(`Tâches: ${msg}`);
              }
            })
        : Promise.resolve();

      const maintenancePromise = hasMaintenanceRead
        ? listTickets({ ouvert: true })
            .then((res) => {
              if (requestId === requestSequence.current)
                setMaintenanceTickets(res);
            })
            .catch(() => {
              // Consultatif uniquement (mission : jamais d'erreur bloquante
              // si maintenance:read est absente ou en échec) — le badge
              // « Bloquant » disparaît simplement.
            })
        : Promise.resolve();

      try {
        await Promise.all([roomsPromise, tasksPromise, maintenancePromise]);
        if (requestId === requestSequence.current) setLastUpdatedAt(new Date());
      } catch (err) {
        if (requestId === requestSequence.current && mode === 'refresh') {
          setRefreshError(
            err instanceof Error
              ? err.message
              : 'Erreur lors du rafraîchissement',
          );
        }
      } finally {
        if (requestId === requestSequence.current) {
          if (mode === 'initial') setRoomsLoading(false);
          if (mode === 'refresh') setRefreshing(false);
        }
      }
    },
    [hasRead, hasMaintenanceRead],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData('initial');
    }, 0);
    return () => {
      requestSequence.current += 1;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const taskByRoomId = useMemo(() => {
    const map = new Map<number, HousekeepingTask>();
    for (const t of tasks) {
      if (t.activeRoomKey !== null) map.set(t.roomId, t);
    }
    return map;
  }, [tasks]);

  const maintenanceByRoomId = useMemo(() => {
    const map = new Map<number, MaintenanceTicket>();
    for (const ticket of maintenanceTickets) {
      if (ticket.roomId !== null && ticket.bloqueVente) {
        map.set(ticket.roomId, ticket);
      }
    }
    return map;
  }, [maintenanceTickets]);

  const floors = useMemo(
    () =>
      [...new Set(rooms.map((r) => r.etage ?? null))].sort(
        (a, b) => (a ?? Infinity) - (b ?? Infinity),
      ),
    [rooms],
  );

  const agents = useMemo(() => {
    const map = new Map<number, string>();
    for (const t of tasks) {
      if (t.assignedUser) map.set(t.assignedUser.id, t.assignedUser.nom);
    }
    return [...map.entries()];
  }, [tasks]);

  const matchesFloor = useCallback(
    (etage: number | null | undefined) => {
      if (floorFilter === ALL_FILTER) return true;
      if (floorFilter === NO_FLOOR_FILTER) {
        return etage === null || etage === undefined;
      }
      return String(etage ?? '') === floorFilter;
    },
    [floorFilter],
  );

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('fr-FR');
    return rooms.filter((room) => {
      const matchesSearch =
        q.length === 0 || room.numero.toLocaleLowerCase('fr-FR').includes(q);
      const task = taskByRoomId.get(room.id);
      const matchesAgent =
        agentFilter === ALL_FILTER ||
        (task?.assignedUser && String(task.assignedUser.id) === agentFilter);
      const matchesStatut =
        statutFilter === ALL_FILTER || room.statut === statutFilter;
      return (
        matchesSearch &&
        matchesFloor(room.etage) &&
        matchesAgent &&
        matchesStatut
      );
    });
  }, [search, agentFilter, statutFilter, rooms, taskByRoomId, matchesFloor]);

  const groupedByFloor = useMemo(() => {
    const map = new Map<number | null, Room[]>();
    for (const room of filteredRooms) {
      const key = room.etage ?? null;
      const bucket = map.get(key);
      if (bucket) bucket.push(room);
      else map.set(key, [room]);
    }
    return [...map.entries()]
      .sort(([a], [b]) => (a ?? Infinity) - (b ?? Infinity))
      .map(([etage, list]) => ({
        etage,
        rooms: list
          .slice()
          .sort((a, b) =>
            a.numero.localeCompare(b.numero, undefined, { numeric: true }),
          ),
      }));
  }, [filteredRooms]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('fr-FR');
    return tasks
      .filter((t) => {
        const matchesSearch =
          q.length === 0 ||
          t.room.numero.toLocaleLowerCase('fr-FR').includes(q);
        const matchesAgent =
          agentFilter === ALL_FILTER ||
          (t.assignedUser && String(t.assignedUser.id) === agentFilter);
        const matchesStatut =
          statutFilter === ALL_FILTER || t.room.statut === statutFilter;
        return (
          matchesSearch &&
          matchesFloor(t.room.etage) &&
          matchesAgent &&
          matchesStatut
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [search, agentFilter, statutFilter, tasks, matchesFloor]);

  const controlQueue = useMemo(
    () => tasks.filter((t) => t.statut === 'TERMINEE'),
    [tasks],
  );

  const kpis = useMemo(() => {
    const propres = rooms.filter((r) => r.statut === 'LIBRE_PROPRE').length;
    const aNettoyer = rooms.filter((r) => r.statut === 'A_NETTOYER').length;
    const enNettoyage = rooms.filter((r) => r.statut === 'EN_NETTOYAGE').length;
    const horsService = rooms.filter(
      (r) => r.statut === 'EN_MAINTENANCE',
    ).length;
    const enCours = tasks.filter((t) => t.statut === 'EN_COURS').length;
    const propresPct =
      rooms.length > 0 ? Math.round((propres / rooms.length) * 100) : 0;
    return {
      propres,
      aNettoyer,
      enNettoyage,
      horsService,
      enCours,
      propresPct,
    };
  }, [rooms, tasks]);

  useEffect(() => {
    if (
      !navigationIntent ||
      typeof navigationIntent.entityId !== 'number' ||
      rooms.length === 0
    ) {
      return;
    }
    if (navigationIntent.entityType === 'room') {
      const targetRoom = rooms.find((r) => r.id === navigationIntent.entityId);
      if (targetRoom) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSelectedRoom(targetRoom);
        onClearNavigationIntent?.();
      }
    } else if (navigationIntent.entityType === 'housekeeping_task') {
      const targetTask = tasks.find((t) => t.id === navigationIntent.entityId);
      if (targetTask) {
        setView('taches');
        setHistoryTask(targetTask);
        onClearNavigationIntent?.();
      }
    }
  }, [navigationIntent, rooms, tasks, onClearNavigationIntent]);

  // Actions
  async function performAction(
    taskId: number,
    actionFn: () => Promise<unknown>,
    successCallback?: () => void,
  ) {
    setActionError(null);
    setUpdatingTaskId(taskId);
    try {
      await actionFn();
      if (successCallback) successCallback();
      await loadData('status-update');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur inattendue');
    } finally {
      setUpdatingTaskId(null);
    }
  }

  const handleStart = (task: HousekeepingTask) =>
    performAction(task.id, () => startHousekeepingTask(task.id));
  const handleComplete = (task: HousekeepingTask) =>
    performAction(task.id, () => completeHousekeepingTask(task.id));

  const handleCreateConfirm = (roomId: number, motif: string) => {
    performAction(
      -1,
      () => createHousekeepingTask({ roomId, motif }),
      () => setCreateRoom(null),
    );
  };

  const handleAssignConfirm = (
    taskId: number,
    assignedUserId: number | null,
    motif?: string,
  ) => {
    performAction(
      taskId,
      () => assignHousekeepingTask(taskId, { assignedUserId, motif }),
      () => setAssignTask(null),
    );
  };

  const handleReasonConfirm = (motif: string) => {
    if (!reasonTask) return;
    const { task, action } = reasonTask;
    let actionPromise: Promise<unknown>;
    switch (action) {
      case 'validate':
        actionPromise = validateHousekeepingTask(task.id, { motif });
        break;
      case 'refuse':
        actionPromise = refuseHousekeepingTask(task.id, { motif });
        break;
      case 'cancel':
        actionPromise = cancelHousekeepingTask(task.id, { motif });
        break;
      case 'reopen':
        actionPromise = reopenHousekeepingTask(task.id, { motif });
        break;
    }
    performAction(
      task.id,
      () => actionPromise,
      () => setReasonTask(null),
    );
  };

  async function handleIncidentConfirm(input: {
    roomId: number;
    typePanne: string;
    priorite?: MaintenanceTicket['priorite'];
  }) {
    setIncidentError(null);
    setIncidentSubmitting(true);
    try {
      await reportIncident(input);
      setIncidentDialogOpen(false);
      await loadData('status-update');
    } catch (err) {
      setIncidentError(
        err instanceof Error ? err.message : 'Erreur inattendue',
      );
    } finally {
      setIncidentSubmitting(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-auto bg-[#FAF8F4]/50">
      <div className="mx-auto flex w-full max-w-[1700px] flex-col gap-5 p-4 sm:p-6">
        <header className="flex shrink-0 flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-[#E6E0D4] pb-4">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-0.5 w-6 rounded-full bg-[#C29B59]"
              />
              <p className="text-[11px] font-semibold tracking-widest text-[#7B5E2A] uppercase">
                Exploitation hôtel · Gouvernance
              </p>
            </div>
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="truncate font-serif text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-[28px]">
                Gouvernante &amp; Étages
              </h1>
              <p className="text-xs text-[#535C6E] first-letter:uppercase">
                {new Date().toLocaleDateString('fr-FR', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {lastUpdatedAt && (
              <p
                className="text-xs text-[#535C6E] tabular-nums"
                aria-live="polite"
              >
                Dernière mise à jour réussie :{' '}
                {lastUpdatedAt.toLocaleString('fr-FR', {
                  dateStyle: 'short',
                  timeStyle: 'medium',
                })}
              </p>
            )}
            {hasReportIncident && (
              <Button
                type="button"
                variant="outline"
                className="border-[#E6E0D4] bg-white text-[#141C2F] hover:border-[#C29B59]/70 hover:bg-[#FAF8F4]"
                onClick={() => setIncidentDialogOpen(true)}
              >
                <AlertTriangle className="size-3.5 text-[#C29B59]" />
                Signaler un incident
              </Button>
            )}
            <Button
              type="button"
              variant="default"
              className="gap-2"
              onClick={() => void loadData('refresh')}
              disabled={refreshing}
              disabledReason={
                refreshing ? 'Actualisation des données en cours' : undefined
              }
            >
              <RefreshCw
                className={refreshing ? 'size-4 animate-spin' : 'size-4'}
              />
              {refreshing ? 'Actualisation…' : 'Actualiser'}
            </Button>
          </div>
        </header>

        {actionError && !reasonTask && !assignTask && !createRoom && (
          <p className="text-destructive text-sm" role="alert">
            {actionError}
          </p>
        )}
        {refreshError && (
          <div
            className="border-destructive/40 bg-destructive/5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3.5"
            role="alert"
          >
            <p className="text-destructive text-sm">
              Échec de l’actualisation : {refreshError}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void loadData('refresh')}
              disabled={refreshing}
              disabledReason={
                refreshing ? 'Actualisation des données en cours' : undefined
              }
            >
              Réessayer l’actualisation
            </Button>
          </div>
        )}

        {roomsLoading ? (
          <p className="text-muted-foreground text-sm" role="status">
            Chargement des données…
          </p>
        ) : roomsLoadError ? (
          <ErrorState
            title="Impossible de charger les chambres"
            description={roomsLoadError}
            onRetry={() => void loadData('initial')}
          />
        ) : (
          <>
            <div
              className="grid grid-cols-2 gap-4 md:grid-cols-4"
              aria-label="Indicateurs housekeeping"
            >
              <KpiCard
                label="Propres prêtes"
                value={String(kpis.propres)}
                hint={`${kpis.propresPct} % du parc prêt à la vente`}
                icon={CheckCircle2}
                tone="success"
                progress={kpis.propresPct}
                onClick={() =>
                  setStatutFilter((cur) =>
                    cur === 'LIBRE_PROPRE' ? ALL_FILTER : 'LIBRE_PROPRE',
                  )
                }
                className={cn(
                  'border-[#E6E0D4] bg-white',
                  statutFilter === 'LIBRE_PROPRE' &&
                    'border-[#C29B59] ring-1 ring-[#C29B59]/40',
                )}
              />
              <KpiCard
                label="À nettoyer"
                value={String(kpis.aNettoyer)}
                hint="Chambres en attente de remise en état"
                icon={Sparkles}
                tone={kpis.aNettoyer > 0 ? 'warning' : 'neutral'}
                onClick={() =>
                  setStatutFilter((cur) =>
                    cur === 'A_NETTOYER' ? ALL_FILTER : 'A_NETTOYER',
                  )
                }
                className={cn(
                  'border-[#E6E0D4] bg-white',
                  statutFilter === 'A_NETTOYER' &&
                    'border-[#C29B59] ring-1 ring-[#C29B59]/40',
                )}
              />
              <KpiCard
                label="En nettoyage"
                value={String(kpis.enNettoyage)}
                hint={`${kpis.enCours} tâche(s) en cours · ${controlQueue.length} à contrôler`}
                icon={Brush}
                tone="primary"
                onClick={() =>
                  setStatutFilter((cur) =>
                    cur === 'EN_NETTOYAGE' ? ALL_FILTER : 'EN_NETTOYAGE',
                  )
                }
                className={cn(
                  'border-[#E6E0D4] bg-white',
                  statutFilter === 'EN_NETTOYAGE' &&
                    'border-[#C29B59] ring-1 ring-[#C29B59]/40',
                )}
              />
              <KpiCard
                label="Hors service"
                value={String(kpis.horsService)}
                hint="En maintenance · bloque la vente"
                icon={Wrench}
                tone={kpis.horsService > 0 ? 'danger' : 'neutral'}
                onClick={() =>
                  setStatutFilter((cur) =>
                    cur === 'EN_MAINTENANCE' ? ALL_FILTER : 'EN_MAINTENANCE',
                  )
                }
                className={cn(
                  'border-[#E6E0D4] bg-white',
                  statutFilter === 'EN_MAINTENANCE' &&
                    'border-[#C29B59] ring-1 ring-[#C29B59]/40',
                )}
              />
            </div>

            {hasRead && (
              <HousekeepingControlQueue
                tasks={controlQueue}
                permissions={permissions}
                updatingTaskId={updatingTaskId}
                onValidate={(task) => openReason(task, 'validate')}
                onRefuse={(task) => openReason(task, 'refuse')}
                onTaskHistory={(task) => setHistoryTask(task)}
              />
            )}

            <HousekeepingToolbar
              view={view}
              onViewChange={setView}
              roomsCount={filteredRooms.length}
              tasksCount={filteredTasks.length}
              search={search}
              onSearchChange={setSearch}
              floors={floors}
              floorFilter={floorFilter}
              onFloorFilterChange={setFloorFilter}
              agents={agents}
              agentFilter={agentFilter}
              onAgentFilterChange={setAgentFilter}
              statutFilter={statutFilter}
              onStatutFilterChange={setStatutFilter}
              onResetFilters={() => {
                setSearch('');
                setFloorFilter(ALL_FILTER);
                setAgentFilter(ALL_FILTER);
                setStatutFilter(ALL_FILTER);
              }}
            />

            {floors.length > 0 && (
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Accès rapide par étage"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#535C6E]">
                  <Building2 className="size-3.5 text-[#C29B59]" />
                  Étages :
                </span>
                <button
                  type="button"
                  onClick={() => setFloorFilter(ALL_FILTER)}
                  aria-pressed={floorFilter === ALL_FILTER}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    floorFilter === ALL_FILTER
                      ? 'border-[#1E2D6B] bg-[#1E2D6B] text-white'
                      : 'border-[#E6E0D4] bg-white text-[#535C6E] hover:border-[#C29B59]/70 hover:text-[#141C2F]',
                  )}
                >
                  Tous
                </button>
                {floors.map((floor) => {
                  const value =
                    floor === null ? NO_FLOOR_FILTER : String(floor);
                  const active = floorFilter === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() =>
                        setFloorFilter((cur) =>
                          cur === value ? ALL_FILTER : value,
                        )
                      }
                      aria-pressed={active}
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        active
                          ? 'border-[#1E2D6B] bg-[#1E2D6B] text-white'
                          : 'border-[#E6E0D4] bg-white text-[#535C6E] hover:border-[#C29B59]/70 hover:text-[#141C2F]',
                      )}
                    >
                      {formatFloorPillLabel(floor)}
                    </button>
                  );
                })}
              </div>
            )}

            {view === 'chambres' ? (
              <HousekeepingRoomsView
                groupedByFloor={groupedByFloor}
                taskByRoomId={taskByRoomId}
                maintenanceByRoomId={maintenanceByRoomId}
                hasWrite={hasWrite}
                disabled={updatingTaskId !== null}
                onRoomClick={(room) => setSelectedRoom(room)}
                onCreateTask={(room) => setCreateRoom(room)}
              />
            ) : (
              <HousekeepingTasksView
                tasks={filteredTasks}
                maintenanceByRoomId={maintenanceByRoomId}
                permissions={permissions}
                updatingTaskId={updatingTaskId}
                onAssign={(task) => setAssignTask(task)}
                onStart={handleStart}
                onComplete={handleComplete}
                onValidate={(task) => openReason(task, 'validate')}
                onRefuse={(task) => openReason(task, 'refuse')}
                onCancel={(task) => openReason(task, 'cancel')}
                onReopen={(task) => openReason(task, 'reopen')}
                onTaskHistory={(task) => setHistoryTask(task)}
              />
            )}
          </>
        )}

        <RoomContextModal
          room={selectedRoom}
          rooms={rooms}
          permissions={permissions ?? null}
          onClose={() => setSelectedRoom(null)}
          onNavigate={(target) => {
            setSelectedRoom(null);
            onNavigate?.(target);
          }}
          onRoomsChanged={() => void loadData('status-update')}
        />

        <HousekeepingTaskCreateDialog
          room={createRoom}
          onClose={() => setCreateRoom(null)}
          onConfirm={handleCreateConfirm}
          submitting={updatingTaskId === -1}
        />

        <HousekeepingAssignmentDialog
          task={assignTask}
          onClose={() => setAssignTask(null)}
          onConfirm={handleAssignConfirm}
          submitting={assignTask ? updatingTaskId === assignTask.id : false}
          actionError={actionError}
        />

        <HousekeepingReasonDialog
          // Remonte le composant à chaque tâche/action : le motif saisi ne fuit pas.
          key={
            reasonTask ? `${reasonTask.task.id}-${reasonTask.action}` : 'closed'
          }
          open={reasonTask !== null}
          onClose={() => setReasonTask(null)}
          title={
            reasonTask?.action === 'validate'
              ? 'Valider la tâche'
              : reasonTask?.action === 'refuse'
                ? 'Refuser la tâche'
                : reasonTask?.action === 'cancel'
                  ? 'Annuler la tâche'
                  : 'Réouvrir la tâche'
          }
          confirmLabel={
            reasonTask?.action === 'validate'
              ? 'Valider'
              : reasonTask?.action === 'refuse'
                ? 'Refuser'
                : reasonTask?.action === 'cancel'
                  ? 'Annuler'
                  : 'Réouvrir'
          }
          confirmVariant={
            reasonTask?.action === 'refuse' || reasonTask?.action === 'cancel'
              ? 'destructive'
              : 'default'
          }
          submitting={
            reasonTask ? updatingTaskId === reasonTask.task.id : false
          }
          onConfirm={handleReasonConfirm}
          actionError={reasonTask ? actionError : null}
          blockedReason={
            reasonTask?.action === 'validate' &&
            meId !== null &&
            reasonTask.task.assignedUserId === meId
              ? 'Tu as effectué ce nettoyage : un autre contrôleur doit le valider (règle d’auto-validation interdite).'
              : null
          }
        />

        <HousekeepingTaskHistoryDialog
          taskId={historyTask?.id ?? null}
          roomNumero={historyTask?.room.numero ?? null}
          onClose={() => setHistoryTask(null)}
        />

        <HousekeepingIncidentDialog
          open={incidentDialogOpen}
          rooms={rooms}
          onClose={() => {
            setIncidentDialogOpen(false);
            setIncidentError(null);
          }}
          onConfirm={handleIncidentConfirm}
          submitting={incidentSubmitting}
        />
        {incidentError && (
          <p className="text-destructive text-sm" role="alert">
            {incidentError}
          </p>
        )}
      </div>
    </div>
  );
}
