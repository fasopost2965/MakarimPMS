import { humanizeAuditKey } from '@/features/audit/audit-field-labels';

const PAYMENT_MODE_LABELS: Record<string, string> = {
  ESPECES: 'Espèces',
  CARTE: 'Carte bancaire',
  VIREMENT: 'Virement bancaire',
  CHEQUE: 'Chèque',
  ACOMPTE: 'Acompte',
};

const RESERVATION_STATUS_LABELS: Record<string, string> = {
  CONFIRMEE: 'Confirmée',
  ANNULEE: 'Annulée',
  NO_SHOW: 'Absence (No-show)',
  TRANSFORMEE_EN_SEJOUR: 'En séjour',
};

const ENTITY_LABELS: Record<string, string> = {
  Guest: 'Client',
  Company: 'Entreprise',
  Reservation: 'Réservation',
  Stay: 'Séjour',
  Room: 'Chambre',
  RoomType: 'Type de chambre',
  Payment: 'Paiement',
  Invoice: 'Facture',
  Folio: 'Folio',
  FolioLine: 'Ligne de folio',
  GroupBooking: 'Dossier groupe',
  HotelConfig: "Configuration de l'hôtel",
  TaxRateConfig: 'Taxe',
  SeasonRate: 'Tarif saisonnier',
  TimeShift: 'Pointage RH',
  PaySlip: 'Bulletin de paie',
  POLICE_RECORD: 'Fiche de police DGSN',
  RESERVATION_DEPOSIT: 'Acompte',
  CancellationPolicy: "Politique d'annulation",
  RateRestriction: 'Restriction tarifaire',
  NotificationTemplate: 'Modèle de notification',
  ChannelRoomTypeMapping: 'Correspondance canal OTA',
  Supplier: 'Fournisseur',
  PurchaseOrder: 'Bon de commande',
  HousekeepingTask: "Tâche d'étage",
  BusinessDay: 'Journée hôtelière',
  NightAuditRun: 'Clôture de nuit',
  NightAuditException: 'Exception clôture de nuit',
};

const ACTION_LABELS: Record<string, string> = {
  CHANGE_CATEGORY: 'Changement de catégorie',
  BLACKLIST_CLIENT: 'Mise en liste noire',
  UPDATE_PRICE: 'Modification de tarif',
  CANCEL_RESERVATION: 'Annulation de réservation',
  UPDATE_HOTEL_CONFIG: "Configuration de l'hôtel modifiée",
  UPDATE_TAX_RATE: 'Taxe modifiée',
  CREATE_TAX_RATE: 'Taxe créée',
  CREATE_SEASON_RATE: 'Tarif saisonnier créé',
  UPDATE_SEASON_RATE: 'Tarif saisonnier modifié',
  DELETE_SEASON_RATE: 'Tarif saisonnier supprimé',
  ADJUST_TIME_SHIFT: 'Ajustement de pointage',
  INVALIDATE_TIME_SHIFT: 'Invalidation de pointage',
  AUTO_CLOSE_TIME_SHIFT: 'Clôture auto. de pointage',
  VALIDATE_PAYSLIP: 'Validation bulletin de paie',
  CREATE_POLICE_RECORD: 'Fiche de police DGSN créée',
  CREATE_DEPOSIT: 'Acompte enregistré',
  IMPUTE_DEPOSIT: 'Acompte imputé',
  REFUND_DEPOSIT: 'Acompte remboursé',
  EXCLUDE_FOLIO_TAX: 'Exonération de taxe',
  CREATE_CANCELLATION_POLICY: "Politique d'annulation créée",
  UPDATE_CANCELLATION_POLICY: "Politique d'annulation modifiée",
  MARK_NO_SHOW: 'Absence (No-show)',
  CREATE_RATE_RESTRICTION: 'Restriction tarifaire créée',
  UPDATE_RATE_RESTRICTION: 'Restriction tarifaire modifiée',
  DELETE_RATE_RESTRICTION: 'Restriction tarifaire supprimée',
  CREATE_NOTIFICATION_TEMPLATE: 'Modèle de notification créé',
  UPDATE_NOTIFICATION_TEMPLATE: 'Modèle de notification modifié',
  CREATE_CHANNEL_ROOM_TYPE_MAPPING: 'Correspondance OTA créée',
  DELETE_CHANNEL_ROOM_TYPE_MAPPING: 'Correspondance OTA supprimée',
  CREATE_CREDIT_NOTE: 'Avoir émis',
  FORCE_CHECKOUT: 'Départ forcé (solde)',
  FORCE_CHECKOUT_RESTAURANT: 'Départ forcé (note restaurant)',
  CREATE_ROOM: 'Chambre créée',
  UPDATE_ROOM: 'Chambre modifiée',
  DELETE_ROOM: 'Chambre supprimée',
  CREATE_ROOM_TYPE: 'Type de chambre créé',
  UPDATE_ROOM_TYPE: 'Type de chambre modifié',
  CANCEL_FOLIO_LINE: 'Ligne de folio annulée',
  CREATE_RESTAURANT_CHARGE: 'Note restaurant enregistrée',
  CREATE_PURCHASE_ORDER: 'Bon de commande créé',
  UPDATE_PURCHASE_ORDER: 'Bon de commande modifié',
  SUBMIT_PURCHASE_ORDER: 'Bon de commande soumis',
  VALIDATE_PURCHASE_ORDER: 'Bon de commande validé',
  CANCEL_PURCHASE_ORDER: 'Bon de commande annulé',
  REASSIGN_HOUSEKEEPING_TASK: "Tâche d'étage réaffectée",
  CANCEL_HOUSEKEEPING_TASK: "Tâche d'étage annulée",
  VALIDATE_HOUSEKEEPING_TASK: "Tâche d'étage validée",
  REFUSE_HOUSEKEEPING_TASK: "Contrôle d'étage refusé",
  REOPEN_HOUSEKEEPING_TASK: "Tâche d'étage rouverte",
  CHANGE_ROOM: 'Changement de chambre',
  EXTEND_STAY: 'Prolongation de séjour',
  RECONCILE_TAXE_SEJOUR: 'Réconciliation taxe de séjour',
  NIGHT_AUDIT_STARTED: 'Clôture de nuit lancée',
  NIGHT_AUDIT_WARNING_ACKNOWLEDGED: 'Alerte clôture acquittée',
  NIGHT_AUDIT_POSTING_COMPLETED: 'Nuitées comptabilisées',
  NIGHT_AUDIT_RECONCILIATED: 'Clôture de nuit réconciliée',
  BUSINESS_DAY_CLOSED: 'Journée hôtelière clôturée',
  BUSINESS_DAY_OPENED: 'Journée hôtelière ouverte',
  PRINT_INVOICE: 'Impression de facture',
  PUT_FOLIO_ON_ACCOUNT: 'Mise en compte entreprise',
  CREATE_CONSOLIDATED_INVOICE: 'Facture consolidée B2B',
  TRANSFER_FOLIO_LINE: 'Transfert de ligne de folio',
  CREATE_GROUP_BOOKING: 'Dossier groupe créé',
  GROUP_CHECKIN: 'Arrivée de groupe',
  GROUP_CHECKOUT: 'Départ de groupe',
};

export function formatPaymentMode(mode: string): string {
  return PAYMENT_MODE_LABELS[mode] ?? humanizeAuditKey(mode);
}

export function formatReservationStatus(statut: string): string {
  return RESERVATION_STATUS_LABELS[statut] ?? humanizeAuditKey(statut);
}

export function formatAuditEntity(entity: string): string {
  return ENTITY_LABELS[entity] ?? humanizeAuditKey(entity);
}

export function formatAuditAction(action: string): string {
  return ACTION_LABELS[action] ?? humanizeAuditKey(action);
}

export function formatMad(amount: number): string {
  return `${(Number.isFinite(amount) ? amount : 0).toFixed(2)} MAD`;
}

export function formatDateTimeFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
