import { Prisma } from '@prisma/client';
import { addDays, computeAgingBalance } from './aging-balance';

describe('computeAgingBalance (Lot B2 — City Ledger)', () => {
  const now = new Date('2026-12-06T12:00:00.000Z');

  it('classe les créances dans les 5 tranches exactes (Non échu, 1-30, 31-60, 61-90, >90j)', () => {
    const res = computeAgingBalance(
      [
        { montantDu: new Prisma.Decimal(1000), dateEcheance: addDays(now, 10) }, // non échu
        { montantDu: new Prisma.Decimal(500), dateEcheance: now }, // échéance aujourd'hui = non échu
        { montantDu: new Prisma.Decimal(800), dateEcheance: addDays(now, -15) }, // 1-30j
        {
          montantDu: new Prisma.Decimal(1200),
          dateEcheance: addDays(now, -45),
        }, // 31-60j
        { montantDu: new Prisma.Decimal(600), dateEcheance: addDays(now, -75) }, // 61-90j
        {
          montantDu: new Prisma.Decimal(2000),
          dateEcheance: addDays(now, -120),
        }, // >90j
        { montantDu: new Prisma.Decimal(0), dateEcheance: addDays(now, -200) }, // ignoré
      ],
      now,
    );

    expect(res.nonEchu.toFixed(2)).toBe('1500.00');
    expect(res.retard1a30.toFixed(2)).toBe('800.00');
    expect(res.retard31a60.toFixed(2)).toBe('1200.00');
    expect(res.retard61a90.toFixed(2)).toBe('600.00');
    expect(res.retardPlus90.toFixed(2)).toBe('2000.00');
    expect(res.totalEnRetard.toFixed(2)).toBe('4600.00');
    expect(res.soldeTotal.toFixed(2)).toBe('6100.00');
  });
});
