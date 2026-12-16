import { isPublicCorsRoute } from './cors-route-matcher';

describe('isPublicCorsRoute', () => {
  it('autorise les routes exactes et sous-chemins des préfixes publics', () => {
    expect(isPublicCorsRoute('/api/booking')).toBe(true);
    expect(isPublicCorsRoute('/api/booking/availability?from=2026-12-20')).toBe(
      true,
    );
    expect(isPublicCorsRoute('/api/self-checkin')).toBe(true);
    expect(isPublicCorsRoute('/api/self-checkin/token-123')).toBe(true);
  });

  it('rejette les routes sœurs partageant le même préfixe sans délimiteur de segment', () => {
    expect(isPublicCorsRoute('/api/booking-admin')).toBe(false);
    expect(isPublicCorsRoute('/api/self-checkin-internal/list')).toBe(false);
  });

  it('rejette les tentatives de traversée de chemin hors du préfixe public', () => {
    expect(isPublicCorsRoute('/api/booking/../reservations')).toBe(false);
    expect(isPublicCorsRoute('/api/self-checkin/../auth/me')).toBe(false);
  });

  it('rejette les routes internes et les entrées vides', () => {
    expect(isPublicCorsRoute('/api/reservations')).toBe(false);
    expect(isPublicCorsRoute('/api/auth/login')).toBe(false);
    expect(isPublicCorsRoute(undefined)).toBe(false);
    expect(isPublicCorsRoute('')).toBe(false);
  });
});
