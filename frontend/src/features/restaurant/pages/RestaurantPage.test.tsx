import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  RestaurantDailyReportRoom,
  RestaurantStayInHouse,
} from '../types';

vi.mock('../api', () => ({
  listStaysInHouse: vi.fn(),
  addRestaurantCharge: vi.fn(),
  updateRestaurantCharge: vi.fn(),
  getDailyReport: vi.fn(),
}));

import { RestaurantPage } from './RestaurantPage';
import {
  addRestaurantCharge,
  getDailyReport,
  listStaysInHouse,
  updateRestaurantCharge,
} from '../api';

function mockStay(
  overrides: Partial<RestaurantStayInHouse>,
): RestaurantStayInHouse {
  return {
    stayId: 1,
    roomNumber: '101',
    guestName: 'Jean Dupont',
    checkoutDate: new Date().toISOString(),
    ...overrides,
  };
}

function mockReportRoom(
  overrides: Partial<RestaurantDailyReportRoom>,
): RestaurantDailyReportRoom {
  return {
    stayId: 1,
    roomNumber: '101',
    charges: [
      {
        id: 10,
        libelle: 'Petit-déjeuner',
        montant: '90.00',
        annulee: false,
        createdAt: '2026-12-07T08:15:00.000Z',
      },
    ],
    ...overrides,
  };
}

describe('RestaurantPage (F11)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getDailyReport).mockResolvedValue([]);
  });

  it("affiche l'état vide explicite quand aucun séjour n'est en cours", async () => {
    vi.mocked(listStaysInHouse).mockResolvedValue([]);

    render(<RestaurantPage />);

    await waitFor(() => {
      expect(
        screen.getByText('Aucun séjour en cours actuellement.'),
      ).toBeInTheDocument();
    });
  });

  it('liste les séjours en cours avec chambre et client', async () => {
    vi.mocked(listStaysInHouse).mockResolvedValue([
      mockStay({ roomNumber: '203', guestName: 'Fatima Zahra' }),
    ]);

    render(<RestaurantPage />);

    await waitFor(() => {
      expect(screen.getByText('Chambre 203')).toBeInTheDocument();
      expect(screen.getByText('Fatima Zahra')).toBeInTheDocument();
    });
  });

  it('ajoute un extra libre personnalisé avec quantité au séjour sélectionné', async () => {
    const user = userEvent.setup();
    vi.mocked(listStaysInHouse).mockResolvedValue([
      mockStay({ stayId: 42, roomNumber: '107' }),
    ]);
    vi.mocked(addRestaurantCharge).mockResolvedValue({
      id: 99,
      folioId: 5,
      libelle: '2 × Plateau marocain',
      montant: '300.00',
      annulee: false,
      createdAt: new Date().toISOString(),
    });

    render(<RestaurantPage />);

    await waitFor(() =>
      expect(screen.getByText('Chambre 107')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter une note' }));
    await user.type(
      screen.getByLabelText("Libellé de l'extra"),
      'Plateau marocain',
    );
    fireEvent.change(screen.getByLabelText('Prix unitaire (MAD)'), {
      target: { value: '150' },
    });
    await user.click(
      screen.getByRole('button', {
        name: "Augmenter la quantité de l'extra libre",
      }),
    );

    expect(screen.getByTestId('charge-amount-preview')).toHaveTextContent(
      /300,00\s*MAD/,
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter au folio' }));

    await waitFor(() => {
      expect(addRestaurantCharge).toHaveBeenCalledWith({
        stayId: 42,
        libelle: '2 × Plateau marocain',
        montant: '300.00',
        commentaire: undefined,
      });
    });
  });

  it('affiche les KPIs du jour en excluant les notes annulées du chiffre d’affaires', async () => {
    vi.mocked(listStaysInHouse).mockResolvedValue([
      mockStay({ stayId: 1, roomNumber: '101', guestName: 'Alice Martin' }),
      mockStay({ stayId: 2, roomNumber: '102', guestName: 'Karim Benali' }),
    ]);
    vi.mocked(getDailyReport).mockResolvedValue([
      mockReportRoom({
        stayId: 1,
        roomNumber: '101',
        charges: [
          {
            id: 1,
            libelle: 'Petit-déjeuner',
            montant: '90.00',
            annulee: false,
            createdAt: '2026-12-07T08:00:00.000Z',
          },
          {
            id: 2,
            libelle: 'Dîner Palace',
            montant: '260.00',
            annulee: false,
            createdAt: '2026-12-07T20:00:00.000Z',
          },
          {
            id: 3,
            libelle: 'Erreur saisie',
            montant: '500.00',
            annulee: true,
            createdAt: '2026-12-07T20:05:00.000Z',
          },
        ],
      }),
    ]);

    render(<RestaurantPage />);

    await waitFor(() => {
      expect(screen.getByText('Restaurant & Mini-POS')).toBeInTheDocument();
      const kpiStrip = screen.getByLabelText('Indicateurs restaurant du jour');
      expect(
        within(kpiStrip).getByText('Séjours en maison'),
      ).toBeInTheDocument();
      expect(within(kpiStrip).getByText('Notes du jour')).toBeInTheDocument();
      expect(
        within(kpiStrip).getByText("Chiffre d'affaires du jour (MAD)"),
      ).toBeInTheDocument();
      expect(
        within(kpiStrip).getByText("Chambres facturées aujourd'hui"),
      ).toBeInTheDocument();
      expect(within(kpiStrip).getByText(/350,00\s*MAD/)).toBeInTheDocument();
      expect(within(kpiStrip).getByText('dont 1 annulée')).toBeInTheDocument();
    });
  });

  it('filtre instantanément les séjours par numéro de chambre ou nom du client', async () => {
    const user = userEvent.setup();
    vi.mocked(listStaysInHouse).mockResolvedValue([
      mockStay({
        stayId: 1,
        roomNumber: '101',
        guestName: 'Youssef El Amrani',
      }),
      mockStay({ stayId: 2, roomNumber: '205', guestName: 'Claire Moreau' }),
    ]);

    render(<RestaurantPage />);

    await waitFor(() => {
      expect(screen.getByText('Chambre 101')).toBeInTheDocument();
      expect(screen.getByText('Chambre 205')).toBeInTheDocument();
    });

    const searchInput = screen.getByLabelText(
      'Rechercher par chambre ou client',
    );
    await user.type(searchInput, '205');

    expect(screen.queryByText('Chambre 101')).not.toBeInTheDocument();
    expect(screen.getByText('Chambre 205')).toBeInTheDocument();
    expect(screen.getByText('1 / 2 chambres')).toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'youssef');

    expect(screen.getByText('Chambre 101')).toBeInTheDocument();
    expect(screen.queryByText('Chambre 205')).not.toBeInTheDocument();

    await user.clear(searchInput);
    await user.type(searchInput, 'introuvable');
    expect(
      screen.getByText(/Aucun séjour ne correspond à « introuvable »/),
    ).toBeInTheDocument();
  });

  it('filtre par catégorie, coche plusieurs articles avec quantité et prix modifiable puis impute au folio', async () => {
    const user = userEvent.setup();
    vi.mocked(listStaysInHouse).mockResolvedValue([
      mockStay({ stayId: 12, roomNumber: '304', guestName: 'Nadia Idrissi' }),
    ]);
    vi.mocked(addRestaurantCharge).mockResolvedValue({
      id: 100,
      folioId: 9,
      libelle: '2 × Thé à la menthe',
      montant: '60.00',
      annulee: false,
      createdAt: new Date().toISOString(),
    });

    render(<RestaurantPage />);

    await waitFor(() =>
      expect(screen.getByText('Chambre 304')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter une note' }));

    // Filtrage par puce "Boissons"
    const filterGroup = screen.getByRole('group', {
      name: 'Filtrer par catégorie',
    });
    await user.click(
      within(filterGroup).getByRole('button', { name: 'Boissons' }),
    );

    expect(screen.getByLabelText('Thé à la menthe')).toBeInTheDocument();
    expect(screen.queryByLabelText('Tajine marocain')).not.toBeInTheDocument();

    // Coche Thé à la menthe, quantité -> 2, surcharge prix unitaire -> 30 MAD
    await user.click(screen.getByLabelText('Thé à la menthe'));
    await user.click(
      screen.getByRole('button', {
        name: 'Augmenter la quantité de Thé à la menthe',
      }),
    );
    fireEvent.change(
      screen.getByLabelText('Prix unitaire (MAD) — Thé à la menthe'),
      { target: { value: '30' } },
    );

    // Changement de catégorie via liste déroulante vers "Snack & Fast-Food"
    await user.selectOptions(screen.getByLabelText('Catégorie'), 'snack');
    expect(screen.getByLabelText('Burger Halal')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Burger Halal'));

    // Vérification du récapitulatif : 2 × 30 = 60 + 95 = 155,00 MAD
    const summary = screen.getByTestId('charge-amount-preview');
    expect(summary).toHaveTextContent('Chambre 304');
    expect(summary).toHaveTextContent('Nadia Idrissi');
    expect(summary).toHaveTextContent('2 × Thé à la menthe');
    expect(summary).toHaveTextContent('Burger Halal');
    expect(summary).toHaveTextContent(/155,00\s*MAD/);

    await user.click(screen.getByRole('button', { name: 'Ajouter au folio' }));

    await waitFor(() => {
      expect(addRestaurantCharge).toHaveBeenCalledTimes(2);
      expect(addRestaurantCharge).toHaveBeenNthCalledWith(1, {
        stayId: 12,
        libelle: '2 × Thé à la menthe',
        montant: '60.00',
        commentaire: undefined,
      });
      expect(addRestaurantCharge).toHaveBeenNthCalledWith(2, {
        stayId: 12,
        libelle: 'Burger Halal',
        montant: '95.00',
        commentaire: undefined,
      });
    });
  });

  it('permet la sélection rapide depuis la liste déroulante des articles', async () => {
    const user = userEvent.setup();
    vi.mocked(listStaysInHouse).mockResolvedValue([
      mockStay({ stayId: 15, roomNumber: '208', guestName: 'Omar Tazi' }),
    ]);

    render(<RestaurantPage />);

    await waitFor(() =>
      expect(screen.getByText('Chambre 208')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter une note' }));

    const quickSelect = screen.getByLabelText("Sélection rapide d'un article");
    await user.selectOptions(quickSelect, 'tajine-marocain');

    expect(screen.getByLabelText('Tajine marocain')).toBeChecked();
    expect(screen.getByTestId('charge-amount-preview')).toHaveTextContent(
      /160,00\s*MAD/,
    );
  });

  it('affiche le rapport du jour avec grand total, sous-totaux et permet de corriger une note', async () => {
    const user = userEvent.setup();
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
    vi.mocked(listStaysInHouse).mockResolvedValue([]);
    vi.mocked(getDailyReport).mockResolvedValue([
      mockReportRoom({
        stayId: 7,
        roomNumber: '401',
        charges: [
          {
            id: 55,
            libelle: 'Déjeuner menu',
            montant: '180.00',
            annulee: false,
            createdAt: '2026-12-07T13:10:00.000Z',
          },
          {
            id: 56,
            libelle: 'Café / Thé',
            montant: '35.00',
            annulee: false,
            createdAt: '2026-12-07T15:30:00.000Z',
          },
        ],
      }),
    ]);
    vi.mocked(updateRestaurantCharge).mockResolvedValue({
      id: 57,
      folioId: 3,
      libelle: 'Déjeuner menu',
      montant: '160.00',
      annulee: false,
      createdAt: new Date().toISOString(),
    });

    render(<RestaurantPage />);

    await user.click(screen.getByRole('tab', { name: 'Rapport du jour' }));

    await waitFor(() => {
      expect(screen.getByTestId('daily-grand-total')).toHaveTextContent(
        /215,00\s*MAD/,
      );
      expect(screen.getByText('Chambre 401')).toBeInTheDocument();
      expect(screen.getByText('Déjeuner menu')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Imprimer' }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();

    const correctButtons = screen.getAllByRole('button', { name: 'Corriger' });
    await user.click(correctButtons[0]);

    fireEvent.change(screen.getByLabelText('Montant (MAD)'), {
      target: { value: '160.00' },
    });
    await user.type(
      screen.getByLabelText(/Motif de la correction/),
      'Remise accordée par le maître d’hôtel',
    );
    await user.click(screen.getByRole('button', { name: 'Corriger' }));

    await waitFor(() => {
      expect(updateRestaurantCharge).toHaveBeenCalledWith(55, {
        libelle: 'Déjeuner menu',
        montant: '160.00',
        commentaire: undefined,
        motif: 'Remise accordée par le maître d’hôtel',
      });
    });
  });
});
