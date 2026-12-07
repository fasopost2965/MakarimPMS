import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Guest, GuestInvoice, GuestStayHistorique } from '../types';

vi.mock('../api', () => ({
  createGuest: vi.fn(),
  getGuestFactures: vi.fn(),
  getGuestHistorique: vi.fn(),
  searchGuests: vi.fn(),
  updateGuest: vi.fn(),
  updateGuestCategorie: vi.fn(),
}));

vi.mock('../useDuplicateWarning', () => ({
  useDuplicateWarning: () => [],
}));

import { GuestsPage } from './GuestsPage';
import { getGuestFactures, getGuestHistorique, searchGuests } from '../api';

function guest(overrides: Partial<Guest> = {}): Guest {
  return {
    id: 1,
    nom: 'Diallo',
    prenom: 'Aminata',
    pieceIdentite: 'AB1234',
    nationalite: 'Guinéenne',
    telephone: '+212600000000',
    email: 'aminata@example.com',
    categorie: 'STANDARD',
    preferences: 'étage élevé',
    createdAt: '2025-01-15T10:00:00.000Z',
    ...overrides,
  };
}

function stay(
  id: number,
  dateCheckin: string,
  dateCheckout: string,
): GuestStayHistorique {
  return {
    id,
    roomId: id,
    room: {
      id,
      numero: String(100 + id),
      roomTypeId: 1,
      statut: 'LIBRE_PROPRE',
      roomType: { id: 1, nom: 'Single', prixBase: '400', capacite: 1 },
    },
    dateCheckin,
    dateCheckoutPrevue: dateCheckout,
    dateCheckoutReelle: dateCheckout,
    statut: 'CHECKOUT',
  };
}

function invoice(
  id: number,
  montantTotal: string,
  statut: GuestInvoice['statut'] = 'EMISE',
): GuestInvoice {
  return {
    id,
    numero: `FAC-${id}`,
    montantTotal,
    statut,
    createdAt: '2026-07-12T10:00:00.000Z',
    creditNotes: [],
    payments: [],
  };
}

function mockInitialList() {
  vi.mocked(searchGuests).mockResolvedValue([guest()]);
}

describe('GuestsPage — Sprint 001', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(searchGuests).mockReset();
    vi.mocked(getGuestHistorique).mockReset();
    vi.mocked(getGuestFactures).mockReset();
  });

  it('affiche des indicateurs factuels robustes à partir des données existantes', async () => {
    mockInitialList();
    vi.mocked(getGuestHistorique).mockResolvedValue([
      stay(1, '2026-07-01T15:00:00.000Z', '2026-07-04T00:00:00.000Z'),
      stay(2, '2026-07-10T15:00:00.000Z', '2026-07-12T00:00:00.000Z'),
    ]);
    vi.mocked(getGuestFactures).mockResolvedValue([
      invoice(1, '100.50'),
      invoice(2, '40.00', 'ANNULEE_PAR_AVOIR'),
      invoice(3, 'montant-invalide'),
    ]);

    render(<GuestsPage />);
    await userEvent.click(
      await screen.findByRole('button', { name: /Diallo/ }, { timeout: 4000 }),
    );

    const metrics = await screen.findByLabelText(
      'Indicateurs factuels du client',
    );
    expect(metrics).toHaveTextContent('Séjours2');
    expect(metrics).toHaveTextContent('Nuitées5');
    expect(metrics).toHaveTextContent('Dernier séjour10/07/2026');
    expect(metrics).toHaveTextContent(/Total facturé100,50.MAD/);
    expect(metrics).not.toHaveTextContent('NaN');
    expect(metrics).not.toHaveTextContent('Invalid Date');
  });

  it("conserve les factures disponibles si l'historique échoue et permet de le recharger", async () => {
    mockInitialList();
    vi.mocked(getGuestHistorique)
      .mockRejectedValueOnce(new Error('Le service ne répond pas'))
      .mockResolvedValueOnce([
        stay(1, '2026-07-01T00:00:00.000Z', '2026-07-03T00:00:00.000Z'),
      ]);
    vi.mocked(getGuestFactures).mockResolvedValue([invoice(1, '250.00')]);

    render(<GuestsPage />);
    await userEvent.click(
      await screen.findByRole('button', { name: /Diallo/ }, { timeout: 4000 }),
    );

    expect(
      await screen.findByText('Historique indisponible'),
    ).toBeInTheDocument();
    expect(screen.getByText('FAC-1')).toBeInTheDocument();
    expect(screen.getByText(/250,00.MAD/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('101')).toBeInTheDocument();
    expect(
      screen.queryByText('Historique indisponible'),
    ).not.toBeInTheDocument();
  });

  it('contextualise la recherche et permet de la réinitialiser', async () => {
    vi.mocked(searchGuests)
      .mockResolvedValueOnce([guest()])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([guest()]);
    vi.mocked(getGuestHistorique).mockResolvedValue([]);
    vi.mocked(getGuestFactures).mockResolvedValue([]);
    const user = userEvent.setup();

    render(<GuestsPage />);
    const search = await screen.findByRole('textbox', {
      name: 'Rechercher un client',
    });
    await screen.findByRole('button', { name: /Diallo/ });
    await user.type(search, 'inconnu');

    expect(await screen.findByText('Aucun client trouvé')).toBeInTheDocument();
    expect(searchGuests).toHaveBeenLastCalledWith('inconnu');

    await user.click(
      screen.getByRole('button', { name: 'Effacer la recherche' }),
    );
    await waitFor(() =>
      expect(searchGuests).toHaveBeenLastCalledWith(undefined),
    );
    expect(
      await screen.findByRole('button', { name: /Diallo/ }),
    ).toBeInTheDocument();
  });

  it('utilise une disposition empilée avant le point de rupture large', async () => {
    mockInitialList();
    vi.mocked(getGuestHistorique).mockResolvedValue([]);
    vi.mocked(getGuestFactures).mockResolvedValue([]);

    const { container } = render(<GuestsPage />);
    await screen.findByRole('button', { name: /Diallo/ });

    expect(
      container.querySelector(
        '.grid.grid-cols-1.xl\\:grid-cols-\\[340px_minmax\\(0\\,1fr\\)\\]',
      ),
    ).toBeInTheDocument();
  });

  it("ignore les réponses obsolètes de l'historique et des factures après un changement de client", async () => {
    vi.mocked(searchGuests).mockResolvedValue([
      guest({ id: 1, nom: 'Guest', prenom: 'One' }),
      guest({ id: 2, nom: 'Guest', prenom: 'Two' }),
    ]);

    let resolveHistorique1: (data: GuestStayHistorique[]) => void;
    let resolveFactures1: (data: GuestInvoice[]) => void;
    const promiseHistorique1 = new Promise<GuestStayHistorique[]>((resolve) => {
      resolveHistorique1 = resolve;
    });
    const promiseFactures1 = new Promise<GuestInvoice[]>((resolve) => {
      resolveFactures1 = resolve;
    });

    vi.mocked(getGuestHistorique).mockImplementation(async (id) => {
      if (id === 1) return promiseHistorique1;
      return [];
    });
    vi.mocked(getGuestFactures).mockImplementation(async (id) => {
      if (id === 1) return promiseFactures1;
      return [];
    });

    render(<GuestsPage />);
    const guest1Btn = await screen.findByRole('button', { name: /Guest One/ });
    const guest2Btn = await screen.findByRole('button', { name: /Guest Two/ });

    await userEvent.click(guest1Btn);
    await userEvent.click(guest2Btn);

    resolveHistorique1!([
      stay(99, '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z'),
    ]);
    resolveFactures1!([invoice(99, '999.00')]);

    await waitFor(() => {
      expect(screen.queryByText('99')).not.toBeInTheDocument();
      expect(screen.queryByText('FAC-99')).not.toBeInTheDocument();
    });
  });

  it("conserve l'historique disponible si les factures échouent et permet de les recharger", async () => {
    mockInitialList();
    vi.mocked(getGuestFactures)
      .mockRejectedValueOnce(new Error('Erreur factures'))
      .mockResolvedValueOnce([invoice(1, '300.00')]);
    vi.mocked(getGuestHistorique).mockResolvedValue([
      stay(1, '2026-07-01T00:00:00.000Z', '2026-07-03T00:00:00.000Z'),
    ]);

    render(<GuestsPage />);
    await userEvent.click(
      await screen.findByRole('button', { name: /Diallo/ }, { timeout: 4000 }),
    );

    expect(
      await screen.findByText('Factures indisponibles'),
    ).toBeInTheDocument();
    expect(screen.getByText('101')).toBeInTheDocument();
    expect(screen.getByText('Terminé')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('FAC-1')).toBeInTheDocument();
    expect(
      screen.queryByText('Factures indisponibles'),
    ).not.toBeInTheDocument();
  });

  it('pagine la liste clients par tranches de 25 avec navigation Précédent / Suivant', async () => {
    const manyGuests = Array.from({ length: 30 }, (_, i) =>
      guest({
        id: i + 1,
        nom: `Client${String(i + 1).padStart(2, '0')}`,
        prenom: 'Test',
      }),
    );
    vi.mocked(searchGuests).mockResolvedValue(manyGuests);
    vi.mocked(getGuestHistorique).mockResolvedValue([]);
    vi.mocked(getGuestFactures).mockResolvedValue([]);

    render(<GuestsPage />);

    expect(
      await screen.findByText('Affichage 1–25 sur 30 clients'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Client01 Test/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Client26 Test/ }),
    ).not.toBeInTheDocument();

    const prevBtn = screen.getByRole('button', { name: /Précédent/i });
    const nextBtn = screen.getByRole('button', { name: /Suivant/i });
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    await userEvent.click(nextBtn);

    expect(
      screen.getByText('Affichage 26–30 sur 30 clients'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Client26 Test/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Client01 Test/ }),
    ).not.toBeInTheDocument();
    expect(nextBtn).toBeDisabled();
    expect(prevBtn).toBeEnabled();
  });
});
