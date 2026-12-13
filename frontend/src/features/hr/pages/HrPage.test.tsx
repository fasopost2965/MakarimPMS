import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Employee, PaySlip, StatutCourant, TimeShift } from '../types';

vi.mock('../api', () => ({
  listEmployees: vi.fn(),
  createEmployee: vi.fn(),
  historiqueEmployee: vi.fn(),
  ajusterSegment: vi.fn(),
  calculerPaie: vi.fn(),
  validerPaie: vi.fn(),
  listSlipsValides: vi.fn(),
  statutCourant: vi.fn(),
}));

import { HrPage } from './HrPage';
import {
  historiqueEmployee,
  listEmployees,
  listSlipsValides,
  statutCourant,
} from '../api';

function mockEmployee(overrides: Partial<Employee> = {}): Employee {
  return {
    id: 1,
    userId: 10,
    matriculeCnss: 'CNSS-1001',
    salaireBase: '8000.00',
    dateEmbauche: '2024-03-15T00:00:00.000Z',
    actif: true,
    user: { id: 10, nom: 'Nadia Benali', email: 'nadia@makarim.ma' },
    ...overrides,
  };
}

function mockPaySlip(overrides: Partial<PaySlip> = {}): PaySlip {
  return {
    id: 101,
    employeeId: 1,
    mois: 11,
    annee: 2026,
    salaireBase: '8000.00',
    indemnites: '500.00',
    retenueCnss: '358.40',
    retenueAmo: '192.10',
    salaireNet: '7949.50',
    estValide: true,
    issuedAt: '2026-11-30T10:00:00.000Z',
    validatedById: 1,
    ...overrides,
  };
}

function mockShift(overrides: Partial<TimeShift> = {}): TimeShift {
  return {
    id: 50,
    employeeId: 1,
    statut: 'TERMINE',
    startedAt: '2026-11-28T08:00:00.000Z',
    endedAt: '2026-11-28T16:30:00.000Z',
    segments: [
      {
        id: 501,
        timeShiftId: 50,
        type: 'TRAVAIL',
        debut: '2026-11-28T08:00:00.000Z',
        fin: '2026-11-28T12:00:00.000Z',
      },
      {
        id: 502,
        timeShiftId: 50,
        type: 'PAUSE',
        debut: '2026-11-28T12:00:00.000Z',
        fin: '2026-11-28T12:30:00.000Z',
      },
      {
        id: 503,
        timeShiftId: 50,
        type: 'TRAVAIL',
        debut: '2026-11-28T12:30:00.000Z',
        fin: '2026-11-28T16:30:00.000Z',
      },
    ],
    ...overrides,
  };
}

const DEFAULT_STATUS: StatutCourant = {
  hasEmployee: true,
  bloqueDeconnexion: true,
  statut: 'ACTIF',
  timeShiftId: 50,
  startedAt: '2026-12-07T08:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listEmployees).mockResolvedValue([
    mockEmployee(),
    mockEmployee({
      id: 2,
      userId: 11,
      matriculeCnss: 'CNSS-2002',
      salaireBase: '6000.00',
      actif: true,
      user: { id: 11, nom: 'Karim Tazi', email: 'karim@makarim.ma' },
    }),
    mockEmployee({
      id: 3,
      userId: 12,
      matriculeCnss: null,
      salaireBase: '4500.00',
      actif: false,
      user: { id: 12, nom: 'Salma Idrissi', email: 'salma@makarim.ma' },
    }),
  ]);
  vi.mocked(listSlipsValides).mockResolvedValue([
    mockPaySlip({ id: 101, employeeId: 1, salaireNet: '7949.50' }),
    mockPaySlip({
      id: 102,
      employeeId: 2,
      salaireBase: '6000.00',
      indemnites: '0.00',
      retenueCnss: '268.80',
      retenueAmo: '135.60',
      salaireNet: '5595.60',
    }),
  ]);
  vi.mocked(statutCourant).mockResolvedValue(DEFAULT_STATUS);
  vi.mocked(historiqueEmployee).mockResolvedValue([mockShift()]);
});

describe('HrPage — KPI, recherche employés et onglets', () => {
  it('affiche le bandeau Palace et les 4 KPI dérivés des données chargées', async () => {
    render(<HrPage />);

    expect(
      await screen.findByRole('heading', {
        name: /Ressources Humaines · Pointage & Paie/i,
      }),
    ).toBeInTheDocument();

    const kpiRegion = screen.getByRole('region', {
      name: /Indicateurs Ressources Humaines/i,
    });
    expect(within(kpiRegion).getByText('Employés actifs')).toBeInTheDocument();
    expect(
      within(kpiRegion).getByText('En service / Pointés'),
    ).toBeInTheDocument();
    expect(
      within(kpiRegion).getByText('Fiches de paie générées'),
    ).toBeInTheDocument();
    expect(
      within(kpiRegion).getByText('Masse salariale nette (MAD)'),
    ).toBeInTheDocument();

    // 2 employés actifs, statut En cours, 2 bulletins, masse nette 13 545,10 MAD
    expect(within(kpiRegion).getByText('En cours')).toBeInTheDocument();
    expect(
      within(kpiRegion).getByText(/Sur 3 dossiers RH/i),
    ).toBeInTheDocument();
    expect(
      within(kpiRegion).getByText(/13[\s\u202f]545,10 MAD/),
    ).toBeInTheDocument();
  });

  it('filtre la liste des employés par recherche instantanée (nom / CNSS) et par statut', async () => {
    const user = userEvent.setup();
    render(<HrPage />);

    expect(await screen.findByText('Nadia Benali')).toBeInTheDocument();
    expect(screen.getByText('Karim Tazi')).toBeInTheDocument();
    expect(screen.getByText('Salma Idrissi')).toBeInTheDocument();

    // Recherche par matricule CNSS
    const searchInput = screen.getByRole('searchbox', {
      name: /Rechercher un employé/i,
    });
    await user.type(searchInput, 'CNSS-2002');
    expect(screen.getByText('Karim Tazi')).toBeInTheDocument();
    expect(screen.queryByText('Nadia Benali')).not.toBeInTheDocument();
    expect(screen.queryByText('Salma Idrissi')).not.toBeInTheDocument();

    // Effacer puis filtrer sur Inactifs
    await user.clear(searchInput);
    await user.click(screen.getByRole('button', { name: 'Inactifs' }));
    expect(screen.getByText('Salma Idrissi')).toBeInTheDocument();
    expect(screen.queryByText('Nadia Benali')).not.toBeInTheDocument();
  });

  it('bascule entre les onglets Pointage et Paie et affiche les données dédiées', async () => {
    const user = userEvent.setup();
    render(<HrPage />);

    expect(await screen.findByText('Nadia Benali')).toBeInTheDocument();

    // Basculer sur l'onglet Pointage
    await user.click(screen.getByRole('tab', { name: /Pointage/i }));
    expect(
      screen.getByRole('heading', {
        name: /Historique de pointage & corrections rétroactives/i,
      }),
    ).toBeInTheDocument();

    // Sélectionner Nadia Benali et vérifier la durée travaillée (8h 00min)
    await user.selectOptions(
      screen.getByLabelText(/Sélectionner un employé/i),
      '1',
    );
    expect(
      await screen.findByText(/Service #50 — Nadia Benali/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/8h 00min/)).toBeInTheDocument();
    expect(historiqueEmployee).toHaveBeenCalledWith(1);

    // Basculer sur l'onglet Paie
    await user.click(screen.getByRole('tab', { name: /Paie/i }));
    expect(
      screen.getByRole('heading', { name: /Calculer un bulletin de paie/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Bulletins validés/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/7[\s\u202f]949,50 MAD/)).toBeInTheDocument();
    expect(screen.getByText(/5[\s\u202f]595,60 MAD/)).toBeInTheDocument();
  });
});
