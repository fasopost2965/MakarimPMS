import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Briefcase,
  Building2,
  CalendarRange,
  Package,
  Search,
  UserRound,
  Wrench,
} from 'lucide-react';
import { listReservations, listRooms } from '@/features/reservations/api';
import type {
  Reservation,
  Room,
  StatutChambre,
} from '@/features/reservations/types';
import { searchGuests } from '@/features/guests/api';
import type { Guest } from '@/features/guests/types';
import { searchCompanies } from '@/features/companies/api';
import type { Company } from '@/features/companies/types';
import { listTickets } from '@/features/maintenance/api';
import type { MaintenanceTicket } from '@/features/maintenance/types';
import { listStockItems } from '@/features/stock/api';
import type { StockItem } from '@/features/stock/types';
import type { Tab } from '@/App';

export interface NavigationIntent {
  tab: Tab;
  entityType: 'guest' | 'reservation' | 'room' | 'company' | 'invoice';
  entityId: number;
  query?: string;
  nonce: number;
}

const STATUT_LABEL: Record<StatutChambre, string> = {
  LIBRE_PROPRE: 'Libre & propre',
  RESERVEE: 'Réservée',
  OCCUPEE: 'Occupée',
  DEPART_PREVU: 'Départ prévu',
  A_NETTOYER: 'À nettoyer',
  EN_NETTOYAGE: 'En nettoyage',
  EN_MAINTENANCE: 'En maintenance',
};

interface SearchResult {
  key: string;
  group: string;
  icon: typeof Search;
  title: string;
  subtitle: string;
  tab: Tab;
  entityType?: NavigationIntent['entityType'];
  entityId?: number;
  query?: string;
}

export function GlobalSearch({
  permissions,
  onNavigate,
  onNavigateIntent,
}: {
  permissions: string[] | null;
  onNavigate: (tab: Tab) => void;
  onNavigateIntent?: (intent: NavigationIntent) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const can = (perm: string) => permissions?.includes(perm) ?? false;

  useEffect(() => {
    function handleKeydown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery('');
    setGuests([]);
    setCompanies([]);
    setSelectedIndex(0);

    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    if (can('reservations:read')) {
      void listRooms()
        .then((data) => {
          if (!cancelled) setRooms(data);
        })
        .catch(() => {
          if (!cancelled) setRooms([]);
        });

      if (typeof listReservations === 'function') {
        void Promise.resolve(listReservations())
          .then((data) => {
            if (!cancelled) setReservations(Array.isArray(data) ? data : []);
          })
          .catch(() => {
            if (!cancelled) setReservations([]);
          });
      }
    }
    if (can('maintenance:read')) {
      void listTickets()
        .then((data) => {
          if (!cancelled) setTickets(data);
        })
        .catch(() => {
          if (!cancelled) setTickets([]);
        });
    }
    if (can('stock:read')) {
      void listStockItems()
        .then((data) => {
          if (!cancelled) setStockItems(data);
        })
        .catch(() => {
          if (!cancelled) setStockItems([]);
        });
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setGuests([]);
      setCompanies([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (can('guests:read')) {
        void searchGuests(trimmed)
          .then((r) => {
            if (!cancelled) setGuests(r.slice(0, 5));
          })
          .catch(() => {
            if (!cancelled) setGuests([]);
          });
      }
      if (can('guests:read')) {
        void searchCompanies(trimmed)
          .then((r) => {
            if (!cancelled) setCompanies(r.slice(0, 5));
          })
          .catch(() => {
            if (!cancelled) setCompanies([]);
          });
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, open]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const out: SearchResult[] = [];

    for (const room of rooms) {
      if (
        room.numero.toLowerCase().includes(q) ||
        room.roomType.nom.toLowerCase().includes(q)
      ) {
        out.push({
          key: `room-${room.id}`,
          group: 'Chambres',
          icon: Building2,
          title: `Chambre ${room.numero} · ${room.roomType.nom}`,
          subtitle: STATUT_LABEL[room.statut],
          tab: 'housekeeping',
          entityType: 'room',
          entityId: room.id,
          query: room.numero,
        });
      }
    }
    for (const guest of guests) {
      const fullName = `${guest.nom} ${guest.prenom}`.trim();
      out.push({
        key: `guest-${guest.id}`,
        group: 'Clients',
        icon: UserRound,
        title: fullName,
        subtitle: guest.telephone ?? guest.email ?? '—',
        tab: 'guests',
        entityType: 'guest',
        entityId: guest.id,
        query: fullName,
      });
    }
    for (const res of reservations) {
      const guestName =
        `${res.guest?.nom ?? ''} ${res.guest?.prenom ?? ''}`.trim();
      const roomNum = res.room?.numero ?? '';
      const idStr = `#${res.id}`;
      if (
        guestName.toLowerCase().includes(q) ||
        roomNum.toLowerCase().includes(q) ||
        idStr.includes(q)
      ) {
        const arrivee = res.dateArrivee?.slice(0, 10) ?? '';
        const depart = res.dateDepart?.slice(0, 10) ?? '';
        out.push({
          key: `reservation-${res.id}`,
          group: 'Réservations',
          icon: CalendarRange,
          title: `${guestName || `Réservation #${res.id}`} · Ch. ${roomNum || '—'}`,
          subtitle:
            arrivee && depart
              ? `Du ${arrivee} au ${depart}`
              : `Réservation #${res.id}`,
          tab: 'reservations',
          entityType: 'reservation',
          entityId: res.id,
          query: guestName || roomNum,
        });
      }
    }
    for (const company of companies) {
      out.push({
        key: `company-${company.id}`,
        group: 'Entreprises',
        icon: Briefcase,
        title: company.raisonSociale,
        subtitle: company.ice
          ? `ICE ${company.ice}`
          : (company.conditionsPaiement ?? 'Compte entreprise'),
        tab: 'companies',
        entityType: 'company',
        entityId: company.id,
        query: company.raisonSociale,
      });
    }
    for (const ticket of tickets) {
      const roomLabel = ticket.room
        ? `Ch. ${ticket.room.numero}`
        : 'Zone commune';
      if (
        ticket.typePanne.toLowerCase().includes(q) ||
        ticket.room?.numero.toLowerCase().includes(q)
      ) {
        out.push({
          key: `ticket-${ticket.id}`,
          group: 'Tickets maintenance',
          icon: Wrench,
          title: `${roomLabel} — ${ticket.typePanne}`,
          subtitle: ticket.resoluAt ? 'Résolu' : `Priorité ${ticket.priorite}`,
          tab: 'maintenance',
        });
      }
    }
    for (const item of stockItems) {
      if (
        item.libelle.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
      ) {
        out.push({
          key: `stock-${item.id}`,
          group: 'Stock',
          icon: Package,
          title: item.libelle,
          subtitle: `${item.quantiteDisponible} ${item.uniteMesure} disponible(s)`,
          tab: 'stock',
        });
      }
    }
    return out.slice(0, 20);
  }, [query, rooms, reservations, guests, companies, tickets, stockItems]);

  function activate(result: SearchResult) {
    if (
      result.entityType &&
      result.entityId !== undefined &&
      onNavigateIntent
    ) {
      onNavigateIntent({
        tab: result.tab,
        entityType: result.entityType,
        entityId: result.entityId,
        query: result.query,
        nonce: Date.now(),
      });
    } else {
      onNavigate(result.tab);
    }
    setOpen(false);
  }

  function handleInputKeydown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (results.length > 0) {
        setSelectedIndex((i) => Math.min(i + 1, results.length - 1));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[selectedIndex]) {
      e.preventDefault();
      activate(results[selectedIndex]);
    }
  }

  const groups = useMemo(() => {
    const map = new Map<string, SearchResult[]>();
    for (const r of results) {
      if (!map.has(r.group)) map.set(r.group, []);
      map.get(r.group)!.push(r);
    }
    return [...map.entries()];
  }, [results]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Recherche globale"
        className="text-muted-foreground hidden h-8.5 min-w-40 items-center gap-2 rounded-md border border-[#E6E0D4] bg-white/90 px-3 text-xs transition-colors hover:border-[#1E2D6B]/40 hover:text-[#1E2D6B] sm:flex"
      >
        <Search className="size-3.5 text-[#1E2D6B]/70" />
        Rechercher…
        <kbd className="bg-[#F4EFE6] text-[#1E2D6B] ml-auto rounded px-1.5 py-0.5 font-mono text-[10px]">
          ⌘K
        </kbd>
      </button>

      {open &&
        createPortal(
          <div
            data-slot="global-search-portal"
            className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-20 sm:pt-24"
          >
            <div
              data-slot="global-search-backdrop"
              className="fixed inset-0 bg-[#141C2F]/45 backdrop-blur-[2px]"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              className="relative z-10 flex w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-2xl"
              role="dialog"
              aria-modal="true"
              aria-label="Recherche globale"
            >
              <div className="flex items-center gap-2.5 border-b border-[#E6E0D4] px-4 py-3">
                <Search className="size-4 shrink-0 text-[#1E2D6B]" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSelectedIndex(0);
                  }}
                  onKeyDown={handleInputKeydown}
                  placeholder="Chambre, client, réservation, entreprise, ticket…"
                  className="flex-1 bg-transparent text-sm text-[#141C2F] outline-none placeholder:text-slate-400"
                />
                <kbd className="rounded border border-[#E6E0D4] bg-[#FAF8F4] px-1.5 py-0.5 font-mono text-[10px] text-[#1E2D6B]">
                  Esc
                </kbd>
              </div>

              <div className="max-h-96 overflow-y-auto p-2">
                {query.trim().length > 0 && results.length === 0 && (
                  <p className="text-muted-foreground p-4 text-center text-sm">
                    Aucun résultat.
                  </p>
                )}
                {query.trim().length === 0 && (
                  <p className="text-muted-foreground p-4 text-center text-xs">
                    Tapez un numéro de chambre, un nom de client, une
                    réservation, une entreprise, un ticket ou un article…
                  </p>
                )}
                {groups.map(([group, items]) => (
                  <div key={group}>
                    <p className="px-2.5 pt-2 pb-1 text-[10.5px] font-bold tracking-wide text-[#8C7242] uppercase">
                      {group}
                    </p>
                    {items.map((r) => {
                      const idx = results.indexOf(r);
                      return (
                        <button
                          key={r.key}
                          type="button"
                          onClick={() => activate(r)}
                          onMouseEnter={() => setSelectedIndex(idx)}
                          className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                            idx === selectedIndex
                              ? 'bg-[#F7EFE0]/70 text-[#141C2F]'
                              : 'hover:bg-[#FAF8F4]'
                          }`}
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[#1E2D6B]/10">
                            <r.icon className="size-3.5 text-[#1E2D6B]" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-[#141C2F]">
                              {r.title}
                            </span>
                            <span className="text-muted-foreground block truncate text-xs">
                              {r.subtitle}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="text-muted-foreground flex items-center gap-4 border-t border-[#E6E0D4] bg-[#FAF8F4] px-4 py-2 text-[11px]">
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-[#E6E0D4] bg-white px-1.5 py-0.5 font-mono text-[#1E2D6B]">
                    ↑↓
                  </kbd>{' '}
                  Naviguer
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="rounded border border-[#E6E0D4] bg-white px-1.5 py-0.5 font-mono text-[#1E2D6B]">
                    ↵
                  </kbd>{' '}
                  Ouvrir
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
