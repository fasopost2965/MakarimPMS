export const PUBLIC_CORS_PREFIXES = [
  '/api/booking',
  '/api/self-checkin',
] as const;

/**
 * Détermine si une URL entrante appartient à une surface publique autorisée
 * au carve-out CORS (origin réfléchie, credentials: false).
 *
 * Normalise le chemin via `URL` (résout les segments `..` et retire la query)
 * et impose une frontière de segment exacte (`=== prefix` ou `startsWith(prefix + '/')`)
 * pour éviter qu'une route sœur (ex. `/api/booking-admin`) ou un chemin non
 * normalisé (`/api/booking/../reservations`) ne matche par erreur.
 */
export function isPublicCorsRoute(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  let pathname: string;
  try {
    pathname = new URL(rawUrl, 'http://local').pathname;
  } catch {
    return false;
  }
  return PUBLIC_CORS_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
