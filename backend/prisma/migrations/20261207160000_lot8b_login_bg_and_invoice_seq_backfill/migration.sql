-- Lot 8B : Correction BLK-01 (HotelConfig.loginBackgroundUrl) & BLK-02 (backfill InvoiceSequence)
-- Migration additive et idempotente (ne modifie aucune contrainte CHECK CH-025).

-- 1. BLK-01 : Ajout idempotent de la colonne loginBackgroundUrl sur HotelConfig
-- (réussit aussi bien en production où la colonne est absente qu'en dev/staging
-- où elle a pu être créée par `prisma db push`).
SET @col_exists := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'HotelConfig'
      AND COLUMN_NAME = 'loginBackgroundUrl'
);
SET @ddl := IF(
    @col_exists = 0,
    'ALTER TABLE `HotelConfig` ADD COLUMN `loginBackgroundUrl` LONGTEXT NULL',
    'SELECT 1'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. BLK-02 : Backfill idempotent de InvoiceSequence depuis les factures existantes
-- Format par défaut : FAC-YYYYMM-NNNNNN -> scope = 'FAC-YYYYMM'
INSERT INTO `InvoiceSequence` (`scope`, `lastNumber`, `updatedAt`)
SELECT
    SUBSTRING(`numero`, 1, 10) AS `scope`,
    MAX(CAST(SUBSTRING(`numero`, 12) AS UNSIGNED)) AS `lastNumber`,
    NOW(3) AS `updatedAt`
FROM `Invoice`
WHERE `numero` REGEXP '^FAC-[0-9]{6}-[0-9]+$'
GROUP BY SUBSTRING(`numero`, 1, 10)
ON DUPLICATE KEY UPDATE
    `lastNumber` = GREATEST(`InvoiceSequence`.`lastNumber`, VALUES(`lastNumber`)),
    `updatedAt` = NOW(3);

-- Format séquentiel annuel : NNN/AA -> scope = 'YY-AA'
INSERT INTO `InvoiceSequence` (`scope`, `lastNumber`, `updatedAt`)
SELECT
    CONCAT('YY-', SUBSTRING_INDEX(`numero`, '/', -1)) AS `scope`,
    MAX(CAST(SUBSTRING_INDEX(`numero`, '/', 1) AS UNSIGNED)) AS `lastNumber`,
    NOW(3) AS `updatedAt`
FROM `Invoice`
WHERE `numero` REGEXP '^[0-9]+/[0-9]{2}$'
GROUP BY CONCAT('YY-', SUBSTRING_INDEX(`numero`, '/', -1))
ON DUPLICATE KEY UPDATE
    `lastNumber` = GREATEST(`InvoiceSequence`.`lastNumber`, VALUES(`lastNumber`)),
    `updatedAt` = NOW(3);

-- 3. MAJ-02 : Backfill idempotent de Room.etage à partir du 1er chiffre du numéro
-- de chambre pour les chambres historiques sans étage renseigné (ex. 101 -> 1, 204 -> 2, 401 -> 4).
UPDATE `Room`
SET `etage` = CAST(SUBSTRING(`numero`, 1, 1) AS UNSIGNED)
WHERE `etage` IS NULL
  AND `numero` REGEXP '^[1-9][0-9]{2}$';
