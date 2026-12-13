import { PrismaClient, Prisma, TaxMode } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

// Mot de passe de développement commun à tous les comptes de seed — jamais
// utilisé tel quel en production (ce script refuse par convention de
// tourner contre une base de prod, voir commentaire plus bas). Toujours
// haché avant stockage, même ici.
const DEV_PASSWORD = 'Password123!';

// Données de référence pour le développement local (24 chambres, cf.
// CLAUDE.md), cohérentes avec le cahier des charges §5.1/§5.4 (grille
// tarifaire saisonnière). Ce script réinitialise entièrement les données de
// réservation/tarification à chaque exécution — c'est un seed de dev, pas
// une migration : ne jamais le lancer contre une base de production.
async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'Refus d’exécuter le seed destructif de développement en NODE_ENV=production.',
    );
  }
  // CH-026(f) — table ajoutée après ce bloc de nettoyage initial (dette
  // technique #6, même pattern récurrent que ChannelRoomTypeMapping/
  // SelfCheckinToken plus bas) : FK non-cascade vers User, doit être vidée
  // avant user.deleteMany().
  await prisma.refreshToken.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.loginLog.deleteMany();
  // Lot 8 — PurchaseOrder référence User par FK non-cascade (createdById/
  // validatedById), même raison que RefreshToken ci-dessus : doit être vidée
  // avant user.deleteMany(). PurchaseOrderLine référence PurchaseOrder.
  await prisma.purchaseOrderLine.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  // HK-P1-03A — les logs puis les tâches référencent User et Room avec des
  // suppressions restrictives : les vider avant les comptes et chambres
  // conserve le seed de développement rejouable.
  await prisma.housekeepingTaskLog.deleteMany();
  await prisma.housekeepingTask.deleteMany();
  await prisma.user.deleteMany();
  await prisma.rolePermission.deleteMany();
  await prisma.permission.deleteMany();
  await prisma.role.deleteMany();
  await prisma.hotelConfig.deleteMany();
  // Dette technique #6 (docs/governance/DETTE_TECHNIQUE.md) : ces deux
  // tables (F10, F6) référencent Reservation par FK non-cascade
  // (ChannelReservationImport) ou cascade (SelfCheckinToken, explicite ici
  // par symétrie) — doivent être vidées avant reservation.deleteMany()
  // plus bas, sous peine d'échec P2002/FK opaque au reseed après usage
  // local de ces fonctionnalités.
  await prisma.channelReservationImport.deleteMany();
  await prisma.selfCheckinToken.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.reservationDeposit.deleteMany();
  await prisma.creditNote.deleteMany();
  // CH-050 suite : InvoiceDownloadToken référence Invoice par FK non-cascade,
  // même raison que ChannelReservationImport/SelfCheckinToken ci-dessus —
  // doit être vidée avant invoice.deleteMany().
  await prisma.invoiceDownloadToken.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.invoiceSequence.deleteMany();
  await prisma.folioTaxExclusion.deleteMany();
  await prisma.folioLine.deleteMany();
  await prisma.folio.deleteMany();
  await prisma.roomNight.deleteMany();
  await prisma.policeRecord.deleteMany();
  await prisma.stay.deleteMany();
  await prisma.notificationLog.deleteMany();
  await prisma.notificationTemplate.deleteMany();
  await prisma.reservation.deleteMany();
  await prisma.cancellationPolicy.deleteMany();
  await prisma.guestCategoryLog.deleteMany();
  await prisma.guest.deleteMany();
  await prisma.companyContact.deleteMany();
  await prisma.company.deleteMany();
  await prisma.taxRateConfig.deleteMany();
  await prisma.seasonRate.deleteMany();
  await prisma.roomStatusLog.deleteMany();
  await prisma.maintenanceTicket.deleteMany();
  // Dette technique #6 : StockMovement référence Room et StockItem par FK
  // non-cascade — doit être vidée avant room.deleteMany() (juste en
  // dessous) et avant stockItem.deleteMany() (module stock, ajouté ici par
  // cohérence bien qu'aucune donnée de référence ne le recrée avant la
  // ligne 606).
  await prisma.stockMovement.deleteMany();
  await prisma.stockItem.deleteMany();
  // Lot 8 — Supplier référencé par PurchaseOrder (déjà vidée plus haut,
  // avant user.deleteMany()) ; aucune donnée de référence ne recrée
  // Supplier ici, même convention que StockItem ci-dessus.
  await prisma.supplier.deleteMany();
  await prisma.room.deleteMany();
  await prisma.rateRestriction.deleteMany();
  // Dette technique #6 (nouvelle occurrence, découverte en préparant
  // CH-010) : ChannelRoomTypeMapping référence RoomType par FK non-cascade —
  // doit être vidée avant roomType.deleteMany() juste en dessous. Même
  // catégorie que les deux occurrences précédentes de ce gap (F6/F10/stock).
  await prisma.channelRoomTypeMapping.deleteMany();
  await prisma.roomType.deleteMany();

  // Priorité 3 (formules d'hébergement) : prixPetitDejeuner = 50 MAD/pers./
  // nuit pour tous les types, comme demandé. prixDemiPension/
  // prixPensionComplete (150/220 MAD) sont des valeurs de référence
  // raisonnables pour le développement, pas des tarifs métier validés —
  // ajustables via une future route de configuration (module parameters).
  const roomTypesData = [
    {
      nom: 'Single',
      prixBase: 400,
      capacite: 1,
      prixPetitDejeuner: 50,
      prixDemiPension: 150,
      prixPensionComplete: 220,
    },
    {
      nom: 'Double',
      prixBase: 500,
      capacite: 2,
      prixPetitDejeuner: 50,
      prixDemiPension: 150,
      prixPensionComplete: 220,
    },
    {
      nom: 'Triple',
      prixBase: 750,
      capacite: 3,
      prixPetitDejeuner: 50,
      prixDemiPension: 150,
      prixPensionComplete: 220,
    },
    {
      nom: 'Suite',
      prixBase: 650,
      capacite: 2,
      prixPetitDejeuner: 50,
      prixDemiPension: 150,
      prixPensionComplete: 220,
    },
    {
      nom: 'Quadruple',
      prixBase: 900,
      capacite: 4,
      prixPetitDejeuner: 50,
      prixDemiPension: 150,
      prixPensionComplete: 220,
    },
  ];
  const roomTypes: Record<string, { id: number }> = {};
  for (const data of roomTypesData) {
    roomTypes[data.nom] = await prisma.roomType.create({ data });
  }

  // Deux paliers de haute saison, mêmes bornes pour tous les types
  // (uniquement le prixNuit varie), conformément à la demande.
  const seasonRatesData: Array<{
    typeNom: string;
    libelle: string;
    dateDebut: string;
    dateFin: string;
    prixNuit: number;
  }> = [
    {
      typeNom: 'Single',
      libelle: 'Haute saison 1',
      dateDebut: '2026-07-01',
      dateFin: '2026-07-19',
      prixNuit: 600,
    },
    {
      typeNom: 'Double',
      libelle: 'Haute saison 1',
      dateDebut: '2026-07-01',
      dateFin: '2026-07-19',
      prixNuit: 750,
    },
    {
      typeNom: 'Triple',
      libelle: 'Haute saison 1',
      dateDebut: '2026-07-01',
      dateFin: '2026-07-19',
      prixNuit: 900,
    },
    {
      typeNom: 'Suite',
      libelle: 'Haute saison 1',
      dateDebut: '2026-07-01',
      dateFin: '2026-07-19',
      prixNuit: 800,
    },
    {
      typeNom: 'Quadruple',
      libelle: 'Haute saison 1',
      dateDebut: '2026-07-01',
      dateFin: '2026-07-19',
      prixNuit: 1100,
    },
    {
      typeNom: 'Single',
      libelle: 'Haute saison 2',
      dateDebut: '2026-07-20',
      dateFin: '2026-08-31',
      prixNuit: 700,
    },
    {
      typeNom: 'Double',
      libelle: 'Haute saison 2',
      dateDebut: '2026-07-20',
      dateFin: '2026-08-31',
      prixNuit: 850,
    },
    {
      typeNom: 'Triple',
      libelle: 'Haute saison 2',
      dateDebut: '2026-07-20',
      dateFin: '2026-08-31',
      prixNuit: 1000,
    },
    {
      typeNom: 'Suite',
      libelle: 'Haute saison 2',
      dateDebut: '2026-07-20',
      dateFin: '2026-08-31',
      prixNuit: 900,
    },
    {
      typeNom: 'Quadruple',
      libelle: 'Haute saison 2',
      dateDebut: '2026-07-20',
      dateFin: '2026-08-31',
      prixNuit: 1200,
    },
  ];
  for (const {
    typeNom,
    dateDebut,
    dateFin,
    prixNuit,
    libelle,
  } of seasonRatesData) {
    await prisma.seasonRate.create({
      data: {
        libelle,
        dateDebut: new Date(dateDebut),
        dateFin: new Date(dateFin),
        prixNuit,
        roomTypeId: roomTypes[typeNom].id,
      },
    });
  }

  // 24 chambres réparties sur 3 étages réels (8 chambres par étage :
  // 101-108 au 1er, 201-208 au 2e, 301-308 au 3e), conservant les 5 types
  // Single (6), Double (8), Triple (4), Suite (4) et Quadruple (2).
  // L'organisation par étage reste librement modifiable dans Paramètres > Chambres.
  const roomPlan: Array<{ numero: string; etage: number; typeNom: string }> = [
    // 1er étage (101–108) : 4 Single, 3 Double, 1 Triple
    { numero: '101', etage: 1, typeNom: 'Single' },
    { numero: '102', etage: 1, typeNom: 'Single' },
    { numero: '103', etage: 1, typeNom: 'Single' },
    { numero: '104', etage: 1, typeNom: 'Single' },
    { numero: '105', etage: 1, typeNom: 'Double' },
    { numero: '106', etage: 1, typeNom: 'Double' },
    { numero: '107', etage: 1, typeNom: 'Double' },
    { numero: '108', etage: 1, typeNom: 'Triple' },
    // 2e étage (201–208) : 2 Single, 4 Double, 2 Triple
    { numero: '201', etage: 2, typeNom: 'Single' },
    { numero: '202', etage: 2, typeNom: 'Single' },
    { numero: '203', etage: 2, typeNom: 'Double' },
    { numero: '204', etage: 2, typeNom: 'Double' },
    { numero: '205', etage: 2, typeNom: 'Double' },
    { numero: '206', etage: 2, typeNom: 'Double' },
    { numero: '207', etage: 2, typeNom: 'Triple' },
    { numero: '208', etage: 2, typeNom: 'Triple' },
    // 3e étage (301–308) : 1 Double, 1 Triple, 4 Suite, 2 Quadruple
    { numero: '301', etage: 3, typeNom: 'Double' },
    { numero: '302', etage: 3, typeNom: 'Triple' },
    { numero: '303', etage: 3, typeNom: 'Suite' },
    { numero: '304', etage: 3, typeNom: 'Suite' },
    { numero: '305', etage: 3, typeNom: 'Suite' },
    { numero: '306', etage: 3, typeNom: 'Suite' },
    { numero: '307', etage: 3, typeNom: 'Quadruple' },
    { numero: '308', etage: 3, typeNom: 'Quadruple' },
  ];
  let totalRooms = 0;
  for (const { numero, etage, typeNom } of roomPlan) {
    await prisma.room.create({
      data: {
        numero,
        etage,
        roomTypeId: roomTypes[typeNom].id,
      },
    });
    totalRooms++;
  }

  // Configuration des taux TVA et taxe de séjour (module billing 5.13,
  // fiscalité configurable). Jamais de taux codé en dur — toujours lus
  // depuis cette table. Valeurs réelles Hôtel Makarim (Tétouan) : TVA
  // hébergement 10%, taxe de séjour 3 DH/nuit/adulte (montant fixe,
  // reversé au Trésor public — collectePourTresor: true).
  const taxRates = [
    {
      type: 'TVA_HEBERGEMENT',
      mode: TaxMode.POURCENTAGE,
      taux: 10,
      actif: true,
      collectePourTresor: true,
      applicableParDefaut: true,
    },
    {
      type: 'TVA_RESTAURATION',
      mode: TaxMode.POURCENTAGE,
      taux: 10,
      actif: true,
      collectePourTresor: true,
      applicableParDefaut: true,
    },
    {
      type: 'TVA_ANNEXE',
      mode: TaxMode.POURCENTAGE,
      taux: 20,
      actif: true,
      collectePourTresor: true,
      applicableParDefaut: true,
    },
    {
      type: 'TAXE_SEJOUR',
      mode: TaxMode.MONTANT_FIXE,
      taux: 3,
      actif: true,
      collectePourTresor: true,
      applicableParDefaut: true,
    },
    {
      type: 'TPT',
      mode: TaxMode.MONTANT_FIXE,
      taux: 1.3,
      actif: true,
      collectePourTresor: true,
      applicableParDefaut: true,
    },
  ];
  for (const rate of taxRates) {
    await prisma.taxRateConfig.create({
      data: {
        type: rate.type,
        mode: rate.mode,
        taux: new Prisma.Decimal(rate.taux),
        actif: rate.actif,
        collectePourTresor: rate.collectePourTresor,
        applicableParDefaut: rate.applicableParDefaut,
      },
    });
  }

  // Politiques d'annulation (BR-RES-006). Barèmes standards de l'industrie
  // hôtelière — délai franc croissant avec la souplesse de la politique,
  // no-show toujours pénalisé à 100% quelle que soit la politique.
  const cancellationPolicies = [
    {
      nom: 'Flexible',
      type: 'FLEXIBLE' as const,
      delaiFrancHeures: 24,
      pourcentagePenaliteAnnulation: 50,
      pourcentagePenaliteNoShow: 100,
    },
    {
      nom: 'Modérée',
      type: 'MODEREE' as const,
      delaiFrancHeures: 72,
      pourcentagePenaliteAnnulation: 50,
      pourcentagePenaliteNoShow: 100,
    },
    {
      nom: 'Non remboursable',
      type: 'NON_REMBOURSABLE' as const,
      delaiFrancHeures: 0,
      pourcentagePenaliteAnnulation: 100,
      pourcentagePenaliteNoShow: 100,
    },
  ];
  for (const policy of cancellationPolicies) {
    await prisma.cancellationPolicy.create({
      data: {
        nom: policy.nom,
        type: policy.type,
        delaiFrancHeures: policy.delaiFrancHeures,
        pourcentagePenaliteAnnulation: new Prisma.Decimal(
          policy.pourcentagePenaliteAnnulation,
        ),
        pourcentagePenaliteNoShow: new Prisma.Decimal(
          policy.pourcentagePenaliteNoShow,
        ),
      },
    });
  }

  // Templates de notification par défaut (F7, canal email). Placeholders
  // {{cle}} substitués par NotificationsService.notify() — voir
  // notifications/notifications.module.ts pour la liste des clés
  // disponibles par évènement.
  const notificationTemplates = [
    {
      evenement: 'RESERVATION_CONFIRMEE' as const,
      canal: 'EMAIL' as const,
      sujet: 'Confirmation de votre réservation — Hôtel Makarim',
      corps:
        'Bonjour {{prenom}} {{nom}},\n\nVotre réservation est confirmée pour la chambre {{chambre}}, du {{dateArrivee}} au {{dateDepart}}.\n\nNous avons hâte de vous accueillir.\n\nHôtel Makarim',
    },
    {
      evenement: 'RAPPEL_J_MOINS_1' as const,
      canal: 'EMAIL' as const,
      sujet: 'Votre arrivée demain — Hôtel Makarim',
      corps:
        "Bonjour {{prenom}} {{nom}},\n\nPetit rappel : votre arrivée à l'Hôtel Makarim est prévue demain {{dateArrivee}}, chambre {{chambre}}.\n\nÀ très bientôt.\n\nHôtel Makarim",
    },
    {
      evenement: 'POST_SEJOUR' as const,
      canal: 'EMAIL' as const,
      sujet: 'Merci de votre séjour — Hôtel Makarim',
      corps:
        "Bonjour {{prenom}} {{nom}},\n\nMerci d'avoir séjourné avec nous jusqu'au {{dateDepart}} (chambre {{chambre}}). Nous espérons vous revoir bientôt.\n\nHôtel Makarim",
    },
    {
      evenement: 'SELF_CHECKIN_LIEN' as const,
      canal: 'EMAIL' as const,
      sujet: 'Préparez votre arrivée — Hôtel Makarim',
      corps:
        'Bonjour {{prenom}} {{nom}},\n\nVotre arrivée est prévue le {{dateArrivee}}, chambre {{chambre}}. Gagnez du temps à votre arrivée en complétant vos informations dès maintenant :\n{{lien}}\n\nÀ très bientôt.\n\nHôtel Makarim',
    },
    // CH-050 suite — deux canaux actifs par défaut (contrairement aux 4
    // évènements ci-dessus, EMAIL seul) : la demande utilisateur porte
    // explicitement sur email ET WhatsApp pour la diffusion de facture.
    {
      evenement: 'FACTURE_EMISE' as const,
      canal: 'EMAIL' as const,
      sujet: 'Votre facture {{numero}} — Hôtel Makarim',
      corps:
        "Bonjour,\n\nVeuillez trouver ci-joint votre facture {{numero}} d'un montant de {{montant}} MAD.\n\nVous pouvez également la télécharger ici : {{lien_facture}}\n\nHôtel Makarim",
    },
    {
      evenement: 'FACTURE_EMISE' as const,
      canal: 'WHATSAPP' as const,
      corps:
        'Hôtel Makarim — voici votre facture {{numero}} ({{montant}} MAD) : {{lien_facture}}',
    },
  ];
  for (const template of notificationTemplates) {
    await prisma.notificationTemplate.create({ data: template });
  }

  // Barème CNSS/AMO marocain (BR-RH-001, module hr 5.11). Table posée par le
  // module parameters, activée au Sprint 11. Taux salariaux exacts du cahier
  // des charges (SPRINT_11.md §4 : brut 8500 MAD ➔ retenue CNSS 268.80 MAD,
  // retenue AMO 192.10 MAD) ; taux employeur = barème CNSS national publié,
  // exposés en lecture seule dans PayrollService pour le suivi des charges
  // patronales, jamais soustraits du salaire net de l'employé.
  const cnssRates = [
    {
      branche: 'Prestations sociales (CNSS)',
      tauxSalarie: 4.48,
      tauxEmployeur: 8.98,
      plafondMensuel: 6000,
    },
    {
      branche: 'AMO',
      tauxSalarie: 2.26,
      tauxEmployeur: 4.11,
      plafondMensuel: null,
    },
  ];
  for (const rate of cnssRates) {
    await prisma.cnssRateConfig.create({
      data: {
        branche: rate.branche,
        tauxSalarie: new Prisma.Decimal(rate.tauxSalarie),
        tauxEmployeur: new Prisma.Decimal(rate.tauxEmployeur),
        // Barème en vigueur "depuis toujours" du point de vue applicatif —
        // pas la date d'exécution du seed (PayrollService.tauxActif
        // sélectionne le taux applicable via applicableDepuis <= date de
        // référence du bulletin ; un défaut à now() rendrait injustement
        // introuvable tout calcul pour un mois passé).
        applicableDepuis: new Date('2020-01-01'),
        plafondMensuel:
          rate.plafondMensuel != null
            ? new Prisma.Decimal(rate.plafondMensuel)
            : null,
      },
    });
  }

  // Configuration légale/fiscale de l'hôtel (module core 5.1) — singleton,
  // une seule ligne, réutilisée par la facturation (en-tête de facture) et
  // l'UI (devise, format de date).
  await prisma.hotelConfig.create({
    data: {
      raisonSociale: 'Hôtel Makarim SARL',
      ice: '002270052000083',
      identifiantFiscal: '33737846',
      rc: '25149',
      cnss: '1322850',
      patente: '51102480',
      telephone: '+212 539 96 15 15',
      email: 'contact@hotelmakarim.ma',
      formatNumeroFacture: 'FAC-YYYYMM-NNNNNN',
      adresse: 'Avenue Hassan II, Tétouan, Maroc',
      categorieEtoiles: 2,
    },
  });

  // Rôles, permissions et comptes de développement (module core 5.2/5.2.1).
  // Stock recevra ses permissions quand ce module sera construit (Sprint 12).
  // Les rôles Maintenance (5.8), guests (5.7, Réception en écriture/Comptable
  // en lecture seule) et RH (5.11, Sprint 11) sont désormais actifs.
  // audit:read est réservé à l'Administrateur (ADR-005/audit.md §7 — "aucun
  // rôle d'exploitation n'a d'accès de lecture sur le journal de sécurité
  // central"), obtenu automatiquement via Object.keys(permissions)
  // ci-dessous, jamais accordé explicitement à un autre rôle.
  //
  // Arbitrage d'architecture (2026-07-19, décision explicite validée) :
  // Company reste une responsabilité du module guests (pas de module/clé de
  // permission `companies` séparée — docs/modules/guests.md §2 : "gestion
  // des fiches d'entreprises... ainsi que de leurs plafonds de crédit"),
  // câblé via CompaniesController mais protégé par les mêmes clés
  // guests:read/guests:write. Le changement de catégorie vers/depuis
  // BLACKLIST exige en plus la permission dédiée `guests:blacklist`,
  // réservée à l'Administrateur (docs/modules/guests.md §7) — Réception
  // garde guests:write pour les autres catégories mais ne peut plus
  // blacklister un client.
  const ALL_MODULES = [
    'reservations',
    'checkin',
    'housekeeping',
    'billing',
    'payments',
    'parameters',
    'dashboard',
    'maintenance',
    'guests',
    'audit',
    'rh',
    'stock',
    'reporting',
    'notifications',
    // CH-038 (RD-024) — routes de configuration chambres/types de chambre,
    // distinctes de housekeeping:read/write (voir docs/modules/rooms.md §7/§16).
    'rooms',
    // F11 (CH-056, RD-025) — note restaurant écrite directement en folio par
    // le rôle dédié RESTAURATEUR, pas de réutilisation d'une permission
    // existante (contrairement à police/companies).
    'restaurant',
    // Lot 8 (Handoff final) — bons de commande fournisseur (économat).
    'purchase-orders',
  ] as const;
  const ALL_ACTIONS = ['read', 'write', 'delete', 'export'] as const;

  const permissions: Record<string, { id: number }> = {};
  for (const module of ALL_MODULES) {
    for (const action of ALL_ACTIONS) {
      const key = `${module}:${action}`;
      permissions[key] = await prisma.permission.create({
        data: { module, action },
      });
    }
  }
  // Action dédiée, hors de la grille read/write/delete/export générique —
  // seul le module guests l'utilise (blacklister/débloquer un client).
  permissions['guests:blacklist'] = await prisma.permission.create({
    data: { module: 'guests', action: 'blacklist' },
  });
  // Idem pour le remboursement d'acompte (Priorité 2, "admin seulement") :
  // payments:write couvre l'encaissement quotidien (Réception/Comptable),
  // payments:refund est une action distincte réservée à l'Administrateur.
  permissions['payments:refund'] = await prisma.permission.create({
    data: { module: 'payments', action: 'refund' },
  });
  // CH-005 — check-out forcé malgré un solde impayé (StayService.checkout) :
  // checkin:write couvre le check-out normal (solde nul/négatif), mais
  // passer outre un solde positif est une action distincte réservée à
  // l'Administrateur, même convention que guests:blacklist/payments:refund.
  permissions['checkin:force-checkout'] = await prisma.permission.create({
    data: { module: 'checkin', action: 'force-checkout' },
  });
  // Lot 8 — validation d'un bon de commande (Direction uniquement) :
  // purchase-orders:write couvre la création/modification/soumission par
  // l'auteur (Économat), mais l'engagement financier vis-à-vis du
  // fournisseur (mockup : « Validé par (Direction) ») est une action
  // distincte réservée à l'Administrateur, même famille que
  // guests:blacklist/payments:refund/checkin:force-checkout.
  permissions['purchase-orders:valider'] = await prisma.permission.create({
    data: { module: 'purchase-orders', action: 'valider' },
  });
  // DESIGN-010 (correction RBAC finale suite) — demande de la facture au
  // client (POST /invoices/:id/envoyer) : action distincte de billing:write,
  // même famille que guests:blacklist/payments:refund/checkin:force-checkout
  // ci-dessus. Ne modifie aucun montant/ligne de folio (juste une
  // notification asynchrone) — la Réception peut donc la déclencher sans
  // recevoir billing:write (générer une facture / créer un avoir restent
  // billing:write, réservé au Comptable/Administrateur).
  permissions['billing:send'] = await prisma.permission.create({
    data: { module: 'billing', action: 'send' },
  });
  // HK-P1-03A — contrôle final, refus et réouverture d'une tâche de ménage.
  // Permission dédiée à la Gouvernante et à l'Administrateur, jamais déduite
  // du nom de rôle dans le code applicatif.
  permissions['housekeeping:control'] = await prisma.permission.create({
    data: { module: 'housekeeping', action: 'control' },
  });
  // B0.4A (DESIGN-004B, Finding 2) — signalement d'un incident terrain
  // (POST /mobile/housekeeping/incidents) qui délègue à
  // MaintenanceService.createTicket(). Action dédiée distincte de
  // maintenance:write : le terrain doit pouvoir créer un vrai
  // MaintenanceTicket sans obtenir l'ensemble des droits Maintenance
  // (classification, résolution), même famille que guests:blacklist/
  // checkin:force-checkout/housekeeping:control.
  permissions['housekeeping:report-incident'] = await prisma.permission.create(
    { data: { module: 'housekeeping', action: 'report-incident' } },
  );
  // GL-002 — changement de chambre pendant un séjour (StayService.changeRoom) :
  // Administrateur + Réception, jamais déduit du nom de rôle (même pattern que
  // guests:blacklist/payments:refund/checkin:force-checkout).
  permissions['stay:change-room'] = await prisma.permission.create({
    data: { module: 'stay', action: 'change-room' },
  });
  // GL-003 — prolongation de séjour (StayService.extendStay) :
  // Administrateur + Réception, même famille que stay:change-room ci-dessus.
  permissions['stay:extend'] = await prisma.permission.create({
    data: { module: 'stay', action: 'extend' },
  });
  // ARCH-011A — Business Date / clôture de nuit (module night-audit). Pas
  // de module ajouté à ALL_MODULES ci-dessus : ce module n'a pas besoin de
  // write/delete/export génériques (night-audit ne mute jamais
  // Reservation/Stay/Housekeeping/Maintenance/Billing directement, voir
  // CLAUDE.md), seulement 3 actions dédiées, même convention que
  // guests:blacklist/payments:refund/checkin:force-checkout ci-dessus.
  // night-audit:read (Administrateur/Réception/Comptable) : consulte
  // l'état courant, l'historique et les rapports figés. night-audit:run
  // (Administrateur uniquement, v1 — pas de rôle "Night Auditor" dédié
  // sans nécessité démontrée) : démarre un run, revalide/acquitte une
  // exception, exécute posting/reconciliation/prepare-closing.
  // night-audit:close (Administrateur uniquement) : clôture effective de la
  // BusinessDay, distincte de :run pour isoler l'action la plus sensible
  // (transition irréversible J CLOSED -> J+1 OPEN).
  permissions['night-audit:read'] = await prisma.permission.create({
    data: { module: 'night-audit', action: 'read' },
  });
  permissions['night-audit:run'] = await prisma.permission.create({
    data: { module: 'night-audit', action: 'run' },
  });
  permissions['night-audit:close'] = await prisma.permission.create({
    data: { module: 'night-audit', action: 'close' },
  });
  // Lot A (matrice RBAC Flex PMS 9) — séparation des tâches : émettre un avoir
  // sur une facture clôturée est réservé au Comptable et à l'Administrateur,
  // jamais à la Réception seule (qui dispose désormais de billing:write et
  // payments:write pour encaisser et facturer au comptoir).
  permissions['billing:credit-note'] = await prisma.permission.create({
    data: { module: 'billing', action: 'credit-note' },
  });

  const rolesData: Array<{
    nom: string;
    permissionKeys: string[];
  }> = [
    {
      nom: 'Administrateur',
      permissionKeys: Object.keys(permissions),
    },
    {
      nom: 'Réception',
      permissionKeys: [
        'reservations:read',
        'reservations:write',
        // Lot A (Flex PMS 9 §4.3) — annulation & no-show avec motif obligatoire
        // accessibles au comptoir.
        'reservations:delete',
        'checkin:read',
        'checkin:write',
        'stay:change-room',
        'stay:extend',
        'housekeeping:read',
        'housekeeping:write',
        'dashboard:read',
        'guests:read',
        'guests:write',
        // Lot A (Flex PMS 9 Axe 1) — déblocage du parcours comptoir : la
        // Réception peut ajouter un extra, encaisser un règlement, générer la
        // facture et procéder au check-out (billing:credit-note reste interdit
        // à la Réception seule par séparation des tâches).
        'payments:read',
        'payments:write',
        'billing:read',
        'billing:write',
        'billing:send',
        // Lot 8B-3 (SEC-002) — `reporting:read` retiré de Réception (réservé
        // Direction/Administrateur + Comptable). La réception conserve l'accès
        // à sa vue personnelle `GET /reporting/agent-activity/me` (@AuthenticatedOnly).
        'parameters:read',
        'notifications:read',
        'rooms:read',
        'night-audit:read',
      ],
    },
    {
      nom: 'Gouvernante',
      // maintenance:read en plus de housekeeping : voit les tickets qui
      // bloquent ses chambres (statut EN_MAINTENANCE), sans pouvoir en
      // créer/résoudre (write réservé au rôle Maintenance).
      permissionKeys: [
        'housekeeping:read',
        'housekeeping:write',
        'housekeeping:control',
        // B0.4A — signaler un incident terrain depuis l'app mobile crée un
        // vrai MaintenanceTicket (jamais maintenance:write : la Gouvernante
        // ne classifie/résout toujours pas les tickets, seul le rôle
        // Maintenance le peut).
        'housekeeping:report-incident',
        'maintenance:read',
        // stock:read/write (RBAC_MATRIX.md §3, Sprint 12) — seule la
        // Gouvernante gère les consommables ménagers en plus de
        // l'Administrateur ; ni delete ni export (RBAC_MATRIX.md l'exclut
        // explicitement, y compris pour Maintenance malgré une mention
        // contraire dans docs/modules/stock.md — RBAC_MATRIX.md fait foi).
        'stock:read',
        'stock:write',
        'rooms:read',
        // Lot 8 — la Gouvernante joue le rôle « Économat » du mockup (elle
        // gère déjà le réassort de linge/consommables via stock:write) :
        // elle établit des bons de commande, jamais ne les valide
        // (purchase-orders:valider réservé à l'Administrateur ci-dessous).
        'purchase-orders:read',
        'purchase-orders:write',
      ],
    },
    {
      nom: 'Comptable',
      // guests:read uniquement (jamais write) — le Comptable consulte les
      // fiches client/entreprise (factures, plafond de crédit) mais ne les
      // modifie pas ; c'est le rôle Réception qui gère le CRM au quotidien.
      permissionKeys: [
        'billing:read',
        'billing:write',
        'billing:credit-note',
        // billing:send (DESIGN-010 §correction RBAC finale suite) — couvert
        // implicitement par billing:write pour le Comptable (aucune
        // restriction supplémentaire n'a de sens pour ce rôle), mais
        // attribué explicitement pour rester cohérent avec la matrice
        // gelée par la mission (Administrateur/Comptable/Réception).
        'billing:send',
        'payments:read',
        'payments:write',
        'dashboard:read',
        'guests:read',
        // parameters:read seul (docs/modules/parameters.md §7) — le
        // Comptable consulte les taux de TVA/taxe de séjour pour son travail
        // quotidien, mais ne les modifie pas (parameters:write réservé à
        // l'Administrateur — modifier un taux est un acte de configuration
        // exceptionnel, contrairement à billing:write pour les opérations
        // financières courantes).
        'parameters:read',
        // reporting:read/export (Sprint 13) — RBAC_MATRIX.md n'a pas de
        // ligne dédiée reporting/accounting ; arbitrage aligné sur billing
        // (déjà Comptable-only) et le consensus d'accounting.md/reporting.md
        // malgré leurs divergences par ailleurs (accès strictement réservé
        // Administrateur + Comptable, jamais aux rôles opérationnels —
        // rapport de police et données financières consolidées).
        'reporting:read',
        'reporting:export',
        'rooms:read',
        // Lot 8 — lecture seule : suivi budgétaire des bons de commande
        // (montants engagés), jamais d'écriture (le Comptable ne crée ni ne
        // valide un bon, ce sont l'Économat/Gouvernante et la Direction).
        'purchase-orders:read',
        // ARCH-011A — night-audit:read seul, même logique que Réception
        // ci-dessus : le Comptable consulte la réconciliation financière du
        // rapport de nuit mais n'exécute jamais le run lui-même.
        'night-audit:read',
      ],
    },
    {
      nom: 'Maintenance',
      permissionKeys: ['maintenance:read', 'maintenance:write', 'rooms:read'],
    },
    {
      nom: 'RH',
      // Activé au Sprint 11 (docs/RBAC_MATRIX.md §6) : lecture/écriture des
      // fiches employé, plannings, pointages et bulletins de paie, export des
      // relevés de cotisations CNSS/AMO. Jamais de suppression physique
      // (rh:delete non accordé — RBAC_MATRIX.md "Interdit de supprimer
      // définitivement un dossier de paie ou d'employé").
      permissionKeys: ['rh:read', 'rh:write', 'rh:export', 'rooms:read'],
    },
    {
      nom: 'RESTAURATEUR',
      // F11 (CH-056, RD-025) — accès direct au folio du séjour en cours
      // pour y ajouter/corriger une note restaurant (RD-F11-01/02), sans
      // aucune autre permission du PMS (pas de reservations/checkin/billing
      // etc. — le compte restaurant ne doit voir/faire que ceci).
      permissionKeys: ['restaurant:write'],
    },
  ];

  const roles: Record<string, { id: number }> = {};
  for (const { nom, permissionKeys } of rolesData) {
    const role = await prisma.role.create({ data: { nom } });
    roles[nom] = role;
    for (const key of permissionKeys) {
      await prisma.rolePermission.create({
        data: { roleId: role.id, permissionId: permissions[key].id },
      });
    }
  }

  // Un compte de développement par rôle, mot de passe commun DEV_PASSWORD
  // (haché bcrypt). Emails prévisibles pour les tests e2e et la
  // vérification manuelle en local.
  const motDePasseHash = await bcrypt.hash(DEV_PASSWORD, 10);
  const usersData = [
    { nom: 'Admin Test', email: 'admin@makarim.test', role: 'Administrateur' },
    {
      nom: 'Réception Test',
      email: 'reception@makarim.test',
      role: 'Réception',
    },
    {
      nom: 'Gouvernante Test',
      email: 'gouvernante@makarim.test',
      role: 'Gouvernante',
    },
    {
      nom: 'Comptable Test',
      email: 'comptable@makarim.test',
      role: 'Comptable',
    },
    {
      nom: 'Maintenance Test',
      email: 'maintenance@makarim.test',
      role: 'Maintenance',
    },
    { nom: 'RH Test', email: 'rh@makarim.test', role: 'RH' },
    {
      nom: 'Restaurant Test',
      email: 'restaurant@makarim.test',
      role: 'RESTAURATEUR',
    },
  ];
  for (const { nom, email, role } of usersData) {
    await prisma.user.create({
      data: { nom, email, motDePasseHash, roleId: roles[role].id },
    });
  }

  // Inventaire de départ (module stock 5.12, Sprint 12). kitAccueil=true
  // pour les deux articles décomptés automatiquement à chaque validation de
  // nettoyage (BR-STK-001, docs/events/EVENT_CATALOG.md §3.3 — 1 unité par
  // occupant théorique de la chambre nettoyée). Draps : article de stock
  // ordinaire, réassort manuel uniquement, jamais décompté automatiquement.
  const stockItems = [
    {
      code: 'AMEN-SOAP-01',
      libelle: 'Mini Savon Makarim 15g',
      quantiteDisponible: 200,
      seuilAlerte: 40,
      uniteMesure: 'unité',
      kitAccueil: true,
    },
    {
      code: 'AMEN-SHMP-01',
      libelle: 'Mini Shampoing Makarim 30ml',
      quantiteDisponible: 200,
      seuilAlerte: 40,
      uniteMesure: 'unité',
      kitAccueil: true,
    },
    {
      code: 'LINGE-DRAP-01',
      libelle: 'Drap housse 140x190',
      quantiteDisponible: 80,
      seuilAlerte: 15,
      uniteMesure: 'unité',
      kitAccueil: false,
    },
  ];
  for (const item of stockItems) {
    await prisma.stockItem.create({ data: item });
  }

  console.log(
    `Seed OK : ${roomTypesData.length} types de chambre, ${seasonRatesData.length} tarifs saisonniers, ${totalRooms} chambres, ${taxRates.length} taux de taxe, ${cancellationPolicies.length} politiques d'annulation, ${notificationTemplates.length} templates de notification, ${cnssRates.length} barèmes CNSS/AMO, ${stockItems.length} articles de stock, ${rolesData.length} rôles, ${usersData.length} utilisateurs de dev (mot de passe commun : ${DEV_PASSWORD}).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
