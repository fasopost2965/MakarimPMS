/**
 * Protection contre la CSV Formula Injection (CWE-1236) et échappement RFC 4180.
 *
 * Toute cellule texte commençant par un caractère déclencheur de formule dans
 * Excel / LibreOffice Calc (`=`, `+`, `-`, `@`, `\t`, `\r`, y compris précédé
 * d'espaces/tabulations/retours chariot) est préfixée par une apostrophe (`'`).
 * Les nombres finis strictement typés `number` (y compris négatifs, ex. avoirs
 * ou ajustements) sont préservés tels quels.
 */
const FORMULA_INJECTION_PATTERN = /^(?:[\t\r]|[\t\r ]*[=+\-@])/;
const RFC4180_NEEDS_QUOTING_PATTERN = /[",;\r\n]/;

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  let str: string;
  if (typeof value === 'string') {
    str = value;
  } else if (typeof value === 'bigint') {
    str = value.toString();
  } else if (value instanceof Date) {
    str = value.toISOString();
  } else if (typeof value === 'object') {
    str = JSON.stringify(value);
  } else if (typeof value === 'symbol') {
    str = value.toString();
  } else {
    str = '';
  }

  if (FORMULA_INJECTION_PATTERN.test(str)) {
    str = `'${str}`;
  }

  if (RFC4180_NEEDS_QUOTING_PATTERN.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

export function buildSanitizedCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  options?: { delimiter?: ',' | ';'; bom?: boolean },
): string {
  const delimiter = options?.delimiter ?? ',';
  const lines = [
    headers.map(sanitizeCsvCell).join(delimiter),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(delimiter)),
  ];
  const body = lines.join('\r\n');
  return options?.bom ? `\uFEFF${body}` : body;
}
