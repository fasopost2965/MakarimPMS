import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { HotelConfig } from '@/features/parameters/types';
import type { Folio, Invoice } from '../types';

vi.mock('@/features/parameters/api', () => ({
  getHotelConfig: vi.fn(),
}));

vi.mock('../api', () => ({
  recordInvoicePrint: vi.fn(),
  downloadInvoicePdf: vi.fn(),
}));

import { InvoicePrintModal } from './InvoicePrintModal';
import { getHotelConfig } from '@/features/parameters/api';
import { recordInvoicePrint } from '../api';

const ISO = '2026-01-15T00:00:00.000Z';

const invoice: Invoice = {
  id: 1,
  numero: 'FAC-202601-000001',
  montantTotal: '1572.00',
  statut: 'EMISE',
  createdAt: ISO,
  creditNotes: [],
  payments: [],
};

const folio: Pick<Folio, 'libelle' | 'lignes'> = {
  libelle: 'Folio principal',
  lignes: [
    {
      id: 1,
      type: 'HEBERGEMENT',
      libelle: 'Hébergement — 1 nuit',
      montant: '1200.00',
      tauxTva: '10',
      annulee: false,
      createdAt: ISO,
    },
    {
      id: 2,
      type: 'TAXE_SEJOUR',
      libelle: 'Taxe de séjour',
      montant: '12.00',
      tauxTva: '0',
      annulee: false,
      createdAt: ISO,
    },
    {
      id: 3,
      type: 'PAIEMENT',
      libelle: 'Paiement espèces',
      montant: '500.00',
      tauxTva: '0',
      annulee: false,
      createdAt: ISO,
    },
    {
      id: 4,
      type: 'EXTRA',
      libelle: 'Extra annulé',
      montant: '80.00',
      tauxTva: '20',
      annulee: true,
      createdAt: ISO,
    },
  ],
};

const guest = { nom: 'Alaoui', prenom: 'Karim', email: 'karim@example.com' };
const room = { numero: '502', roomType: { nom: 'Quadruple' } };

// CH-042 (docs/execution/PLAN_MISE_EN_PRODUCTION_BETA.md, Phase B) — deux
// garanties non négociables pour un document remis à un client réel :
// (1) jamais de coordonnées légales fabriquées quand HotelConfig ne les
// porte pas (contrairement à MakarimPMS_v2, qui affichait un ICE/RC/CNSS
// factices en toute circonstance) ; (2) un seul total affiché, celui déjà
// figé sur la facture (Invoice.montantTotal, ADR-004), jamais recalculé
// côté client à partir d'un taux de TVA supposé.
describe('InvoicePrintModal — pas de données fabriquées, un seul total figé', () => {
  it("n'affiche aucune ligne ICE/RC/IF quand HotelConfig ne les porte pas", async () => {
    vi.mocked(getHotelConfig).mockResolvedValue({
      id: 1,
      raisonSociale: 'Hôtel Makarim',
      ice: '',
      identifiantFiscal: '',
      rc: '',
      adresse: '',
      logoUrl: null,
      categorieEtoiles: 3,
      devise: 'MAD',
      formatDate: 'DD/MM/YYYY',
      updatedAt: ISO,
    } satisfies HotelConfig);

    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={invoice}
        folio={folio}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Hôtel Makarim')).toBeInTheDocument();
    });
    expect(screen.queryByText(/ICE:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/RC:/)).not.toBeInTheDocument();
  });

  it('affiche ICE/RC/IF réels quand HotelConfig les porte, jamais de valeur inventée', async () => {
    vi.mocked(getHotelConfig).mockResolvedValue({
      id: 1,
      raisonSociale: 'Hôtel Makarim SARL',
      ice: '001234567000089',
      identifiantFiscal: '45678912',
      rc: '9876',
      adresse: 'Tétouan, Maroc',
      logoUrl: null,
      categorieEtoiles: 3,
      devise: 'MAD',
      formatDate: 'DD/MM/YYYY',
      updatedAt: ISO,
    } satisfies HotelConfig);

    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={invoice}
        folio={folio}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/ICE: 001234567000089/)).toBeInTheDocument();
    });
    expect(screen.getByText(/RC: 9876/)).toBeInTheDocument();
    expect(screen.getByText(/IF: 45678912/)).toBeInTheDocument();
  });

  it('affiche uniquement le total TTC déjà figé sur la facture, sans le recalculer', async () => {
    vi.mocked(getHotelConfig).mockResolvedValue(null as unknown as HotelConfig);

    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={invoice}
        folio={folio}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Total TTC')).toBeInTheDocument();
    });
    expect(screen.getByText('1572.00 MAD')).toBeInTheDocument();

    // Lignes PAIEMENT et annulées absentes du tableau imprimable.
    expect(screen.queryByText('Paiement espèces')).not.toBeInTheDocument();
    expect(screen.queryByText('Extra annulé')).not.toBeInTheDocument();
    // Ligne hébergement bien présente avec son montant TTC (pas de TVA
    // recalculée dessus — FIN-102/UX-001B).
    expect(screen.getByText(/Hébergement — 1 nuit/)).toBeInTheDocument();
    expect(screen.getByText('1200.00')).toBeInTheDocument();
  });
});

// UX-001E — bloc "Déjà réglé"/"Reste à payer" ajouté sous le Total TTC,
// calculé par agrégation locale sur `folio.lignes` (jamais `invoice.payments`
// ni `computeSoldeDu`, voir InvoicePrintModal.tsx).
describe('InvoicePrintModal — UX-001E (déjà réglé / reste à payer)', () => {
  beforeEach(() => {
    vi.mocked(getHotelConfig).mockResolvedValue(null as unknown as HotelConfig);
  });

  it('affiche Déjà réglé et Reste à payer pour un paiement partiel', async () => {
    // Charges 1200 + 12 = 1212, Total TTC figé = 1572.00 (invoice mock
    // ci-dessus) ; un seul paiement PAIEMENT de 500.00 dans folio.lignes.
    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={invoice}
        folio={folio}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Déjà réglé')).toBeInTheDocument();
    });
    expect(screen.getByText('500.00 MAD')).toBeInTheDocument();
    expect(screen.getByText('Reste à payer')).toBeInTheDocument();
    expect(screen.getByText('1072.00 MAD')).toBeInTheDocument();
  });

  it('affiche Reste à payer = 0.00 MAD quand la facture est intégralement réglée (reproduction incident : 1594+100+6=1700, réglé 750+950)', async () => {
    const invoiceReglee: Invoice = {
      ...invoice,
      montantTotal: '1700.00',
    };
    const folioRegle: Pick<Folio, 'libelle' | 'lignes'> = {
      libelle: 'Folio principal',
      lignes: [
        {
          id: 10,
          type: 'HEBERGEMENT',
          libelle: 'Hébergement',
          montant: '1594.00',
          tauxTva: '0',
          annulee: false,
          createdAt: ISO,
        },
        {
          id: 11,
          type: 'EXTRA',
          libelle: 'Extra',
          montant: '100.00',
          tauxTva: '0',
          annulee: false,
          createdAt: ISO,
        },
        {
          id: 12,
          type: 'TAXE_SEJOUR',
          libelle: 'Taxe de séjour',
          montant: '6.00',
          tauxTva: '0',
          annulee: false,
          createdAt: ISO,
        },
        {
          id: 13,
          type: 'PAIEMENT',
          libelle: 'Règlement espèces',
          montant: '750.00',
          tauxTva: '0',
          annulee: false,
          createdAt: ISO,
        },
        {
          id: 14,
          type: 'PAIEMENT',
          libelle: 'Règlement carte',
          montant: '950.00',
          tauxTva: '0',
          annulee: false,
          createdAt: ISO,
        },
      ],
    };

    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={invoiceReglee}
        folio={folioRegle}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Total TTC')).toBeInTheDocument();
    });
    // Total TTC et Déjà réglé affichent tous deux 1700.00 MAD ici (facture
    // intégralement réglée) — les deux occurrences sont attendues.
    expect(screen.getAllByText('1700.00 MAD')).toHaveLength(2);
    expect(screen.getByText('Déjà réglé')).toBeInTheDocument();
    expect(screen.getByText('Reste à payer')).toBeInTheDocument();
    expect(screen.getByText('0.00 MAD')).toBeInTheDocument();
    // Les lignes de règlement n'apparaissent jamais dans le tableau des
    // prestations.
    expect(screen.queryByText('Règlement espèces')).not.toBeInTheDocument();
    expect(screen.queryByText('Règlement carte')).not.toBeInTheDocument();
  });

  it("n'affiche pas le bloc Déjà réglé/Reste à payer quand aucun paiement n'existe", async () => {
    const folioSansPaiement: Pick<Folio, 'libelle' | 'lignes'> = {
      libelle: 'Folio principal',
      lignes: [
        {
          id: 20,
          type: 'HEBERGEMENT',
          libelle: 'Hébergement',
          montant: '1200.00',
          tauxTva: '0',
          annulee: false,
          createdAt: ISO,
        },
      ],
    };
    const invoiceSansPaiement: Invoice = {
      ...invoice,
      montantTotal: '1200.00',
    };

    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={invoiceSansPaiement}
        folio={folioSansPaiement}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Total TTC')).toBeInTheDocument();
    });
    expect(screen.queryByText('Déjà réglé')).not.toBeInTheDocument();
    expect(screen.queryByText('Reste à payer')).not.toBeInTheDocument();
  });

  // GL-003B (avance de prolongation) encaisse volontairement plus que le
  // solde courant pour préfinancer un supplément pas encore matérialisé —
  // une facture peut être générée dans cette fenêtre. Le trop-perçu ne doit
  // jamais disparaître silencieusement derrière un "Reste à payer : 0.00".
  it('affiche un crédit client distinct quand le total réglé dépasse le total TTC (trop-perçu, plusieurs paiements)', async () => {
    const invoiceCredit: Invoice = { ...invoice, montantTotal: '200.00' };
    const folioCredit: Pick<Folio, 'libelle' | 'lignes'> = {
      libelle: 'Folio principal',
      lignes: [
        {
          id: 30,
          type: 'HEBERGEMENT',
          libelle: 'Hébergement',
          montant: '200.00',
          tauxTva: '0',
          annulee: false,
          createdAt: ISO,
        },
        {
          id: 31,
          type: 'PAIEMENT',
          libelle: 'Règlement espèces',
          montant: '200.00',
          tauxTva: '0',
          annulee: false,
          createdAt: ISO,
        },
        {
          id: 32,
          type: 'PAIEMENT',
          libelle: 'Avance prolongation ESPECES',
          montant: '200.00',
          tauxTva: '0',
          annulee: false,
          createdAt: ISO,
        },
      ],
    };

    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={invoiceCredit}
        folio={folioCredit}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Total TTC')).toBeInTheDocument();
    });
    expect(screen.getByText('Déjà réglé')).toBeInTheDocument();
    expect(screen.getByText('400.00 MAD')).toBeInTheDocument();
    expect(screen.getByText('Reste à payer')).toBeInTheDocument();
    expect(screen.getByText('Crédit client / Trop-perçu')).toBeInTheDocument();
    // "200.00 MAD" apparaît deux fois (Total TTC ET Crédit client, montants
    // identiques dans ce scénario) — les deux occurrences sont attendues.
    expect(screen.getAllByText('200.00 MAD')).toHaveLength(2);
    expect(screen.queryByText('Règlement espèces')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Avance prolongation ESPECES'),
    ).not.toBeInTheDocument();
  });

  it("n'affiche pas de ligne crédit client quand il n'y a pas de trop-perçu", async () => {
    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={invoice}
        folio={folio}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Total TTC')).toBeInTheDocument();
    });
    expect(
      screen.queryByText('Crédit client / Trop-perçu'),
    ).not.toBeInTheDocument();
  });
});

describe('InvoicePrintModal — Lot B1 (CGI Art. 145, 3 formats, DUPLICATA)', () => {
  beforeEach(() => {
    vi.mocked(getHotelConfig).mockResolvedValue({
      id: 1,
      raisonSociale: 'Hôtel Makarim SARL',
      ice: '002270052000083',
      identifiantFiscal: '33737846',
      rc: '25149',
      cnss: '1322850',
      patente: '51102480',
      telephone: '+212 539 96 15 15',
      adresse: 'Avenue Hassan II, Tétouan',
      logoUrl: null,
      categorieEtoiles: 2,
      devise: 'MAD',
      formatDate: 'DD/MM/YYYY',
      updatedAt: ISO,
    } satisfies HotelConfig);
  });

  it('affiche la ventilation fiscale figée (HT, TVA 10 %, TVA 20 %, TPT+TS), le montant en lettres, CNSS/Patente et ICE client', async () => {
    const invoiceDgi: Invoice = {
      ...invoice,
      numero: '001/26',
      montantTotal: '520.00',
      totalHt: '459.73',
      totalTva10: '35.97',
      totalTva20: '20.00',
      totalTaxes: '4.30',
      printCount: 0,
      clientIce: '001122334455667',
    };

    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={invoiceDgi}
        folio={folio}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/CNSS: 1322850/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Patente: 51102480/)).toBeInTheDocument();
    expect(
      screen.getByText(/ICE Client : 001122334455667/),
    ).toBeInTheDocument();
    expect(screen.getByText('Total HT')).toBeInTheDocument();
    expect(screen.getByText('459.73 MAD')).toBeInTheDocument();
    expect(screen.getByText('35.97 MAD')).toBeInTheDocument();
    expect(screen.getAllByText('20.00 MAD').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('4.30 MAD')).toBeInTheDocument();
    expect(screen.getByText(/Cinq cent vingt dirhams/)).toBeInTheDocument();
  });

  it('permet de basculer entre Détaillée, Synthétique et Pro-forma et gère DUPLICATA via POST /invoices/:id/print', async () => {
    vi.mocked(recordInvoicePrint).mockResolvedValue({
      id: 1,
      numero: 'FAC-202601-000001',
      printCount: 2,
      isDuplicate: true,
    });

    render(
      <InvoicePrintModal
        open
        onClose={() => {}}
        invoice={{ ...invoice, printCount: 1 }}
        folio={folio}
        guest={guest}
        room={room}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Déjà imprimée 1 fois/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Synthétique' }));
    expect(screen.getByText('Hébergement')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pro-forma' }));
    expect(screen.getByText('FACTURE PRO-FORMA')).toBeInTheDocument();
    expect(screen.getByText('Document non comptable')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Détaillée' }));
    fireEvent.click(screen.getByRole('button', { name: /Imprimer \/ PDF/i }));

    await waitFor(() => {
      expect(recordInvoicePrint).toHaveBeenCalledWith(1);
    });
    await waitFor(() => {
      expect(screen.getByText(/DUPLICATA \(n°2\)/)).toBeInTheDocument();
    });
  });
});
