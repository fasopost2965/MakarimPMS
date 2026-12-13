import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PurchaseOrder, Supplier } from '../types';

vi.mock('../api', () => ({
  listPurchaseOrders: vi.fn(),
  listSuppliers: vi.fn(),
  createPurchaseOrder: vi.fn(),
  createSupplier: vi.fn(),
  submitPurchaseOrder: vi.fn(),
  validatePurchaseOrder: vi.fn(),
  cancelPurchaseOrder: vi.fn(),
}));

import { PurchaseOrdersPage } from './PurchaseOrdersPage';
import { listPurchaseOrders, listSuppliers } from '../api';

function mockSupplier(overrides: Partial<Supplier> = {}): Supplier {
  return {
    id: 1,
    nom: 'Maison Atlas Linge',
    adresse: 'Zone industrielle, Marrakech',
    email: 'commandes@atlaslinge.ma',
    telephone: '+212 5 24 00 11 22',
    createdAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

function mockPurchaseOrder(
  overrides: Partial<PurchaseOrder> = {},
): PurchaseOrder {
  const supplier = overrides.supplier ?? mockSupplier();
  return {
    id: 1,
    numero: 'BC-2026-001',
    supplierId: supplier.id,
    supplier,
    statut: 'BROUILLON',
    demandeur: 'Karim L.',
    dateLivraisonSouhaitee: null,
    lignes: [
      {
        id: 1,
        purchaseOrderId: 1,
        stockItemId: null,
        reference: 'DRP-160',
        designation: 'Draps housse 160x200',
        quantite: 10,
        prixUnitaire: '150.00',
        montant: '1500.00',
      },
    ],
    createdById: 1,
    createdBy: { id: 1, nom: 'Karim L.' },
    validatedById: null,
    validatedBy: null,
    validatedAt: null,
    createdAt: '2026-08-01T10:00:00.000Z',
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listPurchaseOrders).mockResolvedValue([]);
  vi.mocked(listSuppliers).mockResolvedValue([]);
});

describe('PurchaseOrdersPage — KPIs, filtres et onglet fournisseurs', () => {
  it('calcule et affiche les 4 KPI Palace (hors annulés pour le montant engagé)', async () => {
    const sup1 = mockSupplier({ id: 1, nom: 'Maison Atlas Linge' });
    const sup2 = mockSupplier({ id: 2, nom: 'Saveurs du Sud' });

    vi.mocked(listSuppliers).mockResolvedValue([sup1, sup2]);
    vi.mocked(listPurchaseOrders).mockResolvedValue([
      mockPurchaseOrder({
        id: 1,
        numero: 'BC-2026-001',
        supplier: sup1,
        statut: 'BROUILLON',
        lignes: [
          {
            id: 1,
            purchaseOrderId: 1,
            stockItemId: null,
            reference: null,
            designation: 'Draps',
            quantite: 10,
            prixUnitaire: '100.00',
            montant: '1000.00',
          },
        ],
      }),
      mockPurchaseOrder({
        id: 2,
        numero: 'BC-2026-002',
        supplier: sup2,
        statut: 'EN_ATTENTE_VALIDATION',
        lignes: [
          {
            id: 2,
            purchaseOrderId: 2,
            stockItemId: null,
            reference: null,
            designation: 'Café',
            quantite: 5,
            prixUnitaire: '200.00',
            montant: '1000.00',
          },
        ],
      }),
      mockPurchaseOrder({
        id: 3,
        numero: 'BC-2026-003',
        supplier: sup1,
        statut: 'VALIDEE',
        lignes: [
          {
            id: 3,
            purchaseOrderId: 3,
            stockItemId: null,
            reference: null,
            designation: 'Serviettes',
            quantite: 2,
            prixUnitaire: '250.00',
            montant: '500.00',
          },
        ],
      }),
      mockPurchaseOrder({
        id: 4,
        numero: 'BC-2026-004',
        supplier: sup2,
        statut: 'ANNULEE',
        lignes: [
          {
            id: 4,
            purchaseOrderId: 4,
            stockItemId: null,
            reference: null,
            designation: 'Commande annulée',
            quantite: 1,
            prixUnitaire: '9000.00',
            montant: '9000.00',
          },
        ],
      }),
    ]);

    render(<PurchaseOrdersPage />);

    expect(
      await screen.findByRole('heading', {
        name: /Économat · Fournisseurs & Bons de commande/i,
      }),
    ).toBeInTheDocument();

    const kpiSection = screen.getByLabelText(
      'Indicateurs des bons de commande',
    );
    const cards = kpiSection.querySelectorAll('[data-slot="kpi-card"]');
    expect(cards).toHaveLength(4);

    // Brouillons = 1
    expect(
      within(cards[0] as HTMLElement).getByText('Bons en brouillon'),
    ).toBeInTheDocument();
    expect(within(cards[0] as HTMLElement).getByText('1')).toBeInTheDocument();

    // Commandes envoyées (en attente + validées) = 2
    expect(
      within(cards[1] as HTMLElement).getByText('Commandes envoyées'),
    ).toBeInTheDocument();
    expect(within(cards[1] as HTMLElement).getByText('2')).toBeInTheDocument();

    // Montant engagé (1000 + 1000 + 500 = 2500, hors annulée 9000)
    expect(
      within(cards[2] as HTMLElement).getByText('Montant engagé (MAD)'),
    ).toBeInTheDocument();
    expect(cards[2].textContent).toMatch(/2[\s\u00A0\u202F]?500[,.]00\s*MAD/);

    // Fournisseurs actifs = 2
    expect(
      within(cards[3] as HTMLElement).getByText('Fournisseurs actifs'),
    ).toBeInTheDocument();
    expect(within(cards[3] as HTMLElement).getByText('2')).toBeInTheDocument();
  });

  it('filtre les bons de commande par statut et recherche puis réinitialise', async () => {
    const user = userEvent.setup();
    const sup1 = mockSupplier({ id: 1, nom: 'Maison Atlas Linge' });
    const sup2 = mockSupplier({ id: 2, nom: 'Saveurs du Sud' });

    vi.mocked(listSuppliers).mockResolvedValue([sup1, sup2]);
    vi.mocked(listPurchaseOrders).mockResolvedValue([
      mockPurchaseOrder({
        id: 1,
        numero: 'BC-2026-001',
        supplier: sup1,
        statut: 'BROUILLON',
      }),
      mockPurchaseOrder({
        id: 2,
        numero: 'BC-2026-002',
        supplier: sup2,
        statut: 'VALIDEE',
      }),
    ]);

    render(<PurchaseOrdersPage />);
    expect(await screen.findByText('BC-2026-001')).toBeInTheDocument();
    expect(screen.getByText('BC-2026-002')).toBeInTheDocument();

    // Filtre par pilule "Validé"
    const validatedPill = screen.getByRole('button', { name: /Validé/i });
    await user.click(validatedPill);
    expect(screen.queryByText('BC-2026-001')).not.toBeInTheDocument();
    expect(screen.getByText('BC-2026-002')).toBeInTheDocument();

    // Réinitialiser
    await user.click(screen.getByRole('button', { name: /Réinitialiser/i }));
    expect(screen.getByText('BC-2026-001')).toBeInTheDocument();
    expect(screen.getByText('BC-2026-002')).toBeInTheDocument();

    // Recherche par fournisseur
    await user.type(
      screen.getByLabelText('Rechercher un bon de commande'),
      'Saveurs',
    );
    expect(screen.queryByText('BC-2026-001')).not.toBeInTheDocument();
    expect(screen.getByText('BC-2026-002')).toBeInTheDocument();
  });

  it('bascule sur l’onglet Fournisseurs et ouvre la modale de création', async () => {
    const user = userEvent.setup();
    vi.mocked(listSuppliers).mockResolvedValue([
      mockSupplier({ id: 1, nom: 'Maison Atlas Linge' }),
      mockSupplier({ id: 2, nom: 'Saveurs du Sud' }),
    ]);

    render(<PurchaseOrdersPage />);
    await screen.findByRole('heading', {
      name: /Économat · Fournisseurs & Bons de commande/i,
    });

    await user.click(screen.getByRole('tab', { name: /Fournisseurs/i }));

    expect(await screen.findByText('Maison Atlas Linge')).toBeInTheDocument();
    expect(screen.getByText('Saveurs du Sud')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Nouveau fournisseur/i }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Nouveau fournisseur' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Nom')).toBeInTheDocument();
  });
});
