import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  RotateCcw,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DiffViewer } from '@/components/ui/diff-viewer';
import { searchAuditLogs } from '../api';
import { AUDIT_FIELD_LABELS, humanizeAuditKey } from '../audit-field-labels';
import type { AuditAction, AuditEntity, AuditLogEntry } from '../types';

const ENTITES: AuditEntity[] = [
  'Guest',
  'Company',
  'Reservation',
  'Stay',
  'Room',
  'RoomType',
  'Payment',
  'Invoice',
  'Folio',
  'FolioLine',
  'GroupBooking',
  'HotelConfig',
  'TaxRateConfig',
  'SeasonRate',
  'TimeShift',
  'PaySlip',
  'POLICE_RECORD',
  'RESERVATION_DEPOSIT',
  'CancellationPolicy',
  'RateRestriction',
  'NotificationTemplate',
  'ChannelRoomTypeMapping',
  'PurchaseOrder',
  'HousekeepingTask',
  'BusinessDay',
  'NightAuditRun',
  'NightAuditException',
];

const ACTIONS: AuditAction[] = [
  'CHANGE_CATEGORY',
  'BLACKLIST_CLIENT',
  'UPDATE_PRICE',
  'CANCEL_RESERVATION',
  'UPDATE_HOTEL_CONFIG',
  'UPDATE_TAX_RATE',
  'CREATE_TAX_RATE',
  'CREATE_SEASON_RATE',
  'UPDATE_SEASON_RATE',
  'DELETE_SEASON_RATE',
  'ADJUST_TIME_SHIFT',
  'INVALIDATE_TIME_SHIFT',
  'AUTO_CLOSE_TIME_SHIFT',
  'VALIDATE_PAYSLIP',
  'CREATE_POLICE_RECORD',
  'CREATE_DEPOSIT',
  'IMPUTE_DEPOSIT',
  'REFUND_DEPOSIT',
  'EXCLUDE_FOLIO_TAX',
  'CREATE_CANCELLATION_POLICY',
  'UPDATE_CANCELLATION_POLICY',
  'MARK_NO_SHOW',
  'CREATE_RATE_RESTRICTION',
  'UPDATE_RATE_RESTRICTION',
  'DELETE_RATE_RESTRICTION',
  'CREATE_NOTIFICATION_TEMPLATE',
  'UPDATE_NOTIFICATION_TEMPLATE',
  'CREATE_CHANNEL_ROOM_TYPE_MAPPING',
  'DELETE_CHANNEL_ROOM_TYPE_MAPPING',
  'CREATE_CREDIT_NOTE',
  'FORCE_CHECKOUT',
  'FORCE_CHECKOUT_RESTAURANT',
  'CHANGE_ROOM',
  'EXTEND_STAY',
  'PRINT_INVOICE',
  'PUT_FOLIO_ON_ACCOUNT',
  'CREATE_CONSOLIDATED_INVOICE',
  'TRANSFER_FOLIO_LINE',
  'NIGHT_AUDIT_STARTED',
  'NIGHT_AUDIT_POSTING_COMPLETED',
  'NIGHT_AUDIT_RECONCILIATED',
  'BUSINESS_DAY_CLOSED',
  'BUSINESS_DAY_OPENED',
];

const ENTITY_LABEL: Record<string, string> = {
  Guest: 'Client',
  Company: 'Entreprise',
  Reservation: 'Réservation',
  Stay: 'Séjour',
  Room: 'Chambre',
  RoomType: 'Type de chambre',
  Payment: 'Paiement',
  Invoice: 'Facture',
  Folio: 'Folio',
  FolioLine: 'Ligne de folio',
  GroupBooking: 'Dossier groupe',
  HotelConfig: "Configuration de l'hôtel",
  TaxRateConfig: 'Taxe',
  SeasonRate: 'Tarif saisonnier',
  TimeShift: 'Pointage RH',
  PaySlip: 'Bulletin de paie',
  POLICE_RECORD: 'Fiche de police DGSN',
  RESERVATION_DEPOSIT: 'Acompte',
  CancellationPolicy: "Politique d'annulation",
  RateRestriction: 'Restriction tarifaire',
  NotificationTemplate: 'Modèle de notification',
  ChannelRoomTypeMapping: 'Correspondance canal OTA',
  Supplier: 'Fournisseur',
  PurchaseOrder: 'Bon de commande',
  HousekeepingTask: "Tâche d'étage",
  BusinessDay: 'Journée hôtelière',
  NightAuditRun: 'Clôture de nuit',
  NightAuditException: 'Exception clôture de nuit',
};

const ACTION_LABEL: Record<string, string> = {
  CHANGE_CATEGORY: 'Changement de catégorie',
  BLACKLIST_CLIENT: 'Mise en liste noire',
  UPDATE_PRICE: 'Modification de tarif',
  CANCEL_RESERVATION: 'Annulation de réservation',
  UPDATE_HOTEL_CONFIG: "Configuration de l'hôtel modifiée",
  UPDATE_TAX_RATE: 'Taxe modifiée',
  CREATE_TAX_RATE: 'Taxe créée',
  CREATE_SEASON_RATE: 'Tarif saisonnier créé',
  UPDATE_SEASON_RATE: 'Tarif saisonnier modifié',
  DELETE_SEASON_RATE: 'Tarif saisonnier supprimé',
  ADJUST_TIME_SHIFT: 'Ajustement de pointage',
  INVALIDATE_TIME_SHIFT: 'Invalidation de pointage',
  AUTO_CLOSE_TIME_SHIFT: 'Clôture auto. de pointage',
  VALIDATE_PAYSLIP: 'Validation bulletin de paie',
  CREATE_POLICE_RECORD: 'Fiche de police DGSN',
  CREATE_DEPOSIT: 'Acompte créé',
  IMPUTE_DEPOSIT: 'Acompte imputé',
  REFUND_DEPOSIT: 'Acompte remboursé',
  EXCLUDE_FOLIO_TAX: 'Exonération de taxe (folio)',
  CREATE_CANCELLATION_POLICY: "Politique d'annulation créée",
  UPDATE_CANCELLATION_POLICY: "Politique d'annulation modifiée",
  MARK_NO_SHOW: 'Absence (No-show)',
  CREATE_RATE_RESTRICTION: 'Restriction tarifaire créée',
  UPDATE_RATE_RESTRICTION: 'Restriction tarifaire modifiée',
  DELETE_RATE_RESTRICTION: 'Restriction tarifaire supprimée',
  CREATE_NOTIFICATION_TEMPLATE: 'Modèle de notification créé',
  UPDATE_NOTIFICATION_TEMPLATE: 'Modèle de notification modifié',
  CREATE_CHANNEL_ROOM_TYPE_MAPPING: 'Correspondance OTA créée',
  DELETE_CHANNEL_ROOM_TYPE_MAPPING: 'Correspondance OTA supprimée',
  CREATE_CREDIT_NOTE: 'Avoir émis',
  FORCE_CHECKOUT: 'Départ forcé',
  FORCE_CHECKOUT_RESTAURANT: 'Départ forcé (restaurant)',
  CREATE_ROOM: 'Chambre créée',
  UPDATE_ROOM: 'Chambre modifiée',
  DELETE_ROOM: 'Chambre supprimée',
  CREATE_ROOM_TYPE: 'Type de chambre créé',
  UPDATE_ROOM_TYPE: 'Type de chambre modifié',
  CANCEL_FOLIO_LINE: 'Annulation ligne de folio',
  CREATE_RESTAURANT_CHARGE: 'Note restaurant imputée',
  CREATE_PURCHASE_ORDER: 'Bon de commande créé',
  UPDATE_PURCHASE_ORDER: 'Bon de commande modifié',
  SUBMIT_PURCHASE_ORDER: 'Bon de commande soumis',
  VALIDATE_PURCHASE_ORDER: 'Bon de commande validé',
  CANCEL_PURCHASE_ORDER: 'Bon de commande annulé',
  REASSIGN_HOUSEKEEPING_TASK: "Tâche d'étage réassignée",
  CANCEL_HOUSEKEEPING_TASK: "Tâche d'étage annulée",
  VALIDATE_HOUSEKEEPING_TASK: "Tâche d'étage validée",
  REFUSE_HOUSEKEEPING_TASK: "Tâche d'étage refusée",
  REOPEN_HOUSEKEEPING_TASK: "Tâche d'étage rouverte",
  CHANGE_ROOM: 'Changement de chambre',
  EXTEND_STAY: 'Prolongation de séjour',
  RECONCILE_TAXE_SEJOUR: 'Régularisation taxe de séjour',
  TRANSFER_FOLIO_LINE: 'Transfert ligne de folio',
  PUT_FOLIO_ON_ACCOUNT: 'Mise en compte entreprise',
  PRINT_INVOICE: 'Impression de facture',
  CREATE_CONSOLIDATED_INVOICE: 'Facture consolidée B2B',
  CREATE_GROUP_BOOKING: 'Dossier groupe créé',
  GROUP_CHECKIN: 'Arrivée groupée',
  GROUP_CHECKOUT: 'Départ groupé',
  BUSINESS_DAY_OPENED: 'Journée hôtelière ouverte',
  BUSINESS_DAY_CLOSED: 'Journée hôtelière clôturée',
  NIGHT_AUDIT_STARTED: 'Clôture de nuit démarrée',
  NIGHT_AUDIT_POSTING_COMPLETED: 'Comptabilisation des nuitées',
  NIGHT_AUDIT_RECONCILIATED: 'Clôture de nuit réconciliée',
  NIGHT_AUDIT_RECONCILED: 'Clôture de nuit réconciliée',
  NIGHT_AUDIT_RECONCILED_WITH_WARNINGS: 'Clôture réconciliée (alertes)',
  NIGHT_AUDIT_WARNING_ACKNOWLEDGED: 'Avertissement acquitté',
  NIGHT_AUDIT_COMPLETED: 'Clôture de nuit terminée',
};

function formatEntityLabel(entity: string): string {
  return ENTITY_LABEL[entity] ?? humanizeAuditKey(entity);
}

function formatActionLabel(action: string): string {
  return ACTION_LABEL[action] ?? humanizeAuditKey(action);
}

function actionBadgeClass(action: string): string {
  if (
    action === 'BLACKLIST_CLIENT' ||
    action === 'FORCE_CHECKOUT' ||
    action === 'FORCE_CHECKOUT_RESTAURANT' ||
    action === 'CREATE_CREDIT_NOTE' ||
    action === 'CANCEL_RESERVATION'
  ) {
    return 'border-[#F6C8C5] bg-[#FDECEB] text-[#8F241D]';
  }
  if (action.startsWith('NIGHT_AUDIT') || action.startsWith('BUSINESS_DAY')) {
    return 'border-[#C9D4F0] bg-[#EAEFF9] text-[#1E2D6B]';
  }
  if (
    action.includes('INVOICE') ||
    action.includes('FOLIO') ||
    action.includes('DEPOSIT') ||
    action.includes('GROUP')
  ) {
    return 'border-[#E6D2A8] bg-[#F7EFE0] text-[#7D5E29]';
  }
  if (action.includes('POLICE')) {
    return 'border-[#CBE8DA] bg-[#E8F5EE] text-[#154A34]';
  }
  return 'border-[#E2DACB] bg-[#FAF8F4] text-[#3B4252]';
}

const ALL = '__ALL__';
const AUDIT_PAGE_SIZE = 25;

function firstOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function AuditPage() {
  const [entite, setEntite] = useState<string>(ALL);
  const [action, setAction] = useState<string>(ALL);
  const [userId, setUserId] = useState('');
  const [du, setDu] = useState(firstOfMonth());
  const [au, setAu] = useState(today());
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  async function handleSearch() {
    setLoading(true);
    setError(null);
    setPage(1);
    setExpandedId(null);
    try {
      setEntries(
        await searchAuditLogs({
          entite: entite === ALL ? undefined : (entite as AuditEntity),
          action: action === ALL ? undefined : (action as AuditAction),
          userId: userId ? Number(userId) : undefined,
          du: du || undefined,
          au: au || undefined,
        }),
      );
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de recherche');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void handleSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleReset() {
    setEntite(ALL);
    setAction(ALL);
    setUserId('');
    setDu(firstOfMonth());
    setAu(today());
    setEntries([]);
    setSearched(false);
    setError(null);
    setPage(1);
    setExpandedId(null);
  }

  const totalPages = Math.max(1, Math.ceil(entries.length / AUDIT_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedEntries = useMemo(() => {
    const start = (currentPage - 1) * AUDIT_PAGE_SIZE;
    return entries.slice(start, start + AUDIT_PAGE_SIZE);
  }, [entries, currentPage]);

  const kpi = useMemo(() => {
    const utilisateurs = new Set(
      entries.filter((e) => e.userId !== null).map((e) => e.userId),
    );
    const critiques = entries.filter(
      (e) =>
        e.action === 'BLACKLIST_CLIENT' ||
        e.action === 'FORCE_CHECKOUT' ||
        e.action === 'FORCE_CHECKOUT_RESTAURANT' ||
        e.action === 'CREATE_CREDIT_NOTE',
    ).length;
    const derniere = entries[0]?.createdAt ?? null;
    return {
      total: entries.length,
      utilisateurs: utilisateurs.size,
      critiques,
      derniere,
    };
  }, [entries]);

  return (
    <div className="animate-makarim-in mx-auto flex h-full w-full max-w-[1440px] flex-col gap-5 overflow-auto p-5 sm:p-7">
      {/* En-tête Palace Playfair Display */}
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E6E0D4] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-6 rounded-full bg-[#C29B59]" />
            <p className="text-[11px] font-bold tracking-[0.14em] text-[#7B5E2A] uppercase">
              Conformité &amp; Gouvernance
            </p>
          </div>
          <h1 className="font-serif mt-1 text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-3xl">
            Journal de traçabilité &amp; Audit
          </h1>
          <p className="mt-1 text-xs text-[#535C6E]">
            Registre horodaté et inaltérable des opérations sensibles, clôtures
            et modifications de paramétrage.
          </p>
        </div>
      </header>

      {/* 4 KPI cards Palace */}
      {loading && !searched ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
          <KpiCardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="Événements journalisés"
            value={<span className="tabular-nums">{kpi.total}</span>}
            hint="Sur la période et les filtres sélectionnés"
            icon={History}
            tone="primary"
            className="border-[#E6E0D4]"
          />
          <KpiCard
            label="Utilisateurs actifs"
            value={<span className="tabular-nums">{kpi.utilisateurs}</span>}
            hint="Comptes distincts ayant opéré"
            icon={Users}
            tone="warning"
            className="border-[#E6E0D4]"
          />
          <KpiCard
            label="Opérations sensibles"
            value={
              <span
                className={
                  kpi.critiques > 0
                    ? 'text-[#B83227] tabular-nums'
                    : 'tabular-nums'
                }
              >
                {kpi.critiques}
              </span>
            }
            hint={
              kpi.critiques > 0
                ? 'Avoirs, départs forcés ou liste noire'
                : 'Aucune opération critique'
            }
            icon={ShieldAlert}
            tone={kpi.critiques > 0 ? 'danger' : 'neutral'}
            className="border-[#E6E0D4]"
          />
          <KpiCard
            label="Dernière activité"
            value={
              <span className="text-xl leading-7 tabular-nums">
                {kpi.derniere
                  ? new Date(kpi.derniere).toLocaleString('fr-FR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '—'}
              </span>
            }
            hint="Horodatage du dernier événement"
            icon={Clock}
            tone="neutral"
            className="border-[#E6E0D4]"
          />
        </div>
      )}

      {/* Barre de filtres aérée */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-[#E6E0D4] bg-white p-4 shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="audit-entite"
            className="text-xs font-medium text-[#535C6E]"
          >
            Entité
          </Label>
          <Select
            value={entite}
            onValueChange={(v) => v && setEntite(v)}
            items={[
              { value: ALL, label: 'Toutes les entités' },
              ...ENTITES.map((e) => ({
                value: e,
                label: formatEntityLabel(e),
              })),
            ]}
          >
            <SelectTrigger id="audit-entite" className="w-48 bg-[#FAF8F4]/60">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Toutes les entités</SelectItem>
              {ENTITES.map((e) => (
                <SelectItem key={e} value={e}>
                  {formatEntityLabel(e)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="audit-action"
            className="text-xs font-medium text-[#535C6E]"
          >
            Action
          </Label>
          <Select
            value={action}
            onValueChange={(v) => v && setAction(v)}
            items={[
              { value: ALL, label: 'Toutes les actions' },
              ...ACTIONS.map((a) => ({
                value: a,
                label: formatActionLabel(a),
              })),
            ]}
          >
            <SelectTrigger id="audit-action" className="w-56 bg-[#FAF8F4]/60">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Toutes les actions</SelectItem>
              {ACTIONS.map((a) => (
                <SelectItem key={a} value={a}>
                  {formatActionLabel(a)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="audit-userid"
            className="text-xs font-medium text-[#535C6E]"
          >
            N° de compte
          </Label>
          <Input
            id="audit-userid"
            type="number"
            placeholder="Ex. 8"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="w-28 bg-[#FAF8F4]/60"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="audit-du"
            className="text-xs font-medium text-[#535C6E]"
          >
            Du
          </Label>
          <Input
            id="audit-du"
            type="date"
            value={du}
            onChange={(e) => setDu(e.target.value)}
            className="bg-[#FAF8F4]/60"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="audit-au"
            className="text-xs font-medium text-[#535C6E]"
          >
            Au
          </Label>
          <Input
            id="audit-au"
            type="date"
            value={au}
            onChange={(e) => setAu(e.target.value)}
            className="bg-[#FAF8F4]/60"
          />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Button
            size="sm"
            disabled={loading}
            onClick={() => void handleSearch()}
          >
            <Search className="mr-1.5 size-3.5" />
            {loading ? 'Recherche…' : 'Rechercher'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
            onClick={handleReset}
          >
            <RotateCcw className="mr-1.5 size-3.5" />
            Réinitialiser
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {/* Vrai tableau HTML structuré — zéro chevauchement + diff inline sous la ligne */}
      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4]/60 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
              <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                Historique des opérations
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#535C6E]">
              Chaque ligne enregistre l&apos;auteur, la cible, le motif et le
              détail avant / après.
            </p>
          </div>
          <Badge
            variant="outline"
            className="border-[#E6E0D4] bg-white font-mono text-xs tabular-nums"
          >
            {entries.length} entrée{entries.length > 1 ? 's' : ''}
          </Badge>
        </div>

        <div className="max-h-[560px] overflow-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-bold tracking-wide text-[#535C6E] uppercase">
                <th className="w-32 px-5 py-2.5">Date &amp; Heure</th>
                <th className="w-44 px-3 py-2.5">Acteur</th>
                <th className="w-56 px-3 py-2.5">Action</th>
                <th className="w-44 px-3 py-2.5">Cible</th>
                <th className="px-3 py-2.5">Motif / Détail</th>
                <th className="w-28 px-5 py-2.5 text-right">Modifications</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE0]">
              {searched && !loading && entries.length === 0 && !error ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-[#535C6E]"
                  >
                    Aucune entrée d&apos;audit pour ces critères.
                  </td>
                </tr>
              ) : (
                paginatedEntries.map((entry) => {
                  const hasDiff =
                    entry.oldValue !== null || entry.newValue !== null;
                  const isExpanded = expandedId === entry.id;
                  const actorName = entry.user
                    ? entry.user.nom
                    : entry.userId !== null
                      ? `Compte #${entry.userId}`
                      : 'Système';
                  const actorRole = entry.user?.role?.nom ?? null;

                  return (
                    <Fragment key={entry.id}>
                      <tr
                        className={
                          isExpanded
                            ? 'bg-[#EAEFF9]/40'
                            : entry.action === 'BLACKLIST_CLIENT'
                              ? 'bg-[#FDECEB]/35'
                              : undefined
                        }
                      >
                        <td className="px-5 py-3 font-mono text-xs whitespace-nowrap text-[#535C6E] tabular-nums">
                          {new Date(entry.createdAt).toLocaleString('fr-FR', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          <div className="flex flex-col gap-0.5">
                            <span
                              className={
                                entry.user || entry.userId !== null
                                  ? 'font-medium text-[#141C2F]'
                                  : 'text-[#7B8394]'
                              }
                            >
                              {actorName}
                            </span>
                            {actorRole && (
                              <span className="inline-flex w-fit items-center rounded-full border border-[#E6D2A8] bg-[#F7EFE0] px-2 py-0.25 text-[10px] font-semibold text-[#7D5E29]">
                                {actorRole}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap ${actionBadgeClass(entry.action)}`}
                          >
                            {formatActionLabel(entry.action)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-xs whitespace-nowrap text-[#535C6E]">
                          <span className="font-medium text-[#141C2F]">
                            {formatEntityLabel(entry.targetEntity)}
                          </span>{' '}
                          <span className="font-mono text-[#7B8394]">
                            #{entry.targetId}
                          </span>
                        </td>
                        <td className="max-w-md px-3 py-3 text-xs text-[#3B4252]">
                          <p className="line-clamp-2 leading-relaxed">
                            {entry.motif || '—'}
                          </p>
                        </td>
                        <td className="px-5 py-3 text-right">
                          {hasDiff ? (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[#1E2D6B] transition-colors hover:bg-[#EAEFF9]"
                              onClick={() =>
                                setExpandedId(isExpanded ? null : entry.id)
                              }
                            >
                              {isExpanded ? (
                                <ChevronDown className="size-3.5" />
                              ) : (
                                <ChevronRight className="size-3.5" />
                              )}
                              Détail
                            </button>
                          ) : (
                            <span className="text-xs text-[#A0A7B5]">—</span>
                          )}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[#FAF8F4]">
                          <td colSpan={6} className="px-6 py-4">
                            <div className="space-y-2 rounded-xl border border-[#E6E0D4] bg-white p-4">
                              <p className="text-[11px] font-bold tracking-wide text-[#8C7242] uppercase">
                                Comparaison avant / après —{' '}
                                {formatActionLabel(entry.action)} (
                                {formatEntityLabel(entry.targetEntity)} #
                                {entry.targetId})
                              </p>
                              <DiffViewer
                                before={entry.oldValue}
                                after={entry.newValue}
                                fieldLabels={AUDIT_FIELD_LABELS}
                                formatFieldName={humanizeAuditKey}
                              />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#E6E0D4] bg-[#FAF8F4]/60 px-5 py-2.5 text-xs text-[#535C6E]">
            <span className="tabular-nums">
              Page {currentPage} / {totalPages} · {entries.length} entrée(s)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={currentPage <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  setExpandedId(null);
                }}
              >
                <ChevronLeft className="size-3.5" />
                Précédent
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={currentPage >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  setExpandedId(null);
                }}
              >
                Suivant
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
