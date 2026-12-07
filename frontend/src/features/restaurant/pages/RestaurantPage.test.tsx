import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('ajoute une note restaurant au séjour sélectionné', async () => {
    const user = userEvent.setup();
    vi.mocked(listStaysInHouse).mockResolvedValue([
      mockStay({ stayId: 42, roomNumber: '107' }),
    ]);
    vi.mocked(addRestaurantCharge).mockResolvedValue({
      id: 99,
      folioId: 5,
      libelle: 'Dîner',
      montant: '150.00',
      annulee: false,
      createdAt: new Date().toISOString(),
    });

    render(<RestaurantPage />);

    await waitFor(() =>
      expect(screen.getByText('Chambre 107')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter une note' }));
    await user.type(screen.getByLabelText('Libellé'), 'Dîner');
    fireEvent.change(screen.getByLabelText('Montant (MAD)'), {
      target: { value: '150' },
    });
    await user.click(screen.getByRole('button', { name: 'Ajouter au folio' }));

    await waitFor(() => {
      expect(addRestaurantCharge).toHaveBeenCalledWith({
        stayId: 42,
        libelle: 'Dîner',
        montant: '150',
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
      mockStay({ stayId: 1, roomNumber: '101', guestName: 'Youssef El Amrani' }),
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

  it('pré-remplit le formulaire avec un raccourci Mini-POS 1-clic et permet la surcharge du montant', async () => {
    const user = userEvent.setup();
    vi.mocked(listStaysInHouse).mockResolvedValue([
      mockStay({ stayId: 12, roomNumber: '304', guestName: 'Nadia Idrissi' }),
    ]);
    vi.mocked(addRestaurantCharge).mockResolvedValue({
      id: 100,
      folioId: 9,
      libelle: 'Dîner Palace',
      montant: '295',
      annulee: false,
      createdAt: new Date().toISOString(),
    });

    render(<RestaurantPage />);

    await waitFor(() =>
      expect(screen.getByText('Chambre 304')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter une note' }));
    await user.click(
      screen.getByRole('button', { name: /Dîner Palace\s*260 MAD/i }),
    );

    expect(screen.getByLabelText('Libellé')).toHaveValue('Dîner Palace');
    expect(screen.getByLabelText('Montant (MAD)')).toHaveValue(260);
    expect(screen.getByTestId('charge-amount-preview')).toHaveTextContent(
      /260,00\s*MAD/,
    );

    // Surcharge manuelle du montant
    fireEvent.change(screen.getByLabelText('Montant (MAD)'), {
      target: { value: '295' },
    });
    expect(screen.getByTestId('charge-amount-preview')).toHaveTextContent(
      /295,00\s*MAD/,
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter au folio' }));

    await waitFor(() => {
      expect(addRestaurantCharge).toHaveBeenCalledWith({
        stayId: 12,
        libelle: 'Dîner Palace',
        montant: '295',
        commentaire: undefined,
      });
    });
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
