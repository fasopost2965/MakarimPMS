import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  ChannelRoomTypeMapping,
  HotelConfig,
  RbacMatrix,
  SeasonRate,
  TaxRateConfig,
} from '../types';
import type { Room, RoomType } from '../../reservations/types';

vi.mock('../api', () => ({
  getHotelConfig: vi.fn(),
  updateHotelConfig: vi.fn(),
  listTaxRates: vi.fn(),
  updateTaxRate: vi.fn(),
  listSeasonRates: vi.fn(),
  createSeasonRate: vi.fn(),
  updateSeasonRate: vi.fn(),
  deleteSeasonRate: vi.fn(),
  listChannelMappings: vi.fn(),
  createChannelMapping: vi.fn(),
  deleteChannelMapping: vi.fn(),
  getRbacMatrix: vi.fn(),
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
  getHotelConfig,
  getRbacMatrix,
  listChannelMappings,
  listSeasonRates,
  listTaxRates,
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
    taux: '10.00',
    applicableA: 'Hébergement',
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
  roles: [
    {
      id: 1,
      nom: 'Administrateur',
      actionsParModule: {
        reservations: ['read', 'write', 'delete'],
        billing: ['read', 'write', 'validate'],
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

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getHotelConfig).mockResolvedValue(MOCK_HOTEL_CONFIG);
  vi.mocked(listTaxRates).mockResolvedValue(MOCK_TAX_RATES);
  vi.mocked(listSeasonRates).mockResolvedValue(MOCK_SEASON_RATES);
  vi.mocked(listChannelMappings).mockResolvedValue(MOCK_CHANNEL_MAPPINGS);
  vi.mocked(getRbacMatrix).mockResolvedValue(MOCK_RBAC_MATRIX);
  vi.mocked(listRooms).mockResolvedValue(MOCK_ROOMS);
  vi.mocked(listRoomTypes).mockResolvedValue([MOCK_ROOM_TYPE]);
});

describe('ParametersPage', () => {
  it('affiche l’en-tête Palace, les 6 sections et suit la section active dans la sous-navigation', async () => {
    const user = userEvent.setup();
    render(<ParametersPage />);

    expect(
      screen.getByRole('heading', { name: /Paramètres de l'établissement/i }),
    ).toBeInTheDocument();

    const sectionHeadings = [
      "Identité de l'hôtel",
      'Taux & taxes',
      'Grille tarifaire',
      'Canaux OTA',
      'Chambres & types',
      'Rôles & permissions',
    ];

    for (const title of sectionHeadings) {
      expect(
        await screen.findByRole('heading', { level: 2, name: title }),
      ).toBeInTheDocument();
    }

    const nav = screen.getByRole('navigation', {
      name: /Sections des paramètres/i,
    });
    const identiteLink = within(nav).getByRole('link', {
      name: "Identité de l'hôtel",
    });
    const rolesLink = within(nav).getByRole('link', {
      name: 'Rôles & permissions',
    });

    expect(identiteLink).toHaveAttribute('aria-current', 'location');
    expect(rolesLink).not.toHaveAttribute('aria-current');

    await user.click(rolesLink);

    expect(rolesLink).toHaveAttribute('aria-current', 'location');
    expect(identiteLink).not.toHaveAttribute('aria-current');
  });

  it('préserve le configurateur d’image de fond de l’écran de connexion', async () => {
    render(<ParametersPage />);

    expect(
      await screen.findByText(/Image de fond de l'écran de connexion/i),
    ).toBeInTheDocument();
    expect(
      screen.getByAltText(/Aperçu de l'image de fond de connexion/i),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/Ou saisir une URL d'image \(HTTPS\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Prévisualiser URL/i }),
    ).toBeDisabled();
  });

  it('filtre dynamiquement les modules de la matrice RBAC', async () => {
    const user = userEvent.setup();
    render(<ParametersPage />);

    expect(await screen.findByText('reservations')).toBeInTheDocument();
    expect(screen.getByText('billing')).toBeInTheDocument();
    expect(screen.getByText('parameters')).toBeInTheDocument();
    expect(screen.getByText('housekeeping')).toBeInTheDocument();
    expect(screen.getByText(/4 \/ 4 module\(s\)/i)).toBeInTheDocument();

    const filterInput = screen.getByLabelText(/Filtrer les modules/i);
    await user.type(filterInput, 'bill');

    expect(screen.getByText('billing')).toBeInTheDocument();
    expect(screen.queryByText('reservations')).not.toBeInTheDocument();
    expect(screen.queryByText('housekeeping')).not.toBeInTheDocument();
    expect(screen.getByText(/1 \/ 4 module\(s\)/i)).toBeInTheDocument();

    await user.clear(filterInput);
    await user.type(filterInput, 'inexistant');

    expect(
      screen.getByText(/Aucun module ne correspond à « inexistant »/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/0 \/ 4 module\(s\)/i)).toBeInTheDocument();
  });
});
