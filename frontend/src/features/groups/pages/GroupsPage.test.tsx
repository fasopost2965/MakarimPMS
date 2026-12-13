import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GroupsPage } from './GroupsPage';
import { parseExcelRoomingText } from '../components/GroupDetailView';
import type { GroupDetail, GroupListItem } from '../types';

vi.mock('../api', () => ({
  listGroups: vi.fn(),
  getGroup: vi.fn(),
  createGroup: vi.fn(),
  updateGroupRoomingList: vi.fn(),
  checkInGroup: vi.fn(),
  checkOutGroup: vi.fn(),
  generateGroupNominativeInvoice: vi.fn(),
  downloadGroupNominativePdf: vi.fn(),
}));

import { downloadGroupNominativePdf, getGroup, listGroups } from '../api';

const groupListFixture: GroupListItem[] = [
  {
    id: 1,
    code: 'GRP-2026-0001',
    nom: 'Séminaire Province de Tétouan',
    statut: 'CONFIRME',
    formule: 'BED_AND_BREAKFAST',
    modeExtras: 'PAR_CHAMBRE',
    dateArrivee: '2026-12-06',
    dateDepart: '2026-12-08',
    dateOption: null,
    contactNom: 'M. Bennani',
    contactTel: '0612345678',
    contactEmail: null,
    company: {
      id: 1,
      raisonSociale: 'Province de Tétouan',
      ice: '001122334455667',
    },
    nuits: 2,
    kpi: {
      totalChambres: 2,
      actives: 2,
      assignees: 0,
      checkedIn: 0,
      checkedOut: 0,
      totalEstime: '2000.00',
    },
  },
  {
    id: 2,
    code: 'GRP-2026-0002',
    nom: 'Délégation Université Abdelmalek Essaâdi',
    statut: 'EN_SEJOUR',
    formule: 'HALF_BOARD',
    modeExtras: 'GLOBAL',
    dateArrivee: '2026-12-05',
    dateDepart: '2026-12-07',
    dateOption: null,
    contactNom: 'Mme El Amrani',
    contactTel: '0661002233',
    contactEmail: null,
    company: {
      id: 2,
      raisonSociale: 'Université Abdelmalek Essaâdi',
      ice: '009988776655443',
    },
    nuits: 2,
    kpi: {
      totalChambres: 3,
      actives: 3,
      assignees: 3,
      checkedIn: 3,
      checkedOut: 0,
      totalEstime: '4500.00',
    },
  },
];

const groupDetailFixture: GroupDetail = {
  id: 1,
  code: 'GRP-2026-0001',
  nom: 'Séminaire Province de Tétouan',
  statut: 'CONFIRME',
  formule: 'BED_AND_BREAKFAST',
  modeExtras: 'PAR_CHAMBRE',
  dateArrivee: '2026-12-06',
  dateDepart: '2026-12-08',
  dateOption: null,
  contactNom: 'M. Bennani',
  contactTel: '0612345678',
  contactEmail: null,
  notes: null,
  companyId: 1,
  company: {
    id: 1,
    raisonSociale: 'Province de Tétouan',
    ice: '001122334455667',
    adresse: 'Place Al Jala, Tétouan',
    plafondCredit: '50000.00',
  },
  nuits: 2,
  availableRooms: [
    {
      id: 10,
      numero: '101',
      statut: 'LIBRE_PROPRE',
      roomTypeId: 1,
      roomTypeNom: 'Standard',
      capacite: 2,
    },
  ],
  consolidatedInvoice: null,
  allocations: [
    {
      id: 100,
      groupId: 1,
      roomTypeId: 1,
      roomType: { id: 1, nom: 'Standard', capacite: 2, prixBase: '500.00' },
      roomId: null,
      room: null,
      stayId: null,
      stay: null,
      guestNom: 'Benali',
      guestPrenom: 'Youssef',
      guestCin: 'L445566',
      guestTelephone: null,
      nbAdultes: 1,
      nbEnfants: 0,
      tarifNuit: '500.00',
      exclu: false,
    },
  ],
  kpi: {
    totalChambres: 1,
    actives: 1,
    assignees: 0,
    checkedIn: 0,
    checkedOut: 0,
    totalMontant: '1000.00',
    soldeRestant: '0.00',
  },
};

describe('GroupsPage & parseExcelRoomingText', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('parse correctement un copier-coller Excel (TSV ou CSV point-virgule)', () => {
    const parsed = parseExcelRoomingText(
      'Benali\tYoussef\tL445566\t0612345678\nIdrissi;Salma;L778899;0698765432',
    );
    expect(parsed).toEqual([
      {
        nom: 'Benali',
        prenom: 'Youssef',
        cin: 'L445566',
        telephone: '0612345678',
      },
      {
        nom: 'Idrissi',
        prenom: 'Salma',
        cin: 'L778899',
        telephone: '0698765432',
      },
    ]);
  });

  it('affiche l’en-tête Palace, les 4 KPI et ouvre la vue détail dans le split-pane', async () => {
    vi.mocked(listGroups).mockResolvedValue(groupListFixture);
    vi.mocked(getGroup).mockResolvedValue(groupDetailFixture);

    render(<GroupsPage />);

    expect(
      await screen.findByText('Groupes & Séjours Collectifs'),
    ).toBeInTheDocument();
    expect(screen.getByText('Groupes actifs')).toBeInTheDocument();
    expect(screen.getByText('Chambres allouées')).toBeInTheDocument();
    expect(screen.getByText('CA Groupes estimé')).toBeInTheDocument();
    expect(screen.getByText('En cours / à venir')).toBeInTheDocument();

    expect(
      await screen.findByText('Séminaire Province de Tétouan'),
    ).toBeInTheDocument();
    expect(screen.getByText('GRP-2026-0001')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Séminaire Province de Tétouan'));

    await waitFor(() => {
      expect(
        screen.getByText('Facture Nominative CIN (PDF)'),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('Coller depuis Excel')).toBeInTheDocument();
    expect(await screen.findByDisplayValue('L445566')).toBeInTheDocument();
  });

  it('filtre les dossiers groupes par recherche texte et par statut', async () => {
    vi.mocked(listGroups).mockResolvedValue(groupListFixture);

    render(<GroupsPage />);

    expect(
      await screen.findByText('Séminaire Province de Tétouan'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Délégation Université Abdelmalek Essaâdi'),
    ).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Rechercher un dossier groupe');
    fireEvent.change(searchInput, { target: { value: 'Université' } });

    expect(
      screen.queryByText('Séminaire Province de Tétouan'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('Délégation Université Abdelmalek Essaâdi'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'En séjour' }));
    await waitFor(() => {
      expect(listGroups).toHaveBeenCalledWith('EN_SEJOUR');
    });
  });

  it('permet de télécharger la facture nominative PDF depuis la fiche détail', async () => {
    vi.mocked(listGroups).mockResolvedValue(groupListFixture);
    vi.mocked(getGroup).mockResolvedValue(groupDetailFixture);
    vi.mocked(downloadGroupNominativePdf).mockResolvedValue(undefined);

    render(<GroupsPage />);

    fireEvent.click(await screen.findByText('Séminaire Province de Tétouan'));

    const pdfBtn = await screen.findByRole('button', {
      name: /Facture Nominative CIN \(PDF\)/i,
    });
    fireEvent.click(pdfBtn);

    await waitFor(() => {
      expect(downloadGroupNominativePdf).toHaveBeenCalledWith(
        1,
        'GRP-2026-0001',
      );
    });
  });
});
