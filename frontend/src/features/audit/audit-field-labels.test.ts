import { describe, expect, it } from 'vitest';
import { AUDIT_FIELD_LABELS, humanizeAuditKey } from './audit-field-labels';

describe('audit-field-labels — Traduction 100% humaine des clés AuditLog', () => {
  it('traduit explicitement les clés techniques de clôture de nuit', () => {
    expect(AUDIT_FIELD_LABELS.checkedOutCount).toBe('Départs clôturés');
    expect(AUDIT_FIELD_LABELS.errorsCount).toBe('Erreurs détectées');
    expect(humanizeAuditKey('checkedOutCount')).toBe('Départs clôturés');
    expect(humanizeAuditKey('errorsCount')).toBe('Erreurs détectées');
    expect(humanizeAuditKey('postedNights')).toBe('Nuitées comptabilisées');
    expect(humanizeAuditKey('noShowCount')).toBe('Absences (No-show)');
    expect(humanizeAuditKey('businessDate')).toBe('Date comptable');
  });

  it('humanise proprement les clés camelCase et snake_case non mappées', () => {
    expect(humanizeAuditKey('customRoomRate')).toBe('Custom chambre tarif');
    expect(humanizeAuditKey('pending_guest_notes')).toBe(
      'En attente client notes',
    );
    expect(humanizeAuditKey('extra_charge_amount')).toBe(
      'Extra charge montant',
    );
  });
});
