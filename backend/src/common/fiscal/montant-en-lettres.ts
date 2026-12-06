// Lot B1 (CGI Art. 145 Maroc) — conversion d'un montant numérique en toutes
// lettres en français (Dirhams marocains + centimes), pure et sans dépendance.
// Utilisée par buildInvoicePdf côté backend (et miroir côté frontend dans
// InvoicePrintModal) pour la mention obligatoire « Arrêtée la présente facture
// à la somme de ... ».

const UNITES = [
  '',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
];

const DIZAINES = [
  '',
  'dix',
  'vingt',
  'trente',
  'quarante',
  'cinquante',
  'soixante',
  'soixante',
  'quatre-vingt',
  'quatre-vingt',
];

function convertirMoinsDeCent(n: number): string {
  if (n < 20) return UNITES[n];
  const d = Math.floor(n / 10);
  const u = n % 10;

  if (d === 7 || d === 9) {
    const reste = 10 + u;
    if (d === 7 && u === 1) return 'soixante et onze';
    return `${DIZAINES[d]}-${UNITES[reste]}`;
  }

  if (d === 8) {
    if (u === 0) return 'quatre-vingts';
    return `quatre-vingt-${UNITES[u]}`;
  }

  if (u === 0) return DIZAINES[d];
  if (u === 1) return `${DIZAINES[d]} et un`;
  return `${DIZAINES[d]}-${UNITES[u]}`;
}

function convertirMoinsDeMille(n: number): string {
  if (n === 0) return '';
  const c = Math.floor(n / 100);
  const reste = n % 100;

  let prefix = '';
  if (c === 1) {
    prefix = 'cent';
  } else if (c > 1) {
    prefix = reste === 0 ? `${UNITES[c]} cents` : `${UNITES[c]} cent`;
  }

  const suffix = convertirMoinsDeCent(reste);
  if (prefix && suffix) return `${prefix} ${suffix}`;
  return prefix || suffix;
}

export function entierEnLettres(n: number): string {
  if (!Number.isFinite(n) || n < 0) return 'zéro';
  const entier = Math.floor(n);
  if (entier === 0) return 'zéro';

  const parts: string[] = [];

  const milliards = Math.floor(entier / 1_000_000_000);
  const resteApresMilliards = entier % 1_000_000_000;
  if (milliards > 0) {
    parts.push(
      `${convertirMoinsDeMille(milliards)} ${milliards > 1 ? 'milliards' : 'milliard'}`,
    );
  }

  const millions = Math.floor(resteApresMilliards / 1_000_000);
  const resteApresMillions = resteApresMilliards % 1_000_000;
  if (millions > 0) {
    parts.push(
      `${convertirMoinsDeMille(millions)} ${millions > 1 ? 'millions' : 'million'}`,
    );
  }

  const milliers = Math.floor(resteApresMillions / 1_000);
  const unites = resteApresMillions % 1_000;
  if (milliers > 0) {
    if (milliers === 1) {
      parts.push('mille');
    } else {
      // « mille » est toujours invariable ; les centaines précédant mille ne prennent pas de « s ».
      const milliersTxt = convertirMoinsDeMille(milliers).replace(
        /\bcents$/,
        'cent',
      );
      parts.push(`${milliersTxt} mille`);
    }
  }

  if (unites > 0) {
    parts.push(convertirMoinsDeMille(unites));
  }

  return parts.join(' ');
}

export function montantEnLettres(
  montant: number | string,
  deviseSingulier = 'dirham',
  devisePluriel = 'dirhams',
): string {
  const num = typeof montant === 'string' ? Number(montant) : montant;
  if (!Number.isFinite(num)) return '';

  const negatif = num < 0;
  const arrondi = Math.round(Math.abs(num) * 100);
  const dirhams = Math.floor(arrondi / 100);
  const centimes = arrondi % 100;

  const dirhamsLabel = dirhams > 1 ? devisePluriel : deviseSingulier;
  const dirhamsTxt = `${entierEnLettres(dirhams)} ${dirhamsLabel}`;

  let resultat = dirhamsTxt;
  if (centimes > 0) {
    const centimesLabel = centimes > 1 ? 'centimes' : 'centime';
    resultat = `${dirhamsTxt} et ${entierEnLettres(centimes)} ${centimesLabel}`;
  }

  if (negatif) {
    resultat = `moins ${resultat}`;
  }

  return resultat.charAt(0).toUpperCase() + resultat.slice(1);
}
