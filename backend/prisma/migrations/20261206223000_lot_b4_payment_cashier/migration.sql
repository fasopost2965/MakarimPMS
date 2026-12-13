-- Lot B4 : Traçabilité caissier sur les encaissements (Contrôle de Caisse Z-Caisse)
ALTER TABLE `Payment` ADD COLUMN `userId` INTEGER NULL;

CREATE INDEX `Payment_userId_idx` ON `Payment`(`userId`);

ALTER TABLE `Payment`
  ADD CONSTRAINT `Payment_userId_fkey`
  FOREIGN KEY (`userId`) REFERENCES `User`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
