import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AuditAction, AuditEntity, MoyenPaiement } from '@prisma/client';
import { AgentActivityService } from './agent-activity.service';
import { ReportingController } from './reporting.controller';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

describe('AgentActivityService & ReportingController (agent-activity)', () => {
  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    payment: {
      findMany: jest.fn(),
    },
    auditLog: {
      findMany: jest.fn(),
    },
    reservation: {
      findMany: jest.fn(),
    },
  };

  let service: AgentActivityService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AgentActivityService(mockPrisma as unknown as PrismaService);
  });

  it('calcule correctement les KPI, la ventilation paiements, les réservations et le restaurant pour un agent', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 7,
      nom: 'Nadia Benali',
      email: 'nadia@makarim.ma',
      actif: true,
      deletedAt: null,
      role: { nom: 'Réceptionniste' },
    });

    mockPrisma.payment.findMany.mockResolvedValue([
      {
        id: 101,
        moyen: MoyenPaiement.CARTE,
        montant: '1200.50',
        createdAt: new Date('2026-12-05T10:00:00.000Z'),
      },
      {
        id: 102,
        moyen: MoyenPaiement.ESPECES,
        montant: '500.00',
        createdAt: new Date('2026-12-05T14:00:00.000Z'),
      },
      {
        id: 103,
        moyen: MoyenPaiement.CARTE,
        montant: '800.00',
        createdAt: new Date('2026-12-06T09:00:00.000Z'),
      },
    ]);

    mockPrisma.auditLog.findMany.mockResolvedValue([
      {
        id: 'log-1',
        userId: 7,
        action: AuditAction.UPDATE_PRICE,
        targetEntity: AuditEntity.Reservation,
        targetId: 42,
        newValue: { prixTotalFinal: 2400 },
        motif: 'Tarif préférentiel client fidèle',
        createdAt: new Date('2026-12-05T09:00:00.000Z'),
      },
      {
        id: 'log-2',
        userId: 7,
        action: AuditAction.CREATE_POLICE_RECORD,
        targetEntity: AuditEntity.POLICE_RECORD,
        targetId: 88,
        newValue: null,
        motif: 'Check-in arrivée chambre 204',
        createdAt: new Date('2026-12-05T15:00:00.000Z'),
      },
      {
        id: 'log-3',
        userId: 7,
        action: AuditAction.CREATE_RESTAURANT_CHARGE,
        targetEntity: AuditEntity.FolioLine,
        targetId: 301,
        newValue: { libelle: 'Tajine royal & Thé à la menthe', montant: 340 },
        motif: 'Note restaurant table terrasse',
        createdAt: new Date('2026-12-05T20:00:00.000Z'),
      },
      {
        id: 'log-4',
        userId: 7,
        action: AuditAction.CANCEL_RESERVATION,
        targetEntity: AuditEntity.Reservation,
        targetId: 99,
        newValue: null,
        motif: 'Annulation demandée par le client',
        createdAt: new Date('2026-12-06T08:00:00.000Z'),
      },
    ]);

    mockPrisma.reservation.findMany.mockResolvedValue([
      {
        id: 42,
        dateArrivee: new Date('2026-12-10T00:00:00.000Z'),
        dateDepart: new Date('2026-12-12T00:00:00.000Z'),
        statut: 'CONFIRMEE',
        prixTotalFinal: '2400.00',
        prixTotalCalcule: '2400.00',
        guest: { nom: 'El Fassi', prenom: 'Youssef' },
        room: { numero: '204' },
      },
    ]);

    const result = await service.getAgentActivity(
      7,
      '2026-12-01',
      '2026-12-07',
    );

    expect(result.agent).toEqual({
      id: 7,
      nom: 'Nadia Benali',
      email: 'nadia@makarim.ma',
      role: 'Réceptionniste',
    });
    expect(result.periode).toEqual({ from: '2026-12-01', to: '2026-12-07' });
    expect(result.kpis).toEqual({
      totalEncaisse: 2500.5,
      nombreEncaissements: 3,
      reservationsCreees: 1,
      caReservationsEstime: 2400,
      checkinsEffectues: 1,
      notesRestaurant: 1,
      montantRestaurant: 340,
      totalActions: 4,
    });
    expect(result.ventilationPaiements).toEqual([
      { mode: 'CARTE', count: 2, total: 2000.5 },
      { mode: 'ESPECES', count: 1, total: 500 },
    ]);
    expect(result.reservationsRecentes).toHaveLength(1);
    expect(result.reservationsRecentes[0]).toMatchObject({
      id: 42,
      reference: 'RES-00042',
      guestName: 'Youssef El Fassi',
      roomNumber: '204',
      montantTotal: 2400,
    });
    expect(result.activiteRecente).toHaveLength(4);
  });

  it('rejette une plage de dates inversée', async () => {
    await expect(
      service.getAgentActivity(7, '2026-12-10', '2026-12-05'),
    ).rejects.toThrow(BadRequestException);
  });

  it('lève NotFoundException si agent introuvable', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    await expect(
      service.getAgentActivity(999, '2026-12-01', '2026-12-07'),
    ).rejects.toThrow(NotFoundException);
  });

  it('borne strictement GET /reporting/agent-activity/me à user.sub côté contrôleur', async () => {
    const getAgentActivitySpy = jest
      .spyOn(service, 'getAgentActivity')
      .mockResolvedValue({
        agent: {
          id: 12,
          nom: 'Salma Idrissi',
          email: 'salma@makarim.ma',
          role: 'Réceptionniste',
        },
        periode: { from: '2026-12-01', to: '2026-12-07' },
        kpis: {
          totalEncaisse: 0,
          nombreEncaissements: 0,
          reservationsCreees: 0,
          caReservationsEstime: 0,
          checkinsEffectues: 0,
          notesRestaurant: 0,
          montantRestaurant: 0,
          totalActions: 0,
        },
        ventilationPaiements: [],
        reservationsRecentes: [],
        activiteRecente: [],
      });

    const controller = new ReportingController(
      service,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const authUser: AuthenticatedUser = {
      sub: 12,
      email: 'salma@makarim.ma',
      roleId: 2,
      roleName: 'Réceptionniste',
    };

    // Même si un appelant malveillant tentait d'injecter userId dans query,
    // le contrôleur utilise exclusivement authUser.sub.
    await controller.myAgentActivity(authUser, {
      from: '2026-12-01',
      to: '2026-12-07',
      userId: 1,
    } as never);

    expect(getAgentActivitySpy).toHaveBeenCalledTimes(1);
    expect(getAgentActivitySpy).toHaveBeenCalledWith(
      12,
      '2026-12-01',
      '2026-12-07',
    );
  });

  it('retourne la liste des agents actifs et sélectionne le premier agent par défaut pour la Direction', async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      {
        id: 3,
        nom: 'Amine Tazi',
        email: 'amine@makarim.ma',
        role: { nom: 'Directeur' },
      },
      {
        id: 7,
        nom: 'Nadia Benali',
        email: 'nadia@makarim.ma',
        role: { nom: 'Réceptionniste' },
      },
    ]);
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 3,
      nom: 'Amine Tazi',
      email: 'amine@makarim.ma',
      deletedAt: null,
      role: { nom: 'Directeur' },
    });
    mockPrisma.payment.findMany.mockResolvedValue([]);
    mockPrisma.auditLog.findMany.mockResolvedValue([]);

    const res = await service.getDirectorAgentActivity(
      undefined,
      '2026-12-01',
      '2026-12-07',
    );

    expect(res.agents).toHaveLength(2);
    expect(res.report?.agent.id).toBe(3);
  });
});
