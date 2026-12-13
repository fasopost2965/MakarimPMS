import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { PrismaService } from './../src/prisma/prisma.service';
import { authedRequest, loginAs } from './helpers/auth';

interface ReservationResponse {
  id: number;
  statut: string;
  prixTotalFinal: string;
}

interface FolioLineResponse {
  type: string;
  montant: string;
}

interface FolioResponse {
  id: number;
  libelle: string;
  lignes: FolioLineResponse[];
}

interface StayResponse {
  id: number;
  statut: string;
  roomId: number;
  reservationId: number | null;
  folios: FolioResponse[];
  soldeDu?: string;
}

// Cycle de vie complet réservation -> séjour -> check-out (cahier des
// charges §5.5), contre une vraie base MySQL. Vérifie en particulier la
// règle non négociable : la ligne HEBERGEMENT du folio principal reprend
// prixTotalFinal tel quel, jamais un recalcul indépendant (CLAUDE.md règle
// 3 — voir aussi le module reservations, tarification saisonnière).
describe('Checkin — cycle réservation → séjour → check-out (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let roomTypeId: number;
  let client: ReturnType<typeof authedRequest>;
  let adminClient: ReturnType<typeof authedRequest>;

  const PRIX_BASE = 400;
  const PRIX_SAISON = 550;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();

    prisma = app.get(PrismaService);
    const token = await loginAs(app.getHttpServer(), 'reception');
    client = authedRequest(app.getHttpServer(), token);
    const adminToken = await loginAs(app.getHttpServer(), 'admin');
    adminClient = authedRequest(app.getHttpServer(), adminToken);

    const roomType = await prisma.roomType.create({
      data: { nom: 'TEST-CHECKIN-FLOW-TYPE', prixBase: PRIX_BASE, capacite: 2 },
    });
    roomTypeId = roomType.id;

    await prisma.seasonRate.create({
      data: {
        roomTypeId,
        libelle: 'Haute saison test-checkin',
        dateDebut: new Date('2027-04-01'),
        dateFin: new Date('2027-04-30'),
        prixNuit: PRIX_SAISON,
      },
    });
  });

  async function createRaceFixture(
    label: string,
    dateArrivee: string,
    dateDepart: string,
  ) {
    const suffix = `${label}-${Date.now()}`;
    const room = await prisma.room.create({
      data: { numero: `TEST-RACE-${suffix}`, roomTypeId },
    });
    const targetRoom = await prisma.room.create({
      data: { numero: `TEST-RACE-TARGET-${suffix}`, roomTypeId },
    });
    const created = await client.post('/api/reservations').send({
      roomId: room.id,
      dateArrivee,
      dateDepart,
      nombreOccupants: 1,
      guest: { nom: `Race-${label}`, prenom: 'Concurrence' },
    });
    expect(created.status).toBe(201);
    return {
      reservation: created.body as ReservationResponse,
      room,
      targetRoom,
    };
  }

  function expectOneConcurrentWinner(
    statuses: number[],
    successStatuses: number[],
  ) {
    expect(
      statuses.filter((status) => successStatuses.includes(status)),
    ).toHaveLength(1);
    expect(statuses.filter((status) => status === 409)).toHaveLength(1);
  }

  afterAll(async () => {
    await prisma.roomNight.deleteMany({ where: { room: { roomTypeId } } });
    await prisma.payment.deleteMany({
      where: { folio: { stay: { room: { roomTypeId } } } },
    });
    await prisma.folioLine.deleteMany({
      where: { folio: { stay: { room: { roomTypeId } } } },
    });
    await prisma.folio.deleteMany({
      where: { stay: { room: { roomTypeId } } },
    });
    await prisma.stay.deleteMany({ where: { room: { roomTypeId } } });
    await prisma.reservation.deleteMany({ where: { room: { roomTypeId } } });
    await prisma.roomStatusLog.deleteMany({ where: { room: { roomTypeId } } });
    await prisma.housekeepingTaskLog.deleteMany({
      where: { task: { room: { roomTypeId } } },
    });
    await prisma.housekeepingTask.deleteMany({
      where: { room: { roomTypeId } },
    });
    await prisma.room.deleteMany({ where: { roomTypeId } });
    await prisma.seasonRate.deleteMany({ where: { roomTypeId } });
    await prisma.roomType.deleteMany({ where: { id: roomTypeId } });
    await app.close();
  });

  it('reprend prixTotalFinal (ajusté manuellement) dans la ligne HEBERGEMENT, et libère la chambre au check-out', async () => {
    const room = await prisma.room.create({
      data: { numero: `TEST-CHECKIN-FLOW-${Date.now()}`, roomTypeId },
    });

    const created = await client.post('/api/reservations').send({
      roomId: room.id,
      dateArrivee: '2027-04-10',
      dateDepart: '2027-04-12',
      guest: { nom: 'Flow', prenom: 'Checkin' },
    });
    const reservation = created.body as ReservationResponse;
    expect(Number(reservation.prixTotalFinal)).toBe(PRIX_SAISON * 2);

    // Ajustement manuel avant le check-in : la ligne HEBERGEMENT doit
    // reprendre CETTE valeur, pas prixTotalCalcule.
    const patched = await client
      .patch(`/api/reservations/${reservation.id}`)
      .send({ prixTotalFinal: 900, motifAjustement: 'Geste commercial' });
    expect(Number((patched.body as ReservationResponse).prixTotalFinal)).toBe(
      900,
    );

    const checkin = await client
      .post(`/api/checkin/${reservation.id}`)
      .send({ nombreOccupants: 2 });
    expect(checkin.status).toBe(201);
    const stay = checkin.body as StayResponse;
    expect(stay.reservationId).toBe(reservation.id);

    // FIN-102 — le tarif public TTC (900 MAD, ajusté manuellement) est
    // désormais décomposé : HEBERGEMENT résiduel + TAXE_SEJOUR (matérialisée
    // dès le check-in, seed.ts : 3 MAD/nuit/personne, 2 nuits x 2 personnes
    // = 12 MAD), dont la somme reproduit exactement 900.
    const principal = stay.folios.find((f) => f.libelle === 'Folio principal');
    expect(principal).toBeDefined();
    const hebergement = principal!.lignes.find((l) => l.type === 'HEBERGEMENT');
    const taxeLines = principal!.lignes.filter((l) => l.type === 'TAXE_SEJOUR');
    const totalTaxes = taxeLines.reduce((acc, l) => acc + Number(l.montant), 0);
    expect(hebergement).toBeDefined();
    expect(taxeLines.length).toBeGreaterThanOrEqual(1);
    expect(totalTaxes).toBeCloseTo(17.2, 2);
    expect(Number(hebergement!.montant)).toBeCloseTo(900 - 17.2, 2);
    const totalLignes = principal!.lignes.reduce(
      (acc, l) => acc + Number(l.montant),
      0,
    );
    expect(totalLignes).toBe(900);

    // La réservation d'origine est marquée transformée, et une chambre
    // occupée doit refuser une nouvelle vente sur les mêmes dates tant que
    // le séjour est en cours.
    const reservationAfter = await client.get(
      `/api/reservations/${reservation.id}`,
    );
    expect((reservationAfter.body as ReservationResponse).statut).toBe(
      'TRANSFORMEE_EN_SEJOUR',
    );

    const blockedBooking = await client.post('/api/reservations').send({
      roomId: room.id,
      dateArrivee: '2027-04-10',
      dateDepart: '2027-04-12',
      guest: { nom: 'Refuse', prenom: 'CarOccupe' },
    });
    expect(blockedBooking.status).toBe(409);

    // CH-005 : solde impayé (900 MAD, aucun paiement encore enregistré) —
    // le check-out doit être bloqué tant que le solde n'est pas ramené à 0.
    const blockedCheckout = await client
      .post(`/api/checkout/${stay.id}`)
      .send();
    expect(blockedCheckout.status).toBe(409);

    const paymentRes = await adminClient.post('/api/payments').send({
      folioId: principal!.id,
      moyen: 'ESPECES',
      montant: '900.00',
      idempotencyKey: `test-checkin-flow-payment-${stay.id}`,
    });
    expect(paymentRes.status).toBe(201);

    const checkout = await client.post(`/api/checkout/${stay.id}`).send();
    expect(checkout.status).toBe(201);
    const checkedOut = checkout.body as StayResponse;
    expect(checkedOut.statut).toBe('CHECKOUT');
    // Le paiement enregistré ci-dessus ramène le solde à 0.
    expect(Number(checkedOut.soldeDu)).toBe(0);

    // La chambre redevient réservable après le check-out.
    const rebooking = await client.post('/api/reservations').send({
      roomId: room.id,
      dateArrivee: '2027-04-10',
      dateDepart: '2027-04-12',
      guest: { nom: 'Nouvelle', prenom: 'Vente' },
    });
    expect(rebooking.status).toBe(201);
    await prisma.roomNight.deleteMany({
      where: { reservationId: (rebooking.body as ReservationResponse).id },
    });
    await prisma.reservation.delete({
      where: { id: (rebooking.body as ReservationResponse).id },
    });
  });

  it('calcule le prix du folio HEBERGEMENT selon la tarification saisonnière pour un check-in walk-in', async () => {
    const room = await prisma.room.create({
      data: { numero: `TEST-CHECKIN-WI-${Date.now()}`, roomTypeId },
    });

    // Se caler sur une date de check-in future n'est pas possible (le
    // service utilise "aujourd'hui" comme première nuit) : on vérifie donc
    // uniquement que la ligne HEBERGEMENT est cohérente avec le nombre de
    // nuits réellement verrouillées, pas un montant fixe.
    const dateCheckoutPrevue = new Date();
    dateCheckoutPrevue.setUTCDate(dateCheckoutPrevue.getUTCDate() + 3);

    const res = await client.post('/api/checkin/walk-in').send({
      roomId: room.id,
      dateCheckoutPrevue: dateCheckoutPrevue.toISOString().slice(0, 10),
      nombreOccupants: 1,
      guest: { nom: 'Walk', prenom: 'In' },
    });
    expect(res.status).toBe(201);
    const stay = res.body as StayResponse;

    const nights = await prisma.roomNight.findMany({
      where: { stayId: stay.id },
    });
    expect(nights).toHaveLength(3);

    const principal = stay.folios.find((f) => f.libelle === 'Folio principal');
    // Toutes les nuits sont hors de la plage SeasonRate définie plus haut
    // (avril 2027) : le tarif public TTC nuitée doit retomber sur
    // PRIX_BASE * nb nuits. FIN-102 — TAXE_SEJOUR (3 MAD/nuit/personne,
    // seed.ts) est désormais matérialisée dès le check-in et absorbée
    // depuis ce même tarif public (jamais additionnée par-dessus) : la
    // somme des lignes du folio reste égale à PRIX_BASE * 3, la ligne
    // HEBERGEMENT seule est réduite d'autant.
    const hebergement = principal!.lignes.find((l) => l.type === 'HEBERGEMENT');
    const taxeLines = principal!.lignes.filter((l) => l.type === 'TAXE_SEJOUR');
    const totalTaxes = taxeLines.reduce((acc, l) => acc + Number(l.montant), 0);
    expect(hebergement).toBeDefined();
    expect(taxeLines.length).toBeGreaterThanOrEqual(1);
    expect(totalTaxes).toBeCloseTo(3 * (3 + 1.3) * 1, 2);
    expect(Number(hebergement!.montant)).toBeCloseTo(
      PRIX_BASE * 3 - 3 * (3 + 1.3) * 1,
      2,
    );
    const totalLignes = principal!.lignes.reduce(
      (acc, l) => acc + Number(l.montant),
      0,
    );
    expect(totalLignes).toBe(PRIX_BASE * 3);

    await prisma.roomNight.deleteMany({ where: { stayId: stay.id } });
    await prisma.folioLine.deleteMany({
      where: { folio: { stayId: stay.id } },
    });
    await prisma.folio.deleteMany({ where: { stayId: stay.id } });
    await prisma.stay.delete({ where: { id: stay.id } });
  });

  it('refuse de déplacer une réservation TRANSFORMEE_EN_SEJOUR et conserve Stay/RoomNight intacts', async () => {
    const room = await prisma.room.create({
      data: { numero: `TEST-CHECKIN-SAFE-${Date.now()}`, roomTypeId },
    });
    const targetRoom = await prisma.room.create({
      data: { numero: `TEST-CHECKIN-TARGET-${Date.now()}`, roomTypeId },
    });
    const created = await client.post('/api/reservations').send({
      roomId: room.id,
      dateArrivee: '2027-04-20',
      dateDepart: '2027-04-22',
      nombreOccupants: 1,
      guest: { nom: 'Transformee', prenom: 'Intacte' },
    });
    expect(created.status).toBe(201);
    const reservation = created.body as ReservationResponse;

    const checkin = await client
      .post(`/api/checkin/${reservation.id}`)
      .send({ nombreOccupants: 1 });
    expect(checkin.status).toBe(201);
    const stay = checkin.body as StayResponse;
    const stayBefore = await prisma.stay.findUniqueOrThrow({
      where: { id: stay.id },
    });
    const nightsBefore = await prisma.roomNight.findMany({
      where: { reservationId: reservation.id },
      orderBy: { id: 'asc' },
    });

    const moved = await client
      .patch(`/api/reservations/${reservation.id}`)
      .send({
        roomId: targetRoom.id,
        dateArrivee: '2027-04-23',
        dateDepart: '2027-04-25',
      });
    expect(moved.status).toBe(409);

    const stayAfter = await prisma.stay.findUniqueOrThrow({
      where: { id: stay.id },
    });
    const nightsAfter = await prisma.roomNight.findMany({
      where: { reservationId: reservation.id },
      orderBy: { id: 'asc' },
    });
    expect(stayAfter).toEqual(stayBefore);
    expect(nightsAfter).toEqual(nightsBefore);
    expect(nightsAfter.every(({ stayId }) => stayId === stay.id)).toBe(true);
  });

  it('sérialise déplacement et annulation concurrents sans RoomNight fantôme', async () => {
    const { reservation, room, targetRoom } = await createRaceFixture(
      'MOVE-CANCEL',
      '2027-04-02',
      '2027-04-04',
    );

    const [move, cancel] = await Promise.all([
      client.patch(`/api/reservations/${reservation.id}`).send({
        roomId: targetRoom.id,
        dateArrivee: '2027-04-05',
        dateDepart: '2027-04-07',
      }),
      adminClient.delete(`/api/reservations/${reservation.id}`).send({
        motif: 'Annulation concurrente de recette',
      }),
    ]);
    expect(cancel.status).toBe(200);
    expect([200, 409]).toContain(move.status);

    const finalReservation = await prisma.reservation.findUniqueOrThrow({
      where: { id: reservation.id },
    });
    const nights = await prisma.roomNight.findMany({
      where: { reservationId: reservation.id },
    });
    expect(
      await prisma.reservation.count({ where: { id: reservation.id } }),
    ).toBe(1);
    expect(
      await prisma.stay.count({ where: { reservationId: reservation.id } }),
    ).toBe(0);
    if (finalReservation.statut === 'ANNULEE') {
      expect(nights).toHaveLength(0);
    } else {
      expect(finalReservation.statut).toBe('CONFIRMEE');
      expect(finalReservation.roomId).toBe(targetRoom.id);
      expect(nights).toHaveLength(2);
      expect(nights.every(({ roomId }) => roomId === targetRoom.id)).toBe(true);
    }
    expect(
      await prisma.roomNight.count({
        where: { roomId: room.id, reservationId: reservation.id },
      }),
    ).toBe(0);
  });

  it('sérialise déplacement et no-show concurrents sans RoomNight fantôme', async () => {
    const { reservation, room, targetRoom } = await createRaceFixture(
      'MOVE-NOSHOW',
      '2027-04-08',
      '2027-04-10',
    );

    const [move, noShow] = await Promise.all([
      client.patch(`/api/reservations/${reservation.id}`).send({
        roomId: targetRoom.id,
        dateArrivee: '2027-04-11',
        dateDepart: '2027-04-13',
      }),
      adminClient.post(`/api/reservations/${reservation.id}/no-show`).send({
        motif: 'Non-présentation concurrente de recette',
      }),
    ]);
    expect(noShow.status).toBe(201);
    expect([200, 409]).toContain(move.status);

    const finalReservation = await prisma.reservation.findUniqueOrThrow({
      where: { id: reservation.id },
    });
    const nights = await prisma.roomNight.findMany({
      where: { reservationId: reservation.id },
    });
    expect(
      await prisma.reservation.count({ where: { id: reservation.id } }),
    ).toBe(1);
    expect(
      await prisma.stay.count({ where: { reservationId: reservation.id } }),
    ).toBe(0);
    if (finalReservation.statut === 'NO_SHOW') {
      expect(nights).toHaveLength(0);
    } else {
      expect(finalReservation.statut).toBe('CONFIRMEE');
      expect(finalReservation.roomId).toBe(targetRoom.id);
      expect(nights).toHaveLength(2);
      expect(nights.every(({ roomId }) => roomId === targetRoom.id)).toBe(true);
    }
    expect(
      await prisma.roomNight.count({
        where: { roomId: room.id, reservationId: reservation.id },
      }),
    ).toBe(0);
  });

  it('sérialise check-in et annulation concurrents sans Stay/RoomNight incohérent', async () => {
    const { reservation, room } = await createRaceFixture(
      'CHECKIN-CANCEL',
      '2027-04-14',
      '2027-04-16',
    );

    const [checkin, cancel] = await Promise.all([
      client
        .post(`/api/checkin/${reservation.id}`)
        .send({ nombreOccupants: 1 }),
      adminClient.delete(`/api/reservations/${reservation.id}`).send({
        motif: 'Annulation concurrente au check-in',
      }),
    ]);
    expectOneConcurrentWinner([checkin.status, cancel.status], [200, 201]);

    const finalReservation = await prisma.reservation.findUniqueOrThrow({
      where: { id: reservation.id },
    });
    const stays = await prisma.stay.findMany({
      where: { reservationId: reservation.id },
    });
    const nights = await prisma.roomNight.findMany({
      where: { reservationId: reservation.id },
    });
    const finalRoom = await prisma.room.findUniqueOrThrow({
      where: { id: room.id },
    });
    expect(
      await prisma.reservation.count({ where: { id: reservation.id } }),
    ).toBe(1);
    if (finalReservation.statut === 'ANNULEE') {
      expect(stays).toHaveLength(0);
      expect(nights).toHaveLength(0);
      expect(finalRoom.statut).toBe('LIBRE_PROPRE');
    } else {
      expect(finalReservation.statut).toBe('TRANSFORMEE_EN_SEJOUR');
      expect(stays).toHaveLength(1);
      expect(nights).toHaveLength(2);
      expect(nights.every(({ stayId }) => stayId === stays[0].id)).toBe(true);
      expect(finalRoom.statut).toBe('OCCUPEE');
    }
  });

  it('sérialise check-in et no-show concurrents sans Stay/RoomNight incohérent', async () => {
    const { reservation, room } = await createRaceFixture(
      'CHECKIN-NOSHOW',
      '2027-04-17',
      '2027-04-19',
    );

    const [checkin, noShow] = await Promise.all([
      client
        .post(`/api/checkin/${reservation.id}`)
        .send({ nombreOccupants: 1 }),
      adminClient.post(`/api/reservations/${reservation.id}/no-show`).send({
        motif: 'Non-présentation concurrente au check-in',
      }),
    ]);
    expectOneConcurrentWinner([checkin.status, noShow.status], [200, 201]);

    const finalReservation = await prisma.reservation.findUniqueOrThrow({
      where: { id: reservation.id },
    });
    const stays = await prisma.stay.findMany({
      where: { reservationId: reservation.id },
    });
    const nights = await prisma.roomNight.findMany({
      where: { reservationId: reservation.id },
    });
    const finalRoom = await prisma.room.findUniqueOrThrow({
      where: { id: room.id },
    });
    expect(
      await prisma.reservation.count({ where: { id: reservation.id } }),
    ).toBe(1);
    if (finalReservation.statut === 'NO_SHOW') {
      expect(stays).toHaveLength(0);
      expect(nights).toHaveLength(0);
      expect(finalRoom.statut).toBe('LIBRE_PROPRE');
    } else {
      expect(finalReservation.statut).toBe('TRANSFORMEE_EN_SEJOUR');
      expect(stays).toHaveLength(1);
      expect(nights).toHaveLength(2);
      expect(nights.every(({ stayId }) => stayId === stays[0].id)).toBe(true);
      expect(finalRoom.statut).toBe('OCCUPEE');
    }
  });

  // CH-005 : un solde positif bloque désormais le check-out (arbitrage
  // produit confirmé — blocage dur, avec échappatoire de check-out forcé
  // réservée à checkin:force-checkout/Administrateur, motif obligatoire).
  //
  // Preuve sabotage/restore (CLAUDE.md, garde non négociable-adjacente à
  // ADR-004) : le blocage `if (soldePositif && !force) throw
  // ConflictException(...)` dans StayService.checkout a été temporairement
  // commenté, ce test relancé seul (`npx jest --config
  // ./test/jest-e2e.json checkin-flow.e2e-spec.ts -t "CH-005"`) — l'
  // assertion `expect(blocked.status).toBe(409)` a bien échoué (statut 201
  // reçu à la place), confirmant que le test est discriminant. Le fichier a
  // ensuite été restauré et le test revérifié vert.
  it('bloque le check-out sur solde impayé et débloque via un check-out forcé réservé à checkin:force-checkout (CH-005)', async () => {
    const room = await prisma.room.create({
      data: { numero: `TEST-CH005-${Date.now()}`, roomTypeId },
    });

    const dateCheckoutPrevue = new Date();
    dateCheckoutPrevue.setUTCDate(dateCheckoutPrevue.getUTCDate() + 2);

    const res = await client.post('/api/checkin/walk-in').send({
      roomId: room.id,
      dateCheckoutPrevue: dateCheckoutPrevue.toISOString().slice(0, 10),
      nombreOccupants: 1,
      guest: { nom: 'Solde', prenom: 'Impaye' },
    });
    expect(res.status).toBe(201);
    const stay = res.body as StayResponse;

    // Sans force : solde positif (aucun paiement enregistré) → bloqué.
    const blocked = await client.post(`/api/checkout/${stay.id}`).send();
    expect(blocked.status).toBe(409);

    // Réception a checkin:write mais pas checkin:force-checkout
    // (Administrateur seul) : un essai de forçage doit être rejeté (403),
    // pas silencieusement ignoré ni dégradé en check-out normal.
    const forbidden = await client.post(`/api/checkout/${stay.id}`).send({
      force: true,
      motif: 'Geste commercial exceptionnel',
    });
    expect(forbidden.status).toBe(403);

    // Même en Administrateur : sans motif (ou motif < 10 caractères), rejeté
    // par la validation du DTO avant même d'atteindre le service.
    const noMotif = await adminClient
      .post(`/api/checkout/${stay.id}`)
      .send({ force: true });
    expect(noMotif.status).toBe(400);

    // Le séjour n'a subi aucun effet de bord depuis les tentatives
    // précédentes (toutes rejetées avant écriture) : il est toujours
    // EN_COURS, le forçage légitime doit donc réussir.
    const forced = await adminClient.post(`/api/checkout/${stay.id}`).send({
      force: true,
      motif: 'Geste commercial exceptionnel, client VIP fidèle',
    });
    expect(forced.status).toBe(201);
    const forcedBody = forced.body as StayResponse;
    expect(forcedBody.statut).toBe('CHECKOUT');
    expect(Number(forcedBody.soldeDu)).toBeGreaterThan(0);

    const auditLog = await prisma.auditLog.findFirst({
      where: {
        targetEntity: 'Stay',
        targetId: stay.id,
        action: 'FORCE_CHECKOUT',
      },
    });
    expect(auditLog).not.toBeNull();
    expect(auditLog!.motif).toContain('Geste commercial');

    await prisma.roomNight.deleteMany({ where: { stayId: stay.id } });
    await prisma.folioLine.deleteMany({
      where: { folio: { stayId: stay.id } },
    });
    await prisma.folio.deleteMany({ where: { stayId: stay.id } });
    await prisma.auditLog.deleteMany({
      where: { targetEntity: 'Stay', targetId: stay.id },
    });
    await prisma.stay.delete({ where: { id: stay.id } });
  });
});
