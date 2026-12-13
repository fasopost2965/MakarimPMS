import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { CompanyLedgerResponse, ReceivablesResponse } from '../types';

vi.mock('../api', () => ({
  getReceivables: vi.fn(),
  getCompanyLedger: vi.fn(),
  createCompany: vi.fn(),
  createConsolidatedInvoice: vi.fn(),
  recordCompanyPayment: vi.fn(),
  updateCompany: vi.fn(),
  addCompanyContact: vi.fn(),
  removeCompanyContact: vi.fn(),
}));

vi.mock('@/features/billing/api', () => ({
  getInvoice: vi.fn(),
  downloadInvoicePdf: vi.fn(),
  recordInvoicePrint: vi.fn(),
}));

vi.mock('@/features/parameters/api', () => ({
  getHotelConfig: vi.fn().mockResolvedValue(null),
}));

import { CompaniesPage } from './CompaniesPage';
import {
  createConsolidatedInvoice,
  getCompanyLedger,
  getReceivables,
  recordCompanyPayment,
} from '../api';
import { downloadInvoicePdf } from '@/features/billing/api';

const ISO = '2026-12-06T10:00:00.000Z';

const sampleReceivables: ReceivablesResponse = {
  kpis: {
    totalComptes: 2,
    totalEncours: '18500.00',
    totalEnRetard: '12000.00',
    comptesEnRetard: 1,
    comptesPlafondDepasse: 1,
    enCoursNonFacture: '6500.00',
    encaisseCeMois: '4200.00',
  },
  rows: [
    {
      company: {
        id: 1,
        raisonSociale: 'Province de Tétouan',
        ice: '002270052000083',
        adresse: 'Avenue Mohammed V, Tétouan',
        conditionsPaiement: 'Virement 30 jours',
        delaiPaiementJours: 30,
        plafondCredit: '10000.00',
        contacts: [],
        createdAt: ISO,
      },
      nonEchu: '0.00',
      retard1a30: '4000.00',
      retard31a60: '8000.00',
      retard61a90: '0.00',
      retardPlus90: '0.00',
      totalEnRetard: '12000.00',
      soldeTotal: '12000.00',
      enCoursNonFacture: '0.00',
      nbFoliosNonFactures: 0,
      plafondDepasse: true,
      dernierPaiement: {
        montant: '4200.00',
        date: ISO,
        moyen: 'VIREMENT',
      },
    },
    {
      company: {
        id: 2,
        raisonSociale: 'Amendis Tétouan',
        ice: '001122334455667',
        conditionsPaiement: 'Chèque 30 jours',
        delaiPaiementJours: 30,
        plafondCredit: '50000.00',
        contacts: [],
        createdAt: ISO,
      },
      nonEchu: '6500.00',
      retard1a30: '0.00',
      retard31a60: '0.00',
      retard61a90: '0.00',
      retardPlus90: '0.00',
      totalEnRetard: '0.00',
      soldeTotal: '6500.00',
      enCoursNonFacture: '6500.00',
      nbFoliosNonFactures: 2,
      plafondDepasse: false,
      dernierPaiement: null,
    },
  ],
};

const sampleLedger: CompanyLedgerResponse = {
  company: sampleReceivables.rows[1].company,
  synthese: {
    encours: '6500.00',
    nonEchu: '6500.00',
    retard1a30: '0.00',
    retard31a60: '0.00',
    retard61a90: '0.00',
    retardPlus90: '0.00',
    totalEnRetard: '0.00',
    plafondCredit: '50000.00',
    creditDisponible: '43500.00',
    plafondDepasse: false,
  },
  folios: [
    {
      id: 101,
      libelle: 'Folio principal',
      statutFolio: 'EN_COMPTE',
      dateMiseEnCompte: ISO,
      dateEcheance: ISO,
      totalCharges: '3500.00',
      totalPaye: '0.00',
      soldeDu: '3500.00',
      factureActive: null,
      stay: {
        id: 10,
        statut: 'CHECKOUT',
        dateCheckin: ISO,
        dateCheckoutPrevue: ISO,
        dateCheckoutReelle: ISO,
        guest: { id: 1, nom: 'Idrissi', prenom: 'Omar' },
        room: { id: 1, numero: '201' },
      },
    },
  ],
  factures: [],
  paiements: [],
};

describe('CompaniesPage — Lot B2 (City Ledger, Balance Âgée, Grand Livre)', () => {
  beforeEach(() => {
    vi.mocked(getReceivables).mockResolvedValue(sampleReceivables);
    vi.mocked(getCompanyLedger).mockResolvedValue(sampleLedger);
    vi.mocked(createConsolidatedInvoice).mockResolvedValue({
      id: 99,
      numero: '002/26',
      montantTotal: '3500.00',
      statut: 'EMISE',
      createdAt: ISO,
      creditNotes: [],
      payments: [],
    });
  });

  it('affiche les KPI City Ledger et filtre par En retard / Plafond dépassé', async () => {
    render(<CompaniesPage />);

    await waitFor(() => {
      expect(screen.getByText('Province de Tétouan')).toBeInTheDocument();
    });
    expect(screen.getByText('Amendis Tétouan')).toBeInTheDocument();

    fireEvent.click(screen.getByText(/En retard · 1/));
    expect(screen.getByText('Province de Tétouan')).toBeInTheDocument();
    expect(screen.queryByText('Amendis Tétouan')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText(/Tous les comptes · 2/));
    expect(screen.getByText('Amendis Tétouan')).toBeInTheDocument();
  });

  it('valide strictement les 15 chiffres ICE lors de la création de compte', async () => {
    render(<CompaniesPage />);

    await waitFor(() => {
      expect(screen.getByText('Province de Tétouan')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Nouveau compte/i }));
    fireEvent.change(screen.getByLabelText(/ICE \(15 chiffres/i), {
      target: { value: '12345' },
    });
    expect(
      screen.getByText(/doit contenir exactement 15 chiffres/i),
    ).toBeInTheDocument();
  });

  it('ouvre le Grand Livre et génère une facture consolidée B2B', async () => {
    render(<CompaniesPage />);

    await waitFor(() => {
      expect(screen.getByText('Amendis Tétouan')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Amendis Tétouan'));
    await waitFor(() => {
      expect(screen.getByText(/Retour à la Balance Âgée/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText(/Sélectionner folio #101/i));
    fireEvent.click(
      screen.getByRole('button', { name: /Générer facture consolidée \(1\)/i }),
    );

    await waitFor(() => {
      expect(createConsolidatedInvoice).toHaveBeenCalledWith(2, {
        folioIds: [101],
      });
    });
  });

  it('ouvre le Relevé de compte Palace et télécharge le PDF officiel d’une facture B2B', async () => {
    vi.mocked(getCompanyLedger).mockResolvedValue({
      ...sampleLedger,
      factures: [
        {
          id: 55,
          numero: '055/26',
          montantTotal: '3500.00',
          totalHt: '3181.82',
          totalTva10: '318.18',
          totalTva20: '0.00',
          totalTaxes: '0.00',
          statut: 'EMISE',
          estConsolidee: true,
          nbFolios: 1,
          printCount: 0,
          dateEcheance: ISO,
          createdAt: ISO,
        },
      ],
      paiements: [
        {
          id: 77,
          folioId: 101,
          roomNumero: '201',
          guestNom: 'Omar Idrissi',
          moyen: 'VIREMENT',
          montant: '1000.00',
          createdAt: ISO,
        },
      ],
    });
    vi.mocked(downloadInvoicePdf).mockResolvedValue(undefined);

    render(<CompaniesPage />);

    await waitFor(() => {
      expect(screen.getByText('Amendis Tétouan')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Amendis Tétouan'));
    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: /Relevé de compte \(PDF \/ Imprimer\)/i,
        }),
      ).toBeInTheDocument();
    });

    // Ouvre la modale Relevé de compte Palace 5*
    fireEvent.click(
      screen.getByRole('button', {
        name: /Relevé de compte \(PDF \/ Imprimer\)/i,
      }),
    );
    expect(
      await screen.findByText(/RELEVÉ DE COMPTE · GRAND LIVRE CLIENT/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Hôtel Makarim Tétouan/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Règlement · Virement bancaire/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Règlement VIREMENT/)).not.toBeInTheDocument();
    expect(screen.getByText(/Totaux & Solde net dû/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Imprimer \/ Enregistrer en PDF/i }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));

    // Onglet Factures B2B : bouton Télécharger PDF officiel
    fireEvent.click(
      screen.getByRole('button', { name: /Factures B2B \(1\)/i }),
    );
    const downloadBtn = await screen.findByRole('button', {
      name: /Télécharger PDF officiel/i,
    });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(downloadInvoicePdf).toHaveBeenCalledWith(55);
    });
  });

  it('affiche les libellés lisibles et le résumé du folio dans la modale Enregistrer un règlement B2B', async () => {
    vi.mocked(recordCompanyPayment).mockResolvedValue({
      id: 88,
      montant: '1500.00',
      moyen: 'VIREMENT',
    } as never);

    render(<CompaniesPage />);

    await waitFor(() => {
      expect(screen.getByText('Amendis Tétouan')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Amendis Tétouan'));
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Enregistrer un règlement B2B/i }),
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Enregistrer un règlement B2B/i }),
    );

    // Les deux Select affichent les libellés lisibles (et non l'ID brut ou la clé enum)
    const folioTrigger = await screen.findByRole('combobox', {
      name: /Folio à régler/i,
    });
    expect(folioTrigger.textContent).toContain('Folio #101');
    expect(folioTrigger.textContent).toContain('Ch. 201');
    expect(folioTrigger.textContent).toContain('Idrissi');

    const moyenTrigger = screen.getByRole('combobox', {
      name: /Mode de règlement/i,
    });
    expect(moyenTrigger.textContent).toContain('Virement bancaire');
    expect(moyenTrigger.textContent).not.toContain('VIREMENT');

    // Résumé clair du folio sélectionné
    const summary = screen.getByTestId('b2b-folio-summary');
    expect(summary).toHaveTextContent('Montant facturé');
    expect(summary).toHaveTextContent('Déjà réglé');
    expect(summary).toHaveTextContent('Solde dû');

    // Validation si le montant dépasse le solde dû
    const montantInput = screen.getByLabelText(/Montant \(MAD\)/i);
    fireEvent.change(montantInput, { target: { value: '5000' } });
    expect(
      screen.getByText(/Ne peut pas dépasser le solde dû/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Valider le règlement/i }),
    ).toBeDisabled();

    // Soumission valide
    fireEvent.change(montantInput, { target: { value: '1500' } });
    fireEvent.change(screen.getByLabelText(/Référence/i), {
      target: { value: 'VIR-2026-001' },
    });
    fireEvent.click(
      screen.getByRole('button', { name: /Valider le règlement/i }),
    );

    await waitFor(() => {
      expect(recordCompanyPayment).toHaveBeenCalledWith(
        2,
        expect.objectContaining({
          folioId: 101,
          montant: 1500,
          moyen: 'VIREMENT',
          reference: 'VIR-2026-001',
        }),
      );
    });
  });
});
