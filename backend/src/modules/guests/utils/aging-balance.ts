import { Prisma } from '@prisma/client';

export interface AgingItem {
  montantDu: Prisma.Decimal;
  dateEcheance: Date;
}

export interface AgingBuckets {
  nonEchu: Prisma.Decimal;
  retard1a30: Prisma.Decimal;
  retard31a60: Prisma.Decimal;
  retard61a90: Prisma.Decimal;
  retardPlus90: Prisma.Decimal;
  soldeTotal: Prisma.Decimal;
  totalEnRetard: Prisma.Decimal;
}

function startOfUtcDay(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

// Lot B2 (City Ledger — Balance Âgée) : répartit les créances impayées par
// tranche de retard par rapport à leur date d'échéance contractuelle :
//   - Non échu (<= 0 j)
//   - 1 à 30 jours
//   - 31 à 60 jours
//   - 61 à 90 jours
//   - > 90 jours
export function computeAgingBalance(
  items: AgingItem[],
  now: Date = new Date(),
): AgingBuckets {
  let nonEchu = new Prisma.Decimal(0);
  let retard1a30 = new Prisma.Decimal(0);
  let retard31a60 = new Prisma.Decimal(0);
  let retard61a90 = new Prisma.Decimal(0);
  let retardPlus90 = new Prisma.Decimal(0);

  const todayMs = startOfUtcDay(now);

  for (const item of items) {
    if (item.montantDu.lte(0)) continue;
    const dueMs = startOfUtcDay(item.dateEcheance);
    const daysLate = Math.floor((todayMs - dueMs) / 86_400_000);

    if (daysLate <= 0) {
      nonEchu = nonEchu.add(item.montantDu);
    } else if (daysLate <= 30) {
      retard1a30 = retard1a30.add(item.montantDu);
    } else if (daysLate <= 60) {
      retard31a60 = retard31a60.add(item.montantDu);
    } else if (daysLate <= 90) {
      retard61a90 = retard61a90.add(item.montantDu);
    } else {
      retardPlus90 = retardPlus90.add(item.montantDu);
    }
  }

  const totalEnRetard = retard1a30
    .add(retard31a60)
    .add(retard61a90)
    .add(retardPlus90);
  const soldeTotal = nonEchu.add(totalEnRetard);

  return {
    nonEchu,
    retard1a30,
    retard31a60,
    retard61a90,
    retardPlus90,
    soldeTotal,
    totalEnRetard,
  };
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}
