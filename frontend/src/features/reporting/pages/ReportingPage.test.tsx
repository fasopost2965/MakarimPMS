import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../api', () => ({
  getFinancialSummary: vi.fn(),
  exportGrandLivre: vi.fn(),
  exportPoliceReport: vi.fn(),
  getTaxesReport: vi.fn(),
  getPoliceRegister: vi.fn(),
  exportPoliceRegister: vi.fn(),
  getYieldForecast: vi.fn(),
  getMainCourante: vi.fn().mockResolvedValue(null),
  getCashierControl: vi.fn().mockResolvedValue(null),
  getRestaurantPrep: vi.fn().mockResolvedValue(null),
  exportDgiJournal: vi.fn(),
}));

import { ReportingPage } from './ReportingPage';
import {
  exportDgiJournal,
  getCashierControl,
  getFinancialSummary,
  getMainCourante,
  getPoliceRegister,
  getRestaurantPrep,
  getTaxesReport,
  getYieldForecast,
} from '../api';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getFinancialSummary).mockResolvedValue({
    periode: { dateDebut: '2026-12-01', dateFin: '2026-12-07' },
    caNetHtHebergement: '0.00',
    caNetHtExtras: '0.00',
    tvaHebergementCollectee: '0.00',
    tvaExtrasCollectee: '0.00',
    taxeSejourCollectee: '0.00',
    soldeBrutEncaisse: '0.00',
  });
  vi.mocked(getTaxesReport).mockResolvedValue({
    periode: { dateDebut: '2026-12-01', dateFin: '2026-12-07' },
    tresor: [],
    detail: [],
  });
  vi.mocked(getPoliceRegister).mockResolvedValue([]);
  vi.mocked(getYieldForecast).mockResolvedValue({
    periode: { dateDebut: '2026-12-01', dateFin: '2026-12-07' },
    typesChambre: [],
  });
  vi.mocked(getMainCourante).mockResolvedValue({
    date: '2026-12-07',
    rows: [],
    totaux: {
      chambres: 0,
      adultes: 0,
      enfants: 0,
      hebergement: 0,
      restauration: 0,
      extras: 0,
      taxes: 0,
      totalTtc: 0,
      paiements: 0,
      soldeDu: 0,
    },
  });
  vi.mocked(getCashierControl).mockResolvedValue({
    periode: { dateDebut: '2026-12-07', dateFin: '2026-12-07' },
    totalGeneral: 0,
    nbTransactions: 0,
    parMoyen: [],
    parCaissier: [],
    encaissements: [],
  });
  vi.mocked(getRestaurantPrep).mockResolvedValue({
    date: '2026-12-07',
    totaux: {
      chambres: 0,
      adultes: 0,
      enfants: 0,
      couvertsTotal: 0,
      petitDejeuner: 0,
      dejeuner: 0,
      diner: 0,
    },
    chambres: [],
  });
});

// Refonte Parcours Reporting Directeur (4 onglets) + CH-054/CH-066
describe('ReportingPage — Parcours Reporting Directeur (4 onglets)', () => {
  it('affiche le Rapport Journalier (Date X) par défaut avec les 4 KPI, Z-Caisse, séjours et actions Print/DGI', async () => {
    vi.mocked(getFinancialSummary).mockResolvedValue({
      periode: { dateDebut: '2026-12-07', dateFin: '2026-12-07' },
      caNetHtHebergement: '3200.00',
      caNetHtExtras: '450.00',
      tvaHebergementCollectee: '320.00',
      tvaExtrasCollectee: '90.00',
      taxeSejourCollectee: '80.00',
      soldeBrutEncaisse: '4140.00',
    });
    vi.mocked(getMainCourante).mockResolvedValue({
      date: '2026-12-07',
      rows: [
        {
          stayId: 42,
          chambre: '305',
          categorie: 'Suite',
          client: 'Karim Tazi',
          societe: 'Groupe Atlas',
          formule: 'HALF_BOARD',
          adultes: 2,
          enfants: 1,
          statut: 'EN_COURS',
          dateCheckin: '2026-12-06',
          dateCheckoutPrevue: '2026-12-09',
          hebergement: 1800,
          restauration: 300,
          extras: 150,
          taxes: 40,
          totalTtc: 2290,
          paiements: 1500,
          soldeDu: 790,
        },
      ],
      totaux: {
        chambres: 1,
        adultes: 2,
        enfants: 1,
        hebergement: 1800,
        restauration: 300,
        extras: 150,
        taxes: 40,
        totalTtc: 2290,
        paiements: 1500,
        soldeDu: 790,
      },
    });
    vi.mocked(getCashierControl).mockResolvedValue({
      periode: { dateDebut: '2026-12-07', dateFin: '2026-12-07' },
      totalGeneral: 1500,
      nbTransactions: 2,
      parMoyen: [
        { moyen: 'CARTE', count: 1, total: 1000 },
        { moyen: 'ESPECES', count: 1, total: 500 },
      ],
      parCaissier: [],
      encaissements: [],
    });
    vi.mocked(getRestaurantPrep).mockResolvedValue({
      date: '2026-12-07',
      totaux: {
        chambres: 1,
        adultes: 2,
        enfants: 1,
        couvertsTotal: 3,
        petitDejeuner: 3,
        dejeuner: 0,
        diner: 3,
      },
      chambres: [],
    });
    vi.mocked(exportDgiJournal).mockResolvedValue(undefined);

    render(<ReportingPage />);

    // 4 onglets Directeur visibles
    expect(
      screen.getByRole('tab', { name: /Rapport Journalier/i }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('tab', { name: /Pilotage Analytique/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: /Exploitation & Contrôle Caisse/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('tab', { name: /Fiscalité & Registre de Police/i }),
    ).toBeInTheDocument();

    expect(
      screen.getByTestId('daily-director-report-view'),
    ).toBeInTheDocument();

    // Vérifier les 4 KPI exécutifs + Z-Caisse + Main Courante
    await waitFor(() => {
      expect(screen.getByText('3650.00 MAD')).toBeInTheDocument();
    });
    expect(screen.getByText('CA du jour')).toBeInTheDocument();
    expect(screen.getByText('Total encaissé Z-Caisse')).toBeInTheDocument();
    expect(screen.getByText('Chambres occupées / Séjours')).toBeInTheDocument();
    expect(screen.getByText('Repas & Cuisine')).toBeInTheDocument();
    expect(screen.getByText('3 couverts')).toBeInTheDocument();
    expect(screen.getByText('Karim Tazi')).toBeInTheDocument();
    expect(screen.getByText('Carte bancaire')).toBeInTheDocument();

    // Boutons d'action Date X
    expect(
      screen.getByRole('button', { name: /Imprimer le rapport du jour/i }),
    ).toBeInTheDocument();

    // Changement de date via le sélecteur Date du rapport
    const dateInput = screen.getByLabelText('Date du rapport');
    fireEvent.change(dateInput, { target: { value: '2026-12-05' } });

    await waitFor(() => {
      expect(getMainCourante).toHaveBeenCalledWith('2026-12-05');
      expect(getCashierControl).toHaveBeenCalledWith(
        '2026-12-05',
        '2026-12-05',
      );
      expect(getRestaurantPrep).toHaveBeenCalledWith('2026-12-05');
      expect(getFinancialSummary).toHaveBeenCalledWith(
        '2026-12-05',
        '2026-12-05',
      );
    });

    // Export Comptable DGI sur la date X
    fireEvent.click(
      screen.getByRole('button', { name: /Export Comptable DGI/i }),
    );
    expect(exportDgiJournal).toHaveBeenCalledWith('2026-12-05', '2026-12-05');
  });

  it('affiche le détail des taxes avec la section Trésor isolée dans onglet Fiscalité', async () => {
    vi.mocked(getTaxesReport).mockResolvedValue({
      periode: { dateDebut: '2026-01-01', dateFin: '2026-12-31' },
      detail: [
        {
          taxeId: 1,
          type: 'TAXE_SEJOUR',
          mode: 'MONTANT_FIXE',
          collectePourTresor: true,
          montantCollecte: '6.00',
          nbLignes: 1,
        },
        {
          taxeId: 2,
          type: 'TVA_HEBERGEMENT',
          mode: 'POURCENTAGE',
          collectePourTresor: false,
          montantCollecte: '50.00',
          nbLignes: 1,
        },
      ],
      tresor: [
        {
          taxeId: 1,
          type: 'TAXE_SEJOUR',
          mode: 'MONTANT_FIXE',
          collectePourTresor: true,
          montantCollecte: '6.00',
          nbLignes: 1,
        },
      ],
    });
    render(<ReportingPage />);

    fireEvent.click(
      screen.getByRole('tab', { name: /Fiscalité & Registre de Police/i }),
    );

    await waitFor(() => {
      expect(screen.getAllByText('TAXE_SEJOUR').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('TVA_HEBERGEMENT')).toBeInTheDocument();
    expect(screen.getAllByText('6.00 MAD').length).toBeGreaterThan(0);
    // TVA_HEBERGEMENT n'apparaît que dans "Détail complet" (une seule fois),
    // jamais dans "Part reversée au Trésor" (collectePourTresor=false).
    expect(screen.getAllByText('50.00 MAD')).toHaveLength(1);
  });

  it('affiche un état vide explicite pour le registre de police sans fiches', async () => {
    vi.mocked(getPoliceRegister).mockResolvedValue([]);
    render(<ReportingPage />);

    fireEvent.click(
      screen.getByRole('tab', { name: /Fiscalité & Registre de Police/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText('Aucune fiche de police sur cette période.'),
      ).toBeInTheDocument();
    });
  });

  it('affiche une ligne du registre de police pleine largeur avec client/chambre/pièce', async () => {
    vi.mocked(getPoliceRegister).mockResolvedValue([
      {
        id: 1,
        numeroPiece: 'AB123456',
        typePiece: 'CIN',
        nationalite: 'Marocaine',
        dateNaissance: '1990-01-01',
        paysProvenance: null,
        villeProvenance: 'Tétouan',
        paysDestination: null,
        villeDestination: null,
        dateArrivee: '2026-07-29T00:00:00.000Z',
        dateDepart: null,
        guest: { nom: 'Alami', prenom: 'Sara' },
        stay: { room: { numero: '101' } },
      },
    ]);
    render(<ReportingPage />);

    fireEvent.click(
      screen.getByRole('tab', { name: /Fiscalité & Registre de Police/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('Sara Alami')).toBeInTheDocument();
    });
    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByText('CIN')).toBeInTheDocument();
    expect(screen.getByTestId('police-register-table')).toHaveClass('w-full');
  });

  it('affiche la recommandation tarifaire et le tableau Yield redesigné (Occupation, RevPAR, CA prévisionnel)', async () => {
    vi.mocked(getYieldForecast).mockResolvedValue({
      periode: { dateDebut: '2026-07-29', dateFin: '2026-07-29' },
      typesChambre: [
        {
          roomTypeId: 1,
          nom: 'Single',
          totalChambres: 6,
          tauxOccupationMoyen: 50,
          previsions: [
            {
              date: '2026-07-29',
              chambresOccupees: 3,
              totalChambres: 6,
              tauxOccupation: 50,
              prixActuel: '700.00',
              recommandation: 'BAISSE',
              ajustementSuggerePct: -10,
              prixSuggere: '630.00',
            },
          ],
        },
      ],
    });
    render(<ReportingPage />);

    fireEvent.click(
      screen.getByRole('tab', { name: /Pilotage Analytique/i }),
    );

    await waitFor(() => {
      expect(screen.getByText('Baisse')).toBeInTheDocument();
    });
    expect(screen.getByTestId('yield-forecast-table-section')).toBeInTheDocument();
    expect(screen.getByText('630.00 MAD')).toBeInTheDocument();
    expect(screen.getByText('Single')).toBeInTheDocument();
    // RevPAR (700 * 50% = 350.00 MAD) et CA prévisionnel (3 * 700 = 2100.00 MAD)
    expect(screen.getAllByText('350.00 MAD').length).toBeGreaterThan(0);
    expect(screen.getAllByText('2100.00 MAD').length).toBeGreaterThan(0);
  });

  it('affiche les raccourcis de période, les KPI financiers et la section analytique graphique', async () => {
    vi.mocked(getFinancialSummary).mockResolvedValue({
      periode: { dateDebut: '2026-12-01', dateFin: '2026-12-07' },
      caNetHtHebergement: '12500.00',
      caNetHtExtras: '2400.00',
      tvaHebergementCollectee: '1250.00',
      tvaExtrasCollectee: '480.00',
      taxeSejourCollectee: '320.00',
      soldeBrutEncaisse: '16950.00',
    });

    render(<ReportingPage />);

    expect(
      screen.getByRole('heading', { name: /Reporting & Pilotage Financier/i }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('tab', { name: /Pilotage Analytique/i }),
    );

    expect(screen.getByTestId('reporting-charts-section')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('16950.00 MAD')).toBeInTheDocument();
    });

    const callsBefore = vi.mocked(getFinancialSummary).mock.calls.length;
    fireEvent.click(
      screen.getByRole('button', { name: /7 derniers jours/i }),
    );
    await waitFor(() => {
      expect(vi.mocked(getFinancialSummary).mock.calls.length).toBeGreaterThan(
        callsBefore,
      );
    });
    expect(
      screen.getByRole('button', { name: /30 derniers jours/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Année en cours/i }),
    ).toBeInTheDocument();
  });
});
