import { describe, expect, it, vi } from 'vitest';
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

import { getGroup, listGroups } from '../api';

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

describe('GroupsPage & parseExcelRoomingText (Lot B3)', () => {
  it('parse correctement un copier-coller Excel (TSV ou CSV point-virgule)', () => {
    const parsed = parseExcelRoomingText(
      'Benali\tYoussef\tL445566\t0612345678\nIdrissi;Salma;L778899;0698765432',
    );
    expect(parsed).toEqual([
      { nom: 'Benali', prenom: 'Youssef', cin: 'L445566', telephone: '0612345678' },
      { nom: 'Idrissi', prenom: 'Salma', cin: 'L778899', telephone: '0698765432' },
    ]);
  });

  it('affiche la liste des groupes et ouvre la vue détail avec Rooming List et PDF Nominatif', async () => {
    vi.mocked(listGroups).mockResolvedValue(groupListFixture);
    vi.mocked(getGroup).mockResolvedValue(groupDetailFixture);

    render(<GroupsPage />);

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
});
