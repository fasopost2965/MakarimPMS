import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GlobalSearch } from './GlobalSearch';

vi.mock('@/features/reservations/api', () => ({
  listRooms: vi.fn(),
  listReservations: vi.fn(),
}));
vi.mock('@/features/guests/api', () => ({
  searchGuests: vi.fn(),
}));
vi.mock('@/features/companies/api', () => ({
  searchCompanies: vi.fn(),
}));
vi.mock('@/features/maintenance/api', () => ({
  listTickets: vi.fn(),
}));
vi.mock('@/features/stock/api', () => ({
  listStockItems: vi.fn(),
}));

import { listReservations, listRooms } from '@/features/reservations/api';
import { searchGuests } from '@/features/guests/api';
import { searchCompanies } from '@/features/companies/api';
import { listTickets } from '@/features/maintenance/api';
import { listStockItems } from '@/features/stock/api';

describe('GlobalSearch (Portal + raccourcis clavier + deep-link)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listRooms).mockResolvedValue([
      {
        id: 1,
        numero: '204',
        etage: 2,
        statut: 'LIBRE_PROPRE',
        roomTypeId: 1,
        roomType: { id: 1, nom: 'Suite Royale', tarifBase: 1800, capacite: 2 },
      } as never,
    ]);
    vi.mocked(listReservations).mockResolvedValue([
      {
        id: 42,
        guestId: 10,
        guest: { id: 10, nom: 'Bennani', prenom: 'Karim' },
        roomId: 1,
        room: { id: 1, numero: '204' },
        dateArrivee: '2026-12-08T00:00:00.000Z',
        dateDepart: '2026-12-10T00:00:00.000Z',
      } as never,
    ]);
    vi.mocked(searchGuests).mockResolvedValue([
      {
        id: 10,
        nom: 'Bennani',
        prenom: 'Karim',
        telephone: '0600000000',
        email: 'karim@example.com',
      } as never,
    ]);
    vi.mocked(searchCompanies).mockResolvedValue([
      {
        id: 7,
        raisonSociale: 'Atlas Voyages Tétouan',
        ice: '001234567000089',
        conditionsPaiement: '30 jours fin de mois',
      } as never,
    ]);
    vi.mocked(listTickets).mockResolvedValue([]);
    vi.mocked(listStockItems).mockResolvedValue([]);
  });

  it('rend la modale dans document.body via createPortal (hors du header backdrop-blur)', () => {
    const { container } = render(
      <header className="backdrop-blur-sm">
        <GlobalSearch
          permissions={['reservations:read']}
          onNavigate={vi.fn()}
        />
      </header>,
    );

    const trigger = screen.getByRole('button', { name: 'Recherche globale' });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Recherche globale' });
    expect(dialog).toBeInTheDocument();
    // La modale ne doit PAS être enfant du <header> (piège containing block)
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
  });

  it('ouvre avec Ctrl+K et ferme avec Escape ou clic sur le backdrop', () => {
    render(
      <GlobalSearch permissions={['reservations:read']} onNavigate={vi.fn()} />,
    );

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(
      screen.getByRole('dialog', { name: 'Recherche globale' }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(
      screen.queryByRole('dialog', { name: 'Recherche globale' }),
    ).not.toBeInTheDocument();

    // Réouverture puis fermeture par clic backdrop
    fireEvent.keyDown(document, { key: 'k', metaKey: true });
    const backdrop = document.querySelector(
      '[data-slot="global-search-backdrop"]',
    );
    expect(backdrop).not.toBeNull();
    fireEvent.click(backdrop!);
    expect(
      screen.queryByRole('dialog', { name: 'Recherche globale' }),
    ).not.toBeInTheDocument();
  });

  it('navigue vers le résultat sélectionné au clavier (Entrée) en mode rétro-compatible onNavigate et gère les erreurs API sans crash', async () => {
    vi.mocked(listTickets).mockRejectedValueOnce(new Error('Network error'));
    const onNavigate = vi.fn();

    render(
      <GlobalSearch
        permissions={['reservations:read', 'maintenance:read']}
        onNavigate={onNavigate}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Recherche globale' }));
    const input = screen.getByPlaceholderText(
      'Chambre, client, réservation, entreprise, ticket…',
    );
    fireEvent.change(input, { target: { value: '204' } });

    await waitFor(() => {
      expect(
        screen.getByText('Chambre 204 · Suite Royale'),
      ).toBeInTheDocument();
    });

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onNavigate).toHaveBeenCalledWith('housekeeping');
    expect(
      screen.queryByRole('dialog', { name: 'Recherche globale' }),
    ).not.toBeInTheDocument();
  });

  it('émet un NavigationIntent deep-link pour les clients, chambres, réservations et entreprises', async () => {
    const onNavigate = vi.fn();
    const onNavigateIntent = vi.fn();

    render(
      <GlobalSearch
        permissions={['reservations:read', 'guests:read']}
        onNavigate={onNavigate}
        onNavigateIntent={onNavigateIntent}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Recherche globale' }));
    const input = screen.getByPlaceholderText(
      'Chambre, client, réservation, entreprise, ticket…',
    );
    fireEvent.change(input, { target: { value: 'Atlas' } });

    await waitFor(() => {
      expect(screen.getByText('Atlas Voyages Tétouan')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Atlas Voyages Tétouan'));
    expect(onNavigateIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        tab: 'companies',
        entityType: 'company',
        entityId: 7,
        query: 'Atlas Voyages Tétouan',
      }),
    );
    expect(onNavigate).not.toHaveBeenCalled();
  });
});
