import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { OperationalReportsSection } from './OperationalReportsSection';

vi.mock('../api', () => ({
  getMainCourante: vi.fn(),
  getCashierControl: vi.fn(),
  getRestaurantPrep: vi.fn(),
  exportDgiJournal: vi.fn(),
}));

import {
  exportDgiJournal,
  getCashierControl,
  getMainCourante,
  getRestaurantPrep,
} from '../api';

describe('OperationalReportsSection', () => {
  it('affiche Main Courante, Contrôle Caisse, Préparation Restaurant et déclenche Export DGI', async () => {
    vi.mocked(getMainCourante).mockResolvedValue({
      date: '2026-12-06',
      rows: [
        {
          stayId: 11,
          chambre: '202',
          categorie: 'Double',
          client: 'Youssef Benali',
          societe: 'Amendis Tétouan',
          formule: 'BED_AND_BREAKFAST',
          adultes: 2,
          enfants: 0,
          statut: 'EN_COURS',
          dateCheckin: '2026-12-06',
          dateCheckoutPrevue: '2026-12-08',
          hebergement: 900,
          restauration: 82.8,
          extras: 120,
          taxes: 17.2,
          totalTtc: 1120,
          paiements: 0,
          soldeDu: 1120,
        },
      ],
      totaux: {
        chambres: 1,
        adultes: 2,
        enfants: 0,
        hebergement: 900,
        restauration: 82.8,
        extras: 120,
        taxes: 17.2,
        totalTtc: 1120,
        paiements: 0,
        soldeDu: 1120,
      },
    });
    vi.mocked(getCashierControl).mockResolvedValue({
      periode: { dateDebut: '2026-12-01', dateFin: '2026-12-06' },
      totalGeneral: 1450,
      nbTransactions: 2,
      parMoyen: [
        { moyen: 'ESPECES', count: 1, total: 450 },
        { moyen: 'CHEQUE', count: 1, total: 1000 },
      ],
      parCaissier: [
        {
          caissier: 'Admin Makarim',
          email: 'admin@makarim.test',
          count: 2,
          especes: 450,
          carte: 0,
          virement: 0,
          cheque: 1000,
          acompte: 0,
          total: 1450,
        },
      ],
      encaissements: [],
    });
    vi.mocked(getRestaurantPrep).mockResolvedValue({
      date: '2026-12-06',
      totaux: {
        chambres: 1,
        adultes: 2,
        enfants: 0,
        couvertsTotal: 2,
        petitDejeuner: 2,
        dejeuner: 0,
        diner: 0,
      },
      chambres: [
        {
          stayId: 11,
          chambre: '202',
          client: 'Youssef Benali',
          formule: 'BED_AND_BREAKFAST',
          adultes: 2,
          enfants: 0,
          couverts: 2,
          petitDejeuner: true,
          dejeuner: false,
          diner: false,
        },
      ],
    });
    vi.mocked(exportDgiJournal).mockResolvedValue(undefined);

    render(
      <OperationalReportsSection
        dateDebut="2026-12-01"
        dateFin="2026-12-06"
        refreshTick={0}
      />,
    );

    // Main Courante affichée par défaut
    expect(await screen.findByText('Youssef Benali')).toBeInTheDocument();
    expect(screen.getByText('Amendis Tétouan')).toBeInTheDocument();

    // Bascule Contrôle Caisse
    fireEvent.click(screen.getByRole('button', { name: /Contrôle Caisse/i }));
    expect(await screen.findByText('Admin Makarim')).toBeInTheDocument();

    // Bascule Préparation Restaurant
    fireEvent.click(
      screen.getByRole('button', { name: /Préparation Restaurant/i }),
    );
    expect(await screen.findByText('Petits-déjeuners')).toBeInTheDocument();

    // Bouton Export Comptable DGI
    fireEvent.click(
      screen.getByRole('button', { name: /Export Comptable DGI/i }),
    );
    expect(exportDgiJournal).toHaveBeenCalledWith('2026-12-01', '2026-12-06');
  });

  it('désactive le bouton Export Comptable DGI avec une raison explicite si les dates manquent', () => {
    render(
      <OperationalReportsSection dateDebut="" dateFin="" refreshTick={0} />,
    );
    const btn = screen.getByRole('button', { name: /Export Comptable DGI/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute(
      'data-disabled-reason',
      expect.stringContaining('Sélectionnez une période'),
    );
  });
});
