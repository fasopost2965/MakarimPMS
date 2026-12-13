import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, TypeLigneFolio } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ParametersService } from '../parameters/parameters.service';
import { calculerVentilationFiscale } from './utils/ventilation-fiscale.util';
import { buildSanitizedCsv } from '../../common/utils/csv-sanitize.util';
import {
  buildCashierControl,
  buildMainCourante,
  buildRestaurantPrep,
} from './utils/operational-reports.util';

// Module strictement read-only (docs/modules/reporting.md INV-REP-001) :
// uniquement des `findMany` Prisma, jamais d'écriture. BR-COM-002.
@Injectable()
export class FinancialReportingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametersService: ParametersService,
  ) {}

  private plageDates(dateDebut: string, dateFin: string) {
    const debut = new Date(dateDebut);
    // Borne exclusive du lendemain de dateFin pour inclure toute la journée
    // de fin (mêmes horaires-limites que housekeeping/common/date-range.ts).
    const finExclusive = new Date(
      new Date(dateFin).getTime() + 24 * 60 * 60 * 1000,
    );
    if (debut >= finExclusive) {
      throw new BadRequestException(
        'dateDebut doit être strictement antérieure à dateFin.',
      );
    }
    return { debut, finExclusive };
  }

  async getFinancialSummary(dateDebut: string, dateFin: string) {
    const { debut, finExclusive } = this.plageDates(dateDebut, dateFin);

    const lignes = await this.prisma.folioLine.findMany({
      where: { createdAt: { gte: debut, lt: finExclusive } },
    });
    const taxRates = await this.parametersService.getTaxRateMap();

    const ventilation = calculerVentilationFiscale(lignes, taxRates);
    return {
      periode: { dateDebut, dateFin },
      ...ventilation,
    };
  }

  async exportGrandLivre(dateDebut: string, dateFin: string): Promise<string> {
    const { debut, finExclusive } = this.plageDates(dateDebut, dateFin);

    const lignes = await this.prisma.folioLine.findMany({
      where: { createdAt: { gte: debut, lt: finExclusive } },
      include: { folio: true },
      orderBy: { createdAt: 'asc' },
    });

    return buildSanitizedCsv(
      [
        'date',
        'folioId',
        'sejourId',
        'type',
        'libelle',
        'montantHT',
        'annulee',
      ],
      lignes.map((l) => [
        l.createdAt.toISOString(),
        l.folioId,
        l.folio.stayId,
        l.type,
        l.libelle,
        l.montant.toString(),
        l.annulee,
      ]),
    );
  }

  // Détail des taxes configurables collectées sur une plage de dates,
  // groupé par taxe (taxRateConfigId) — distinct de getFinancialSummary
  // ci-dessus, qui n'expose que des totaux agrégés (TVA hébergement/extras,
  // taxe de séjour) sans le détail par taxe individuelle. Agrège
  // exclusivement depuis FolioLine (jamais Invoice, qui ne stocke que le
  // TTC global) — cohérent avec exportGrandLivre. `taxRateConfigId` n'est
  // renseigné que sur les lignes générées par
  // BillingService.generateInvoice (voir schema.prisma, commentaire
  // FolioLine.taxRateConfigId) ; la TVA n'y figure jamais (appliquée en
  // marge, jamais matérialisée en ligne propre).
  async getTaxesReport(
    dateDebut: string,
    dateFin: string,
    taxeId?: number,
    tresorOnly?: boolean,
  ) {
    const { debut, finExclusive } = this.plageDates(dateDebut, dateFin);

    const [lignes, taxes] = await Promise.all([
      this.prisma.folioLine.findMany({
        where: {
          createdAt: { gte: debut, lt: finExclusive },
          type: TypeLigneFolio.TAXE_SEJOUR,
          taxRateConfigId: taxeId ?? { not: null },
          annulee: false,
        },
      }),
      // Façade parameters — jamais de lecture Prisma directe de
      // TaxRateConfig hors du module parameters.
      this.parametersService.findTaxRates(),
    ]);

    const taxesById = new Map(taxes.map((t) => [t.id, t]));

    const parTaxe = new Map<
      number,
      {
        taxeId: number;
        type: string;
        mode: string;
        collectePourTresor: boolean;
        montantCollecte: Prisma.Decimal;
        nbLignes: number;
      }
    >();

    for (const ligne of lignes) {
      if (!ligne.taxRateConfigId) continue;
      const config = taxesById.get(ligne.taxRateConfigId);
      if (!config) continue;
      if (tresorOnly && !config.collectePourTresor) continue;

      const entry = parTaxe.get(config.id) ?? {
        taxeId: config.id,
        type: config.type,
        mode: config.mode,
        collectePourTresor: config.collectePourTresor,
        montantCollecte: new Prisma.Decimal(0),
        nbLignes: 0,
      };
      entry.montantCollecte = entry.montantCollecte.add(ligne.montant);
      entry.nbLignes += 1;
      parTaxe.set(config.id, entry);
    }

    const detail = Array.from(parTaxe.values()).map((e) => ({
      ...e,
      montantCollecte: e.montantCollecte.toFixed(2),
    }));

    return {
      periode: { dateDebut, dateFin },
      // Section Trésor : sous-ensemble des taxes reversées à l'État
      // (collectePourTresor = true), isolée pour la déclaration DGI —
      // toujours un sous-ensemble de `detail`, jamais une source distincte.
      tresor: detail.filter((d) => d.collectePourTresor),
      detail,
    };
  }

  // Lot B4 — Main Courante journalière hôtelière (read-only)
  async getMainCourante(dateStr?: string) {
    const normalizedDate =
      typeof dateStr === 'string' && dateStr.trim()
        ? dateStr.trim().slice(0, 10)
        : null;
    const targetDate = normalizedDate
      ? new Date(`${normalizedDate}T00:00:00.000Z`)
      : (() => {
          const d = new Date();
          d.setUTCHours(0, 0, 0, 0);
          return d;
        })();
    const nextDay = new Date(targetDate.getTime() + 24 * 60 * 60 * 1000);

    const stays = await this.prisma.stay.findMany({
      where: {
        deletedAt: null,
        OR: [
          { statut: 'EN_COURS' },
          {
            dateCheckin: { lt: nextDay },
            dateCheckoutReelle: { gte: targetDate },
          },
        ],
      },
      include: {
        room: { include: { roomType: true } },
        guest: true,
        reservation: { include: { company: true } },
        folios: {
          include: {
            company: true,
            lignes: true,
          },
        },
      },
      orderBy: { room: { numero: 'asc' } },
    });

    const result = buildMainCourante(
      stays.map((s) => ({
        stayId: s.id,
        roomNumero: s.room.numero,
        roomTypeNom: s.room.roomType.nom,
        guestNom: s.guest.nom,
        guestPrenom: s.guest.prenom,
        companyRaisonSociale:
          s.folios[0]?.company?.raisonSociale ??
          s.reservation?.company?.raisonSociale ??
          null,
        formule: s.formule,
        nbAdultes: s.nbAdultes ?? s.nombreOccupants ?? 1,
        nbEnfants: s.nbEnfants ?? 0,
        statut: s.statut,
        dateCheckin: s.dateCheckin,
        dateCheckoutPrevue: s.dateCheckoutPrevue,
        lignes: s.folios.flatMap((f) =>
          f.lignes.map((l) => ({
            type: l.type,
            montant: Number(l.montant),
            annulee: l.annulee,
          })),
        ),
      })),
    );

    return {
      date: targetDate.toISOString().slice(0, 10),
      ...result,
    };
  }

  // Lot B4 — Contrôle de Caisse par moyen de paiement et caissier (read-only)
  async getCashierControl(dateDebut: string, dateFin: string) {
    const { debut, finExclusive } = this.plageDates(dateDebut, dateFin);

    const payments = await this.prisma.payment.findMany({
      where: {
        deletedAt: null,
        createdAt: { gte: debut, lt: finExclusive },
      },
      include: {
        user: { select: { id: true, nom: true, email: true } },
        invoice: { select: { numero: true } },
        folio: {
          include: {
            stay: {
              include: {
                room: { select: { numero: true } },
                guest: { select: { nom: true, prenom: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const control = buildCashierControl(
      payments.map((p) => ({
        id: p.id,
        createdAt: p.createdAt,
        moyen: p.moyen,
        montant: Number(p.montant),
        cashierName: p.user?.nom ?? 'Système / Non attribué',
        cashierEmail: p.user?.email ?? null,
        roomNumero: p.folio.stay.room.numero,
        guestName:
          `${p.folio.stay.guest.prenom} ${p.folio.stay.guest.nom}`.trim(),
        invoiceNumero: p.invoice?.numero ?? null,
      })),
    );

    return {
      periode: { dateDebut, dateFin },
      ...control,
    };
  }

  // Lot B4 — Feuille de Préparation Restaurant (couverts PD / DP / PC)
  async getRestaurantPrep(dateStr?: string) {
    const normalizedDate =
      typeof dateStr === 'string' && dateStr.trim()
        ? dateStr.trim().slice(0, 10)
        : null;
    const targetDate = normalizedDate
      ? new Date(`${normalizedDate}T00:00:00.000Z`)
      : (() => {
          const d = new Date();
          d.setUTCHours(0, 0, 0, 0);
          return d;
        })();

    const stays = await this.prisma.stay.findMany({
      where: {
        deletedAt: null,
        statut: 'EN_COURS',
      },
      include: {
        room: { select: { numero: true } },
        guest: { select: { nom: true, prenom: true } },
      },
      orderBy: { room: { numero: 'asc' } },
    });

    const prep = buildRestaurantPrep(
      stays.map((s) => ({
        stayId: s.id,
        roomNumero: s.room.numero,
        guestName: `${s.guest.prenom} ${s.guest.nom}`.trim(),
        formule: s.formule,
        nbAdultes: s.nbAdultes ?? s.nombreOccupants ?? 1,
        nbEnfants: s.nbEnfants ?? 0,
      })),
    );

    return {
      date: targetDate.toISOString().slice(0, 10),
      ...prep,
    };
  }

  // Lot B4 — Export Comptable DGI complet (factures CGI Art. 145 figées)
  async exportDgiJournal(dateDebut: string, dateFin: string): Promise<string> {
    const { debut, finExclusive } = this.plageDates(dateDebut, dateFin);

    const invoices = await this.prisma.invoice.findMany({
      where: { createdAt: { gte: debut, lt: finExclusive } },
      include: {
        company: true,
        payments: { where: { deletedAt: null } },
        folio: {
          include: {
            company: true,
            stay: { include: { guest: true, room: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return buildSanitizedCsv(
      [
        'Date',
        'NumeroFacture',
        'Statut',
        'TypeFacture',
        'Consolidee',
        'ClientOuSociete',
        'ICEClient',
        'Chambre',
        'TotalHT',
        'TVA10',
        'TVA20',
        'TaxesStatutaires',
        'TotalTTC',
        'ModePaiement',
        'DateEcheance',
      ],
      invoices.map((inv) => {
        const company = inv.company ?? inv.folio.company;
        const guest = inv.folio.stay.guest;
        const clientOuSociete = company
          ? company.raisonSociale
          : `${guest.prenom} ${guest.nom}`.trim();
        const modePaiement =
          inv.payments.length > 0
            ? [...new Set(inv.payments.map((p) => p.moyen))].join('+')
            : inv.folio.statutFolio === 'EN_COMPTE'
              ? 'EN_COMPTE'
              : 'NON_REGLE';

        return [
          inv.createdAt.toISOString().slice(0, 10),
          inv.numero,
          inv.statut,
          inv.typeFacture,
          inv.estConsolidee ? 'OUI' : 'NON',
          clientOuSociete,
          inv.clientIce ?? company?.ice ?? '',
          inv.estConsolidee ? 'CONSOLIDEE' : inv.folio.stay.room.numero,
          Number(inv.totalHt).toFixed(2),
          Number(inv.totalTva10).toFixed(2),
          Number(inv.totalTva20).toFixed(2),
          Number(inv.totalTaxes).toFixed(2),
          Number(inv.montantTotal).toFixed(2),
          modePaiement,
          inv.dateEcheance ? inv.dateEcheance.toISOString().slice(0, 10) : '',
        ];
      }),
    );
  }
}
