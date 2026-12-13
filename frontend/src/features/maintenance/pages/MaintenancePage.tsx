import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Plus,
  RotateCcw,
  Search,
  Wrench,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import { FileUpload } from '@/components/ui/file-upload';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { FormModal } from '@/components/ui/form-modal';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { createTicket, listRooms, listTickets, resolveTicket } from '../api';
import { MaintenanceTicketDetailDialog } from '../components/MaintenanceTicketDetailDialog';
import { RoomMaintenanceHistoryDialog } from '../components/RoomMaintenanceHistoryDialog';
import type {
  CreateMaintenanceTicketInput,
  MaintenanceTicket,
  PrioriteTicket,
} from '../types';
import type { Room } from '../../reservations/types';

const PRIORITES: PrioriteTicket[] = ['BASSE', 'MOYENNE', 'HAUTE', 'URGENTE'];

const PRIORITE_LABEL: Record<PrioriteTicket, string> = {
  BASSE: 'Basse',
  MOYENNE: 'Moyenne',
  HAUTE: 'Haute',
  URGENTE: 'Urgente',
};

// CH-063 (docs/design/design_handoff_exploitation_hotel) — alignement sur
// l'échelle sémantique déjà utilisée ailleurs (Housekeeping, Réservations) :
// Urgente=danger, Haute=alerte, Moyenne=info, Basse=neutre. L'ancien mapping
// (secondary/default) ne distinguait pas visuellement Haute de Urgente.
const PRIORITE_BADGE_VARIANT: Record<
  PrioriteTicket,
  'secondary' | 'info' | 'warning' | 'destructive'
> = {
  BASSE: 'secondary',
  MOYENNE: 'info',
  HAUTE: 'warning',
  URGENTE: 'destructive',
};

// Classes statiques (Tailwind ne peut pas résoudre un nom de classe construit
// dynamiquement par interpolation — les classes doivent apparaître en clair
// dans le code source pour être détectées par le scanner JIT).
const PRIORITE_ICON_BG_CLASS: Record<PrioriteTicket, string> = {
  BASSE: 'bg-secondary text-secondary-foreground',
  MOYENNE: 'bg-info/15 text-info',
  HAUTE: 'bg-warning/15 text-warning',
  URGENTE: 'bg-destructive/15 text-destructive',
};

function formatDateCourte(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

const PHOTO_MAX_SIZE_MB = 5;
const PHOTO_MAX_SIZE_BYTES = PHOTO_MAX_SIZE_MB * 1024 * 1024;
const ALL_PRIORITIES = 'ALL';
const ALL_STATUSES = 'ALL';
const OPEN_STATUS = 'OPEN';
const RESOLVED_STATUS = 'RESOLVED';
const ALL_ROOMS = 'ALL';
const COMMON_AREA = 'COMMON_AREA';

// Module maintenance simplifié (cahier des charges §5.8, Phase 2) : liste
// des tickets, création (chambre optionnelle — bloque automatiquement la
// chambre en maintenance côté backend, voir MaintenanceService.createTicket)
// et résolution (libère la chambre s'il n'y a plus de ticket ouvert dessus).
// Photo upload via FileUpload, conversion File → data URI base64 côté client,
// stockage LONGTEXT (CH-055).
export function MaintenancePage() {
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(true);
  const [ticketsError, setTicketsError] = useState<string | null>(null);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<
    PrioriteTicket | typeof ALL_PRIORITIES
  >(ALL_PRIORITIES);
  const [statusFilter, setStatusFilter] = useState<
    typeof ALL_STATUSES | typeof OPEN_STATUS | typeof RESOLVED_STATUS
  >(ALL_STATUSES);
  const [roomFilter, setRoomFilter] = useState(ALL_ROOMS);
  const [search, setSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [viewingPhoto, setViewingPhoto] = useState<string | null>(null);
  const [detailTicketId, setDetailTicketId] = useState<number | null>(null);
  const [historyRoom, setHistoryRoom] = useState<Room | null>(null);

  const refetchTickets = useCallback(async () => {
    setTicketsLoading(true);
    setTicketsError(null);
    try {
      setTickets(await listTickets());
    } catch (err) {
      setTicketsError(
        err instanceof Error ? err.message : 'Erreur de chargement des tickets',
      );
    } finally {
      setTicketsLoading(false);
    }
  }, []);

  const refetchRooms = useCallback(async () => {
    setRoomsLoading(true);
    setRoomsError(null);
    try {
      setRooms(await listRooms());
    } catch (err) {
      setRoomsError(
        err instanceof Error
          ? err.message
          : 'Erreur de chargement des chambres',
      );
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetchTickets();
    void refetchRooms();
  }, [refetchRooms, refetchTickets]);

  async function handleResolve(id: number) {
    setActionError(null);
    setResolvingId(id);
    try {
      await resolveTicket(id);
      await refetchTickets();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setResolvingId(null);
    }
  }

  async function handleCreate(input: CreateMaintenanceTicketInput) {
    setFormError(null);
    setSubmitting(true);
    try {
      await createTicket(input);
      setDialogOpen(false);
      await refetchTickets();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  const kpis = useMemo(() => {
    let ouverts = 0;
    let urgents = 0;
    let hautes = 0;
    let enCours = 0;
    let resolus = 0;

    for (const ticket of tickets) {
      if (ticket.resoluAt) {
        resolus += 1;
        continue;
      }
      ouverts += 1;
      if (ticket.priorite === 'URGENTE') urgents += 1;
      if (ticket.priorite === 'HAUTE') hautes += 1;
      if (ticket.assigneA && ticket.assigneA.trim().length > 0) {
        enCours += 1;
      }
    }

    const resolusPct =
      tickets.length > 0 ? Math.round((resolus / tickets.length) * 100) : 0;

    return {
      ouverts,
      urgents,
      hautes,
      enCours,
      nonAssignes: ouverts - enCours,
      resolus,
      resolusPct,
    };
  }, [tickets]);

  const ticketRooms = useMemo(() => {
    const byId = new Map<number, Room>();
    for (const ticket of tickets) {
      if (ticket.room) byId.set(ticket.room.id, ticket.room);
    }
    return [...byId.values()].sort((a, b) =>
      a.numero.localeCompare(b.numero, undefined, { numeric: true }),
    );
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('fr-FR');

    return tickets.filter((ticket) => {
      const matchesPriority =
        priorityFilter === ALL_PRIORITIES || ticket.priorite === priorityFilter;
      const matchesStatus =
        statusFilter === ALL_STATUSES ||
        (statusFilter === OPEN_STATUS
          ? ticket.resoluAt === null
          : ticket.resoluAt !== null);
      const matchesRoom =
        roomFilter === ALL_ROOMS ||
        (roomFilter === COMMON_AREA
          ? ticket.roomId === null
          : ticket.roomId === Number(roomFilter));
      const searchableValues = [
        ticket.typePanne,
        ticket.room?.numero ?? '',
        ticket.assigneA ?? '',
        String(ticket.id),
      ];
      const matchesSearch =
        normalizedSearch.length === 0 ||
        searchableValues.some((value) =>
          value.toLocaleLowerCase('fr-FR').includes(normalizedSearch),
        );

      return matchesPriority && matchesStatus && matchesRoom && matchesSearch;
    });
  }, [priorityFilter, roomFilter, search, statusFilter, tickets]);

  const filtersActive =
    priorityFilter !== ALL_PRIORITIES ||
    statusFilter !== ALL_STATUSES ||
    roomFilter !== ALL_ROOMS ||
    search.trim().length > 0;

  function resetFilters() {
    setPriorityFilter(ALL_PRIORITIES);
    setStatusFilter(ALL_STATUSES);
    setRoomFilter(ALL_ROOMS);
    setSearch('');
  }

  return (
    <div className="flex h-full flex-col overflow-auto bg-[#FAF8F4]/50">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 p-4 sm:p-6">
        <header className="flex shrink-0 flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex items-center gap-2">
              <span
                className="h-0.5 w-6 rounded-full bg-[#C29B59]"
                aria-hidden="true"
              />
              <span className="text-[11px] font-semibold tracking-widest text-[#7B5E2A] uppercase">
                Exploitation hôtel · Technique &amp; Sécurité
              </span>
            </div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-[28px]">
              Maintenance &amp; Interventions
            </h1>
            <p className="text-xs text-[#535C6E]">
              Suivi des incidents chambres et zones communes, blocage vente
              automatique et résolution technique.
            </p>
          </div>

          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <Plus className="size-3.5" />+ Nouveau ticket
          </Button>
        </header>

        <div
          className="grid grid-cols-2 gap-4 md:grid-cols-4"
          aria-label="Indicateurs maintenance"
        >
          <KpiCard
            label="Tickets ouverts"
            value={String(kpis.ouverts)}
            hint="Incidents actifs à traiter"
            icon={ClipboardList}
            tone={kpis.ouverts > 0 ? 'primary' : 'neutral'}
            onClick={() =>
              setStatusFilter((cur) =>
                cur === OPEN_STATUS ? ALL_STATUSES : OPEN_STATUS,
              )
            }
            className={cn(
              'border-[#E6E0D4] bg-white',
              statusFilter === OPEN_STATUS &&
                'border-[#C29B59] ring-1 ring-[#C29B59]/40',
            )}
          />
          <KpiCard
            label="Urgents / Critiques"
            value={String(kpis.urgents)}
            hint={`${kpis.hautes} priorité haute en attente`}
            icon={AlertTriangle}
            tone={kpis.urgents > 0 ? 'danger' : 'neutral'}
            onClick={() =>
              setPriorityFilter((cur) =>
                cur === 'URGENTE' ? ALL_PRIORITIES : 'URGENTE',
              )
            }
            className={cn(
              'border-[#E6E0D4] bg-white',
              priorityFilter === 'URGENTE' &&
                'border-[#C29B59] ring-1 ring-[#C29B59]/40',
            )}
          />
          <KpiCard
            label="En cours"
            value={String(kpis.enCours)}
            hint={`${kpis.nonAssignes} non assigné${kpis.nonAssignes > 1 ? 's' : ''}`}
            icon={Wrench}
            tone={kpis.enCours > 0 ? 'warning' : 'neutral'}
            onClick={() =>
              setStatusFilter((cur) =>
                cur === OPEN_STATUS ? ALL_STATUSES : OPEN_STATUS,
              )
            }
            className="border-[#E6E0D4] bg-white"
          />
          <KpiCard
            label="Résolus"
            value={String(kpis.resolus)}
            hint={`${kpis.resolusPct} % du total clôturé`}
            icon={CheckCircle2}
            tone="success"
            progress={kpis.resolusPct}
            onClick={() =>
              setStatusFilter((cur) =>
                cur === RESOLVED_STATUS ? ALL_STATUSES : RESOLVED_STATUS,
              )
            }
            className={cn(
              'border-[#E6E0D4] bg-white',
              statusFilter === RESOLVED_STATUS &&
                'border-[#C29B59] ring-1 ring-[#C29B59]/40',
            )}
          />
        </div>

        {actionError && (
          <p className="text-destructive text-sm" role="alert">
            {actionError}
          </p>
        )}

        <div className="grid gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[var(--shadow-card)] sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.25fr_1.5fr_auto] lg:items-end">
          <div className="grid gap-1.5">
            <Label
              htmlFor="maintenance-priority-filter"
              className="text-xs font-medium text-[#535C6E]"
            >
              Priorité
            </Label>
            <Select
              value={priorityFilter}
              onValueChange={(value) =>
                value &&
                setPriorityFilter(
                  value as PrioriteTicket | typeof ALL_PRIORITIES,
                )
              }
              items={[
                { value: ALL_PRIORITIES, label: 'Toutes les priorités' },
                ...PRIORITES.map((priority) => ({
                  value: priority,
                  label: PRIORITE_LABEL[priority],
                })),
              ]}
            >
              <SelectTrigger
                id="maintenance-priority-filter"
                className={cn(
                  'w-full border-[#E6E0D4]',
                  priorityFilter !== ALL_PRIORITIES &&
                    'border-[#1E2D6B]/50 bg-[#1E2D6B]/5 font-medium text-[#1E2D6B]',
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_PRIORITIES}>
                  Toutes les priorités
                </SelectItem>
                {PRIORITES.map((priority) => (
                  <SelectItem key={priority} value={priority}>
                    {PRIORITE_LABEL[priority]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label
              htmlFor="maintenance-status-filter"
              className="text-xs font-medium text-[#535C6E]"
            >
              Statut
            </Label>
            <Select
              value={statusFilter}
              onValueChange={(value) =>
                value &&
                setStatusFilter(
                  value as
                    | typeof ALL_STATUSES
                    | typeof OPEN_STATUS
                    | typeof RESOLVED_STATUS,
                )
              }
              items={[
                { value: ALL_STATUSES, label: 'Tous les statuts' },
                { value: OPEN_STATUS, label: 'Ouverts' },
                { value: RESOLVED_STATUS, label: 'Résolus' },
              ]}
            >
              <SelectTrigger
                id="maintenance-status-filter"
                className={cn(
                  'w-full border-[#E6E0D4]',
                  statusFilter !== ALL_STATUSES &&
                    'border-[#1E2D6B]/50 bg-[#1E2D6B]/5 font-medium text-[#1E2D6B]',
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_STATUSES}>Tous les statuts</SelectItem>
                <SelectItem value={OPEN_STATUS}>Ouverts</SelectItem>
                <SelectItem value={RESOLVED_STATUS}>Résolus</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label
              htmlFor="maintenance-room-filter"
              className="text-xs font-medium text-[#535C6E]"
            >
              Chambre
            </Label>
            <Select
              value={roomFilter}
              onValueChange={(value) => value && setRoomFilter(value)}
              items={[
                { value: ALL_ROOMS, label: 'Toutes les chambres' },
                { value: COMMON_AREA, label: 'Zone commune' },
                ...ticketRooms.map((room) => ({
                  value: String(room.id),
                  label: `Chambre ${room.numero}`,
                })),
              ]}
            >
              <SelectTrigger
                id="maintenance-room-filter"
                className={cn(
                  'w-full border-[#E6E0D4]',
                  roomFilter !== ALL_ROOMS &&
                    'border-[#1E2D6B]/50 bg-[#1E2D6B]/5 font-medium text-[#1E2D6B]',
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_ROOMS}>Toutes les chambres</SelectItem>
                <SelectItem value={COMMON_AREA}>Zone commune</SelectItem>
                {ticketRooms.map((room) => (
                  <SelectItem key={room.id} value={String(room.id)}>
                    Chambre {room.numero}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-1.5">
            <Label
              htmlFor="maintenance-search"
              className="text-xs font-medium text-[#535C6E]"
            >
              Recherche
            </Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#535C6E]" />
              <Input
                id="maintenance-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Panne, chambre, assigné ou identifiant"
                className="border-[#E6E0D4] bg-[#FAF8F4]/50 pl-8 text-[#141C2F] placeholder:text-[#535C6E]/70 focus-visible:bg-white"
              />
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="border-[#E6E0D4] bg-white text-[#535C6E] hover:border-[#C29B59]/70 hover:bg-[#FAF8F4] hover:text-[#141C2F]"
            onClick={resetFilters}
            disabled={!filtersActive}
          >
            <RotateCcw className="size-3.5" />
            Réinitialiser
          </Button>
        </div>

        <p
          className="text-xs font-medium text-[#535C6E] tabular-nums"
          aria-live="polite"
        >
          {filteredTickets.length}{' '}
          {filteredTickets.length > 1 ? 'tickets' : 'ticket'} sur{' '}
          {tickets.length}
        </p>

        {ticketsError && (
          <ErrorState
            title="Impossible de charger les tickets"
            description={ticketsError}
            onRetry={() => void refetchTickets()}
          />
        )}

        {ticketsLoading && tickets.length === 0 ? (
          <p className="text-muted-foreground text-sm" role="status">
            Chargement des tickets…
          </p>
        ) : tickets.length === 0 ? (
          !ticketsError ? (
            <div className="rounded-2xl border border-[#E6E0D4] bg-white p-8 shadow-[var(--shadow-card)]">
              <EmptyState
                title="Aucun ticket de maintenance"
                description="Aucun ticket n’est actuellement disponible."
              />
            </div>
          ) : null
        ) : filteredTickets.length === 0 ? (
          <div className="rounded-2xl border border-[#E6E0D4] bg-white p-8 shadow-[var(--shadow-card)]">
            <EmptyState
              title="Aucun ticket ne correspond aux filtres"
              description="Modifiez vos critères ou réinitialisez les filtres pour afficher les tickets."
              action={
                filtersActive
                  ? {
                      label: 'Réinitialiser les filtres',
                      onClick: resetFilters,
                    }
                  : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
            <div className="hidden grid-cols-[44px_1fr_110px_110px_90px_110px] items-center gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4] px-5 py-3 text-[11px] font-semibold tracking-wider text-[#535C6E] uppercase md:grid">
              <span aria-hidden="true" />
              <span>Ticket</span>
              <span>Priorité</span>
              <span>Assigné</span>
              <span>Statut</span>
              <span className="text-right">Action</span>
            </div>

            {filteredTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="grid grid-cols-[minmax(0,1fr)_minmax(110px,auto)] items-center gap-2 border-b border-[#E6E0D4]/70 px-5 py-3.5 text-sm transition-colors last:border-b-0 hover:bg-[#FAF8F4]/50 md:grid-cols-[44px_1fr_110px_110px_90px_110px] md:gap-3"
              >
                {ticket.photoUrl ? (
                  <button
                    type="button"
                    onClick={() => setViewingPhoto(ticket.photoUrl)}
                    className="col-start-1 row-start-1 w-fit flex-shrink-0 rounded-lg hover:opacity-80 focus-visible:ring-2 md:col-auto md:row-auto"
                    aria-label={`Voir la photo du ticket ${ticket.id}`}
                  >
                    <img
                      src={ticket.photoUrl}
                      alt=""
                      className="size-9 rounded-lg object-cover outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                    />
                  </button>
                ) : (
                  <span
                    className={`col-start-1 row-start-1 flex size-9 items-center justify-center rounded-lg md:col-auto md:row-auto ${
                      ticket.resoluAt
                        ? 'bg-[#FAF8F4] text-[#535C6E]'
                        : PRIORITE_ICON_BG_CLASS[ticket.priorite]
                    }`}
                    aria-hidden="true"
                  >
                    <Wrench className="size-4" />
                  </span>
                )}
                <div className="col-start-1 row-start-2 min-w-0 md:col-auto md:row-auto">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-medium text-[#141C2F]">
                    {ticket.room ? (
                      <button
                        type="button"
                        onClick={() => setHistoryRoom(ticket.room)}
                        className="rounded text-left font-semibold text-[#1E2D6B] underline-offset-2 outline-none hover:underline focus-visible:ring-2"
                        aria-label={`Voir l’historique maintenance de la chambre ${ticket.room.numero}`}
                      >
                        Chambre {ticket.room.numero}
                      </button>
                    ) : (
                      <span className="font-semibold text-[#535C6E]">
                        Zone commune
                      </span>
                    )}
                    <span aria-hidden="true" className="text-[#C29B59]">
                      —
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetailTicketId(ticket.id)}
                      className="min-w-0 truncate rounded text-left outline-none hover:underline focus-visible:ring-2"
                      aria-label={`Voir le détail du ticket ${ticket.id}`}
                    >
                      {ticket.typePanne}
                    </button>
                  </div>
                </div>
                <span className="col-start-1 row-start-3 md:col-auto md:row-auto">
                  <Badge variant={PRIORITE_BADGE_VARIANT[ticket.priorite]}>
                    {PRIORITE_LABEL[ticket.priorite]}
                  </Badge>
                </span>
                <span className="col-start-1 row-start-4 truncate text-xs text-[#535C6E] md:col-auto md:row-auto">
                  {ticket.assigneA ?? '—'}
                </span>
                <span className="col-start-2 row-start-1 justify-self-end md:col-auto md:row-auto md:justify-self-auto">
                  <Badge variant={ticket.resoluAt ? 'success' : 'info'}>
                    {ticket.resoluAt ? 'Résolu' : 'Ouvert'}
                  </Badge>
                </span>
                <span className="col-start-2 row-span-3 row-start-2 flex justify-end md:col-auto md:row-auto md:row-span-1">
                  {ticket.resoluAt ? (
                    <span
                      className="text-xs text-[#535C6E] tabular-nums"
                      title={`Résolu le ${new Date(ticket.resoluAt).toLocaleString('fr-FR')}`}
                    >
                      {formatDateCourte(ticket.resoluAt)}
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-[#E6E0D4] bg-white text-[#1E2D6B] hover:border-[#1E2D6B]/40 hover:bg-[#1E2D6B] hover:text-white"
                      disabled={resolvingId === ticket.id}
                      onClick={() => handleResolve(ticket.id)}
                    >
                      {resolvingId === ticket.id ? 'Résolution…' : 'Résoudre'}
                    </Button>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}

        {dialogOpen && (
          <CreateTicketForm
            rooms={rooms}
            roomsLoading={roomsLoading}
            roomsError={roomsError}
            onRetryRooms={() => void refetchRooms()}
            onClose={() => setDialogOpen(false)}
            onConfirm={handleCreate}
            submitting={submitting}
            error={formError}
          />
        )}

        <MaintenanceTicketDetailDialog
          ticketId={detailTicketId}
          onClose={() => setDetailTicketId(null)}
        />

        <RoomMaintenanceHistoryDialog
          roomId={historyRoom?.id ?? null}
          roomNumero={historyRoom?.numero ?? null}
          onClose={() => setHistoryRoom(null)}
        />

        <Dialog
          open={viewingPhoto !== null}
          onOpenChange={(next) => !next && setViewingPhoto(null)}
        >
          <DialogContent className="max-w-2xl">
            {viewingPhoto && (
              <div className="flex flex-col items-center gap-4">
                <img
                  src={viewingPhoto}
                  alt="Ticket détail"
                  className="max-h-96 max-w-full rounded-xl outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setViewingPhoto(null)}
                >
                  Fermer
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

interface CreateTicketFormProps {
  rooms: Room[];
  roomsLoading: boolean;
  roomsError: string | null;
  onRetryRooms: () => void;
  onClose: () => void;
  onConfirm: (input: CreateMaintenanceTicketInput) => void;
  submitting: boolean;
  error: string | null;
}

function CreateTicketForm({
  rooms,
  roomsLoading,
  roomsError,
  onRetryRooms,
  onClose,
  onConfirm,
  submitting,
  error,
}: CreateTicketFormProps) {
  const [roomId, setRoomId] = useState('');
  const [typePanne, setTypePanne] = useState('');
  const [priorite, setPriorite] = useState<PrioriteTicket>('MOYENNE');
  const [assigneA, setAssigneA] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  return (
    <FormModal
      open
      onOpenChange={(next) => {
        if (!next && !submitting) onClose();
      }}
      title="Nouveau ticket de maintenance"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!typePanne) return;
        setPhotoError(null);

        let photoUrl: string | undefined;
        if (photoFile) {
          if (photoFile.size > PHOTO_MAX_SIZE_BYTES) {
            setPhotoError(
              `La photo dépasse la taille maximale (${PHOTO_MAX_SIZE_MB} Mo)`,
            );
            return;
          }
          try {
            photoUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                const result = reader.result;
                if (typeof result === 'string') {
                  resolve(result);
                } else {
                  reject(new Error('Erreur lors de la lecture du fichier'));
                }
              };
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(photoFile);
            });
          } catch (err) {
            setPhotoError(
              err instanceof Error ? err.message : 'Erreur lors du chargement',
            );
            return;
          }
        }

        onConfirm({
          roomId: roomId ? Number(roomId) : undefined,
          typePanne,
          priorite,
          assigneA: assigneA || undefined,
          photoUrl,
        });
      }}
      submitLabel="Créer le ticket"
      submitting={submitting}
      submittingLabel="Création…"
      submitDisabled={!typePanne}
      submitDisabledReason="Renseignez le type de panne"
      error={error}
    >
      {roomsLoading && rooms.length === 0 && (
        <p className="text-muted-foreground text-sm" role="status">
          Chargement des chambres…
        </p>
      )}

      {roomsError && (
        <ErrorState
          title="Impossible de charger les chambres"
          description={roomsError}
          onRetry={onRetryRooms}
        />
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="room">Chambre (optionnel)</Label>
        <Select
          value={roomId}
          onValueChange={(v) => setRoomId(v ?? '')}
          items={[
            { value: '', label: 'Zone commune / non applicable' },
            ...rooms.map((room) => ({
              value: String(room.id),
              label: `${room.numero} — ${room.roomType.nom}`,
            })),
          ]}
        >
          <SelectTrigger id="room" className="w-full">
            <SelectValue placeholder="Aucune chambre" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">Zone commune / non applicable</SelectItem>
            {rooms.map((room) => (
              <SelectItem key={room.id} value={String(room.id)}>
                {room.numero} — {room.roomType.nom}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="typePanne">Type de panne</Label>
        <Input
          id="typePanne"
          value={typePanne}
          onChange={(e) => setTypePanne(e.target.value)}
          placeholder="Ex. Climatisation, Plomberie…"
          required
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="priorite">Priorité</Label>
        <Select
          value={priorite}
          onValueChange={(v) => v && setPriorite(v as PrioriteTicket)}
          items={PRIORITES.map((p) => ({
            value: p,
            label: PRIORITE_LABEL[p],
          }))}
        >
          <SelectTrigger id="priorite" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRIORITES.map((p) => (
              <SelectItem key={p} value={p}>
                {PRIORITE_LABEL[p]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="assigneA">Assigné à (optionnel)</Label>
        <Input
          id="assigneA"
          value={assigneA}
          onChange={(e) => setAssigneA(e.target.value)}
          placeholder="Technicien ou prestataire"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="photoUrl">Photo (optionnel)</Label>
        <FileUpload
          id="photoUrl"
          accept="image/jpeg,image/png,image/webp"
          value={photoFile}
          onChange={setPhotoFile}
          hint={`Max ${PHOTO_MAX_SIZE_MB} Mo (JPEG, PNG, WebP)`}
        />
        {photoError && <p className="text-destructive text-sm">{photoError}</p>}
      </div>
    </FormModal>
  );
}
