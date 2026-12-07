import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

function mockOperationalData() {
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
        paiements: 450,
        soldeDu: 670,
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
      paiements: 450,
      soldeDu: 670,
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
    encaissements: [
      {
        id: 501,
        date: '2026-12-06T14:30:00.000Z',
        moyen: 'ESPECES',
        montant: 450,
        caissier: 'Admin Makarim',
        chambre: '202',
        client: 'Youssef Benali',
        facture: 'FAC-2026-0091',
      },
    ],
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
}

describe('OperationalReportsSection', () => {
  it('affiche Main Courante, Contrôle Caisse, Préparation Restaurant et déclenche Export DGI', async () => {
    mockOperationalData();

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
    expect(
      (await screen.findAllByText('Admin Makarim')).length,
    ).toBeGreaterThan(0);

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

  it('ouvre le justificatif en cliquant un encaissement Caisse puis bascule et surligne la ligne dans Main Courante', async () => {
    mockOperationalData();

    render(
      <OperationalReportsSection
        dateDebut="2026-12-01"
        dateFin="2026-12-06"
        refreshTick={0}
      />,
    );

    await screen.findByText('Youssef Benali');

    // Aller sur Contrôle Caisse
    fireEvent.click(screen.getByRole('button', { name: /Contrôle Caisse/i }));

    // Cliquer sur la ligne d'encaissement client
    const paymentRow = await screen.findByRole('button', {
      name: /Justificatif encaissement Youssef Benali chambre 202/i,
    });
    fireEvent.click(paymentRow);

    // Vérifier le contenu du justificatif dans la modale
    expect(
      await screen.findByText("Justificatif d'encaissement #501"),
    ).toBeInTheDocument();
    expect(screen.getAllByText('FAC-2026-0091').length).toBeGreaterThan(0);
    expect(screen.getByText('Chambre 202')).toBeInTheDocument();

    // Cliquer sur "Voir dans la Main Courante"
    fireEvent.click(
      screen.getByRole('button', { name: /Voir dans la Main Courante/i }),
    );

    // Retour sur Main Courante avec la ligne surlignée
    await waitFor(() => {
      expect(screen.getByText('Sélectionné')).toBeInTheDocument();
    });
    const stayRow = screen.getByRole('button', {
      name: /Voir le détail du séjour chambre 202 — Youssef Benali/i,
    });
    expect(stayRow).toHaveAttribute('data-highlighted', 'true');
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
