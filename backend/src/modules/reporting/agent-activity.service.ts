import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, AuditEntity } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface AgentSummary {
  id: number;
  nom: string;
  email: string;
  role: string;
}

export interface AgentActivityPaymentBreakdown {
  mode: string;
  count: number;
  total: number;
}

export interface AgentActivityReservationItem {
  id: number;
  reference: string;
  guestName: string;
  roomNumber: string | null;
  dateArrivee: string;
  dateDepart: string;
  statut: string;
  montantTotal: number;
}

export interface AgentActivityAuditItem {
  id: string;
  action: string;
  targetEntity: string;
  targetId: number;
  motif: string;
  createdAt: string;
}

export interface AgentActivityReport {
  agent: AgentSummary;
  periode: { from: string; to: string };
  kpis: {
    totalEncaisse: number;
    nombreEncaissements: number;
    reservationsCreees: number;
    caReservationsEstime: number;
    checkinsEffectues: number;
    notesRestaurant: number;
    montantRestaurant: number;
    totalActions: number;
  };
  ventilationPaiements: AgentActivityPaymentBreakdown[];
  reservationsRecentes: AgentActivityReservationItem[];
  activiteRecente: AgentActivityAuditItem[];
}

export interface DirectorAgentActivityResponse {
  agents: AgentSummary[];
  report: AgentActivityReport | null;
}

function toIsoDate(d: Date): string {
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function extractNumericAmount(payload: unknown): number {
  if (!payload || typeof payload !== 'object') return 0;
  const record = payload as Record<string, unknown>;
  for (const key of ['montant', 'montantTotal', 'total', 'prixTotal']) {
    const val = record[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string') {
      const parsed = Number.parseFloat(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

// Module strictement lecture seule (INV-REP-001) : agrège l'activité et la
// performance d'un agent à partir de Payment, AuditLog et Reservation.
@Injectable()
export class AgentActivityService {
  constructor(private readonly prisma: PrismaService) {}

  resolveDateRange(from?: string, to?: string) {
    const now = new Date();
    const resolvedTo = to?.trim() ? to.trim().slice(0, 10) : toIsoDate(now);
    const resolvedFrom = from?.trim()
      ? from.trim().slice(0, 10)
      : `${resolvedTo.slice(0, 8)}01`;

    const debut = new Date(`${resolvedFrom}T00:00:00.000Z`);
    const finExclusive = new Date(
      new Date(`${resolvedTo}T00:00:00.000Z`).getTime() + 24 * 60 * 60 * 1000,
    );

    if (
      Number.isNaN(debut.getTime()) ||
      Number.isNaN(finExclusive.getTime()) ||
      debut >= finExclusive
    ) {
      throw new BadRequestException(
        'La date de début doit être antérieure ou égale à la date de fin.',
      );
    }

    return { from: resolvedFrom, to: resolvedTo, debut, finExclusive };
  }

  async listActiveAgents(): Promise<AgentSummary[]> {
    const users = await this.prisma.user.findMany({
      where: { actif: true, deletedAt: null },
      include: { role: true },
      orderBy: { nom: 'asc' },
    });

    return users.map((u) => ({
      id: u.id,
      nom: u.nom,
      email: u.email,
      role: u.role?.nom ?? 'Agent',
    }));
  }

  async getAgentActivity(
    userId: number,
    from?: string,
    to?: string,
  ): Promise<AgentActivityReport> {
    const {
      from: resolvedFrom,
      to: resolvedTo,
      debut,
      finExclusive,
    } = this.resolveDateRange(from, to);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { role: true },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException(`Agent introuvable (identifiant ${userId}).`);
    }

    const [payments, auditLogs] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          userId,
          deletedAt: null,
          createdAt: { gte: debut, lt: finExclusive },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.findMany({
        where: {
          userId,
          createdAt: { gte: debut, lt: finExclusive },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    // 1. Ventilation et totaux des encaissements
    const byMode = new Map<string, { count: number; total: number }>();
    let totalEncaisse = 0;

    for (const payment of payments) {
      const montant = Number(payment.montant);
      if (!Number.isFinite(montant)) continue;
      totalEncaisse += montant;
      const mode = String(payment.moyen);
      const current = byMode.get(mode) ?? { count: 0, total: 0 };
      current.count += 1;
      current.total = round2(current.total + montant);
      byMode.set(mode, current);
    }

    const ventilationPaiements: AgentActivityPaymentBreakdown[] = Array.from(
      byMode.entries(),
    )
      .map(([mode, stats]) => ({
        mode,
        count: stats.count,
        total: round2(stats.total),
      }))
      .sort((a, b) => b.total - a.total);

    // 2. Analyse des logs d'audit (réservations, check-ins, restaurant)
    const reservationIdSet = new Set<number>();
    let checkinsEffectues = 0;
    let notesRestaurant = 0;
    let montantRestaurant = 0;

    for (const log of auditLogs) {
      const entity = String(log.targetEntity);
      const action = String(log.action);

      // Réservations créées / gérées par l'agent (hors annulations / no-show)
      if (
        (entity === AuditEntity.Reservation ||
          entity.toLowerCase() === 'reservations') &&
        action !== AuditAction.CANCEL_RESERVATION &&
        action !== AuditAction.MARK_NO_SHOW
      ) {
        if (typeof log.targetId === 'number' && log.targetId > 0) {
          reservationIdSet.add(log.targetId);
        }
      }

      // Check-ins / arrivées effectuées (fiches police DGSN à l'arrivée, check-in groupe, ou actions Stay)
      if (
        action === AuditAction.CREATE_POLICE_RECORD ||
        action === AuditAction.GROUP_CHECKIN ||
        (entity === AuditEntity.Stay &&
          action !== AuditAction.FORCE_CHECKOUT &&
          action !== AuditAction.FORCE_CHECKOUT_RESTAURANT &&
          action !== AuditAction.RECONCILE_TAXE_SEJOUR)
      ) {
        checkinsEffectues += 1;
      }

      // Notes restaurant enregistrées par l'agent
      if (action === AuditAction.CREATE_RESTAURANT_CHARGE) {
        notesRestaurant += 1;
        montantRestaurant += extractNumericAmount(log.newValue);
      }
    }

    const reservationIds = Array.from(reservationIdSet);
    const reservations =
      reservationIds.length > 0
        ? await this.prisma.reservation.findMany({
            where: {
              id: { in: reservationIds },
              deletedAt: null,
            },
            include: {
              guest: true,
              room: true,
            },
            orderBy: { createdAt: 'desc' },
          })
        : [];

    let caReservationsEstime = 0;
    for (const res of reservations) {
      const val = Number(res.prixTotalFinal ?? res.prixTotalCalcule ?? 0);
      if (Number.isFinite(val)) {
        caReservationsEstime += val;
      }
    }

    const reservationsRecentes: AgentActivityReservationItem[] = reservations
      .slice(0, 20)
      .map((res) => ({
        id: res.id,
        reference: `RES-${String(res.id).padStart(5, '0')}`,
        guestName: res.guest
          ? `${res.guest.prenom} ${res.guest.nom}`.trim()
          : 'Client inconnu',
        roomNumber: res.room?.numero ?? null,
        dateArrivee:
          res.dateArrivee instanceof Date
            ? res.dateArrivee.toISOString().slice(0, 10)
            : String(res.dateArrivee).slice(0, 10),
        dateDepart:
          res.dateDepart instanceof Date
            ? res.dateDepart.toISOString().slice(0, 10)
            : String(res.dateDepart).slice(0, 10),
        statut: String(res.statut),
        montantTotal: round2(
          Number(res.prixTotalFinal ?? res.prixTotalCalcule ?? 0),
        ),
      }));

    const activiteRecente: AgentActivityAuditItem[] = auditLogs
      .slice(0, 30)
      .map((log) => ({
        id: log.id,
        action: String(log.action),
        targetEntity: String(log.targetEntity),
        targetId: log.targetId,
        motif: log.motif,
        createdAt:
          log.createdAt instanceof Date
            ? log.createdAt.toISOString()
            : String(log.createdAt),
      }));

    return {
      agent: {
        id: user.id,
        nom: user.nom,
        email: user.email,
        role: user.role?.nom ?? 'Agent',
      },
      periode: { from: resolvedFrom, to: resolvedTo },
      kpis: {
        totalEncaisse: round2(totalEncaisse),
        nombreEncaissements: payments.length,
        reservationsCreees: reservationIds.length,
        caReservationsEstime: round2(caReservationsEstime),
        checkinsEffectues,
        notesRestaurant,
        montantRestaurant: round2(montantRestaurant),
        totalActions: auditLogs.length,
      },
      ventilationPaiements,
      reservationsRecentes,
      activiteRecente,
    };
  }

  async getDirectorAgentActivity(
    userId?: number,
    from?: string,
    to?: string,
  ): Promise<DirectorAgentActivityResponse> {
    const agents = await this.listActiveAgents();
    const targetUserId = userId ?? agents[0]?.id;

    if (!targetUserId) {
      return { agents, report: null };
    }

    const report = await this.getAgentActivity(targetUserId, from, to);
    return { agents, report };
  }
}
