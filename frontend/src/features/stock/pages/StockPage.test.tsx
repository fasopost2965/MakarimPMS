import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Room } from '../../reservations/types';
import type { StockItem, StockMovement } from '../types';

vi.mock('../api', () => ({
  listStockItems: vi.fn(),
  listMovements: vi.fn(),
  replenishStock: vi.fn(),
  manualStockOut: vi.fn(),
}));

vi.mock('../../reservations/api', () => ({
  listRooms: vi.fn(),
}));

import { StockPage } from './StockPage';
import { listMovements, listStockItems } from '../api';
import { listRooms } from '../../reservations/api';

function mockItem(overrides: Partial<StockItem> = {}): StockItem {
  return {
    id: 1,
    code: 'SAV-01',
    libelle: 'Savon solide 30g',
    quantiteDisponible: 120,
    seuilAlerte: 40,
    uniteMesure: 'unité',
    kitAccueil: true,
    sousSeuilAlerte: false,
    ...overrides,
  };
}

function mockMovement(overrides: Partial<StockMovement> = {}): StockMovement {
  return {
    id: 10,
    stockItemId: 1,
    typeMouvement: 'ENTREE',
    quantite: 50,
    motif: 'Livraison hebdomadaire',
    referenceFournisseur: 'BL-2026-01',
    userId: 1,
    roomId: null,
    createdAt: new Date().toISOString(),
    stockItem: { libelle: 'Savon solide 30g', code: 'SAV-01' },
    room: null,
    ...overrides,
  };
}

function mockRoom(overrides: Partial<Room> = {}): Room {
  return {
    id: 1,
    numero: '101',
    roomTypeId: 1,
    etage: 1,
    statut: 'LIBRE_PROPRE',
    roomType: { id: 1, nom: 'Deluxe', prixBase: '900', capacite: 2 },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listStockItems).mockResolvedValue([]);
  vi.mocked(listMovements).mockResolvedValue([]);
  vi.mocked(listRooms).mockResolvedValue([mockRoom()]);
});

describe('StockPage — KPIs, filtres et modales', () => {
  it('affiche les 4 KPI Palace avec les bons compteurs', async () => {
    vi.mocked(listStockItems).mockResolvedValue([
      mockItem({
        id: 1,
        code: 'SAV-01',
        libelle: 'Savon solide 30g',
        quantiteDisponible: 120,
        seuilAlerte: 40,
        sousSeuilAlerte: false,
      }),
      mockItem({
        id: 2,
        code: 'SHA-02',
        libelle: 'Shampoing 50ml',
        quantiteDisponible: 15,
        seuilAlerte: 30,
        sousSeuilAlerte: true,
      }),
      mockItem({
        id: 3,
        code: 'CHA-03',
        libelle: 'Chaussons invités',
        quantiteDisponible: 0,
        seuilAlerte: 20,
        sousSeuilAlerte: true,
      }),
    ]);
    vi.mocked(listMovements).mockResolvedValue([
      mockMovement({ id: 10, typeMouvement: 'ENTREE', quantite: 50 }),
      mockMovement({ id: 11, typeMouvement: 'SORTIE', quantite: 12 }),
    ]);

    render(<StockPage />);

    expect(
      await screen.findByRole('heading', { name: /Stock & Inventaire/i }),
    ).toBeInTheDocument();

    const kpiSection = screen.getByLabelText('Indicateurs de stock');
    const cards = kpiSection.querySelectorAll('[data-slot="kpi-card"]');
    expect(cards).toHaveLength(4);

    expect(
      within(cards[0] as HTMLElement).getByText('Articles suivis'),
    ).toBeInTheDocument();
    expect(within(cards[0] as HTMLElement).getByText('3')).toBeInTheDocument();

    expect(
      within(cards[1] as HTMLElement).getByText('Alertes seuil bas'),
    ).toBeInTheDocument();
    expect(within(cards[1] as HTMLElement).getByText('2')).toBeInTheDocument();

    expect(
      within(cards[2] as HTMLElement).getByText('Ruptures de stock'),
    ).toBeInTheDocument();
    expect(within(cards[2] as HTMLElement).getByText('1')).toBeInTheDocument();

    expect(
      within(cards[3] as HTMLElement).getByText('Mouvements récents'),
    ).toBeInTheDocument();
    expect(within(cards[3] as HTMLElement).getByText('2')).toBeInTheDocument();
  });

  it('filtre par recherche instantanée, bascule Alertes uniquement et réinitialise', async () => {
    const user = userEvent.setup();
    vi.mocked(listStockItems).mockResolvedValue([
      mockItem({
        id: 1,
        code: 'SAV-01',
        libelle: 'Savon solide 30g',
        quantiteDisponible: 120,
        sousSeuilAlerte: false,
      }),
      mockItem({
        id: 2,
        code: 'SHA-02',
        libelle: 'Shampoing 50ml',
        quantiteDisponible: 10,
        sousSeuilAlerte: true,
      }),
    ]);

    render(<StockPage />);
    expect(await screen.findByText('Savon solide 30g')).toBeInTheDocument();
    expect(screen.getByText('Shampoing 50ml')).toBeInTheDocument();

    // Bascule "Alertes uniquement"
    const alertsToggle = screen.getByRole('button', {
      name: /Alertes uniquement/i,
    });
    await user.click(alertsToggle);
    expect(alertsToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Savon solide 30g')).not.toBeInTheDocument();
    expect(screen.getByText('Shampoing 50ml')).toBeInTheDocument();

    // Réinitialiser
    const resetBtn = screen.getByRole('button', { name: /Réinitialiser/i });
    expect(resetBtn).toBeEnabled();
    await user.click(resetBtn);
    expect(screen.getByText('Savon solide 30g')).toBeInTheDocument();
    expect(screen.getByText('Shampoing 50ml')).toBeInTheDocument();

    // Recherche texte
    const searchInput = screen.getByLabelText('Rechercher un article');
    await user.type(searchInput, 'SAV-01');
    expect(screen.getByText('Savon solide 30g')).toBeInTheDocument();
    expect(screen.queryByText('Shampoing 50ml')).not.toBeInTheDocument();
  });

  it('ouvre la modale de réapprovisionnement et désactive Sortie manuelle en cas de rupture', async () => {
    const user = userEvent.setup();
    vi.mocked(listStockItems).mockResolvedValue([
      mockItem({
        id: 1,
        code: 'CHA-03',
        libelle: 'Chaussons invités',
        quantiteDisponible: 0,
        seuilAlerte: 20,
        sousSeuilAlerte: true,
      }),
    ]);

    render(<StockPage />);
    expect(await screen.findByText('Chaussons invités')).toBeInTheDocument();

    const stockOutBtn = screen.getByRole('button', {
      name: /Sortie manuelle/i,
    });
    expect(stockOutBtn).toBeDisabled();
    expect(stockOutBtn).toHaveAttribute(
      'data-disabled-reason',
      'Stock épuisé — réapprovisionnez avant une sortie',
    );

    const replenishBtn = screen.getByRole('button', {
      name: /Réapprovisionner/i,
    });
    await user.click(replenishBtn);

    expect(
      await screen.findByText('Réapprovisionner — Chaussons invités'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Quantité reçue/i)).toBeInTheDocument();
  });

  it('bascule entre les onglets Inventaire & Alertes et Journal des mouvements', async () => {
    const user = userEvent.setup();
    vi.mocked(listStockItems).mockResolvedValue([mockItem()]);
    vi.mocked(listMovements).mockResolvedValue([
      mockMovement({
        id: 10,
        typeMouvement: 'ENTREE',
        quantite: 50,
        motif: 'Livraison Palace hebdomadaire',
      }),
      mockMovement({
        id: 11,
        typeMouvement: 'SORTIE',
        quantite: 4,
        motif: 'Réfection suite royale',
      }),
    ]);

    render(<StockPage />);

    expect(await screen.findByText('Savon solide 30g')).toBeInTheDocument();
    expect(
      screen.queryByText('Livraison Palace hebdomadaire'),
    ).not.toBeInTheDocument();

    const movementsTab = screen.getByRole('tab', {
      name: /Journal des mouvements/i,
    });
    await user.click(movementsTab);

    expect(movementsTab).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByText('Livraison Palace hebdomadaire'),
    ).toBeInTheDocument();
    expect(screen.getByText('Réfection suite royale')).toBeInTheDocument();
    expect(
      screen.getByText('Affichage 1–2 sur 2 mouvements'),
    ).toBeInTheDocument();

    const inventoryTab = screen.getByRole('tab', {
      name: /Inventaire & Alertes/i,
    });
    await user.click(inventoryTab);
    expect(inventoryTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Savon solide 30g')).toBeInTheDocument();
  });
});
