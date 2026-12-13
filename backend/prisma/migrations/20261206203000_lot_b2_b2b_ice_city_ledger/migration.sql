-- Lot B2 : B2B / ICE / City Ledger (Flex Axe 4)
-- Additive, non-destructive MySQL 8 migration preserving all CH-025 CHECK constraints.

-- 1. Company : adresse et délai de paiement en jours (Balance Âgée)
ALTER TABLE `Company`
    ADD COLUMN `adresse` VARCHAR(191) NULL,
    ADD COLUMN `delaiPaiementJours` INTEGER NOT NULL DEFAULT 30;

-- 2. Reservation : rattachement entreprise B2B
ALTER TABLE `Reservation`
    ADD COLUMN `companyId` INTEGER NULL,
    ADD INDEX `Reservation_companyId_idx`(`companyId`),
    ADD CONSTRAINT `Reservation_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `Company`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. Folio : rattachement entreprise, statutFolio (OUVERT | SOLDE | EN_COMPTE) et dateMiseEnCompte
ALTER TABLE `Folio`
    ADD COLUMN `companyId` INTEGER NULL,
    ADD COLUMN `statutFolio` ENUM('OUVERT', 'SOLDE', 'EN_COMPTE') NOT NULL DEFAULT 'OUVERT',
    ADD COLUMN `dateMiseEnCompte` DATETIME(3) NULL,
    ADD INDEX `Folio_companyId_statutFolio_idx`(`companyId`, `statutFolio`),
    ADD CONSTRAINT `Folio_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `Company`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- 4. Invoice : companyId, dateEcheance, estConsolidee
ALTER TABLE `Invoice`
    ADD COLUMN `companyId` INTEGER NULL,
    ADD COLUMN `dateEcheance` DATETIME(3) NULL,
    ADD COLUMN `estConsolidee` BOOLEAN NOT NULL DEFAULT false,
    ADD INDEX `Invoice_companyId_idx`(`companyId`),
    ADD CONSTRAINT `Invoice_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `Company`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- 5. InvoiceFolio : table de liaison pour facturation mensuelle B2B consolidée
CREATE TABLE `InvoiceFolio` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `invoiceId` INTEGER NOT NULL,
    `folioId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `InvoiceFolio_folioId_idx`(`folioId`),
    UNIQUE INDEX `InvoiceFolio_invoiceId_folioId_key`(`invoiceId`, `folioId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `InvoiceFolio_invoiceId_fkey` FOREIGN KEY (`invoiceId`) REFERENCES `Invoice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `InvoiceFolio_folioId_fkey` FOREIGN KEY (`folioId`) REFERENCES `Folio`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 6. MoyenPaiement : ajout de CHEQUE sur Payment et ReservationDeposit
ALTER TABLE `Payment`
    MODIFY `moyen` ENUM('ESPECES', 'CARTE', 'VIREMENT', 'ACOMPTE', 'CHEQUE') NOT NULL;

ALTER TABLE `ReservationDeposit`
    MODIFY `moyen` ENUM('ESPECES', 'CARTE', 'VIREMENT', 'ACOMPTE', 'CHEQUE') NOT NULL;

-- 7. AuditLog : ajout PUT_FOLIO_ON_ACCOUNT, CREATE_CONSOLIDATED_INVOICE et AuditEntity.Company
ALTER TABLE `AuditLog`
    MODIFY `action` ENUM('CHANGE_CATEGORY', 'BLACKLIST_CLIENT', 'UPDATE_PRICE', 'CANCEL_RESERVATION', 'UPDATE_HOTEL_CONFIG', 'UPDATE_TAX_RATE', 'CREATE_TAX_RATE', 'CREATE_SEASON_RATE', 'UPDATE_SEASON_RATE', 'DELETE_SEASON_RATE', 'ADJUST_TIME_SHIFT', 'INVALIDATE_TIME_SHIFT', 'AUTO_CLOSE_TIME_SHIFT', 'VALIDATE_PAYSLIP', 'CREATE_POLICE_RECORD', 'CREATE_DEPOSIT', 'IMPUTE_DEPOSIT', 'REFUND_DEPOSIT', 'EXCLUDE_FOLIO_TAX', 'CREATE_CANCELLATION_POLICY', 'UPDATE_CANCELLATION_POLICY', 'MARK_NO_SHOW', 'CREATE_RATE_RESTRICTION', 'UPDATE_RATE_RESTRICTION', 'DELETE_RATE_RESTRICTION', 'CREATE_NOTIFICATION_TEMPLATE', 'UPDATE_NOTIFICATION_TEMPLATE', 'CREATE_CHANNEL_ROOM_TYPE_MAPPING', 'DELETE_CHANNEL_ROOM_TYPE_MAPPING', 'CREATE_CREDIT_NOTE', 'FORCE_CHECKOUT', 'CREATE_ROOM', 'UPDATE_ROOM', 'DELETE_ROOM', 'CREATE_ROOM_TYPE', 'UPDATE_ROOM_TYPE', 'CANCEL_FOLIO_LINE', 'CREATE_RESTAURANT_CHARGE', 'FORCE_CHECKOUT_RESTAURANT', 'CREATE_SUPPLIER', 'UPDATE_SUPPLIER', 'DELETE_SUPPLIER', 'CREATE_PURCHASE_ORDER', 'UPDATE_PURCHASE_ORDER', 'SUBMIT_PURCHASE_ORDER', 'VALIDATE_PURCHASE_ORDER', 'CANCEL_PURCHASE_ORDER', 'REASSIGN_HOUSEKEEPING_TASK', 'CANCEL_HOUSEKEEPING_TASK', 'VALIDATE_HOUSEKEEPING_TASK', 'REFUSE_HOUSEKEEPING_TASK', 'REOPEN_HOUSEKEEPING_TASK', 'CHANGE_ROOM', 'EXTEND_STAY', 'RECONCILE_TAXE_SEJOUR', 'NIGHT_AUDIT_STARTED', 'NIGHT_AUDIT_WARNING_ACKNOWLEDGED', 'NIGHT_AUDIT_POSTING_COMPLETED', 'NIGHT_AUDIT_RECONCILIATED', 'BUSINESS_DAY_CLOSED', 'BUSINESS_DAY_OPENED', 'PRINT_INVOICE', 'PUT_FOLIO_ON_ACCOUNT', 'CREATE_CONSOLIDATED_INVOICE') NOT NULL,
    MODIFY `targetEntity` ENUM('Guest', 'Reservation', 'Stay', 'Room', 'Payment', 'Invoice', 'HotelConfig', 'TaxRateConfig', 'SeasonRate', 'TimeShift', 'PaySlip', 'POLICE_RECORD', 'RESERVATION_DEPOSIT', 'Folio', 'CancellationPolicy', 'RateRestriction', 'NotificationTemplate', 'ChannelRoomTypeMapping', 'RoomType', 'FolioLine', 'Supplier', 'PurchaseOrder', 'HousekeepingTask', 'BusinessDay', 'NightAuditRun', 'NightAuditException', 'Company') NOT NULL;
