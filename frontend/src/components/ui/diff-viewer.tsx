import { cn } from '@/lib/utils';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface DiffViewerProps {
  before: unknown;
  after: unknown;
  fieldLabels?: Record<string, string>;
  formatFieldName?: (key: string) => string;
  className?: string;
}

const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function formatIsoDate(value: string): string | null {
  if (ISO_DATE_ONLY_RE.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    }
  }
  if (ISO_DATETIME_RE.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  return null;
}

function resolveFieldLabel(
  key: string,
  fieldLabels?: Record<string, string>,
  formatFieldName?: (key: string) => string,
): string {
  if (fieldLabels && Object.prototype.hasOwnProperty.call(fieldLabels, key)) {
    return fieldLabels[key];
  }
  if (formatFieldName) {
    return formatFieldName(key);
  }
  return key;
}

function formatValue(
  value: unknown,
  fieldLabels?: Record<string, string>,
  formatFieldName?: (key: string) => string,
  depth = 0,
): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Oui' : 'Non';
  if (typeof value === 'string') {
    if (value.startsWith('data:image/')) {
      return 'Image téléversée';
    }
    const formattedDate = formatIsoDate(value);
    if (formattedDate) return formattedDate;
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return 'Aucun élément';
    const allPrimitive = value.every(
      (item) => item === null || typeof item !== 'object',
    );
    if (allPrimitive) {
      return value
        .map((item) =>
          formatValue(item, fieldLabels, formatFieldName, depth + 1),
        )
        .join(', ');
    }
    return `${value.length} élément${value.length > 1 ? 's' : ''}`;
  }
  if (isPlainRecord(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return '—';
    if (depth >= 2) {
      return `${entries.length} champ${entries.length > 1 ? 's' : ''}`;
    }
    return entries
      .map(
        ([k, v]) =>
          `${resolveFieldLabel(k, fieldLabels, formatFieldName)} : ${formatValue(v, fieldLabels, formatFieldName, depth + 1)}`,
      )
      .join(' · ');
  }
  return String(value);
}

// Visualiseur avant/après (dette Lot 0, docs/frontend-plan/
// COMPOSANTS_PARTAGES_MANQUANTS.md — "diff-viewer"). Comparaison champ par
// champ avec traduction française des libellés et mise en forme lisible des
// valeurs (booléens, dates ISO, images data URI, objets imbriqués).
export function DiffViewer({
  before,
  after,
  fieldLabels,
  formatFieldName,
  className,
}: DiffViewerProps) {
  if (!isPlainRecord(before) && !isPlainRecord(after)) {
    return (
      <div className={cn('grid grid-cols-1 gap-2 sm:grid-cols-2', className)}>
        <div className="bg-muted overflow-x-auto rounded p-2 text-xs">
          {formatValue(before, fieldLabels, formatFieldName)}
        </div>
        <div className="bg-muted overflow-x-auto rounded p-2 text-xs">
          {formatValue(after, fieldLabels, formatFieldName)}
        </div>
      </div>
    );
  }

  const beforeRecord = isPlainRecord(before) ? before : {};
  const afterRecord = isPlainRecord(after) ? after : {};
  const keys = Array.from(
    new Set([...Object.keys(beforeRecord), ...Object.keys(afterRecord)]),
  ).sort();
  const hasHumanLabels = Boolean(fieldLabels || formatFieldName);

  return (
    <div className={cn('rounded-md border border-[#E6E0D4]', className)}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Champ</TableHead>
            <TableHead>Avant</TableHead>
            <TableHead>Après</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {keys.map((key) => {
            const beforeVal = beforeRecord[key];
            const afterVal = afterRecord[key];
            const changed =
              JSON.stringify(beforeVal) !== JSON.stringify(afterVal);
            const label = resolveFieldLabel(key, fieldLabels, formatFieldName);
            return (
              <TableRow key={key}>
                <TableCell
                  className={cn(
                    hasHumanLabels
                      ? 'text-xs font-medium'
                      : 'font-mono text-xs',
                    !changed && 'text-muted-foreground',
                  )}
                >
                  {label}
                </TableCell>
                <TableCell
                  className={cn(
                    'text-xs',
                    changed
                      ? 'text-destructive line-through'
                      : 'text-muted-foreground',
                  )}
                >
                  {formatValue(beforeVal, fieldLabels, formatFieldName)}
                </TableCell>
                <TableCell
                  className={cn(
                    'text-xs',
                    changed
                      ? 'text-success font-medium'
                      : 'text-muted-foreground',
                  )}
                >
                  {formatValue(afterVal, fieldLabels, formatFieldName)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
