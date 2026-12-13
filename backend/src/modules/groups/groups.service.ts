import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  AuditEntity,
  FormuleHebergement,
  ModeExtrasGroupe,
  Prisma,
  StatutChambre,
  StatutGroupe,
  StatutSejour,
  TypeLigneFolio,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { getNightsBetween } from '../reservations/utils/nights';
import { ParametersService } from '../parameters/parameters.service';
import { StayService } from '../stay/stay.service';
import { BillingService } from '../billing/billing.service';
import { PoliceService } from '../police/police.service';
import { AuditService } from '../audit/audit.service';
import { computeSoldeDu } from '../stay/utils/solde';
import {
  calculateInvoiceTotal,
  computeInvoiceFiscalBreakdown,
} from '../billing/utils/invoice-calc';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateRoomingListDto } from './dto/update-rooming-list.dto';
import {
  GroupCheckinDto,
  GroupCheckoutDto,
  GroupNominativeInvoiceDto,
} from './dto/group-action.dto';
import {
  buildNominativeGroupInvoicePdf,
  NominativeGroupBeneficiaryRow,
} from './utils/nominative-group-invoice.pdf';
import { resolveHotelLogoDataUri } from '../../common/pdf/makarim-pdf-theme';

const GROUP_DETAIL_INCLUDE = {
  company: true,
  allocations: {
    orderBy: { id: 'asc' as const },
    include: {
      roomType: true,
      room: { include: { roomType: true } },
      stay: {
        include: {
          guest: true,
          room: { include: { roomType: true } },
          policeRecords: {
            orderBy: [
              { estPrincipal: 'desc' as const },
              { createdAt: 'asc' as const },
            ],
          },
          folios: {
            orderBy: [
              { numero: 'asc' as const },
              { createdAt: 'asc' as const },
            ],
            include: {
              lignes: { orderBy: { createdAt: 'asc' as const } },
              invoices: { orderBy: { createdAt: 'desc' as const } },
              consolidatedLinks: {
                include: { invoice: true },
              },
            },
          },
        },
      },
    },
  },
};

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametersService: ParametersService,
    private readonly stayService: StayService,
    private readonly billingService: BillingService,
    private readonly policeService: PoliceService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(statut?: StatutGroupe) {
    const groups = await this.prisma.groupBooking.findMany({
      where: statut ? { statut } : undefined,
      include: {
        company: { select: { id: true, raisonSociale: true, ice: true } },
        allocations: {
          include: {
            roomType: { select: { id: true, nom: true } },
            stay: {
              select: {
                id: true,
                statut: true,
                folios: {
                  select: {
                    id: true,
                    lignes: {
                      select: { type: true, montant: true, annulee: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: [{ dateArrivee: 'desc' }, { createdAt: 'desc' }],
    });

    return groups.map((g) => {
      const nights = Math.max(
        1,
        getNightsBetween(g.dateArrivee, g.dateDepart).length,
      );
      const actives = g.allocations.filter((a) => !a.exclu);
      const assignees = actives.filter((a) => a.roomId !== null).length;
      const checkedIn = actives.filter((a) => a.stayId !== null).length;
      const checkedOut = actives.filter(
        (a) => a.stay?.statut === StatutSejour.CHECKOUT,
      ).length;
      const totalEstime = actives.reduce((acc, a) => {
        if (a.stay?.folios?.length) {
          const stayTotal = a.stay.folios.reduce(
            (fAcc, f) =>
              fAcc.add(calculateInvoiceTotal(f.lignes as unknown as any[])),
            new Prisma.Decimal(0),
          );
          return acc.add(stayTotal);
        }
        return acc.add(new Prisma.Decimal(a.tarifNuit).mul(nights));
      }, new Prisma.Decimal(0));

      return {
        id: g.id,
        code: g.code,
        nom: g.nom,
        statut: g.statut,
        formule: g.formule,
        modeExtras: g.modeExtras,
        dateArrivee: g.dateArrivee,
        dateDepart: g.dateDepart,
        dateOption: g.dateOption,
        contactNom: g.contactNom,
        contactTel: g.contactTel,
        contactEmail: g.contactEmail,
        company: g.company,
        nuits: nights,
        kpi: {
          totalChambres: g.allocations.length,
          actives: actives.length,
          assignees,
          checkedIn,
          checkedOut,
          totalEstime: totalEstime.toFixed(2),
        },
      };
    });
  }

  async findOne(id: number) {
    const group = await this.prisma.groupBooking.findUnique({
      where: { id },
      include: GROUP_DETAIL_INCLUDE,
    });
    if (!group) {
      throw new NotFoundException(`Dossier groupe #${id} introuvable.`);
    }

    const nights = getNightsBetween(group.dateArrivee, group.dateDepart);
    const numNights = Math.max(1, nights.length);

    // Chambres disponibles pour le sélecteur d'attribution du rooming list
    const roomTypeIds = [
      ...new Set(group.allocations.map((a) => a.roomTypeId)),
    ];
    const [allRooms, busyNights] = await Promise.all([
      this.prisma.room.findMany({
        where: {
          deletedAt: null,
          statut: { not: StatutChambre.EN_MAINTENANCE },
          ...(roomTypeIds.length ? { roomTypeId: { in: roomTypeIds } } : {}),
        },
        include: { roomType: true },
        orderBy: { numero: 'asc' },
      }),
      nights.length > 0
        ? this.prisma.roomNight.findMany({
            where: { date: { in: nights } },
            select: { roomId: true, stayId: true },
          })
        : Promise.resolve(
            [] as Array<{ roomId: number; stayId: number | null }>,
          ),
    ]);

    const groupStayIds = new Set(
      group.allocations
        .map((a) => a.stayId)
        .filter((s): s is number => s != null),
    );
    const busyRoomIds = new Set(
      busyNights
        .filter((bn) => !bn.stayId || !groupStayIds.has(bn.stayId))
        .map((bn) => bn.roomId),
    );

    const availableRooms = allRooms
      .filter((r) => !busyRoomIds.has(r.id))
      .map((r) => ({
        id: r.id,
        numero: r.numero,
        statut: r.statut,
        roomTypeId: r.roomTypeId,
        roomTypeNom: r.roomType.nom,
        capacite: r.roomType.capacite,
      }));

    // Calcul KPI + facture consolidée active éventuelle
    const actives = group.allocations.filter((a) => !a.exclu);
    let totalMontant = new Prisma.Decimal(0);
    let soldeRestant = new Prisma.Decimal(0);
    let consolidatedInvoice: {
      id: number;
      numero: string;
      montantTotal: string;
      statut: string;
      createdAt: Date;
    } | null = null;

    for (const a of actives) {
      if (a.stay?.folios?.length) {
        for (const f of a.stay.folios) {
          totalMontant = totalMontant.add(calculateInvoiceTotal(f.lignes));
          const s = computeSoldeDu([f]);
          if (s.gt(0)) soldeRestant = soldeRestant.add(s);
          if (!consolidatedInvoice) {
            const activeCons = f.consolidatedLinks.find(
              (l) => l.invoice.statut === 'EMISE',
            )?.invoice;
            if (activeCons) {
              consolidatedInvoice = {
                id: activeCons.id,
                numero: activeCons.numero,
                montantTotal: activeCons.montantTotal.toFixed(2),
                statut: activeCons.statut,
                createdAt: activeCons.createdAt,
              };
            }
          }
        }
      } else {
        totalMontant = totalMontant.add(
          new Prisma.Decimal(a.tarifNuit).mul(numNights),
        );
      }
    }

    return {
      ...group,
      nuits: numNights,
      availableRooms,
      consolidatedInvoice,
      kpi: {
        totalChambres: group.allocations.length,
        actives: actives.length,
        assignees: actives.filter((a) => a.roomId !== null).length,
        checkedIn: actives.filter((a) => a.stayId !== null).length,
        checkedOut: actives.filter(
          (a) => a.stay?.statut === StatutSejour.CHECKOUT,
        ).length,
        totalMontant: totalMontant.toFixed(2),
        soldeRestant: soldeRestant.toFixed(2),
      },
    };
  }

  async create(dto: CreateGroupDto, userId?: number) {
    const dateArrivee = new Date(dto.dateArrivee);
    const dateDepart = new Date(dto.dateDepart);
    if (dateDepart <= dateArrivee) {
      throw new BadRequestException(
        'La date de départ doit être postérieure à la date d’arrivée.',
      );
    }
    const nights = getNightsBetween(dateArrivee, dateDepart);
    if (nights.length === 0) {
      throw new BadRequestException(
        'Le séjour doit comporter au moins 1 nuit.',
      );
    }

    if (dto.companyId) {
      const company = await this.prisma.company.findUnique({
        where: { id: dto.companyId },
      });
      if (!company) {
        throw new NotFoundException(
          `Entreprise #${dto.companyId} introuvable.`,
        );
      }
    }

    // Agrégation des quantités demandées par roomTypeId
    const demandByType = new Map<number, number>();
    for (const bloc of dto.blocs) {
      demandByType.set(
        bloc.roomTypeId,
        (demandByType.get(bloc.roomTypeId) ?? 0) + bloc.quantite,
      );
    }

    const roomTypeIds = [...demandByType.keys()];
    const roomTypes = await this.prisma.roomType.findMany({
      where: { id: { in: roomTypeIds } },
    });
    const roomTypeMap = new Map(roomTypes.map((rt) => [rt.id, rt]));
    for (const rtId of roomTypeIds) {
      if (!roomTypeMap.has(rtId)) {
        throw new NotFoundException(
          `Catégorie de chambre #${rtId} introuvable.`,
        );
      }
    }

    // Contrôle de stock pré-rooming : capacité totale active - nuits déjà
    // occupées/réservées (RoomNight) - allocations groupes en attente sur les
    // mêmes dates.
    const deficits: Array<{
      roomTypeId: number;
      roomTypeNom: string;
      demande: number;
      disponible: number;
    }> = [];

    for (const [roomTypeId, demande] of demandByType.entries()) {
      const roomsOfType = await this.prisma.room.findMany({
        where: {
          roomTypeId,
          deletedAt: null,
          statut: { not: StatutChambre.EN_MAINTENANCE },
        },
        select: { id: true },
      });
      const roomIds = roomsOfType.map((r) => r.id);

      const occupiedRoomNights =
        roomIds.length > 0
          ? await this.prisma.roomNight.findMany({
              where: {
                roomId: { in: roomIds },
                date: { in: nights },
              },
              select: { roomId: true },
              distinct: ['roomId'],
            })
          : [];

      const pendingGroupHolds = await this.prisma.groupAllocation.count({
        where: {
          roomTypeId,
          exclu: false,
          stayId: null,
          group: {
            statut: {
              in: [
                StatutGroupe.OPTION,
                StatutGroupe.CONFIRME,
                StatutGroupe.EN_SEJOUR,
              ],
            },
            dateArrivee: { lt: dateDepart },
            dateDepart: { gt: dateArrivee },
          },
        },
      });

      const disponible = Math.max(
        0,
        roomIds.length - occupiedRoomNights.length - pendingGroupHolds,
      );
      if (demande > disponible) {
        deficits.push({
          roomTypeId,
          roomTypeNom: roomTypeMap.get(roomTypeId)!.nom,
          demande,
          disponible,
        });
      }
    }

    if (deficits.length > 0) {
      const detail = deficits
        .map(
          (d) =>
            `${d.roomTypeNom} : demandé ${d.demande}, disponible ${d.disponible}`,
        )
        .join(' ; ');
      throw new ConflictException({
        code: 'INSUFFICIENT_GROUP_STOCK',
        message: `Stock insuffisant pour bloquer ce groupe sur la période demandée (${detail}).`,
        deficits,
      });
    }

    const year = dateArrivee.getUTCFullYear();
    const count = await this.prisma.groupBooking.count();
    const code = `GRP-${year}-${String(count + 1).padStart(4, '0')}`;

    const allocationsData: Array<{
      roomTypeId: number;
      tarifNuit: Prisma.Decimal;
      nbAdultes: number;
      nbEnfants: number;
    }> = [];
    for (const bloc of dto.blocs) {
      const rt = roomTypeMap.get(bloc.roomTypeId)!;
      const tarif =
        bloc.tarifNuit !== undefined
          ? new Prisma.Decimal(bloc.tarifNuit)
          : rt.prixBase;
      for (let i = 0; i < bloc.quantite; i++) {
        allocationsData.push({
          roomTypeId: bloc.roomTypeId,
          tarifNuit: tarif,
          nbAdultes: 1,
          nbEnfants: 0,
        });
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const group = await tx.groupBooking.create({
        data: {
          code,
          nom: dto.nom.trim(),
          companyId: dto.companyId ?? null,
          contactNom: dto.contactNom?.trim() || null,
          contactTel: dto.contactTel?.trim() || null,
          contactEmail: dto.contactEmail?.trim() || null,
          dateArrivee,
          dateDepart,
          dateOption: dto.dateOption ? new Date(dto.dateOption) : null,
          statut: dto.statut ?? StatutGroupe.CONFIRME,
          formule: dto.formule ?? FormuleHebergement.BED_AND_BREAKFAST,
          modeExtras: dto.modeExtras ?? ModeExtrasGroupe.PAR_CHAMBRE,
          notes: dto.notes?.trim() || null,
          allocations: { create: allocationsData },
        },
        include: GROUP_DETAIL_INCLUDE,
      });

      await this.auditService.writeLog(tx, {
        userId,
        action: AuditAction.CREATE_GROUP_BOOKING,
        targetEntity: AuditEntity.GroupBooking,
        targetId: group.id,
        newValue: {
          code: group.code,
          nom: group.nom,
          chambres: allocationsData.length,
          companyId: group.companyId,
        },
        motif: `Création dossier groupe ${group.code} (${allocationsData.length} chambre(s)).`,
      });

      return group;
    });

    return this.findOne(created.id);
  }

  async updateRoomingList(id: number, dto: UpdateRoomingListDto) {
    const group = await this.prisma.groupBooking.findUnique({
      where: { id },
      include: { allocations: true },
    });
    if (!group) {
      throw new NotFoundException(`Dossier groupe #${id} introuvable.`);
    }
    if (
      group.statut === StatutGroupe.ANNULE ||
      group.statut === StatutGroupe.CLOTURE
    ) {
      throw new ConflictException(
        `Impossible de modifier la rooming list d'un groupe au statut ${group.statut}.`,
      );
    }

    const allocMap = new Map(group.allocations.map((a) => [a.id, a]));
    const assignedRooms = new Set<number>();

    for (const item of dto.allocations) {
      const existing = allocMap.get(item.id);
      if (!existing) {
        throw new NotFoundException(
          `Allocation #${item.id} introuvable sur le groupe #${id}.`,
        );
      }
      if (item.roomId !== undefined && item.roomId !== null && !item.exclu) {
        if (assignedRooms.has(item.roomId)) {
          throw new ConflictException(
            `La chambre #${item.roomId} est attribuée à plusieurs membres du groupe.`,
          );
        }
        assignedRooms.add(item.roomId);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.allocations) {
        const existing = allocMap.get(item.id)!;
        // On ne réassigne pas la chambre si le séjour est déjà en check-in
        const canEditRoom = existing.stayId === null;
        await tx.groupAllocation.update({
          where: { id: item.id },
          data: {
            ...(item.guestNom !== undefined
              ? { guestNom: item.guestNom.trim() || null }
              : {}),
            ...(item.guestPrenom !== undefined
              ? { guestPrenom: item.guestPrenom.trim() || null }
              : {}),
            ...(item.guestCin !== undefined
              ? { guestCin: item.guestCin.trim() || null }
              : {}),
            ...(item.guestTelephone !== undefined
              ? { guestTelephone: item.guestTelephone.trim() || null }
              : {}),
            ...(canEditRoom && item.roomId !== undefined
              ? { roomId: item.roomId }
              : {}),
            ...(item.nbAdultes !== undefined
              ? { nbAdultes: item.nbAdultes }
              : {}),
            ...(item.nbEnfants !== undefined
              ? { nbEnfants: item.nbEnfants }
              : {}),
            ...(item.tarifNuit !== undefined
              ? { tarifNuit: new Prisma.Decimal(item.tarifNuit) }
              : {}),
            ...(canEditRoom && item.exclu !== undefined
              ? { exclu: item.exclu }
              : {}),
          },
        });
      }
    });

    return this.findOne(id);
  }

  async checkInGroup(id: number, dto: GroupCheckinDto, userId?: number) {
    // Lot 8B-2 (BLK-04) — verrou pessimiste sur GroupBooking dans une
    // transaction pour empêcher un double-clic de créer des séjours fantômes.
    const { checkedInCount, errors } = await this.prisma.$transaction(
      async (tx) => {
        const lockedGroups = await tx.$queryRaw<Array<{ id: number }>>`
          SELECT id FROM GroupBooking WHERE id = ${id} FOR UPDATE
        `;
        if (lockedGroups.length === 0) {
          throw new NotFoundException(`Dossier groupe #${id} introuvable.`);
        }

        const group = await tx.groupBooking.findUnique({
          where: { id },
          include: {
            allocations: {
              orderBy: { id: 'asc' },
              include: { roomType: true, room: true },
            },
          },
        });
        if (!group) {
          throw new NotFoundException(`Dossier groupe #${id} introuvable.`);
        }
        if (
          group.statut === StatutGroupe.ANNULE ||
          group.statut === StatutGroupe.CLOTURE
        ) {
          throw new ConflictException(
            `Check-in impossible sur un groupe au statut ${group.statut}.`,
          );
        }

        const selectedSet = dto.allocationIds?.length
          ? new Set(dto.allocationIds)
          : null;

        const candidates = group.allocations.filter((a) => {
          if (a.exclu || a.stayId !== null) return false;
          if (selectedSet && !selectedSet.has(a.id)) return false;
          return true;
        });

        if (candidates.length === 0) {
          throw new ConflictException(
            'Aucune chambre éligible à enregistrer en check-in.',
          );
        }

        // Date de départ prévue (au moins demain si dateDepart est aujourd'hui ou passée)
        const today = new Date();
        today.setUTCHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
        const effectiveCheckout =
          group.dateDepart > today ? group.dateDepart : tomorrow;

        const usedRoomIds = new Set<number>();
        let checkedIn = 0;
        const checkinErrors: Array<{ allocationId: number; message: string }> =
          [];

        for (const alloc of candidates) {
          try {
            let targetRoomId = alloc.roomId;
            if (!targetRoomId) {
              // Auto-assignation d'une chambre disponible de la catégorie demandée
              const nights = getNightsBetween(today, effectiveCheckout);
              const busy = await tx.roomNight.findMany({
                where: { date: { in: nights } },
                select: { roomId: true },
              });
              const busyIds = new Set(busy.map((b) => b.roomId));
              const freeRoom = await tx.room.findFirst({
                where: {
                  roomTypeId: alloc.roomTypeId,
                  deletedAt: null,
                  statut: StatutChambre.LIBRE_PROPRE,
                  id: { notIn: [...busyIds, ...usedRoomIds] },
                },
                orderBy: { numero: 'asc' },
              });
              if (!freeRoom) {
                throw new ConflictException(
                  `Aucune chambre ${alloc.roomType.nom} disponible pour l'allocation #${alloc.id}.`,
                );
              }
              targetRoomId = freeRoom.id;
            }
            usedRoomIds.add(targetRoomId);

            const nom = alloc.guestNom?.trim() || group.nom;
            const prenom =
              alloc.guestPrenom?.trim() || `Participant #${alloc.id}`;

            // Lot 8B-2 (BLK-04) — appliquer le tarif négocié alloc.tarifNuit
            // lorsqu'il est défini et > 0 au lieu du tarif public/saisonnier.
            const tarifNuitNum = Number(alloc.tarifNuit);
            const stay = await this.stayService.checkinWalkIn(
              {
                roomId: targetRoomId,
                dateCheckoutPrevue: effectiveCheckout
                  .toISOString()
                  .slice(0, 10),
                formule: group.formule,
                nbAdultes: alloc.nbAdultes,
                nbEnfants: alloc.nbEnfants,
                companyId: group.companyId ?? undefined,
                guest: {
                  nom,
                  prenom,
                  telephone: alloc.guestTelephone || undefined,
                  pieceIdentite: alloc.guestCin || undefined,
                },
              },
              userId,
              tarifNuitNum > 0
                ? { tarifNuitOverride: alloc.tarifNuit }
                : undefined,
            );

            await tx.groupAllocation.updateMany({
              where: { id: alloc.id, stayId: null },
              data: { stayId: stay.id, roomId: targetRoomId },
            });

            // Lot 8B-2 (BLK-04) — conformité légale DGSN : ne jamais fabriquer
            // de PoliceRecord avec des valeurs fictives codées en dur
            // (dateNaissance: '1990-01-01', nationalite: 'Marocaine').
            // GroupAllocation ne portant pas les champs d'identité complets
            // (dateNaissance, nationalite), la fiche de police reste à
            // compléter par la réception avec les vraies informations du client.

            checkedIn += 1;
          } catch (err) {
            const msg =
              err instanceof Error
                ? err.message
                : 'Erreur inconnue au check-in';
            checkinErrors.push({ allocationId: alloc.id, message: msg });
          }
        }

        if (checkedIn > 0) {
          await tx.groupBooking.update({
            where: { id: group.id },
            data: { statut: StatutGroupe.EN_SEJOUR },
          });
          await this.auditService.writeLog(tx, {
            userId,
            action: AuditAction.GROUP_CHECKIN,
            targetEntity: AuditEntity.GroupBooking,
            targetId: group.id,
            newValue: {
              checkedInCount: checkedIn,
              errorsCount: checkinErrors.length,
            },
            motif: `Check-in groupé ${group.code} : ${checkedIn} chambre(s) enregistrée(s).`,
          });
        }

        return { checkedInCount: checkedIn, errors: checkinErrors };
      },
      { timeout: 30_000 },
    );

    return {
      group: await this.findOne(id),
      checkedInCount,
      errors,
    };
  }

  async checkOutGroup(
    id: number,
    dto: GroupCheckoutDto,
    userId?: number,
    roleId?: number,
  ) {
    const group = await this.prisma.groupBooking.findUnique({
      where: { id },
      include: {
        allocations: {
          include: { stay: true },
        },
      },
    });
    if (!group) {
      throw new NotFoundException(`Dossier groupe #${id} introuvable.`);
    }

    const selectedSet = dto.allocationIds?.length
      ? new Set(dto.allocationIds)
      : null;

    const candidates = group.allocations.filter((a) => {
      if (!a.stayId || a.stay?.statut !== StatutSejour.EN_COURS) return false;
      if (selectedSet && !selectedSet.has(a.id)) return false;
      return true;
    });

    if (candidates.length === 0) {
      throw new ConflictException(
        'Aucun séjour en cours éligible au check-out sur ce groupe.',
      );
    }

    const miseEnCompte = dto.miseEnCompte ?? Boolean(group.companyId);
    let checkedOutCount = 0;
    const errors: Array<{
      allocationId: number;
      stayId: number;
      message: string;
    }> = [];

    for (const alloc of candidates) {
      try {
        await this.stayService.checkout(
          alloc.stayId!,
          {
            miseEnCompte,
            companyId: group.companyId ?? undefined,
            force: dto.force,
            motif: dto.motif,
          },
          userId,
          roleId,
        );
        checkedOutCount += 1;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Erreur inconnue au check-out';
        errors.push({
          allocationId: alloc.id,
          stayId: alloc.stayId!,
          message: msg,
        });
      }
    }

    // Si tous les séjours actifs du groupe sont clôturés (et aucune chambre non exclue en attente), on clôture le groupe
    if (checkedOutCount > 0) {
      const refreshed = await this.prisma.groupBooking.findUniqueOrThrow({
        where: { id: group.id },
        include: { allocations: { include: { stay: true } } },
      });
      const hasRemaining = refreshed.allocations.some(
        (a) =>
          !a.exclu && (!a.stayId || a.stay?.statut === StatutSejour.EN_COURS),
      );
      await this.prisma.$transaction(async (tx) => {
        if (!hasRemaining) {
          await tx.groupBooking.update({
            where: { id: group.id },
            data: { statut: StatutGroupe.CLOTURE },
          });
        }
        await this.auditService.writeLog(tx, {
          userId,
          action: AuditAction.GROUP_CHECKOUT,
          targetEntity: AuditEntity.GroupBooking,
          targetId: group.id,
          newValue: {
            checkedOutCount,
            miseEnCompte,
            errorsCount: errors.length,
          },
          motif: `Check-out groupé ${group.code} : ${checkedOutCount} chambre(s) clôturée(s).`,
        });
      });
    }

    return {
      group: await this.findOne(id),
      checkedOutCount,
      errors,
    };
  }

  // Facture Nominative Consolidée (Master Folio) du groupe via BillingService
  async generateNominativeInvoice(
    id: number,
    dto: GroupNominativeInvoiceDto,
    userId?: number,
  ) {
    const group = await this.prisma.groupBooking.findUnique({
      where: { id },
      include: GROUP_DETAIL_INCLUDE,
    });
    if (!group) {
      throw new NotFoundException(`Dossier groupe #${id} introuvable.`);
    }
    if (!group.companyId) {
      throw new BadRequestException(
        'Associez un compte entreprise/administration au groupe pour émettre une facture consolidée définitive.',
      );
    }

    const principalFolios = group.allocations
      .filter((a) => !a.exclu && a.stay?.folios?.length)
      .map((a) => a.stay!.folios[0]);

    if (principalFolios.length === 0) {
      throw new ConflictException(
        'Aucune chambre du groupe n’a encore de séjour enregistré à facturer.',
      );
    }

    // S'assure que chaque folio principal est bien rattaché à l'entreprise du groupe
    await this.prisma.folio.updateMany({
      where: {
        id: { in: principalFolios.map((f) => f.id) },
        companyId: null,
      },
      data: { companyId: group.companyId },
    });

    return this.billingService.generateConsolidatedInvoice(
      group.companyId,
      principalFolios.map((f) => f.id),
      { typeFacture: dto.typeFacture },
      userId,
    );
  }

  // Génération PDF Facture Nominative de Groupe avec CIN (définitive ou Pro-forma)
  async generateNominativeInvoicePdf(id: number): Promise<{
    buffer: Buffer;
    filename: string;
  }> {
    const group = await this.prisma.groupBooking.findUnique({
      where: { id },
      include: GROUP_DETAIL_INCLUDE,
    });
    if (!group) {
      throw new NotFoundException(`Dossier groupe #${id} introuvable.`);
    }

    const [hotelConfig, taxRateMap] = await Promise.all([
      this.parametersService.getHotelConfig(),
      this.parametersService.getTaxRateMap(),
    ]);

    const numNights = Math.max(
      1,
      getNightsBetween(group.dateArrivee, group.dateDepart).length,
    );
    const actives = group.allocations.filter((a) => !a.exclu);

    // Recherche d'une facture consolidée active sur l'un des folios principaux
    let activeInvoice: {
      numero: string;
      createdAt: Date;
      totalHt: Prisma.Decimal;
      totalTva10: Prisma.Decimal;
      totalTva20: Prisma.Decimal;
      totalTaxes: Prisma.Decimal;
      montantTotal: Prisma.Decimal;
    } | null = null;

    const allBillableLines: Array<{
      type: TypeLigneFolio;
      montant: Prisma.Decimal;
      annulee: boolean;
    }> = [];

    const beneficiaries: NominativeGroupBeneficiaryRow[] = actives.map((a) => {
      const principalFolio = a.stay?.folios?.[0];
      if (principalFolio && !activeInvoice) {
        const cons = principalFolio.consolidatedLinks.find(
          (l) => l.invoice.statut === 'EMISE',
        )?.invoice;
        if (cons) {
          activeInvoice = {
            numero: cons.numero,
            createdAt: cons.createdAt,
            totalHt: cons.totalHt,
            totalTva10: cons.totalTva10,
            totalTva20: cons.totalTva20,
            totalTaxes: cons.totalTaxes,
            montantTotal: cons.montantTotal,
          };
        }
      }
      if (principalFolio) {
        for (const l of principalFolio.lignes) {
          if (l.type !== TypeLigneFolio.PAIEMENT) {
            allBillableLines.push(l);
          }
        }
      }

      const nomComplet = a.stay?.guest
        ? `${a.stay.guest.prenom} ${a.stay.guest.nom}`.trim()
        : `${a.guestPrenom ?? ''} ${a.guestNom ?? ''}`.trim() ||
          `Bénéficiaire #${a.id}`;
      const cin =
        a.guestCin ||
        a.stay?.policeRecords?.[0]?.numeroPiece ||
        a.stay?.guest?.pieceIdentite ||
        '—';
      const montantTtc = principalFolio
        ? Number(calculateInvoiceTotal(principalFolio.lignes))
        : Number(new Prisma.Decimal(a.tarifNuit).mul(numNights));

      return {
        roomNumero: a.stay?.room?.numero ?? a.room?.numero ?? '—',
        nomComplet,
        cin,
        dateCheckin: a.stay?.dateCheckin ?? group.dateArrivee,
        dateCheckout:
          a.stay?.dateCheckoutReelle ??
          a.stay?.dateCheckoutPrevue ??
          group.dateDepart,
        nuits: numNights,
        montantTtc,
      };
    });

    const fallbackBreakdown =
      allBillableLines.length > 0
        ? computeInvoiceFiscalBreakdown(allBillableLines, taxRateMap)
        : (() => {
            const total = beneficiaries.reduce((s, b) => s + b.montantTtc, 0);
            const ht = Math.round((total / 1.1) * 100) / 100;
            const tva10 = Math.round((total - ht) * 100) / 100;
            return {
              totalHt: new Prisma.Decimal(ht),
              totalTva10: new Prisma.Decimal(tva10),
              totalTva20: new Prisma.Decimal(0),
              totalTaxes: new Prisma.Decimal(0),
              montantTotal: new Prisma.Decimal(total),
            };
          })();

    const inv = activeInvoice ?? {
      numero: `PROFORMA-${group.code}`,
      createdAt: new Date(),
      ...fallbackBreakdown,
    };

    const buffer = await buildNominativeGroupInvoicePdf({
      hotel: {
        raisonSociale: hotelConfig.raisonSociale,
        adresse: hotelConfig.adresse,
        ice: hotelConfig.ice,
        identifiantFiscal: hotelConfig.identifiantFiscal,
        rc: hotelConfig.rc,
        cnss: hotelConfig.cnss,
        patente: hotelConfig.patente,
        telephone: hotelConfig.telephone,
        email: hotelConfig.email,
        categorieEtoiles: hotelConfig.categorieEtoiles,
        logoUrl: resolveHotelLogoDataUri(hotelConfig.logoUrl),
      },
      group: {
        code: group.code,
        nom: group.nom,
        dateArrivee: group.dateArrivee,
        dateDepart: group.dateDepart,
        companyRaisonSociale: group.company?.raisonSociale,
        companyIce: group.company?.ice,
        companyAdresse: group.company?.adresse,
      },
      invoice: {
        numero: inv.numero,
        createdAt: inv.createdAt,
        isProforma: !activeInvoice,
        totalHt: Number(inv.totalHt),
        totalTva10: Number(inv.totalTva10),
        totalTva20: Number(inv.totalTva20),
        totalTaxes: Number(inv.totalTaxes),
        montantTotal: Number(inv.montantTotal),
      },
      beneficiaries,
    });

    return {
      buffer,
      filename: `facture-nominative-${group.code}.pdf`,
    };
  }
}
