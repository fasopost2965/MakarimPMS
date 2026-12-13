import { SetMetadata } from '@nestjs/common';

export const AUTHENTICATED_ONLY_KEY = 'authenticatedOnly';

// Lot A (ADR-006 INV-SEC-001) — marque explicitement une route non publique
// comme accessible à tout utilisateur authentifié (sans permission RBAC de
// module dédiée, ex. GET /auth/me ou le pointage self-service /rh/attendance).
// Permet à PermissionsGuard d'être strictement fail-closed sur toute route qui
// oublierait à la fois @Public(), @RequirePermission() et @AuthenticatedOnly().
export const AuthenticatedOnly = () =>
  SetMetadata(AUTHENTICATED_ONLY_KEY, true);
