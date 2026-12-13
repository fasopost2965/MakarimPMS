import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../api', () => ({
  getMyAgentActivity: vi.fn(),
}));

import { AgentActivityPage } from './AgentActivityPage';
import { getMyAgentActivity } from '../api';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getMyAgentActivity).mockResolvedValue({
    agent: {
      id: 7,
      nom: 'Nadia Benali',
      email: 'nadia@makarim.ma',
      role: 'Réceptionniste',
    },
    periode: { from: '2026-12-01', to: '2026-12-07' },
    kpis: {
      totalEncaisse: 2500.5,
      nombreEncaissements: 3,
      reservationsCreees: 2,
      caReservationsEstime: 4200,
      checkinsEffectues: 4,
      notesRestaurant: 2,
      montantRestaurant: 480,
      totalActions: 9,
    },
    ventilationPaiements: [
      { mode: 'CARTE', count: 2, total: 2000.5 },
      { mode: 'ESPECES', count: 1, total: 500 },
    ],
    reservationsRecentes: [
      {
        id: 42,
        reference: 'RES-00042',
        guestName: 'Youssef El Fassi',
        roomNumber: '204',
        dateArrivee: '2026-12-10',
        dateDepart: '2026-12-12',
        statut: 'CONFIRMEE',
        montantTotal: 2400,
      },
    ],
    activiteRecente: [
      {
        id: 'log-1',
        action: 'CREATE_RESTAURANT_CHARGE',
        targetEntity: 'FolioLine',
        targetId: 301,
        motif: 'Tajine royal et thé à la menthe en terrasse',
        createdAt: '2026-12-06T19:30:00.000Z',
      },
      {
        id: 'log-2',
        action: 'CREATE_POLICE_RECORD',
        targetEntity: 'POLICE_RECORD',
        targetId: 88,
        motif: 'Arrivée chambre 204',
        createdAt: '2026-12-06T14:15:00.000Z',
      },
    ],
  });
});

describe('AgentActivityPage — Mon Activité & Performance', () => {
  it('affiche les KPI, la ventilation paiements, les réservations et historique en français', async () => {
    render(
      <AgentActivityPage userName="Nadia Benali" userRole="Réceptionniste" />,
    );

    expect(
      screen.getByRole('heading', { name: /Mon Activité & Performance/i }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('2500.50 MAD')).toBeInTheDocument();
    });

    expect(
      screen.getByText(/Nadia Benali · Réceptionniste/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Carte bancaire')).toBeInTheDocument();
    expect(screen.getByText('Espèces')).toBeInTheDocument();
    expect(screen.getByText('RES-00042')).toBeInTheDocument();
    expect(screen.getByText('Youssef El Fassi')).toBeInTheDocument();
    expect(screen.getByText('Confirmée')).toBeInTheDocument();

    // Actions traduites en français (zéro clé anglaise brute)
    expect(screen.getByText('Note restaurant enregistrée')).toBeInTheDocument();
    expect(screen.getByText('Fiche de police DGSN créée')).toBeInTheDocument();
    expect(
      screen.queryByText('CREATE_RESTAURANT_CHARGE'),
    ).not.toBeInTheDocument();
  });

  it("recharge l'activité lors d'un clic sur un raccourci de période", async () => {
    render(
      <AgentActivityPage userName="Nadia Benali" userRole="Réceptionniste" />,
    );

    await waitFor(() => {
      expect(getMyAgentActivity).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: "Aujourd'hui" }));

    await waitFor(() => {
      expect(getMyAgentActivity).toHaveBeenCalledTimes(2);
    });
  });
});
