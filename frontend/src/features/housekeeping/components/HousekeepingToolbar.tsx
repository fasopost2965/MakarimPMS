import {
  LayoutGrid,
  RotateCcw,
  Search,
  Table as TableIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { floorLabel, ROOM_STATUT_LABEL } from '../utils/labels';

export type HousekeepingViewMode = 'chambres' | 'taches';

export const ALL_FILTER = 'ALL';
export const NO_FLOOR_FILTER = 'NO_FLOOR';

interface Props {
  view: HousekeepingViewMode;
  onViewChange: (view: HousekeepingViewMode) => void;
  roomsCount?: number;
  tasksCount?: number;
  search: string;
  onSearchChange: (value: string) => void;
  floors: (number | null)[];
  floorFilter: string;
  onFloorFilterChange: (value: string) => void;
  agents: [number, string][];
  agentFilter: string;
  onAgentFilterChange: (value: string) => void;
  statutFilter: string;
  onStatutFilterChange: (value: string) => void;
  onResetFilters?: () => void;
}

// DESIGN-008 — barre d'outils reprise du prototype PrototypeHousekeepingA
// (design/design-005-desktop-prototypes) : switch de vue en `role="tablist"`
// + recherche par numéro de chambre + filtres étage/agent, alimentés par
// les vraies données (rooms/tasks) déjà chargées par la page. Filtre statut
// (chambre) ajouté par rapport au prototype — absent de son exploration
// mais mandaté par la mission (« + select statut si utile ») : opère sur
// Room.statut (repris à l'identique de l'ancien écran), aussi bien pour la
// vue Chambres que pour la vue Tâches (via HousekeepingTask.room.statut,
// même chambre sous-jacente).
export function HousekeepingToolbar({
  view,
  onViewChange,
  roomsCount,
  tasksCount,
  search,
  onSearchChange,
  floors,
  floorFilter,
  onFloorFilterChange,
  agents,
  agentFilter,
  onAgentFilterChange,
  statutFilter,
  onStatutFilterChange,
  onResetFilters,
}: Props) {
  const hasActiveFilters =
    search.trim().length > 0 ||
    floorFilter !== ALL_FILTER ||
    agentFilter !== ALL_FILTER ||
    statutFilter !== ALL_FILTER;

  return (
    <Card className="border-[#E6E0D4] bg-white shadow-[0_2px_10px_-4px_rgba(30,45,107,0.08)]">
      <CardContent className="flex flex-wrap items-center gap-2 p-3">
        <div
          role="tablist"
          aria-label="Mode d'affichage"
          className="flex shrink-0 gap-1 rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === 'chambres'}
            onClick={() => onViewChange('chambres')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              view === 'chambres'
                ? 'bg-[#1E2D6B] text-white shadow-xs'
                : 'text-[#535C6E] hover:bg-white/80 hover:text-[#141C2F]',
            )}
          >
            <LayoutGrid className="size-3.5" />
            <span>Chambres</span>
            {roomsCount !== undefined && (
              <span
                className={cn(
                  'ml-0.5 rounded-full px-1.5 py-0.25 text-[11px] font-semibold tabular-nums',
                  view === 'chambres'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#E6E0D4]/70 text-[#535C6E]',
                )}
              >
                {roomsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'taches'}
            onClick={() => onViewChange('taches')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
              view === 'taches'
                ? 'bg-[#1E2D6B] text-white shadow-xs'
                : 'text-[#535C6E] hover:bg-white/80 hover:text-[#141C2F]',
            )}
          >
            <TableIcon className="size-3.5" />
            <span>Tâches</span>
            {tasksCount !== undefined && (
              <span
                className={cn(
                  'ml-0.5 rounded-full px-1.5 py-0.25 text-[11px] font-semibold tabular-nums',
                  view === 'taches'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#E6E0D4]/70 text-[#535C6E]',
                )}
              >
                {tasksCount}
              </span>
            )}
          </button>
        </div>

        <div className="relative min-w-[180px] flex-1 max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#535C6E]" />
          <Input
            aria-label="Numéro de chambre"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Rechercher une chambre…"
            className="border-[#E6E0D4] bg-[#FAF8F4]/50 pl-9 text-[#141C2F] placeholder:text-[#535C6E]/70 focus-visible:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={floorFilter}
            onValueChange={(v) => v && onFloorFilterChange(v)}
            items={[
              { value: ALL_FILTER, label: 'Tous les étages' },
              ...floors.map((floor) => ({
                value: floor === null ? NO_FLOOR_FILTER : String(floor),
                label: floorLabel(floor),
              })),
            ]}
          >
            <SelectTrigger
              aria-label="Étage"
              className={cn(
                'w-auto min-w-[140px] border-[#E6E0D4]',
                floorFilter !== ALL_FILTER &&
                  'border-[#1E2D6B]/50 bg-[#1E2D6B]/5 font-medium text-[#1E2D6B]',
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>Tous les étages</SelectItem>
              {floors.map((floor) => (
                <SelectItem
                  key={floor ?? NO_FLOOR_FILTER}
                  value={floor === null ? NO_FLOOR_FILTER : String(floor)}
                >
                  {floorLabel(floor)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={agentFilter}
            onValueChange={(v) => v && onAgentFilterChange(v)}
            items={[
              { value: ALL_FILTER, label: 'Tous les agents' },
              ...agents.map(([id, nom]) => ({ value: String(id), label: nom })),
            ]}
          >
            <SelectTrigger
              aria-label="Agent"
              className={cn(
                'w-auto min-w-[140px] border-[#E6E0D4]',
                agentFilter !== ALL_FILTER &&
                  'border-[#1E2D6B]/50 bg-[#1E2D6B]/5 font-medium text-[#1E2D6B]',
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>Tous les agents</SelectItem>
              {agents.map(([id, nom]) => (
                <SelectItem key={id} value={String(id)}>
                  {nom}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={statutFilter}
            onValueChange={(v) => v && onStatutFilterChange(v)}
            items={[
              { value: ALL_FILTER, label: 'Tous les statuts' },
              ...Object.entries(ROOM_STATUT_LABEL).map(([value, label]) => ({
                value,
                label,
              })),
            ]}
          >
            <SelectTrigger
              aria-label="Statut"
              className={cn(
                'w-auto min-w-[140px] border-[#E6E0D4]',
                statutFilter !== ALL_FILTER &&
                  'border-[#1E2D6B]/50 bg-[#1E2D6B]/5 font-medium text-[#1E2D6B]',
              )}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_FILTER}>Tous les statuts</SelectItem>
              {Object.entries(ROOM_STATUT_LABEL).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {hasActiveFilters && onResetFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="shrink-0 text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#1E2D6B]"
            >
              <RotateCcw className="size-3.5" />
              Réinitialiser
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
