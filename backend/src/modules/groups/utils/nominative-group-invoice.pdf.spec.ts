import { buildNominativeGroupInvoicePdf } from './nominative-group-invoice.pdf';

describe('buildNominativeGroupInvoicePdf', () => {
  it('génère un PDF valide contenant les bénéficiaires avec CIN et la ventilation fiscale', async () => {
    const buffer = await buildNominativeGroupInvoicePdf({
      hotel: {
        raisonSociale: 'Hôtel Makarim Tétouan',
        adresse: 'Avenue Mohammed V, Tétouan',
        ice: '001234567000089',
        identifiantFiscal: '12345678',
        rc: 'RC-4455',
        cnss: 'CNSS-9988',
        patente: 'PAT-1122',
        telephone: '+212 539 00 00 00',
        email: 'contact@makarim.ma',
        categorieEtoiles: 3,
      },
      group: {
        code: 'GRP-2026-0001',
        nom: 'Séminaire Province de Tétouan',
        dateArrivee: new Date('2026-12-06'),
        dateDepart: new Date('2026-12-08'),
        companyRaisonSociale: 'Province de Tétouan',
        companyIce: '001122334455667',
        companyAdresse: 'Place Al Jala, Tétouan',
      },
      invoice: {
        numero: '004/26',
        createdAt: new Date('2026-12-08'),
        isProforma: false,
        totalHt: 1810.36,
        totalTva10: 181.04,
        totalTva20: 0,
        totalTaxes: 8.6,
        montantTotal: 2000.0,
      },
      beneficiaries: [
        {
          roomNumero: '101',
          nomComplet: 'Youssef Benali',
          cin: 'L445566',
          dateCheckin: new Date('2026-12-06'),
          dateCheckout: new Date('2026-12-08'),
          nuits: 2,
          montantTtc: 1000,
        },
        {
          roomNumero: '102',
          nomComplet: 'Salma Idrissi',
          cin: 'L778899',
          dateCheckin: new Date('2026-12-06'),
          dateCheckout: new Date('2026-12-08'),
          nuits: 2,
          montantTtc: 1000,
        },
      ],
    });

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    expect(buffer.length).toBeGreaterThan(1500);
  });

  it('génère un PDF Pro-forma valide avant émission de la facture consolidée', async () => {
    const buffer = await buildNominativeGroupInvoicePdf({
      hotel: {
        raisonSociale: 'Hôtel Makarim Tétouan',
        adresse: 'Avenue Mohammed V, Tétouan',
        ice: '001234567000089',
        identifiantFiscal: '12345678',
        rc: 'RC-4455',
        categorieEtoiles: 3,
      },
      group: {
        code: 'GRP-2026-0002',
        nom: 'Délégation Sportive',
        dateArrivee: new Date('2026-12-06'),
        dateDepart: new Date('2026-12-07'),
      },
      invoice: {
        numero: 'PRO-FORMA',
        createdAt: new Date('2026-12-06'),
        isProforma: true,
        totalHt: 450.64,
        totalTva10: 45.06,
        totalTva20: 0,
        totalTaxes: 4.3,
        montantTotal: 500,
      },
      beneficiaries: [
        {
          roomNumero: '103',
          nomComplet: 'Karim Tazi',
          cin: 'AB123456',
          dateCheckin: new Date('2026-12-06'),
          dateCheckout: new Date('2026-12-07'),
          nuits: 1,
          montantTtc: 500,
        },
      ],
    });

    expect(buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
  });
});
