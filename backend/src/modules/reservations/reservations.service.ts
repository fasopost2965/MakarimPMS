import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  AuditAction,
  AuditEntity,
  FormuleHebergement,
  Prisma,
  StatutReservation,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { getTodayRange } from '../../common/utils/date-range';
import { GuestsService } from '../guests/guests.service';
import { AuditService } from '../audit/audit.service';
import { RoomsService } from '../rooms/rooms.service';
import { ParametersService } from '../parameters/parameters.service';
import { MaintenanceService } from '../maintenance/maintenance.service';
import { resolveOccupants } from '../../common/utils/occupancy';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { UpdateReservationDto } from './dto/update-reservation.dto';
import { CheckAvailabilityDto } from './dto/check-availability.dto';
import { CheckRoomAvailabilityDto } from './dto/check-room-availability.dto';
import { CancelReservationDto } from './dto/cancel-reservation.dto';
import { NoShowReservationDto } from './dto/no-show-reservation.dto';
import { getNightsBetween } from './utils/nights';
import {
  calculateFormuleSupplement,
  calculateNightlyTotal,
} from './utils/pricing';
import { computeCancellationPenalty } from './utils/cancellation-penalty';
import {
  assertNoStopSale,
  findMinStayViolation,
  StopSaleViolation,
} from './utils/rate-restrictions';
import { ReservationConfirmeeEvent } from './events/reservation-confirmee.event';

const RESERVATION_INCLUDE = {
  guest: true,
  company: true,
  room: { include: { roomType: true } },
  cancellationPolicy: true,
} as const;

type ReservationWithIncludes = Prisma.ReservationGetPayload<{
  include: typeof RESERVATION_INCLUDE;
}>;

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly guestsService: GuestsService,
    private readonly auditService: AuditService,
    private readonly roomsService: RoomsService,
    private readonly parametersService: ParametersService,
    private readonly eventEmitter: EventEmitter2,
    private readonly maintenanceService: MaintenanceService,
  ) {}

  private assertDateRangeValid(dateArrivee: string, dateDepart: string) {
    if (new Date(dateDepart) <= new Date(dateArrivee)) {
      throw new BadRequestException(
        'dateDepart doit être postérieure à dateArrivee.',
      );
    }
  }

  // Tarification saisonnière (cahier des charges §5.1/§5.4) : jamais de taux
  // codé en dur, toujours dérivé de RoomType.prixBase / SeasonRate en base.
  // FIN-102 (règle métier validée, ADR-008 §4.5) : RoomType.prixBase/
  // SeasonRate.prixNuit représentent déjà le tarif public TTC du package
  // STANDARD — pour BED_AND_BREAKFAST (formule par défaut de l'hôtel), le
  // petit-déjeuner est déjà inclus dans ce tarif nuitée, il ne s'additionne
  // donc plus par-dessus (calculateFormuleSupplement renvoie 0 pour ce cas,
  // reservations/utils/pricing.ts). HALF_BOARD/FULL_BOARD restent additifs
  // (comportement historique inchangé, aucune règle équivalente établie
  // pour ces formules à ce jour). nbPersonnes = RoomType.capacite ici (pas
  // encore l'occupation réelle, inconnue à ce stade pour une réservation
  // qui ne la renseigne pas) — ce total (prixTotalCalcule/prixTotalFinal)
  // reste le « tarif public TTC » affiché/vendu au client à la réservation.
  // La composition réelle HEBERGEMENT résiduel/EXTRA formule incluse/
  // TAXE_SEJOUR, elle, se calcule au check-in (StayService,
  // decomposerTarifPublicTTC) à partir de Stay.nombreOccupants — jamais
  // recalculée ici.
  private async calculatePrixTotal(
    tx: Prisma.TransactionClient,
    roomTypeId: number,
    nights: Date[],
    formule: FormuleHebergement,
    nombreOccupants?: number,
  ) {
    const roomType = await tx.roomType.findUnique({
      where: { id: roomTypeId },
    });
    if (!roomType) {
      throw new NotFoundException(`Type de chambre ${roomTypeId} introuvable.`);
    }
    // Grille tarifaire saisonnière chargée via le module parameters — jamais
    // de lecture Prisma directe de SeasonRate (CLAUDE.md, frontières de
    // module).
    const seasonRates = await this.parametersService.getSeasonRatesForRoomType(
      roomTypeId,
      tx,
    );
    const hebergement = calculateNightlyTotal(
      nights,
      roomType.prixBase,
      seasonRates,
    );
    const formuleTotal = calculateFormuleSupplement(
      formule,
      roomType,
      nights.length,
      nombreOccupants ?? 0,
    );
    return hebergement.add(formuleTotal);
  }

  // F4 — façade publique de calculatePrixTotal pour le Booking Engine
  // (estimation de prix avant réservation, sans en créer une). `this.prisma`
  // passe où `tx: Prisma.TransactionClient` est attendu : PrismaService
  // étend PrismaClient, compatible structurellement (sur-ensemble des
  // méthodes d'un TransactionClient) — même lecture seule que le reste de
  // calculatePrixTotal, jamais besoin d'une vraie transaction ici.
  async estimatePrixTotal(
    roomTypeId: number,
    dateArrivee: string,
    dateDepart: string,
    formule: FormuleHebergement = FormuleHebergement.BED_AND_BREAKFAST,
    nombreOccupants?: number,
  ) {
    this.assertDateRangeValid(dateArrivee, dateDepart);
    const nights = getNightsBetween(dateArrivee, dateDepart);
    return this.calculatePrixTotal(
      this.prisma,
      roomTypeId,
      nights,
      formule,
      nombreOccupants,
    );
  }

  // B5 — restrictions tarifaires (min stay / stop sale). Chargées via le
  // module parameters (jamais de lecture Prisma directe de RateRestriction
  // — CLAUDE.md, frontières de module), traduites en HttpException ici
  // (utils/rate-restrictions.ts reste un module pur sans dépendance à
  // @nestjs/common, même convention que pricing.ts/nights.ts).
  private async assertRateRestrictionsSatisfied(
    tx: Prisma.TransactionClient,
    roomTypeId: number,
    dateArrivee: Date,
    nights: Date[],
  ) {
    const restrictions =
      await this.parametersService.getRateRestrictionsForRoomType(
        roomTypeId,
        tx,
      );

    try {
      assertNoStopSale(restrictions, nights);
    } catch (error) {
      if (error instanceof StopSaleViolation) {
        throw new ConflictException(error.message);
      }
      throw error;
    }

    const minStayRequis = findMinStayViolation(
      restrictions,
      dateArrivee,
      nights.length,
    );
    if (minStayRequis !== null) {
      throw new BadRequestException(
        `Séjour minimum de ${minStayRequis} nuit${minStayRequis > 1 ? 's' : ''} requis pour une arrivée à cette date.`,
      );
    }
  }

  // Verrouillage anti-double-réservation (docs/plan-execution-claude-code.md §8) :
  // une ligne RoomNight par nuit, protégée par la contrainte unique
  // (roomId, date). Si une des nuits est déjà prise, l'INSERT échoue et toute
  // la transaction est annulée — aucune des deux requêtes concurrentes ne
  // peut obtenir partiellement la chambre.
  async create(dto: CreateReservationDto) {
    if (!dto.guestId && !dto.guest) {
      throw new BadRequestException(
        'guestId (client existant) ou guest (nouveau client) requis.',
      );
    }
    this.assertDateRangeValid(dto.dateArrivee, dto.dateDepart);
    const nights = getNightsBetween(dto.dateArrivee, dto.dateDepart);

    let reservation: ReservationWithIncludes;
    try {
      reservation = await this.prisma.$transaction(async (tx) => {
        const room = await this.roomsService.lockRoomForUpdate(dto.roomId, tx);
        await this.maintenanceService.assertNoActiveSalesBlocker(
          dto.roomId,
          tx,
        );

        await this.assertRateRestrictionsSatisfied(
          tx,
          room.roomTypeId,
          new Date(dto.dateArrivee),
          nights,
        );

        const guest = dto.guestId
          ? await this.guestsService.assertNotBlacklisted(dto.guestId, tx)
          : await tx.guest.create({ data: dto.guest! });

        const formule = dto.formule ?? FormuleHebergement.BED_AND_BREAKFAST;
        const occ = resolveOccupants({
          nombreOccupants: dto.nombreOccupants,
          nbAdultes: dto.nbAdultes,
          nbEnfants: dto.nbEnfants,
        });
        const prixTotalCalcule = await this.calculatePrixTotal(
          tx,
          room.roomTypeId,
          nights,
          formule,
          occ.nombreOccupants,
        );

        const created = await tx.reservation.create({
          data: {
            canal: dto.canal,
            guestId: guest.id,
            companyId: dto.companyId,
            roomId: dto.roomId,
            dateArrivee: new Date(dto.dateArrivee),
            dateDepart: new Date(dto.dateDepart),
            sourceBrute: dto.sourceBrute,
            formule,
            nombreOccupants: occ.nombreOccupants,
            nbAdultes: occ.nbAdultes,
            nbEnfants: occ.nbEnfants,
            cancellationPolicyId: dto.cancellationPolicyId,
            prixTotalCalcule,
            prixTotalFinal: prixTotalCalcule,
          },
          include: RESERVATION_INCLUDE,
        });

        await tx.roomNight.createMany({
          data: nights.map((date) => ({
            roomId: dto.roomId,
            date,
            reservationId: created.id,
          })),
        });

        return created;
      });
    } catch (error) {
      throw this.translateConflict(error);
    }

    // F7 — émis après commit (jamais depuis l'intérieur de la transaction :
    // un rollback ne doit jamais avoir déjà déclenché un email de
    // confirmation). `emitAsync` (pas `emit`) : un `emit` fire-and-forget
    // laisse le listener notifications (écriture NotificationLog) continuer
    // à s'exécuter après le retour de cette méthode, ce qui peut le faire
    // courir après la suppression de la réservation par un appelant rapide
    // (constaté en e2e : violation de contrainte FK reservationId quand le
    // test nettoie la réservation avant que le listener asynchrone n'ait
    // fini) — même règle que StayService.checkout() au final, pas
    // seulement pour la cohérence de la réponse mais pour éviter cette
    // classe de race condition.
    await this.eventEmitter.emitAsync(
      'reservation.confirmee',
      new ReservationConfirmeeEvent(reservation.id),
    );

    return reservation;
  }

  async findAll(params?: {
    du?: string;
    au?: string;
    statut?: StatutReservation;
  }) {
    const where: Prisma.ReservationWhereInput = {};
    if (params?.statut) where.statut = params.statut;
    if (params?.du) where.dateDepart = { gt: new Date(params.du) };
    if (params?.au) where.dateArrivee = { lt: new Date(params.au) };

    return this.prisma.reservation.findMany({
      where,
      include: RESERVATION_INCLUDE,
      orderBy: { dateArrivee: 'asc' },
    });
  }

  async arrivalsToday() {
    const { today, tomorrow } = getTodayRange();

    return this.prisma.reservation.findMany({
      where: {
        dateArrivee: { gte: today, lt: tomorrow },
        statut: StatutReservation.CONFIRMEE,
      },
      include: RESERVATION_INCLUDE,
      orderBy: { room: { numero: 'asc' } },
    });
  }

  // Disponibilité = chambres sans aucune RoomNight sur la période demandée
  // (les nuits libérées par une annulation sont supprimées, voir remove()).
  async checkAvailability(dto: CheckAvailabilityDto) {
    this.assertDateRangeValid(dto.dateDebut, dto.dateFin);
    const nights = getNightsBetween(dto.dateDebut, dto.dateFin);

    const [occupiedRoomIds, blockingRoomIds] = await Promise.all([
      this.prisma.roomNight.findMany({
        where: { date: { in: nights } },
        select: { roomId: true },
        distinct: ['roomId'],
      }),
      this.maintenanceService.findActiveBlockingRoomIds(),
    ]);
    const occupiedIds = new Set(occupiedRoomIds.map((r) => r.roomId));
    const blockedIds = new Set(blockingRoomIds);

    const allRooms = await this.roomsService.findAllWithType();
    return allRooms.filter(
      (room) =>
        !occupiedIds.has(room.id) &&
        !blockedIds.has(room.id) &&
        (dto.roomTypeId === undefined || room.roomTypeId === dto.roomTypeId),
    );
  }

  // F8 — pré-vérification pour le drag-and-drop du planning : indique si
  // UNE chambre précise est libre sur une période donnée, sans effectuer le
  // déplacement (update() reste le seul point d'écriture réel — même
  // contrainte unique RoomNight(roomId, date) en dernier recours si une
  // course s'est glissée entre ce précheck et le PATCH effectif, comme pour
  // toute vérification de disponibilité de ce module). excludeReservationId
  // exclut les propres nuits de la réservation déplacée (sinon un
  // redimensionnement ou un déplacement vers les mêmes dates serait à tort
  // signalé en conflit avec lui-même) — jamais les nuits liées à un Stay
  // (client déjà en place, ne peut jamais être délogé par un glisser-
  // déposer). motifIndisponibilite reste informatif seulement : mêmes
  // restrictions tarifaires (B5) que create()/update(), mais un échec ici
  // ne bloque rien côté serveur, c'est update() qui reste autoritaire.
  async checkRoomAvailability(dto: CheckRoomAvailabilityDto) {
    this.assertDateRangeValid(dto.dateArrivee, dto.dateDepart);
    const nights = getNightsBetween(dto.dateArrivee, dto.dateDepart);

    const room = await this.roomsService.findByIdOrThrow(dto.roomId);
    const hasBlockingTicket =
      await this.maintenanceService.hasActiveSalesBlocker(dto.roomId);

    const conflits = await this.prisma.roomNight.findMany({
      where: {
        roomId: dto.roomId,
        date: { in: nights },
        ...(dto.excludeReservationId !== undefined
          ? { reservationId: { not: dto.excludeReservationId } }
          : {}),
      },
      select: { date: true },
    });

    let motifIndisponibilite: string | undefined;
    if (hasBlockingTicket) {
      motifIndisponibilite = 'Panne de maintenance ouverte bloquant la vente.';
    } else if (conflits.length === 0) {
      try {
        await this.assertRateRestrictionsSatisfied(
          this.prisma,
          room.roomTypeId,
          new Date(dto.dateArrivee),
          nights,
        );
      } catch (error) {
        motifIndisponibilite =
          error instanceof HttpException ? error.message : undefined;
      }
    }

    return {
      disponible:
        !hasBlockingTicket && conflits.length === 0 && !motifIndisponibilite,
      datesConflit: conflits.map((n) => n.date.toISOString().slice(0, 10)),
      motifIndisponibilite,
    };
  }

  async findOne(id: number) {
    const reservation = await this.prisma.reservation.findUnique({
      where: { id },
      include: RESERVATION_INCLUDE,
    });
    if (!reservation) {
      throw new NotFoundException(`Réservation ${id} introuvable.`);
    }
    return reservation;
  }

  async update(id: number, dto: UpdateReservationDto, userId?: number) {
    // Chemin d'écriture unique pour ANNULEE/NO_SHOW (BR-RES-006) : seuls
    // remove() et markNoShow() calculent la pénalité et journalisent
    // l'action correcte — un PATCH générique ne doit jamais pouvoir les
    // court-circuiter (CLAUDE.md, "un seul chemin d'écriture par champ
    // sensible").
    if (
      dto.statut === StatutReservation.ANNULEE ||
      dto.statut === StatutReservation.NO_SHOW
    ) {
      throw new BadRequestException(
        `Utilisez DELETE /reservations/${id} (annulation) ou POST /reservations/${id}/no-show pour ce changement de statut — jamais ce PATCH générique.`,
      );
    }

    const datesOrRoomChanged =
      dto.roomId !== undefined ||
      dto.dateArrivee !== undefined ||
      dto.dateDepart !== undefined;

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Sérialise un déplacement avec le check-in : la décision repose sur
        // le statut réellement courant, jamais sur une lecture effectuée
        // avant la transaction. Les deux chemins verrouillent la même ligne.
        await tx.$queryRaw`
          SELECT id FROM Reservation WHERE id = ${id} FOR UPDATE
        `;
        const existing = await tx.reservation.findUnique({
          where: { id },
          include: RESERVATION_INCLUDE,
        });
        if (!existing) {
          throw new NotFoundException(`Réservation ${id} introuvable.`);
        }

        // La machine d'état existante ne permet les opérations métier
        // (annulation, no-show, transformation en séjour) qu'à partir de
        // CONFIRMEE. Le déplacement chambre/dates suit la même règle : il ne
        // doit jamais détacher les RoomNight d'un séjour déjà créé.
        if (
          datesOrRoomChanged &&
          existing.statut !== StatutReservation.CONFIRMEE
        ) {
          throw new ConflictException(
            `Cette réservation ne peut pas être déplacée (statut actuel : ${existing.statut}).`,
          );
        }

        const dateArrivee =
          dto.dateArrivee ?? existing.dateArrivee.toISOString();
        const dateDepart = dto.dateDepart ?? existing.dateDepart.toISOString();
        const roomId = dto.roomId ?? existing.roomId;
        if (datesOrRoomChanged) {
          this.assertDateRangeValid(dateArrivee, dateDepart);
        }

        // Prix : recalculé chaque fois que les dates/la chambre changent
        // (base de calcul différente). prixTotalFinal :
        //  - un prixTotalFinal explicite dans la requête = ajustement
        //    manuel de la réception, toujours prioritaire ;
        //  - sinon, s'il n'y a pas déjà d'ajustement manuel en cours, il
        //    suit automatiquement le nouveau prixTotalCalcule ;
        //  - sinon (ajustement manuel déjà en place, pas de nouvelle
        //    valeur fournie), on ne l'écrase pas silencieusement.
        let prixTotalCalcule: Prisma.Decimal | undefined;
        if (datesOrRoomChanged) {
          const room = await this.roomsService.lockRoomForUpdate(roomId, tx);
          await this.maintenanceService.assertNoActiveSalesBlocker(roomId, tx);
          const nights = getNightsBetween(dateArrivee, dateDepart);

          // B5 — avant de toucher RoomNight : un déplacement (drag-and-drop
          // via ce même PATCH) doit être bloqué par les mêmes restrictions
          // qu'une création, sinon min stay/stop sale seraient contournables
          // en déplaçant une réservation existante plutôt qu'en la créant.
          await this.assertRateRestrictionsSatisfied(
            tx,
            room.roomTypeId,
            new Date(dateArrivee),
            nights,
          );

          // Libère les nuits actuelles puis retente l'occupation des
          // nouvelles — la contrainte unique protège toujours contre un
          // conflit avec une autre réservation.
          await tx.roomNight.deleteMany({ where: { reservationId: id } });
          await tx.roomNight.createMany({
            data: nights.map((date) => ({ roomId, date, reservationId: id })),
          });

          prixTotalCalcule = await this.calculatePrixTotal(
            tx,
            room.roomTypeId,
            nights,
            existing.formule,
            existing.nombreOccupants ?? undefined,
          );
        }

        const manualOverride = dto.prixTotalFinal !== undefined;
        let prixTotalFinal = manualOverride
          ? new Prisma.Decimal(dto.prixTotalFinal!)
          : prixTotalCalcule && !existing.ajustementManuel
            ? prixTotalCalcule
            : undefined;

        // PRICING-001C — Protection Legacy
        // Si modification d'une réservation existante HB/FB sans nombreOccupants connu,
        // le prix calculé utilise 0 occupant. On ne doit jamais écraser le prix final à la baisse.
        const activeFormule = existing.formule;
        if (
          !manualOverride &&
          !existing.ajustementManuel &&
          (activeFormule === FormuleHebergement.HALF_BOARD ||
            activeFormule === FormuleHebergement.FULL_BOARD) &&
          existing.nombreOccupants === null
        ) {
          if (
            prixTotalFinal &&
            existing.prixTotalFinal &&
            prixTotalFinal.lt(existing.prixTotalFinal)
          ) {
            prixTotalFinal = existing.prixTotalFinal;
            // On restaure également prixTotalCalcule pour la cohérence en BD
            prixTotalCalcule = existing.prixTotalCalcule;
          }
        }

        // Ajustement manuel de tarif = opération sensible auditée (ADR-005
        // §6.1, BR-AUD-002). motifAjustement est déjà validé requis/≥10
        // caractères par le DTO quand prixTotalFinal est fourni.
        if (manualOverride) {
          await this.auditService.writeLog(tx, {
            userId,
            action: AuditAction.UPDATE_PRICE,
            targetEntity: AuditEntity.Reservation,
            targetId: id,
            oldValue: { prixTotalFinal: existing.prixTotalFinal.toString() },
            newValue: { prixTotalFinal: dto.prixTotalFinal },
            motif: dto.motifAjustement!,
          });
        }

        const occUpdate =
          dto.nbAdultes !== undefined || dto.nbEnfants !== undefined
            ? resolveOccupants({
                nombreOccupants: existing.nombreOccupants,
                nbAdultes: dto.nbAdultes ?? existing.nbAdultes,
                nbEnfants: dto.nbEnfants ?? existing.nbEnfants,
              })
            : null;

        return tx.reservation.update({
          where: { id },
          data: {
            canal: dto.canal,
            roomId: dto.roomId,
            companyId: dto.companyId,
            dateArrivee: dto.dateArrivee
              ? new Date(dto.dateArrivee)
              : undefined,
            dateDepart: dto.dateDepart ? new Date(dto.dateDepart) : undefined,
            statut: dto.statut,
            sourceBrute: dto.sourceBrute,
            cancellationPolicyId: dto.cancellationPolicyId,
            ...(occUpdate
              ? {
                  nombreOccupants: occUpdate.nombreOccupants,
                  nbAdultes: occUpdate.nbAdultes,
                  nbEnfants: occUpdate.nbEnfants,
                }
              : {}),
            prixTotalCalcule,
            prixTotalFinal,
            ajustementManuel: manualOverride ? true : undefined,
            motifAjustement: dto.motifAjustement,
          },
          include: RESERVATION_INCLUDE,
        });
      });
    } catch (error) {
      throw this.translateConflict(error);
    }
  }

  // Annulation = statut ANNULEE + libération des nuits, pas de suppression
  // physique (historique client conservé). Opération sensible auditée
  // (ADR-005 §6.1, BR-AUD-002 — "Annulation... d'une réservation").
  async remove(id: number, dto: CancelReservationDto, userId?: number) {
    return this.prisma.$transaction(async (tx) => {
      // Même verrou et même ordre que update()/checkinFromReservation() :
      // aucune décision d'annulation ne repose sur un statut lu avant la
      // transaction, et aucune RoomNight n'est touchée avant cette décision.
      await tx.$queryRaw`
        SELECT id FROM Reservation WHERE id = ${id} FOR UPDATE
      `;
      const existing = await tx.reservation.findUnique({
        where: { id },
        include: RESERVATION_INCLUDE,
      });
      if (!existing) {
        throw new NotFoundException(`Réservation ${id} introuvable.`);
      }

      // Une réservation déjà transformée en séjour (module stay) partage
      // ses lignes RoomNight avec ce séjour actif : les annuler ici casserait
      // le verrou anti-double-occupation en place. L'annulation d'un séjour se
      // fait via le check-out, pas via cette route.
      if (existing.statut === StatutReservation.TRANSFORMEE_EN_SEJOUR) {
        throw new ConflictException(
          'Cette réservation a déjà été transformée en séjour — utilisez le check-out pour la clôturer.',
        );
      }
      // Une réservation déjà ANNULEE ou NO_SHOW est dans un état terminal —
      // la ré-annuler n'a pas de sens et produirait une entrée AuditLog
      // trompeuse (ADR-005, retour utilisateur du 2026-07-19).
      if (existing.statut !== StatutReservation.CONFIRMEE) {
        throw new ConflictException(
          `Cette réservation ne peut pas être annulée (statut actuel : ${existing.statut}).`,
        );
      }

      // BR-RES-006 : pénalité calculée et figée ici (jamais recalculée après
      // coup) — voir schema.prisma, commentaire Reservation.montantPenalite.
      const montantPenalite = computeCancellationPenalty(
        existing.cancellationPolicy,
        existing.prixTotalFinal,
        existing.dateArrivee,
        new Date(),
        false,
      );

      await tx.roomNight.deleteMany({ where: { reservationId: id } });

      await this.auditService.writeLog(tx, {
        userId,
        action: AuditAction.CANCEL_RESERVATION,
        targetEntity: AuditEntity.Reservation,
        targetId: id,
        oldValue: { statut: existing.statut },
        newValue: {
          statut: StatutReservation.ANNULEE,
          montantPenalite: montantPenalite.toString(),
        },
        motif: dto.motif,
      });

      return tx.reservation.update({
        where: { id },
        data: {
          statut: StatutReservation.ANNULEE,
          montantPenalite,
        },
        include: RESERVATION_INCLUDE,
      });
    });
  }

  // Non-présentation (BR-RES-002/BR-RES-006) : statut CONFIRMEE uniquement
  // (une réservation déjà transformée en séjour a un client bien présent, et
  // ANNULEE/NO_SHOW sont des états terminaux — même garde que remove()).
  // Toujours déclenché manuellement par la réception ici (aucune
  // infrastructure de cron dans ce projet, CLAUDE.md — pas de bascule
  // automatique à l'heure limite).
  async markNoShow(id: number, dto: NoShowReservationDto, userId?: number) {
    return this.prisma.$transaction(async (tx) => {
      // Même sérialisation que déplacement, check-in et annulation : la
      // transition NO_SHOW décide et écrit sous le verrou Reservation.
      await tx.$queryRaw`
        SELECT id FROM Reservation WHERE id = ${id} FOR UPDATE
      `;
      const existing = await tx.reservation.findUnique({
        where: { id },
        include: RESERVATION_INCLUDE,
      });
      if (!existing) {
        throw new NotFoundException(`Réservation ${id} introuvable.`);
      }
      if (existing.statut === StatutReservation.TRANSFORMEE_EN_SEJOUR) {
        throw new ConflictException(
          'Cette réservation a déjà été transformée en séjour — un client présent ne peut pas être marqué non-présentation.',
        );
      }
      if (existing.statut !== StatutReservation.CONFIRMEE) {
        throw new ConflictException(
          `Cette réservation ne peut pas être marquée non-présentation (statut actuel : ${existing.statut}).`,
        );
      }

      const montantPenalite = computeCancellationPenalty(
        existing.cancellationPolicy,
        existing.prixTotalFinal,
        existing.dateArrivee,
        new Date(),
        true,
      );

      await tx.roomNight.deleteMany({ where: { reservationId: id } });

      await this.auditService.writeLog(tx, {
        userId,
        action: AuditAction.MARK_NO_SHOW,
        targetEntity: AuditEntity.Reservation,
        targetId: id,
        oldValue: { statut: existing.statut },
        newValue: {
          statut: StatutReservation.NO_SHOW,
          montantPenalite: montantPenalite.toString(),
        },
        motif: dto.motif,
      });

      return tx.reservation.update({
        where: { id },
        data: {
          statut: StatutReservation.NO_SHOW,
          montantPenalite,
        },
        include: RESERVATION_INCLUDE,
      });
    });
  }

  // Façade en lecture seule pour housekeeping (rattrapage quotidien des
  // statuts RESERVEE/DEPART_PREVU) — housekeeping ne doit jamais lire la
  // table Reservation directement (docs/modules/housekeeping.md §11,
  // dérogation documentée dans CLAUDE.md).
  async findConfirmedArrivingToday(
    roomId: number,
    range: { today: Date; tomorrow: Date },
  ) {
    return this.prisma.reservation.findFirst({
      where: {
        roomId,
        statut: StatutReservation.CONFIRMEE,
        dateArrivee: { gte: range.today, lt: range.tomorrow },
      },
    });
  }

  // F7 — façade en lecture seule pour le cron de rappel J-1 (notifications) :
  // toutes les réservations confirmées dont l'arrivée tombe dans la journée
  // de `date` (bornes [00:00, 00:00 du lendemain[, même convention que
  // getTodayRange). Contrairement à findConfirmedArrivingToday ci-dessus
  // (une chambre précise, usage housekeeping), celle-ci renvoie toutes les
  // arrivées du jour avec le client inclus — nécessaire pour construire
  // l'email de rappel (nom, email).
  async findConfirmedArrivingOn(date: Date) {
    const debut = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
    const finExclusive = new Date(debut.getTime() + 24 * 60 * 60 * 1000);

    return this.prisma.reservation.findMany({
      where: {
        statut: StatutReservation.CONFIRMEE,
        dateArrivee: { gte: debut, lt: finExclusive },
      },
      include: RESERVATION_INCLUDE,
    });
  }

  private translateConflict(error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return new ConflictException(
        'Chambre déjà réservée sur une partie de cette période.',
      );
    }
    return error;
  }
}
