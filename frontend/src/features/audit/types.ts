// CH-015 — types frontend pour GET /audit-logs (avec acteur enrichi C3).

export type AuditEntity =
  | 'Guest'
  | 'Company'
  | 'Reservation'
  | 'Stay'
  | 'Room'
  | 'RoomType'
  | 'Payment'
  | 'Invoice'
  | 'HotelConfig'
  | 'TaxRateConfig'
  | 'SeasonRate'
  | 'TimeShift'
  | 'PaySlip'
  | 'POLICE_RECORD'
  | 'RESERVATION_DEPOSIT'
  | 'Folio'
  | 'FolioLine'
  | 'GroupBooking'
  | 'CancellationPolicy'
  | 'RateRestriction'
  | 'NotificationTemplate'
  | 'ChannelRoomTypeMapping'
  | 'Supplier'
  | 'PurchaseOrder'
  | 'HousekeepingTask'
  | 'BusinessDay'
  | 'NightAuditRun'
  | 'NightAuditException';

export type AuditAction =
  | 'CHANGE_CATEGORY'
  | 'BLACKLIST_CLIENT'
  | 'UPDATE_PRICE'
  | 'CANCEL_RESERVATION'
  | 'UPDATE_HOTEL_CONFIG'
  | 'UPDATE_TAX_RATE'
  | 'CREATE_TAX_RATE'
  | 'CREATE_SEASON_RATE'
  | 'UPDATE_SEASON_RATE'
  | 'DELETE_SEASON_RATE'
  | 'ADJUST_TIME_SHIFT'
  | 'INVALIDATE_TIME_SHIFT'
  | 'AUTO_CLOSE_TIME_SHIFT'
  | 'VALIDATE_PAYSLIP'
  | 'CREATE_POLICE_RECORD'
  | 'CREATE_DEPOSIT'
  | 'IMPUTE_DEPOSIT'
  | 'REFUND_DEPOSIT'
  | 'EXCLUDE_FOLIO_TAX'
  | 'CREATE_CANCELLATION_POLICY'
  | 'UPDATE_CANCELLATION_POLICY'
  | 'MARK_NO_SHOW'
  | 'CREATE_RATE_RESTRICTION'
  | 'UPDATE_RATE_RESTRICTION'
  | 'DELETE_RATE_RESTRICTION'
  | 'CREATE_NOTIFICATION_TEMPLATE'
  | 'UPDATE_NOTIFICATION_TEMPLATE'
  | 'CREATE_CHANNEL_ROOM_TYPE_MAPPING'
  | 'DELETE_CHANNEL_ROOM_TYPE_MAPPING'
  | 'CREATE_CREDIT_NOTE'
  | 'FORCE_CHECKOUT'
  | 'FORCE_CHECKOUT_RESTAURANT'
  | 'CREATE_ROOM'
  | 'UPDATE_ROOM'
  | 'DELETE_ROOM'
  | 'CREATE_ROOM_TYPE'
  | 'UPDATE_ROOM_TYPE'
  | 'CANCEL_FOLIO_LINE'
  | 'CREATE_RESTAURANT_CHARGE'
  | 'CREATE_PURCHASE_ORDER'
  | 'UPDATE_PURCHASE_ORDER'
  | 'SUBMIT_PURCHASE_ORDER'
  | 'VALIDATE_PURCHASE_ORDER'
  | 'CANCEL_PURCHASE_ORDER'
  | 'REASSIGN_HOUSEKEEPING_TASK'
  | 'CANCEL_HOUSEKEEPING_TASK'
  | 'VALIDATE_HOUSEKEEPING_TASK'
  | 'REFUSE_HOUSEKEEPING_TASK'
  | 'REOPEN_HOUSEKEEPING_TASK'
  | 'CHANGE_ROOM'
  | 'EXTEND_STAY'
  | 'RECONCILE_TAXE_SEJOUR'
  | 'NIGHT_AUDIT_STARTED'
  | 'NIGHT_AUDIT_WARNING_ACKNOWLEDGED'
  | 'NIGHT_AUDIT_POSTING_COMPLETED'
  | 'NIGHT_AUDIT_RECONCILIATED'
  | 'BUSINESS_DAY_CLOSED'
  | 'BUSINESS_DAY_OPENED'
  | 'PRINT_INVOICE'
  | 'PUT_FOLIO_ON_ACCOUNT'
  | 'CREATE_CONSOLIDATED_INVOICE'
  | 'TRANSFER_FOLIO_LINE'
  | 'CREATE_GROUP_BOOKING'
  | 'GROUP_CHECKIN'
  | 'GROUP_CHECKOUT';

export interface AuditLogUser {
  id: number;
  nom: string;
  email: string;
  role?: { nom: string } | null;
}

export interface AuditLogEntry {
  id: string;
  userId: number | null;
  user?: AuditLogUser | null;
  action: AuditAction;
  targetEntity: AuditEntity;
  targetId: number;
  oldValue: unknown;
  newValue: unknown;
  motif: string;
  createdAt: string;
}

export interface AuditLogFilters {
  entite?: AuditEntity;
  userId?: number;
  action?: AuditAction;
  du?: string;
  au?: string;
}
