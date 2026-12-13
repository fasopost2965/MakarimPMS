import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StatutFolio } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { BillingService } from '../billing/billing.service';
import { computeSoldeDu } from '../stay/utils/solde';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { CreateCompanyContactDto } from './dto/create-company-contact.dto';
import { CreateConsolidatedInvoiceDto } from './dto/create-consolidated-invoice.dto';
import { RecordCompanyPaymentDto } from './dto/record-company-payment.dto';
import { addDays, computeAgingBalance } from './utils/aging-balance';

const SEARCH_LIMIT = 50;
const COMPANY_INCLUDE = { contacts: true } as const;

// Lot B2 (B2B / ICE / City Ledger) — gestion des comptes entreprises, Balance
// Âgée (0-30 / 31-60 / 61-90 / >90j), Grand Livre, facturation mensuelle
// consolidée et encaissements B2B (Chèque, Virement, Espèces, Carte).
@Injectable()
export class CompaniesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billingService: BillingService,
  ) {}

  async search(q?: string) {
    if (!q) {
      return this.prisma.company.findMany({
        orderBy: { createdAt: 'desc' },
        take: SEARCH_LIMIT,
        include: COMPANY_INCLUDE,
      });
    }
    return this.prisma.company.findMany({
      where: {
        OR: [{ raisonSociale: { contains: q } }, { ice: { contains: q } }],
      },
      orderBy: { createdAt: 'desc' },
      take: SEARCH_LIMIT,
      include: COMPANY_INCLUDE,
    });
  }

  async create(dto: CreateCompanyDto) {
    return this.prisma.company.create({
      data: {
        raisonSociale: dto.raisonSociale.trim(),
        ice: dto.ice?.trim() || null,
        adresse: dto.adresse?.trim() || null,
        conditionsPaiement: dto.conditionsPaiement?.trim() || null,
        delaiPaiementJours: dto.delaiPaiementJours ?? 30,
        plafondCredit:
          dto.plafondCredit !== undefined
            ? new Prisma.Decimal(dto.plafondCredit)
            : undefined,
      },
      include: COMPANY_INCLUDE,
    });
  }

  async findOne(id: number) {
    const company = await this.prisma.company.findUnique({
      where: { id },
      include: COMPANY_INCLUDE,
    });
    if (!company) {
      throw new NotFoundException(`Entreprise ${id} introuvable.`);
    }
    return company;
  }

  async update(id: number, dto: UpdateCompanyDto) {
    await this.findOne(id);
    return this.prisma.company.update({
      where: { id },
      data: {
        raisonSociale: dto.raisonSociale?.trim(),
        ice: dto.ice !== undefined ? dto.ice.trim() || null : undefined,
        adresse:
          dto.adresse !== undefined ? dto.adresse.trim() || null : undefined,
        conditionsPaiement:
          dto.conditionsPaiement !== undefined
            ? dto.conditionsPaiement.trim() || null
            : undefined,
        delaiPaiementJours: dto.delaiPaiementJours,
        plafondCredit:
          dto.plafondCredit !== undefined
            ? new Prisma.Decimal(dto.plafondCredit)
            : undefined,
      },
      include: COMPANY_INCLUDE,
    });
  }

  async addContact(companyId: number, dto: CreateCompanyContactDto) {
    await this.findOne(companyId);
    return this.prisma.companyContact.create({
      data: { ...dto, companyId },
    });
  }

  async removeContact(companyId: number, contactId: number) {
    const contact = await this.prisma.companyContact.findUnique({
      where: { id: contactId },
    });
    if (!contact || contact.companyId !== companyId) {
      throw new NotFoundException(
        `Contact ${contactId} introuvable pour l'entreprise ${companyId}.`,
      );
    }
    await this.prisma.companyContact.delete({ where: { id: contactId } });
  }

  // --- City Ledger : Vue Receivables & Balance Âgée (style Kamra) ----------

  async getReceivables(q?: string) {
    const now = new Date();
    const startOfMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );

    const companies = await this.prisma.company.findMany({
      where: q
        ? {
            OR: [{ raisonSociale: { contains: q } }, { ice: { contains: q } }],
          }
        : undefined,
      orderBy: { raisonSociale: 'asc' },
      include: {
        contacts: true,
        folios: {
          include: {
            lignes: true,
            invoices: true,
            consolidatedLinks: { include: { invoice: true } },
            payments: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
      },
    });

    let totalEncours = new Prisma.Decimal(0);
    let totalEnRetard = new Prisma.Decimal(0);
    let comptesEnRetard = 0;
    let comptesPlafondDepasse = 0;
    let totalEnCoursNonFacture = new Prisma.Decimal(0);
    let encaisseCeMois = new Prisma.Decimal(0);

    const rows = companies.map((company) => {
      const agingItems: Array<{
        montantDu: Prisma.Decimal;
        dateEcheance: Date;
      }> = [];
      let enCoursNonFacture = new Prisma.Decimal(0);
      let nbFoliosNonFactures = 0;
      let dernierPaiement: {
        montant: string;
        date: string;
        moyen: string;
      } | null = null;

      for (const folio of company.folios) {
        // Encaissements du mois et dernier règlement
        for (const p of folio.payments) {
          if (p.createdAt >= startOfMonth) {
            encaisseCeMois = encaisseCeMois.add(p.montant);
          }
          if (
            !dernierPaiement ||
            p.createdAt.getTime() > new Date(dernierPaiement.date).getTime()
          ) {
            dernierPaiement = {
              montant: p.montant.toFixed(2),
              date: p.createdAt.toISOString(),
              moyen: p.moyen,
            };
          }
        }

        const solde = computeSoldeDu([folio]);
        if (solde.lte(0)) continue;

        const activeInvoice =
          folio.invoices.find((i) => i.statut === 'EMISE') ??
          folio.consolidatedLinks.find((l) => l.invoice.statut === 'EMISE')
            ?.invoice ??
          null;

        if (!activeInvoice) {
          enCoursNonFacture = enCoursNonFacture.add(solde);
          nbFoliosNonFactures += 1;
        }

        const dateRef =
          activeInvoice?.createdAt ?? folio.dateMiseEnCompte ?? folio.createdAt;
        const dateEcheance =
          activeInvoice?.dateEcheance ??
          addDays(dateRef, company.delaiPaiementJours);

        agingItems.push({ montantDu: solde, dateEcheance });
      }

      const aging = computeAgingBalance(agingItems, now);
      const plafondDepasse =
        company.plafondCredit !== null &&
        aging.soldeTotal.gt(company.plafondCredit);

      totalEncours = totalEncours.add(aging.soldeTotal);
      totalEnRetard = totalEnRetard.add(aging.totalEnRetard);
      totalEnCoursNonFacture = totalEnCoursNonFacture.add(enCoursNonFacture);
      if (aging.totalEnRetard.gt(0)) comptesEnRetard += 1;
      if (plafondDepasse) comptesPlafondDepasse += 1;

      return {
        company: {
          id: company.id,
          raisonSociale: company.raisonSociale,
          ice: company.ice,
          adresse: company.adresse,
          conditionsPaiement: company.conditionsPaiement,
          delaiPaiementJours: company.delaiPaiementJours,
          plafondCredit: company.plafondCredit?.toFixed(2) ?? null,
          contacts: company.contacts,
          createdAt: company.createdAt.toISOString(),
        },
        nonEchu: aging.nonEchu.toFixed(2),
        retard1a30: aging.retard1a30.toFixed(2),
        retard31a60: aging.retard31a60.toFixed(2),
        retard61a90: aging.retard61a90.toFixed(2),
        retardPlus90: aging.retardPlus90.toFixed(2),
        totalEnRetard: aging.totalEnRetard.toFixed(2),
        soldeTotal: aging.soldeTotal.toFixed(2),
        enCoursNonFacture: enCoursNonFacture.toFixed(2),
        nbFoliosNonFactures,
        plafondDepasse,
        dernierPaiement,
      };
    });

    return {
      kpis: {
        totalComptes: rows.length,
        totalEncours: totalEncours.toFixed(2),
        totalEnRetard: totalEnRetard.toFixed(2),
        comptesEnRetard,
        comptesPlafondDepasse,
        enCoursNonFacture: totalEnCoursNonFacture.toFixed(2),
        encaisseCeMois: encaisseCeMois.toFixed(2),
      },
      rows,
    };
  }

  // --- Grand Livre d'une entreprise ----------------------------------------

  async getLedger(companyId: number) {
    const now = new Date();
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      include: {
        contacts: true,
        folios: {
          orderBy: { createdAt: 'desc' },
          include: {
            lignes: true,
            invoices: true,
            consolidatedLinks: { include: { invoice: true } },
            payments: {
              where: { deletedAt: null },
              orderBy: { createdAt: 'desc' },
            },
            stay: {
              include: {
                guest: { select: { id: true, nom: true, prenom: true } },
                room: { select: { id: true, numero: true } },
              },
            },
          },
        },
        invoices: {
          orderBy: { createdAt: 'desc' },
          include: {
            folioLinks: { select: { folioId: true } },
            creditNotes: true,
          },
        },
      },
    });

    if (!company) {
      throw new NotFoundException(`Entreprise ${companyId} introuvable.`);
    }

    const agingItems: Array<{ montantDu: Prisma.Decimal; dateEcheance: Date }> =
      [];

    const foliosDetail = company.folios.map((folio) => {
      const solde = computeSoldeDu([folio]);
      const activeInvoice =
        folio.invoices.find((i) => i.statut === 'EMISE') ??
        folio.consolidatedLinks.find((l) => l.invoice.statut === 'EMISE')
          ?.invoice ??
        null;

      const totalCharges = folio.lignes
        .filter((l) => !l.annulee && l.type !== 'PAIEMENT')
        .reduce(
          (acc, l) =>
            l.type === 'AJUSTEMENT_BAISSE'
              ? acc.sub(l.montant)
              : acc.add(l.montant),
          new Prisma.Decimal(0),
        );
      const totalPaye = folio.lignes
        .filter((l) => !l.annulee && l.type === 'PAIEMENT')
        .reduce((acc, l) => acc.add(l.montant), new Prisma.Decimal(0));

      const dateRef =
        activeInvoice?.createdAt ?? folio.dateMiseEnCompte ?? folio.createdAt;
      const dateEcheance =
        activeInvoice?.dateEcheance ??
        addDays(dateRef, company.delaiPaiementJours);

      if (solde.gt(0)) {
        agingItems.push({ montantDu: solde, dateEcheance });
      }

      return {
        id: folio.id,
        libelle: folio.libelle,
        statutFolio: folio.statutFolio,
        dateMiseEnCompte: folio.dateMiseEnCompte?.toISOString() ?? null,
        dateEcheance: dateEcheance.toISOString(),
        totalCharges: totalCharges.toFixed(2),
        totalPaye: totalPaye.toFixed(2),
        soldeDu: solde.gt(0) ? solde.toFixed(2) : '0.00',
        factureActive: activeInvoice
          ? {
              id: activeInvoice.id,
              numero: activeInvoice.numero,
              estConsolidee: activeInvoice.estConsolidee,
            }
          : null,
        stay: {
          id: folio.stay.id,
          statut: folio.stay.statut,
          dateCheckin: folio.stay.dateCheckin.toISOString(),
          dateCheckoutPrevue: folio.stay.dateCheckoutPrevue.toISOString(),
          dateCheckoutReelle:
            folio.stay.dateCheckoutReelle?.toISOString() ?? null,
          guest: folio.stay.guest,
          room: folio.stay.room,
        },
      };
    });

    const aging = computeAgingBalance(agingItems, now);
    const plafondDepasse =
      company.plafondCredit !== null &&
      aging.soldeTotal.gt(company.plafondCredit);
    const creditDisponible =
      company.plafondCredit !== null
        ? company.plafondCredit.sub(aging.soldeTotal)
        : null;

    const paiements = company.folios
      .flatMap((f) =>
        f.payments.map((p) => ({
          id: p.id,
          folioId: f.id,
          roomNumero: f.stay.room.numero,
          guestNom: `${f.stay.guest.prenom} ${f.stay.guest.nom}`,
          moyen: p.moyen,
          montant: p.montant.toFixed(2),
          createdAt: p.createdAt.toISOString(),
        })),
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );

    return {
      company: {
        id: company.id,
        raisonSociale: company.raisonSociale,
        ice: company.ice,
        adresse: company.adresse,
        conditionsPaiement: company.conditionsPaiement,
        delaiPaiementJours: company.delaiPaiementJours,
        plafondCredit: company.plafondCredit?.toFixed(2) ?? null,
        contacts: company.contacts,
        createdAt: company.createdAt.toISOString(),
      },
      synthese: {
        encours: aging.soldeTotal.toFixed(2),
        nonEchu: aging.nonEchu.toFixed(2),
        retard1a30: aging.retard1a30.toFixed(2),
        retard31a60: aging.retard31a60.toFixed(2),
        retard61a90: aging.retard61a90.toFixed(2),
        retardPlus90: aging.retardPlus90.toFixed(2),
        totalEnRetard: aging.totalEnRetard.toFixed(2),
        plafondCredit: company.plafondCredit?.toFixed(2) ?? null,
        creditDisponible: creditDisponible?.toFixed(2) ?? null,
        plafondDepasse,
      },
      folios: foliosDetail,
      factures: company.invoices.map((inv) => ({
        id: inv.id,
        numero: inv.numero,
        montantTotal: inv.montantTotal.toFixed(2),
        totalHt: inv.totalHt.toFixed(2),
        totalTva10: inv.totalTva10.toFixed(2),
        totalTva20: inv.totalTva20.toFixed(2),
        totalTaxes: inv.totalTaxes.toFixed(2),
        statut: inv.statut,
        estConsolidee: inv.estConsolidee,
        nbFolios: inv.estConsolidee ? inv.folioLinks.length : 1,
        printCount: inv.printCount,
        dateEcheance: inv.dateEcheance?.toISOString() ?? null,
        createdAt: inv.createdAt.toISOString(),
      })),
      paiements,
    };
  }

  async createConsolidatedInvoice(
    companyId: number,
    dto: CreateConsolidatedInvoiceDto,
    userId?: number,
  ) {
    return this.billingService.generateConsolidatedInvoice(
      companyId,
      dto.folioIds,
      { typeFacture: dto.typeFacture, notes: dto.notes },
      userId,
    );
  }

  // Enregistrement d'un règlement B2B (Chèque, Virement, Espèces, Carte) sur
  // un folio rattaché à la société, avec idempotence, traçabilité caissier
  // (userId) et passage automatique en SOLDE dès que le solde atteint 0.
  async recordCompanyPayment(
    companyId: number,
    dto: RecordCompanyPaymentDto,
    userId?: number,
  ) {
    await this.findOne(companyId);

    const existing = await this.prisma.payment.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
    });
    if (existing) return existing;

    const montantDecimal = new Prisma.Decimal(dto.montant);

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`
          SELECT id FROM Folio WHERE id = ${dto.folioId} FOR UPDATE
        `;
        const folioLineIds = await tx.$queryRaw<Array<{ id: number }>>`
          SELECT id FROM FolioLine WHERE folioId = ${dto.folioId}
        `;
        if (folioLineIds.length > 0) {
          await tx.$queryRaw`
            SELECT id FROM FolioLine
            WHERE id IN (${Prisma.join(folioLineIds.map((l) => l.id))})
            ORDER BY id ASC
            FOR UPDATE
          `;
        }

        const folio = await tx.folio.findUnique({
          where: { id: dto.folioId },
          include: { lignes: true },
        });
        if (!folio || folio.companyId !== companyId) {
          throw new NotFoundException(
            `Folio #${dto.folioId} introuvable pour cette entreprise.`,
          );
        }

        const soldeDu = computeSoldeDu([folio]);
        if (soldeDu.lte(0)) {
          throw new ConflictException({
            code: 'PAYMENT_NOT_REQUIRED',
            message: 'Ce folio entreprise est déjà soldé.',
          });
        }
        if (montantDecimal.gt(soldeDu)) {
          throw new ConflictException({
            code: 'OVERPAYMENT',
            message: `Le montant (${montantDecimal.toFixed(2)} MAD) dépasse le solde dû (${soldeDu.toFixed(2)} MAD).`,
          });
        }

        // S'assurer que le folio accepte le règlement post-checkout
        if (folio.statutFolio === StatutFolio.OUVERT) {
          await tx.folio.update({
            where: { id: folio.id },
            data: { statutFolio: StatutFolio.EN_COMPTE },
          });
        }

        const payment = await tx.payment.create({
          data: {
            folioId: dto.folioId,
            userId: userId ?? null,
            moyen: dto.moyen,
            montant: montantDecimal,
            idempotencyKey: dto.idempotencyKey,
          },
        });

        const refSuffix = dto.reference?.trim()
          ? ` (${dto.reference.trim()})`
          : '';
        await this.billingService.creditFolioLine(
          dto.folioId,
          montantDecimal,
          `Règlement B2B — ${dto.moyen}${refSuffix}`,
          tx,
        );

        return payment;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const alreadyCreated = await this.prisma.payment.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
        });
        if (alreadyCreated) {
          return alreadyCreated;
        }
      }
      throw error;
    }
  }
}
