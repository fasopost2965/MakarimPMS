import { buildSanitizedCsv } from '../../../common/utils/csv-sanitize.util';

// Sérialisation CSV minimale (BR-REP-001 : format CSV obligatoire pour
// l'intégration externe), avec protection anti CSV Formula Injection (CWE-1236)
// et échappement RFC 4180 partagé via `buildSanitizedCsv`.
type CsvValue = string | number | boolean | null | undefined;

export function toCsv(headers: string[], rows: Array<Array<CsvValue>>): string {
  return buildSanitizedCsv(headers, rows, { delimiter: ',', bom: false });
}
