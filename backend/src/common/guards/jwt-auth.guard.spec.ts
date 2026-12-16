import { isMobileHousekeepingPath } from './jwt-auth.guard';

describe('isMobileHousekeepingPath', () => {
  it('autorise le préfixe exact et ses sous-routes', () => {
    expect(isMobileHousekeepingPath('/api/mobile/housekeeping')).toBe(true);
    expect(isMobileHousekeepingPath('/api/mobile/housekeeping/rooms')).toBe(
      true,
    );
    expect(
      isMobileHousekeepingPath('/api/mobile/housekeeping/rooms/12/status'),
    ).toBe(true);
  });

  it('rejette les routes sœurs partageant le même préfixe sans délimiteur de segment', () => {
    expect(isMobileHousekeepingPath('/api/mobile/housekeeping-admin')).toBe(
      false,
    );
    expect(isMobileHousekeepingPath('/api/mobile/housekeeping2/rooms')).toBe(
      false,
    );
  });

  it('rejette les autres routes API et les chemins vides', () => {
    expect(isMobileHousekeepingPath('/api/housekeeping')).toBe(false);
    expect(isMobileHousekeepingPath('/api/reservations')).toBe(false);
    expect(isMobileHousekeepingPath(undefined)).toBe(false);
    expect(isMobileHousekeepingPath('')).toBe(false);
  });
});
