import { FormuleHebergement, TypeLigneFolio } from '@prisma/client';
import {
  buildCashierControl,
  buildDgiExportCsv,
  buildMainCourante,
  buildRestaurantPrep,
} from './operational-reports.util';

describe('operational-reports.util (Lot B4)', () => {
  it('calcule la Main Courante journalière avec ventilation et solde dû exact', () => {
    const res = buildMainCourante([
      {
        stayId: 1,
        roomNumero: '201',
        roomTypeNom: 'Double',
        guestNom: 'Benali',
        guestPrenom: 'Youssef',
        companyRaisonSociale: 'Province de Tétouan',
        formule: FormuleHebergement.BED_AND_BREAKFAST,
        nbAdultes: 2,
        nbEnfants: 1,
        statut: 'EN_COURS',
        dateCheckin: new Date('2026-12-06'),
        dateCheckoutPrevue: new Date('2026-12-08'),
        lignes: [
          { type: TypeLigneFolio.HEBERGEMENT, montant: 800, annulee: false },
          { type: TypeLigneFolio.RESTAURANT, montant: 191.4, annulee: false },
          { type: TypeLigneFolio.TAXE_SEJOUR, montant: 8.6, annulee: false },
          { type: TypeLigneFolio.EXTRA, montant: 120, annulee: false },
          { type: TypeLigneFolio.PAIEMENT, montant: 500, annulee: false },
          { type: TypeLigneFolio.EXTRA, montant: 99, annulee: true },
        ],
      },
    ]);

    expect(res.rows).toHaveLength(1);
    expect(res.rows[0].totalTtc).toBe(1120);
    expect(res.rows[0].paiements).toBe(500);
    expect(res.rows[0].soldeDu).toBe(620);
    expect(res.totaux.chambres).toBe(1);
    expect(res.totaux.soldeDu).toBe(620);
  });

  it('agrège le Contrôle de Caisse par moyen et par caissier', () => {
    const res = buildCashierControl([
      {
        id: 1,
        createdAt: new Date('2026-12-06T10:00:00Z'),
        moyen: 'ESPECES',
        montant: 450,
        cashierName: 'Admin Makarim',
        cashierEmail: 'admin@makarim.test',
        roomNumero: '101',
        guestName: 'Karim Tazi',
        invoiceNumero: '001/26',
      },
      {
        id: 2,
        createdAt: new Date('2026-12-06T11:00:00Z'),
        moyen: 'CHEQUE',
        montant: 1500,
        cashierName: 'Admin Makarim',
        cashierEmail: 'admin@makarim.test',
        roomNumero: '202',
        guestName: 'Province de Tétouan',
        invoiceNumero: '003/26',
      },
    ]);

    expect(res.totalGeneral).toBe(1950);
    expect(res.nbTransactions).toBe(2);
    expect(res.parMoyen.find((m) => m.moyen === 'ESPECES')?.total).toBe(450);
    expect(res.parMoyen.find((m) => m.moyen === 'CHEQUE')?.total).toBe(1500);
    expect(res.parCaissier[0].caissier).toBe('Admin Makarim');
    expect(res.parCaissier[0].total).toBe(1950);
  });

  it('calcule les couverts Préparation Restaurant par formule (RO/BB/DP/PC)', () => {
    const res = buildRestaurantPrep([
      {
        stayId: 1,
        roomNumero: '101',
        guestName: 'Client BB',
        formule: FormuleHebergement.BED_AND_BREAKFAST,
        nbAdultes: 2,
        nbEnfants: 1,
      },
      {
        stayId: 2,
        roomNumero: '102',
        guestName: 'Client DP',
        formule: FormuleHebergement.HALF_BOARD,
        nbAdultes: 2,
        nbEnfants: 0,
      },
      {
        stayId: 3,
        roomNumero: '103',
        guestName: 'Client PC',
        formule: FormuleHebergement.FULL_BOARD,
        nbAdultes: 1,
        nbEnfants: 0,
      },
      {
        stayId: 4,
        roomNumero: '104',
        guestName: 'Client RO',
        formule: FormuleHebergement.ROOM_ONLY,
        nbAdultes: 2,
        nbEnfants: 0,
      },
    ]);

    expect(res.totaux.petitDejeuner).toBe(6); // 3 + 2 + 1
    expect(res.totaux.dejeuner).toBe(1); // PC only
    expect(res.totaux.diner).toBe(3); // DP + PC
  });

  it('génère un CSV Export Comptable DGI complet avec ICE et ventilation fiscale', () => {
    const csv = buildDgiExportCsv([
      {
        dateEmission: new Date('2026-12-06T12:00:00Z'),
        numero: '003/26',
        statut: 'EMISE',
        typeFacture: 'DETAILLEE',
        estConsolidee: true,
        clientOuSociete: 'Province de Tétouan',
        clientIce: '001122334455667',
        chambre: 'MULTI',
        totalHt: 1810.36,
        totalTva10: 181.04,
        totalTva20: 0,
        totalTaxes: 8.6,
        montantTotal: 2000,
        modePaiement: 'EN_COMPTE',
        dateEcheance: new Date('2027-01-05'),
      },
    ]);

    expect(csv).toContain('NumeroFacture');
    expect(csv).toContain('ICEClient');
    expect(csv).toContain('003/26');
    expect(csv).toContain('001122334455667');
    expect(csv).toContain('1810.36');
    expect(csv).toContain('2000.00');
  });
});
