import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../api', () => ({ getDashboardResume: vi.fn() }));
vi.mock('../../reservations/api', () => ({
  listRooms: vi.fn(),
  arrivalsToday: vi.fn(),
  listReservations: vi.fn(),
  createReservation: vi.fn(),
  updateReservation: vi.fn(),
  estimatePrice: vi.fn(),
}));
vi.mock('../../maintenance/api', () => ({ listTickets: vi.fn() }));
vi.mock('../../checkin/api', () => ({ listDepartsDuJour: vi.fn() }));

import { getDashboardResume } from '../api';
import {
  listRooms,
  arrivalsToday,
  listReservations,
  estimatePrice,
} from '../../reservations/api';
import { listTickets } from '../../maintenance/api';
import { listDepartsDuJour } from '../../checkin/api';
import { DashboardPage } from './DashboardPage';
import type { Room } from '../../reservations/types';
import type { MaintenanceTicket } from '../../maintenance/types';

const RESUME = {
  tauxOccupation: 75,
  chambresOccupees: 15,
  totalChambres: 20,
  arriveesAujourdhui: 4,
  departsAujourdhui: 3,
  chambresANettoyer: 2,
  encaisseAujourdhui: '1250.00',
};

function room(overrides: Partial<Room> = {}): Room {
  return {
    id: 1,
    numero: '101',
    roomTypeId: 1,
    etage: 1,
    statut: 'LIBRE_PROPRE',
    roomType: {
      id: 1,
      nom: 'Single',
      capacite: 1,
      prixBase: '0',
    },
    ...overrides,
  };
}

function ticket(overrides: Partial<MaintenanceTicket> = {}): MaintenanceTicket {
  return {
    id: 1,
    roomId: 1,
    room: room(),
    typePanne: 'Climatisation en panne',
    priorite: 'URGENTE',
    photoUrl: null,
    assigneA: null,
    bloqueVente: true,
    resoluAt: null,
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.mocked(getDashboardResume).mockReset().mockResolvedValue(RESUME);
  vi.mocked(listRooms).mockReset().mockResolvedValue([]);
  vi.mocked(arrivalsToday).mockReset().mockResolvedValue([]);
  vi.mocked(listReservations).mockReset().mockResolvedValue([]);
  vi.mocked(estimatePrice).mockReset().mockResolvedValue({ prixEstime: '800.00' });
  vi.mocked(listTickets).mockReset().mockResolvedValue([]);
  vi.mocked(listDepartsDuJour).mockReset().mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DashboardPage — accueil personnalisé Palace 5*', () => {
  it('affiche « Tableau de bord · Bonjour Amine » avant 18h avec le badge de rôle', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 6, 15, 10, 30, 0));

    render(
      <DashboardPage
        onNavigate={vi.fn()}
        permissions={['dashboard:read']}
        userName="Amine Bennani"
        userRole="Directeur général"
      />,
    );

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(/Tableau de bord\s*·\s*Bonjour Amine/);
    expect(screen.getByText('Directeur général')).toBeVisible();
    await screen.findByText("Taux d'occupation");
  });

  it('affiche « Tableau de bord · Bonsoir Nadia » à partir de 18h', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 6, 15, 19, 15, 0));

    render(
      <DashboardPage
        onNavigate={vi.fn()}
        permissions={['dashboard:read']}
        userName="Nadia El Fassi"
        userRole="Réceptionniste"
      />,
    );

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(/Tableau de bord\s*·\s*Bonsoir Nadia/);
    expect(screen.getByText('Réceptionniste')).toBeVisible();
    await screen.findByText("Taux d'occupation");
  });

  it('affiche simplement « Tableau de bord · Bonjour » si userName n’est pas fourni (rétrocompatibilité)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 6, 15, 9, 0, 0));

    render(<DashboardPage permissions={['dashboard:read']} />);

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(/^Tableau de bord\s*·\s*Bonjour$/);
    await screen.findByText("Taux d'occupation");
  });

  it('expose les actions rapides filtrées par permissions et le détachement en fenêtre flottante', async () => {
    const onNavigate = vi.fn();
    const onOpenFloating = vi.fn();
    const user = userEvent.setup();

    render(
      <DashboardPage
        onNavigate={onNavigate}
        onOpenFloating={onOpenFloating}
        permissions={[
          'dashboard:read',
          'reservations:read',
          'checkin:read',
          'restaurant:write',
        ]}
        userName="Amine"
      />,
    );

    await screen.findByText("Taux d'occupation");

    await user.click(
      screen.getByRole('button', { name: 'Nouvelle réservation' }),
    );
    expect(onNavigate).toHaveBeenCalledWith('reservations');

    await user.click(
      screen.getByRole('button', {
        name: 'Ouvrir Mini-POS Restaurant en fenêtre flottante',
      }),
    );
    expect(onOpenFloating).toHaveBeenCalledWith('restaurant');

    await user.click(screen.getByRole('button', { name: 'Mon activité' }));
    expect(onOpenFloating).toHaveBeenCalledWith('my-activity');

    expect(
      screen.queryByRole('button', { name: 'Housekeeping' }),
    ).not.toBeInTheDocument();
  });
});

describe('DashboardPage — KPI, Actions prioritaires et états', () => {
  it('affiche les 4 KPI avec montants en font-mono tabular-nums', async () => {
    render(
      <DashboardPage onNavigate={vi.fn()} permissions={['dashboard:read']} />,
    );

    expect(await screen.findByText("Taux d'occupation")).toBeVisible();
    expect(screen.getByText('75%')).toBeVisible();
    expect(
      screen.getByText('15 / 20 chambres occupées · maintenance incluse'),
    ).toBeVisible();
    expect(screen.getByText('Arrivées du jour')).toBeVisible();
    expect(screen.getByText('Départs du jour')).toBeVisible();
    expect(screen.getByText("Encaissé aujourd'hui")).toBeVisible();

    const montant = screen.getByText('1250.00 MAD');
    expect(montant.className).toContain('font-mono');
    expect(montant.className).toContain('tabular-nums');
    expect(screen.getByText('2 chambres à nettoyer')).toBeVisible();
  });

  it('affiche des squelettes pendant le chargement, jamais un « Chargement… » brut', () => {
    vi.mocked(getDashboardResume).mockReturnValue(new Promise(() => {}));
    const { container } = render(
      <DashboardPage onNavigate={vi.fn()} permissions={['dashboard:read']} />,
    );

    expect(
      container.querySelectorAll('[data-slot="kpi-card-skeleton"]').length,
    ).toBe(4);
    expect(screen.queryByText(/Chargement…/)).not.toBeInTheDocument();
  });

  it('navigue vers Facturation au clic sur la carte Encaissé si billing:read est accordée', async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();

    render(
      <DashboardPage
        onNavigate={onNavigate}
        permissions={['dashboard:read', 'billing:read']}
      />,
    );

    await screen.findByText("Encaissé aujourd'hui");
    await user.click(
      screen.getByText('Suivi caisse & facturation du jour'),
    );
    expect(onNavigate).toHaveBeenCalledWith('billing');
  });

  it('affiche les Actions prioritaires du jour et navigue en 1 clic', async () => {
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    vi.mocked(listTickets).mockResolvedValue([ticket({ priorite: 'URGENTE' })]);
    vi.mocked(listRooms).mockResolvedValue([
      room({ id: 1, numero: '204', statut: 'A_NETTOYER' }),
    ]);

    render(
      <DashboardPage
        onNavigate={onNavigate}
        permissions={[
          'dashboard:read',
          'checkin:read',
          'housekeeping:read',
          'maintenance:read',
        ]}
      />,
    );

    expect(
      await screen.findByText('Actions prioritaires du jour'),
    ).toBeVisible();
    expect(
      await screen.findByText('Interventions urgentes à traiter'),
    ).toBeVisible();
    expect(
      screen.getByText('Arrivées en attente de check-in'),
    ).toBeVisible();
    expect(screen.getByText('Départs à clôturer')).toBeVisible();
    expect(screen.getByText('Chambres à remettre en état')).toBeVisible();

    await user.click(screen.getByText('Interventions urgentes à traiter'));
    expect(onNavigate).toHaveBeenCalledWith('maintenance');
  });

  it("conserve l'affichage même si le résumé échoue, et permet de relancer", async () => {
    vi.mocked(getDashboardResume)
      .mockRejectedValueOnce(new Error('Service indisponible'))
      .mockResolvedValueOnce(RESUME);
    vi.mocked(listTickets).mockResolvedValue([ticket()]);
    const user = userEvent.setup();

    render(
      <DashboardPage
        onNavigate={vi.fn()}
        permissions={['dashboard:read', 'maintenance:read']}
      />,
    );

    expect(
      await screen.findByText('Impossible de charger les indicateurs'),
    ).toBeVisible();
    expect(screen.getByText('Service indisponible')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Réessayer' }));
    await waitFor(() => expect(getDashboardResume).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Taux d'occupation")).toBeVisible();
  });

  it('permet de rafraîchir les indicateurs à la demande', async () => {
    const user = userEvent.setup();
    render(
      <DashboardPage onNavigate={vi.fn()} permissions={['dashboard:read']} />,
    );
    await screen.findByText("Taux d'occupation");

    await user.click(
      screen.getByRole('button', { name: 'Actualiser les indicateurs' }),
    );
    await waitFor(() => expect(getDashboardResume).toHaveBeenCalledTimes(2));
  });

  it('protège la bannière d’accueil contre tout écrasement vertical (shrink-0)', async () => {
    render(
      <DashboardPage
        onNavigate={vi.fn()}
        permissions={['dashboard:read']}
        userName="Amine Bennani"
        userRole="Administrateur"
      />,
    );

    const banner = screen.getByRole('region', {
      name: 'Accueil tableau de bord',
    });
    expect(banner.className).toContain('shrink-0');
    await screen.findByText("Taux d'occupation");
  });

  it('affiche le badge urgent, l’onglet À traiter et la vue Plan des chambres (par étage)', async () => {
    const user = userEvent.setup();
    vi.mocked(listTickets).mockResolvedValue([ticket({ priorite: 'URGENTE' })]);
    vi.mocked(listRooms).mockResolvedValue([
      room({ id: 1, numero: '101', etage: 1, statut: 'LIBRE_PROPRE' }),
      room({ id: 2, numero: '204', etage: 2, statut: 'A_NETTOYER' }),
      room({ id: 3, numero: '305', etage: 3, statut: 'OCCUPEE' }),
    ]);

    render(
      <DashboardPage
        onNavigate={vi.fn()}
        permissions={[
          'dashboard:read',
          'housekeeping:read',
          'maintenance:read',
        ]}
      />,
    );

    expect(await screen.findByText('1 urgent')).toBeVisible();

    // Vue par défaut : Cockpit Exploitation avec onglet À traiter + synthèse rapide
    await user.click(screen.getByRole('button', { name: /À traiter/ }));
    expect(await screen.findByText(/Climatisation en panne/)).toBeVisible();

    // Bascule vers la vue Plan des chambres (par étage) via le bouton de la synthèse
    await user.click(
      screen.getByRole('button', { name: /Ouvrir le plan par étage/ }),
    );
    expect(await screen.findByText('État des chambres')).toBeVisible();
    expect(screen.getByText('1er étage')).toBeVisible();
    expect(screen.getByText('2e étage')).toBeVisible();
    expect(screen.getByText('3e étage')).toBeVisible();
    expect(screen.getAllByText('204').length).toBeGreaterThan(0);

    // Filtre par statut dans le plan des chambres
    await user.click(screen.getByRole('button', { name: /À nettoyer \(1\)/ }));
    expect(screen.getByText('204')).toBeVisible();
    expect(screen.queryByText('101')).not.toBeInTheDocument();
  });

  it('regroupe en priorité par room.etage sans jamais inventer un 4e ou 5e étage', async () => {
    const user = userEvent.setup();
    vi.mocked(listRooms).mockResolvedValue([
      room({ id: 1, numero: '101', etage: 1, statut: 'LIBRE_PROPRE' }),
      room({ id: 2, numero: '501', etage: null, statut: 'LIBRE_PROPRE' }),
    ]);

    render(
      <DashboardPage
        onNavigate={vi.fn()}
        permissions={['dashboard:read', 'housekeeping:read']}
      />,
    );

    await screen.findByText("Taux d'occupation");
    await user.click(screen.getByRole('tab', { name: /Plan par étage/ }));

    expect(await screen.findByText('1er étage')).toBeVisible();
    expect(screen.getByText('Étage non défini')).toBeVisible();
    expect(screen.queryByText(/5e étage/i)).not.toBeInTheDocument();
  });

  it('ouvre automatiquement RoomContextModal sur navigationIntent entityType=room et appelle onClearNavigationIntent', async () => {
    const onClearNavigationIntent = vi.fn();
    vi.mocked(listRooms).mockResolvedValue([
      room({ id: 42, numero: '204', etage: 2, statut: 'LIBRE_PROPRE' }),
    ]);

    render(
      <DashboardPage
        onNavigate={vi.fn()}
        permissions={['dashboard:read', 'housekeeping:read']}
        navigationIntent={{ entityType: 'room', entityId: 42, nonce: 1 }}
        onClearNavigationIntent={onClearNavigationIntent}
      />,
    );

    expect(await screen.findByText('Chambre 204')).toBeVisible();
    expect(onClearNavigationIntent).toHaveBeenCalledTimes(1);
  });

  it('affiche les arrivées nominatives du jour (checkin:read)', async () => {
    vi.mocked(arrivalsToday).mockResolvedValue([
      {
        id: 1,
        canal: 'DIRECT',
        guestId: 1,
        guest: { id: 1, nom: 'Amrani', prenom: 'Karim' },
        roomId: 1,
        room: room({ numero: '208' }),
        dateArrivee: new Date().toISOString(),
        dateDepart: new Date().toISOString(),
        statut: 'CONFIRMEE',
        sourceBrute: null,
        prixTotalCalcule: '0',
        prixTotalFinal: '0',
        ajustementManuel: false,
        motifAjustement: null,
        nombreOccupants: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ] as never);

    render(
      <DashboardPage
        onNavigate={vi.fn()}
        permissions={['dashboard:read', 'checkin:read']}
      />,
    );

    expect(await screen.findByText('Karim Amrani')).toBeVisible();
    expect(screen.getByText('Ch. 208')).toBeVisible();
  });

  it('ne charge la prévision d’occupation que si reporting:read est accordée', async () => {
    render(
      <DashboardPage onNavigate={vi.fn()} permissions={['dashboard:read']} />,
    );
    await screen.findByText("Taux d'occupation");
    expect(
      screen.queryByText(/Occupation — 7 prochains jours/),
    ).not.toBeInTheDocument();
  });

  it('affiche l’onglet Agenda Réception (Jours × Chambres) et permet les actions directes', async () => {
    const user = userEvent.setup();
    const onOpenFloating = vi.fn();
    const onNavigate = vi.fn();

    const today = new Date();
    const todayIso = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
    )
      .toISOString()
      .slice(0, 10);
    const next2 = new Date(
      Date.UTC(
        today.getUTCFullYear(),
        today.getUTCMonth(),
        today.getUTCDate() + 2,
      ),
    )
      .toISOString()
      .slice(0, 10);

    const ch101 = room({ id: 1, numero: '101', etage: 1, statut: 'OCCUPEE' });
    const ch201 = room({
      id: 2,
      numero: '201',
      etage: 2,
      statut: 'LIBRE_PROPRE',
    });

    vi.mocked(listRooms).mockResolvedValue([ch101, ch201]);
    vi.mocked(listReservations).mockResolvedValue([
      {
        id: 77,
        canal: 'DIRECT',
        guestId: 10,
        guest: {
          id: 10,
          nom: 'Tazi',
          prenom: 'Salma',
          pieceIdentite: null,
          telephone: null,
          email: null,
        },
        roomId: 1,
        room: ch101,
        dateArrivee: `${todayIso}T00:00:00.000Z`,
        dateDepart: `${next2}T00:00:00.000Z`,
        statut: 'TRANSFORMEE_EN_SEJOUR',
        sourceBrute: null,
        formule: 'BED_AND_BREAKFAST',
        prixTotalCalcule: '1600.00',
        prixTotalFinal: '1600.00',
        ajustementManuel: false,
        motifAjustement: null,
        nombreOccupants: 2,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);

    render(
      <DashboardPage
        onNavigate={onNavigate}
        onOpenFloating={onOpenFloating}
        permissions={[
          'dashboard:read',
          'housekeeping:read',
          'reservations:read',
          'reservations:write',
        ]}
      />,
    );

    await screen.findByText("Taux d'occupation");

    await user.click(screen.getByRole('tab', { name: /Agenda Réception/ }));

    expect(
      await screen.findByText('Agenda Réception (Jours × Chambres)'),
    ).toBeVisible();
    expect(await screen.findAllByText('Salma Tazi')).not.toHaveLength(0);
    expect(screen.getByText('Ch. 101')).toBeVisible();
    expect(screen.getByText('Ch. 201')).toBeVisible();

    // Clic sur une cellule occupée → modale d'actions rapides → Ajouter une note / extra
    const occupiedCells = screen.getAllByRole('button', {
      name: /Chambre 101.*Salma Tazi/,
    });
    await user.click(occupiedCells[0]);

    const addExtraBtn = await screen.findByRole('button', {
      name: /Ajouter une note \/ extra/,
    });
    await user.click(addExtraBtn);
    expect(onOpenFloating).toHaveBeenCalledWith('restaurant');
  });
});
