import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ChannelRoomTypeMapping,
  HotelConfig,
  RbacMatrix,
  SeasonRate,
  TaxRateConfig,
  UserAccount,
} from '../types';
import type { Room, RoomType } from '../../reservations/types';

vi.mock('../api', () => ({
  getHotelConfig: vi.fn(),
  updateHotelConfig: vi.fn(),
  listTaxRates: vi.fn(),
  createTaxRate: vi.fn(),
  updateTaxRate: vi.fn(),
  listSeasonRates: vi.fn(),
  createSeasonRate: vi.fn(),
  updateSeasonRate: vi.fn(),
  deleteSeasonRate: vi.fn(),
  listChannelMappings: vi.fn(),
  createChannelMapping: vi.fn(),
  deleteChannelMapping: vi.fn(),
  getRbacMatrix: vi.fn(),
  listUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  updateRolePermissions: vi.fn(),
}));

vi.mock('../../reservations/api', () => ({
  listRooms: vi.fn(),
}));

vi.mock('../../rooms/api', () => ({
  listRoomTypes: vi.fn(),
  createRoom: vi.fn(),
  updateRoom: vi.fn(),
  deleteRoom: vi.fn(),
  createRoomType: vi.fn(),
  updateRoomType: vi.fn(),
}));

import { ParametersPage } from './ParametersPage';
import {
  createTaxRate,
  createUser,
  getHotelConfig,
  getRbacMatrix,
  listChannelMappings,
  listSeasonRates,
  listTaxRates,
  listUsers,
  updateHotelConfig,
  updateRolePermissions,
  updateTaxRate,
  updateUser,
} from '../api';
import { listRooms } from '../../reservations/api';
import { listRoomTypes } from '../../rooms/api';

const MOCK_HOTEL_CONFIG: HotelConfig = {
  id: 1,
  raisonSociale: 'Hôtel Makarim Palace',
  ice: '001234567000089',
  identifiantFiscal: '12345678',
  rc: '45678',
  adresse: 'Avenue Mohammed V, Tétouan',
  logoUrl: null,
  loginBackgroundUrl: null,
  categorieEtoiles: 5,
  devise: 'MAD',
  formatDate: 'DD/MM/YYYY',
  formatNumeroFacture: 'FAC-YYYYMM-NNNNNN',
  updatedAt: '2026-08-01T10:00:00.000Z',
};

const MOCK_TAX_RATES: TaxRateConfig[] = [
  {
    id: 1,
    type: 'TVA_HEBERGEMENT',
    mode: 'POURCENTAGE',
    taux: '10.00',
    applicableA: 'Hébergement',
    actif: true,
    collectePourTresor: true,
    applicableParDefaut: true,
    actifDepuis: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 2,
    type: 'TAXE_SEJOUR',
    mode: 'MONTANT_FIXE',
    taux: '19.80',
    applicableA: 'Adultes / nuit',
    actif: true,
    collectePourTresor: true,
    applicableParDefaut: true,
    actifDepuis: '2026-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

const MOCK_ROOM_TYPE: RoomType = {
  id: 1,
  nom: 'Suite Royale',
  prixBase: '1200.00',
  capacite: 2,
};

const MOCK_ROOMS: Room[] = [
  {
    id: 10,
    numero: '101',
    roomTypeId: 1,
    etage: 1,
    statut: 'LIBRE_PROPRE',
    roomType: MOCK_ROOM_TYPE,
  },
];

const MOCK_SEASON_RATES: SeasonRate[] = [
  {
    id: 1,
    roomTypeId: 1,
    libelle: 'Haute saison été',
    dateDebut: '2026-07-01',
    dateFin: '2026-08-31',
    prixNuit: '1600.00',
  },
];

const MOCK_CHANNEL_MAPPINGS: ChannelRoomTypeMapping[] = [
  {
    id: 1,
    canal: 'BOOKING_COM',
    externalRoomTypeId: 'BKG-SUITE-01',
    roomTypeId: 1,
    roomType: { id: 1, nom: 'Suite Royale' },
    createdAt: '2026-06-01T00:00:00.000Z',
  },
];

const MOCK_RBAC_MATRIX: RbacMatrix = {
  modules: ['reservations', 'billing', 'parameters', 'housekeeping'],
  allPermissions: [
    { id: 1, module: 'reservations', action: 'read' },
    { id: 2, module: 'reservations', action: 'write' },
    { id: 3, module: 'billing', action: 'read' },
    { id: 4, module: 'billing', action: 'write' },
    { id: 5, module: 'parameters', action: 'read' },
    { id: 6, module: 'parameters', action: 'write' },
    { id: 7, module: 'housekeeping', action: 'read' },
    { id: 8, module: 'housekeeping', action: 'write' },
  ],
  roles: [
    {
      id: 1,
      nom: 'Administrateur',
      actionsParModule: {
        reservations: ['read', 'write'],
        billing: ['read', 'write'],
        parameters: ['read', 'write'],
        housekeeping: ['read', 'write'],
      },
    },
    {
      id: 2,
      nom: 'Réceptionniste',
      actionsParModule: {
        reservations: ['read', 'write'],
        billing: ['read'],
        parameters: [],
        housekeeping: ['read'],
      },
    },
  ],
};

const MOCK_USERS: UserAccount[] = [
  {
    id: 1,
    nom: 'Admin Makarim',
    email: 'admin@hotelmakarim.ma',
    actif: true,
    roleId: 1,
    role: { id: 1, nom: 'Administrateur' },
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 2,
    nom: 'Karim Réception',
    email: 'karim@hotelmakarim.ma',
    actif: true,
    roleId: 2,
    role: { id: 2, nom: 'Réceptionniste' },
    createdAt: '2026-02-01T00:00:00.000Z',
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getHotelConfig).mockResolvedValue(MOCK_HOTEL_CONFIG);
  vi.mocked(updateHotelConfig).mockImplementation(async (input) => ({
    ...MOCK_HOTEL_CONFIG,
    ...input,
  }));
  vi.mocked(listTaxRates).mockResolvedValue(MOCK_TAX_RATES);
  vi.mocked(createTaxRate).mockResolvedValue({
    id: 3,
    type: 'TAXE_REGIONALE',
    mode: 'MONTANT_FIXE',
    taux: '15.00',
    applicableA: 'Adultes / nuit',
    actif: true,
    collectePourTresor: true,
    applicableParDefaut: true,
    actifDepuis: '2026-08-01T00:00:00.000Z',
    createdAt: '2026-08-01T00:00:00.000Z',
  });
  vi.mocked(updateTaxRate).mockResolvedValue({
    ...MOCK_TAX_RATES[0],
    taux: '12.00',
    actif: false,
  });
  vi.mocked(listSeasonRates).mockResolvedValue(MOCK_SEASON_RATES);
  vi.mocked(listChannelMappings).mockResolvedValue(MOCK_CHANNEL_MAPPINGS);
  vi.mocked(getRbacMatrix).mockResolvedValue(MOCK_RBAC_MATRIX);
  vi.mocked(listUsers).mockResolvedValue(MOCK_USERS);
  vi.mocked(createUser).mockResolvedValue({
    id: 3,
    nom: 'Nadia Benali',
    email: 'nadia@hotelmakarim.ma',
    actif: true,
    roleId: 2,
    role: { id: 2, nom: 'Réceptionniste' },
    createdAt: '2026-08-01T00:00:00.000Z',
  });
  vi.mocked(updateUser).mockImplementation(async (id, input) => {
    const existing = MOCK_USERS.find((u) => u.id === id) ?? MOCK_USERS[1];
    return {
      ...existing,
      ...input,
    };
  });
  vi.mocked(updateRolePermissions).mockResolvedValue({
    id: 2,
    nom: 'Réceptionniste',
    actionsParModule: {
      reservations: ['read', 'write'],
      billing: ['read', 'write'],
      parameters: [],
      housekeeping: ['read'],
    },
  });
  vi.mocked(listRooms).mockResolvedValue(MOCK_ROOMS);
  vi.mocked(listRoomTypes).mockResolvedValue([MOCK_ROOM_TYPE]);
});

describe('ParametersPage', () => {
  it('utilise une vraie navigation par onglets et ne rend que la section active', async () => {
    const user = userEvent.setup();
    render(<ParametersPage />);

    expect(
      screen.getByRole('heading', { name: /Paramètres de l'établissement/i }),
    ).toBeInTheDocument();

    // Par défaut, seul l'onglet Identité est monté
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: "Identité de l'hôtel",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { level: 2, name: 'Taux & taxes' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', {
        level: 2,
        name: /Comptes utilisateurs/i,
      }),
    ).not.toBeInTheDocument();

    const nav = screen.getByRole('tablist', {
      name: /Sections des paramètres/i,
    });
    const identiteTab = within(nav).getByRole('tab', {
      name: "Identité de l'hôtel",
    });
    const taxesTab = within(nav).getByRole('tab', {
      name: 'Taux & taxes',
    });
    const rolesTab = within(nav).getByRole('tab', {
      name: 'Utilisateurs & rôles',
    });

    expect(identiteTab).toHaveAttribute('aria-selected', 'true');
    expect(taxesTab).toHaveAttribute('aria-selected', 'false');

    await user.click(taxesTab);

    expect(taxesTab).toHaveAttribute('aria-selected', 'true');
    expect(identiteTab).toHaveAttribute('aria-selected', 'false');
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Taux & taxes' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', {
        level: 2,
        name: "Identité de l'hôtel",
      }),
    ).not.toBeInTheDocument();

    await user.click(rolesTab);
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: /Comptes utilisateurs & Attribution des rôles/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { level: 2, name: 'Taux & taxes' }),
    ).not.toBeInTheDocument();
  });

  it("autorise l'enregistrement de l'image de fond Login sans motif obligatoire, mais exige un motif ≥ 10 car. pour un champ fiscal (ADR-005)", async () => {
    const user = userEvent.setup();
    const onBrandingUpdated = vi.fn();
    render(<ParametersPage onBrandingUpdated={onBrandingUpdated} />);

    expect(
      await screen.findByText(/Image de fond de l'écran de connexion/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Motif \(optionnel pour les changements d'apparence ou coordonnées\)/i,
      ),
    ).toBeInTheDocument();

    const urlInput = screen.getByLabelText(
      /Ou saisir une URL d'image \(HTTPS\)/i,
    );
    fireEvent.change(urlInput, {
      target: { value: 'https://cdn.hotelmakarim.ma/bg-palace.jpg' },
    });
    await user.click(
      screen.getByRole('button', { name: /Prévisualiser URL/i }),
    );

    const saveBtn = screen.getByRole('button', { name: /^Enregistrer$/i });
    expect(saveBtn).toBeEnabled();

    await user.click(saveBtn);

    expect(updateHotelConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        loginBackgroundUrl: 'https://cdn.hotelmakarim.ma/bg-palace.jpg',
      }),
    );
    expect(onBrandingUpdated).toHaveBeenCalledWith(
      expect.objectContaining({
        loginBackgroundUrl: 'https://cdn.hotelmakarim.ma/bg-palace.jpg',
      }),
    );

    // Modification d'un champ fiscal (ICE) → motif devient obligatoire (≥ 10 car.)
    const iceInput = screen.getByLabelText(/^ICE$/i);
    fireEvent.change(iceInput, { target: { value: '009999999000011' } });

    expect(
      screen.getByText(/obligatoire — modification fiscale ou légale ADR-005/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /^Enregistrer$/i }),
    ).toBeDisabled();
  });

  it('permet de créer une nouvelle taxe autonome dans l’onglet Taux & taxes', async () => {
    const user = userEvent.setup();
    render(<ParametersPage />);

    await user.click(screen.getByRole('tab', { name: 'Taux & taxes' }));

    expect(await screen.findByText('TVA hébergement')).toBeInTheDocument();
    expect(screen.getByText('10.00%')).toBeInTheDocument();
    expect(screen.getByText('19.80 MAD')).toBeInTheDocument();

    // Création d'une nouvelle taxe via FormModal
    await user.click(screen.getByRole('button', { name: /Nouvelle taxe/i }));
    expect(
      await screen.findByText('Nouvelle taxe configurable'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Code \/ libellé/i), {
      target: { value: 'TAXE_REGIONALE' },
    });
    fireEvent.change(screen.getByLabelText(/Taux \(%\)/i), {
      target: { value: '5.00' },
    });
    fireEvent.change(screen.getByLabelText(/Applicable à/i), {
      target: { value: 'Toutes prestations' },
    });
    fireEvent.change(screen.getByLabelText(/Motif \(≥ 10 caractères\)/i), {
      target: { value: 'Création taxe régionale 2026' },
    });
    await user.click(screen.getByRole('button', { name: /Créer la taxe/i }));

    expect(createTaxRate).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'TAXE_REGIONALE',
        mode: 'POURCENTAGE',
        taux: '5.00',
        applicableA: 'Toutes prestations',
        applicableParDefaut: true,
        actif: true,
        motif: 'Création taxe régionale 2026',
      }),
    );
  });

  it('permet de modifier le taux et suspendre une taxe existante', async () => {
    const user = userEvent.setup();
    render(<ParametersPage />);

    await user.click(screen.getByRole('tab', { name: 'Taux & taxes' }));
    expect(await screen.findByText('TVA hébergement')).toBeInTheDocument();

    const editButtons = screen.getAllByRole('button', { name: /^Modifier$/i });
    await user.click(editButtons[0]);

    const tauxInput = await screen.findByLabelText(/Nouveau taux/i);
    fireEvent.change(tauxInput, { target: { value: '12.00' } });
    await user.click(
      screen.getByLabelText(/Taxe active \(décocher pour suspendre/i),
    );
    fireEvent.change(screen.getByLabelText(/Motif \(≥ 10 caractères\)/i), {
      target: { value: 'Suspension temporaire TVA test' },
    });
    await user.click(screen.getByRole('button', { name: /^Enregistrer$/i }));

    expect(updateTaxRate).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        taux: '12.00',
        actif: false,
        motif: 'Suspension temporaire TVA test',
      }),
    );
  });

  it('gère les utilisateurs, filtre la matrice RBAC et enregistre les permissions d’un rôle non-Admin', async () => {
    const user = userEvent.setup();
    render(<ParametersPage />);

    await user.click(screen.getByRole('tab', { name: 'Utilisateurs & rôles' }));

    // Liste des utilisateurs
    expect(await screen.findByText('Admin Makarim')).toBeInTheDocument();
    expect(screen.getByText('Karim Réception')).toBeInTheDocument();

    // Désactivation d'un utilisateur
    const disableButtons = screen.getAllByRole('button', {
      name: /^Désactiver$/i,
    });
    await user.click(disableButtons[1]);
    expect(updateUser).toHaveBeenCalledWith(2, { actif: false });

    // Création d'un nouvel utilisateur
    await user.click(
      screen.getByRole('button', { name: /Nouvel utilisateur/i }),
    );
    fireEvent.change(screen.getByLabelText(/Nom complet/i), {
      target: { value: 'Nadia Benali' },
    });
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'nadia@hotelmakarim.ma' },
    });
    fireEvent.change(screen.getByLabelText(/Mot de passe initial/i), {
      target: { value: 'Secret1234' },
    });
    await user.click(screen.getByRole('button', { name: /Créer le compte/i }));

    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        nom: 'Nadia Benali',
        email: 'nadia@hotelmakarim.ma',
        motDePasse: 'Secret1234',
      }),
    );

    // Matrice RBAC : Administrateur verrouillé, Réceptionniste éditable
    expect(screen.getByText('Accès total')).toBeInTheDocument();
    expect(screen.getByText(/4 \/ 4 module\(s\)/i)).toBeInTheDocument();

    const billingWriteCheckbox = screen.getByLabelText(
      'Réceptionniste billing write',
    );
    expect(billingWriteCheckbox).not.toBeChecked();
    await user.click(billingWriteCheckbox);
    expect(billingWriteCheckbox).toBeChecked();

    const saveReceptionBtn = screen.getByRole('button', {
      name: /Enregistrer les permissions de Réceptionniste/i,
    });
    expect(saveReceptionBtn).toBeEnabled();
    await user.click(saveReceptionBtn);

    expect(updateRolePermissions).toHaveBeenCalledWith(2, {
      permissions: expect.arrayContaining([
        { module: 'billing', action: 'write' },
        { module: 'billing', action: 'read' },
      ]),
    });

    // Filtrage dynamique des modules
    const filterInput = screen.getByLabelText(/Filtrer les modules/i);
    fireEvent.change(filterInput, { target: { value: 'bill' } });
    expect(screen.getByText('billing')).toBeInTheDocument();
    expect(screen.queryByText('reservations')).not.toBeInTheDocument();
    expect(screen.getByText(/1 \/ 4 module\(s\)/i)).toBeInTheDocument();
  });
});
