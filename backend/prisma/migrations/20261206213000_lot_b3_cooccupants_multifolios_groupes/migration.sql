-- Lot B3 : Co-occupants Police DGSN 1-to-N, Multi-Folios (1..5) & Dossiers Groupes
-- Additive, non-destructive MySQL 8 migration preserving all CH-025 CHECK constraints.

-- 1. PoliceRecord 1-to-N (MySQL 8 : CREATE INDEX avant DROP INDEX unique requis pour la FK)
CREATE INDEX `PoliceRecord_stayId_idx` ON `PoliceRecord`(`stayId`);
DROP INDEX `PoliceRecord_stayId_key` ON `PoliceRecord`;

ALTER TABLE `PoliceRecord`
    ADD COLUMN `estPrincipal` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `typeOccupant` ENUM('ADULTE', 'ENFANT') NOT NULL DEFAULT 'ADULTE',
    ADD COLUMN `nomComplet` VARCHAR(191) NULL;

-- 2. Folio : numérotation multi-folios (1..5)
ALTER TABLE `Folio`
    ADD COLUMN `numero` INTEGER NOT NULL DEFAULT 1;

-- 3. GroupBooking : Dossiers Groupes
CREATE TABLE `GroupBooking` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(191) NOT NULL,
    `nom` VARCHAR(191) NOT NULL,
    `companyId` INTEGER NULL,
    `contactNom` VARCHAR(191) NULL,
    `contactTel` VARCHAR(191) NULL,
    `contactEmail` VARCHAR(191) NULL,
    `dateArrivee` DATE NOT NULL,
    `dateDepart` DATE NOT NULL,
    `dateOption` DATE NULL,
    `statut` ENUM('OPTION', 'CONFIRME', 'EN_SEJOUR', 'CLOTURE', 'ANNULE') NOT NULL DEFAULT 'CONFIRME',
    `formule` ENUM('ROOM_ONLY', 'BED_AND_BREAKFAST', 'HALF_BOARD', 'FULL_BOARD') NOT NULL DEFAULT 'BED_AND_BREAKFAST',
    `modeExtras` ENUM('GLOBAL', 'PAR_CHAMBRE') NOT NULL DEFAULT 'PAR_CHAMBRE',
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `GroupBooking_code_key`(`code`),
    INDEX `GroupBooking_companyId_idx`(`companyId`),
    INDEX `GroupBooking_statut_idx`(`statut`),
    PRIMARY KEY (`id`),
    CONSTRAINT `GroupBooking_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `Company`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 4. GroupAllocation : Rooming List & attribution chambres
CREATE TABLE `GroupAllocation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `groupId` INTEGER NOT NULL,
    `roomTypeId` INTEGER NOT NULL,
    `roomId` INTEGER NULL,
    `stayId` INTEGER NULL,
    `guestNom` VARCHAR(191) NULL,
    `guestPrenom` VARCHAR(191) NULL,
    `guestCin` VARCHAR(191) NULL,
    `guestTelephone` VARCHAR(191) NULL,
    `nbAdultes` INTEGER NOT NULL DEFAULT 1,
    `nbEnfants` INTEGER NOT NULL DEFAULT 0,
    `tarifNuit` DECIMAL(10, 2) NOT NULL,
    `exclu` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `GroupAllocation_stayId_key`(`stayId`),
    INDEX `GroupAllocation_groupId_idx`(`groupId`),
    INDEX `GroupAllocation_roomId_idx`(`roomId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `GroupAllocation_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `GroupBooking`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `GroupAllocation_roomTypeId_fkey` FOREIGN KEY (`roomTypeId`) REFERENCES `RoomType`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `GroupAllocation_roomId_fkey` FOREIGN KEY (`roomId`) REFERENCES `Room`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `GroupAllocation_stayId_fkey` FOREIGN KEY (`stayId`) REFERENCES `Stay`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 5. AuditLog : ajout des actions Lot B3 et de AuditEntity.GroupBooking
ALTER TABLE `AuditLog`
    MODIFY `action` ENUM('CHANGE_CATEGORY', 'BLACKLIST_CLIENT', 'UPDATE_PRICE', 'CANCEL_RESERVATION', 'UPDATE_HOTEL_CONFIG', 'UPDATE_TAX_RATE', 'CREATE_TAX_RATE', 'CREATE_SEASON_RATE', 'UPDATE_SEASON_RATE', 'DELETE_SEASON_RATE', 'ADJUST_TIME_SHIFT', 'INVALIDATE_TIME_SHIFT', 'AUTO_CLOSE_TIME_SHIFT', 'VALIDATE_PAYSLIP', 'CREATE_POLICE_RECORD', 'CREATE_DEPOSIT', 'IMPUTE_DEPOSIT', 'REFUND_DEPOSIT', 'EXCLUDE_FOLIO_TAX', 'CREATE_CANCELLATION_POLICY', 'UPDATE_CANCELLATION_POLICY', 'MARK_NO_SHOW', 'CREATE_RATE_RESTRICTION', 'UPDATE_RATE_RESTRICTION', 'DELETE_RATE_RESTRICTION', 'CREATE_NOTIFICATION_TEMPLATE', 'UPDATE_NOTIFICATION_TEMPLATE', 'CREATE_CHANNEL_ROOM_TYPE_MAPPING', 'DELETE_CHANNEL_ROOM_TYPE_MAPPING', 'CREATE_CREDIT_NOTE', 'FORCE_CHECKOUT', 'CREATE_ROOM', 'UPDATE_ROOM', 'DELETE_ROOM', 'CREATE_ROOM_TYPE', 'UPDATE_ROOM_TYPE', 'CANCEL_FOLIO_LINE', 'CREATE_RESTAURANT_CHARGE', 'FORCE_CHECKOUT_RESTAURANT', 'CREATE_SUPPLIER', 'UPDATE_SUPPLIER', 'DELETE_SUPPLIER', 'CREATE_PURCHASE_ORDER', 'UPDATE_PURCHASE_ORDER', 'SUBMIT_PURCHASE_ORDER', 'VALIDATE_PURCHASE_ORDER', 'CANCEL_PURCHASE_ORDER', 'REASSIGN_HOUSEKEEPING_TASK', 'CANCEL_HOUSEKEEPING_TASK', 'VALIDATE_HOUSEKEEPING_TASK', 'REFUSE_HOUSEKEEPING_TASK', 'REOPEN_HOUSEKEEPING_TASK', 'CHANGE_ROOM', 'EXTEND_STAY', 'RECONCILE_TAXE_SEJOUR', 'NIGHT_AUDIT_STARTED', 'NIGHT_AUDIT_WARNING_ACKNOWLEDGED', 'NIGHT_AUDIT_POSTING_COMPLETED', 'NIGHT_AUDIT_RECONCILIATED', 'BUSINESS_DAY_CLOSED', 'BUSINESS_DAY_OPENED', 'PRINT_INVOICE', 'PUT_FOLIO_ON_ACCOUNT', 'CREATE_CONSOLIDATED_INVOICE', 'TRANSFER_FOLIO_LINE', 'CREATE_GROUP_BOOKING', 'GROUP_CHECKIN', 'GROUP_CHECKOUT') NOT NULL,
    MODIFY `targetEntity` ENUM('Guest', 'Reservation', 'Stay', 'Room', 'Payment', 'Invoice', 'HotelConfig', 'TaxRateConfig', 'SeasonRate', 'TimeShift', 'PaySlip', 'POLICE_RECORD', 'RESERVATION_DEPOSIT', 'Folio', 'CancellationPolicy', 'RateRestriction', 'NotificationTemplate', 'ChannelRoomTypeMapping', 'RoomType', 'FolioLine', 'Supplier', 'PurchaseOrder', 'HousekeepingTask', 'BusinessDay', 'NightAuditRun', 'NightAuditException', 'Company', 'GroupBooking') NOT NULL;
