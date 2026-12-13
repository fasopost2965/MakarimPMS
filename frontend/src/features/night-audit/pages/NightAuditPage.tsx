import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileBarChart2,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormModal } from '@/components/ui/form-modal';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsPanel, TabsTrigger } from '@/components/ui/tabs';
import { toastManager } from '@/components/ui/toast';
import {
  acknowledgeWarning,
  closeNightAudit,
  getCurrent,
  getHistory,
  getReport,
  posting,
  prepareClosing,
  reconcile,
  revalidate,
  startNightAudit,
} from '../api';
import type {
  BusinessDaySource,
  BusinessDayStatus,
  NightAuditCurrent,
  NightAuditException,
  NightAuditExceptionStatus,
  NightAuditHistoryEntry,
  NightAuditReport,
  NightAuditRunStatus,
  ReconciliationSnapshot,
} from '../types';

interface NightAuditPageProps {
  permissions?: string[] | null;
}

const PAGE_SIZE = 25;

const BUSINESS_DAY_STATUS_LABEL: Record<BusinessDayStatus, string> = {
  OPEN: 'Ouverte',
  CLOSING: 'Clôture en cours',
  CLOSED: 'Clôturée',
};

const BUSINESS_DAY_SOURCE_LABEL: Record<BusinessDaySource, string> = {
  SYSTEM_BOOTSTRAP: 'Initialisation système',
  NIGHT_AUDIT: 'Clôture de nuit',
};

const RUN_STATUS_LABEL: Record<NightAuditRunStatus, string> = {
  PRECHECK: 'Pré-contrôles en cours',
  EXCEPTIONS: 'Revue des exceptions',
  POSTING: 'Passation effectuée',
  RECONCILIATION: 'Réconciliation effectuée',
  CLOSING: 'Prêt pour clôture',
  COMPLETED: 'Clôturé',
  FAILED: 'Échec',
};

const EXCEPTION_CODE_LABEL: Record<string, string> = {
  ARRIVALS_UNRESOLVED: 'Arrivée non résolue',
  DEPARTURES_UNRESOLVED: 'Départ non résolu',
  STAY_ROOM_INCONSISTENCY: 'Incohérence séjour / chambre',
  POLICE_RECORD_MISSING: 'Fiche de police manquante',
  HOUSEKEEPING_PENDING: 'Ménage en attente',
  MAINTENANCE_OPEN: 'Maintenance ouverte',
};

const EXCEPTION_STATUS_LABEL: Record<NightAuditExceptionStatus, string> = {
  OPEN: 'Ouvert',
  ACKNOWLEDGED: 'Acquitté',
  RESOLVED: 'Résolu',
};

function formatExceptionCode(code: string): string {
  if (EXCEPTION_CODE_LABEL[code]) return EXCEPTION_CODE_LABEL[code];
  return code
    .toLowerCase()
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function formatFrenchDate(isoDate: string): string {
  const dateOnly = isoDate.slice(0, 10);
  const parsed = new Date(`${dateOnly}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateOnly;
  return parsed.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function getClosureStepIndex(
  runStatus: NightAuditRunStatus | null,
  dayStatus: BusinessDayStatus | undefined,
): number {
  if (dayStatus === 'CLOSED' || runStatus === 'COMPLETED') return 4;
  if (!runStatus || runStatus === 'PRECHECK') return 1;
  if (runStatus === 'EXCEPTIONS') return 2;
  if (
    runStatus === 'POSTING' ||
    runStatus === 'RECONCILIATION' ||
    runStatus === 'CLOSING'
  ) {
    return 3;
  }
  return 1;
}

const CLOSURE_STEPS = [
  {
    step: 1,
    title: 'Pré-contrôles',
    subtitle: 'Vérification exploitation',
  },
  {
    step: 2,
    title: 'Traitement des exceptions',
    subtitle: 'Bloquants & alertes',
  },
  {
    step: 3,
    title: 'Passage de nuit',
    subtitle: 'Posting & réconciliation',
  },
  {
    step: 4,
    title: 'Journée clôturée',
    subtitle: 'Bascule vers J+1',
  },
] as const;

export function NightAuditPage({ permissions }: NightAuditPageProps) {
  const canRun = permissions?.includes('night-audit:run') ?? false;
  const canClose = permissions?.includes('night-audit:close') ?? false;

  const [view, setView] = useState<'current' | 'history'>('current');
  const [current, setCurrent] = useState<NightAuditCurrent | null>(null);
  const [history, setHistory] = useState<NightAuditHistoryEntry[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [selectedReport, setSelectedReport] = useState<NightAuditReport | null>(
    null,
  );
  const [reportLoading, setReportLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ackTarget, setAckTarget] = useState<NightAuditException | null>(null);
  const [closeDialogOpen, setCloseDialogOpen] = useState(false);

  const refetchCurrent = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await getCurrent();
      setCurrent(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
    }
  }, []);

  const refetchHistory = useCallback(async (silent = false) => {
    try {
      const data = await getHistory();
      setHistory(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!silent) {
        toastManager.add({
          title: "Échec du chargement de l'historique",
          description: err instanceof Error ? err.message : 'Erreur',
          type: 'error',
        });
      }
    }
  }, []);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      await Promise.all([refetchCurrent(), refetchHistory(true)]);
      setLoading(false);
    })();
  }, [refetchCurrent, refetchHistory]);

  useEffect(() => {
    if (view !== 'history') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetchHistory(false);
  }, [view, refetchHistory]);

  async function handleOpenReport(runId: number) {
    setReportLoading(true);
    try {
      const data = await getReport(runId);
      setSelectedReport(data);
    } catch (err) {
      toastManager.add({
        title: 'Échec du chargement du rapport',
        description: err instanceof Error ? err.message : 'Erreur',
        type: 'error',
      });
    } finally {
      setReportLoading(false);
    }
  }

  async function runAction(label: string, action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      toastManager.add({ title: label, type: 'success' });
      await Promise.all([refetchCurrent(), refetchHistory(true)]);
    } catch (err) {
      toastManager.add({
        title: `Échec — ${label}`,
        description: err instanceof Error ? err.message : 'Erreur',
        type: 'error',
      });
    } finally {
      setBusy(false);
    }
  }

  const totalHistoryPages = Math.max(1, Math.ceil(history.length / PAGE_SIZE));
  const safeHistoryPage = Math.min(historyPage, totalHistoryPages);
  const paginatedHistory = useMemo(() => {
    const start = (safeHistoryPage - 1) * PAGE_SIZE;
    return history.slice(start, start + PAGE_SIZE);
  }, [history, safeHistoryPage]);

  if (loading) {
    return (
      <div className="p-6 text-sm text-muted-foreground">
        Chargement de la clôture de nuit…
      </div>
    );
  }

  const run = current?.run ?? null;
  const businessDay = current?.businessDay;
  const blockers =
    run?.exceptions.filter(
      (e) => e.severity === 'BLOCKER' && e.status === 'OPEN',
    ) ?? [];
  const warnings =
    run?.exceptions.filter(
      (e) => e.severity === 'WARNING' && e.status !== 'RESOLVED',
    ) ?? [];
  const openWarnings = warnings.filter((w) => w.status === 'OPEN');

  const activeStep = getClosureStepIndex(
    run?.status ?? null,
    businessDay?.status,
  );
  const isCompleted =
    run?.status === 'COMPLETED' || businessDay?.status === 'CLOSED';

  return (
    <div className="mx-auto flex h-full max-w-[1500px] flex-col gap-5 overflow-y-auto p-6">
      {/* En-tête Palace 5* + Badge Date comptable active */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B5E2A]">
            Hôtel Makarim · Audit & Bascule Journalière
          </p>
          <div className="mt-0.5 flex items-center gap-2.5">
            <Moon className="size-6 text-[#1E2D6B]" />
            <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#1E2D6B]">
              Clôture de Nuit · Night Audit
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Contrôle de fin de journée, traitement des exceptions et bascule
            comptable officielle.
          </p>
        </div>

        {businessDay && (
          <div className="flex items-center gap-3 rounded-2xl border border-[#C29B59]/45 bg-[#FAF8F4] px-4 py-3 shadow-xs">
            <div className="flex size-10 items-center justify-center rounded-xl bg-[#1E2D6B] text-[#C29B59]">
              <CalendarDays className="size-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A692C]">
                Date comptable active
              </p>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="font-mono text-base font-semibold text-[#1E2D6B] tabular-nums">
                  {businessDay.date.slice(0, 10)}
                </span>
                <Badge
                  variant={
                    businessDay.status === 'OPEN' ? 'success' : 'secondary'
                  }
                >
                  {BUSINESS_DAY_STATUS_LABEL[businessDay.status] ??
                    businessDay.status}
                </Badge>
              </div>
            </div>
          </div>
        )}
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
        >
          {loadError}
        </div>
      )}

      {/* 4 KPI Cards Palace 5* */}
      {businessDay && (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            className="border-[#E6E0D4]"
            label="Date comptable"
            value={formatFrenchDate(businessDay.date)}
            hint={`Origine : ${BUSINESS_DAY_SOURCE_LABEL[businessDay.source] ?? businessDay.source}`}
            icon={CalendarDays}
            tone="primary"
          />
          <KpiCard
            className="border-[#E6E0D4]"
            label="Statut journée"
            value={
              run
                ? (RUN_STATUS_LABEL[run.status] ?? run.status)
                : 'Prête pour contrôle'
            }
            hint={`Heure système : ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`}
            icon={ClipboardCheck}
            tone={
              run?.status === 'FAILED'
                ? 'danger'
                : isCompleted
                  ? 'success'
                  : 'primary'
            }
          />
          <KpiCard
            className="border-[#E6E0D4]"
            label="Exceptions & Alertes"
            value={`${blockers.length} bl. · ${openWarnings.length} av.`}
            hint={
              blockers.length > 0
                ? `${blockers.length} point(s) bloquant(s) à résoudre`
                : openWarnings.length > 0
                  ? `${openWarnings.length} avertissement(s) à acquitter`
                  : 'Aucune anomalie ouverte'
            }
            icon={ShieldAlert}
            tone={
              blockers.length > 0
                ? 'danger'
                : openWarnings.length > 0
                  ? 'warning'
                  : 'success'
            }
          />
          <KpiCard
            className="border-[#E6E0D4]"
            label="Clôtures archivées"
            value={history.length}
            hint={
              history[0]
                ? `Dernière : ${history[0].date.slice(0, 10)}`
                : 'Aucune clôture archivée'
            }
            icon={Archive}
            tone="neutral"
          />
        </div>
      )}

      {/* Stepper visuel 4 étapes de clôture */}
      {businessDay && (
        <nav
          aria-label="Étapes de la clôture de nuit"
          className="rounded-2xl border border-[#E6E0D4] bg-card p-4 shadow-xs"
        >
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {CLOSURE_STEPS.map((item) => {
              const done =
                isCompleted || (run !== null && item.step < activeStep);
              const active = !isCompleted && item.step === activeStep;
              return (
                <li
                  key={item.step}
                  className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors ${
                    done
                      ? 'border-emerald-200 bg-emerald-50/60'
                      : active
                        ? 'border-[#1E2D6B] bg-[#FAF8F4]'
                        : 'border-[#E6E0D4]/70 bg-background/60 opacity-75'
                  }`}
                >
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                      done
                        ? 'bg-emerald-700 text-white'
                        : active
                          ? 'bg-[#1E2D6B] text-white ring-4 ring-[#C29B59]/25'
                          : 'border border-[#E6E0D4] bg-muted text-muted-foreground'
                    }`}
                  >
                    {done ? <Check className="size-4" /> : item.step}
                  </span>
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-semibold ${
                        done
                          ? 'text-emerald-900'
                          : active
                            ? 'text-[#1E2D6B]'
                            : 'text-muted-foreground'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.subtitle}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      {/* Onglets structurés : Clôture du jour | Historique des clôtures */}
      <Tabs
        value={view}
        onValueChange={(v) => setView(v as 'current' | 'history')}
      >
        <TabsList className="border border-[#E6E0D4] bg-[#FAF8F4]">
          <TabsTrigger value="current">Clôture du jour</TabsTrigger>
          <TabsTrigger value="history">
            Historique des clôtures ({history.length})
          </TabsTrigger>
        </TabsList>

        <TabsPanel value="current">
          {businessDay && (
            <div className="flex flex-col gap-4 pt-4">
              {!run && (
                <div className="rounded-2xl border border-[#E6E0D4] bg-card p-6">
                  <EmptyState
                    title="Aucun Night Audit en cours"
                    description="Démarrez le contrôle de fin de journée pour cette journée hôtelière."
                    action={
                      canRun
                        ? {
                            label: 'Démarrer le Night Audit',
                            onClick: () =>
                              void runAction(
                                'Night Audit démarré',
                                startNightAudit,
                              ),
                          }
                        : undefined
                    }
                  />
                </div>
              )}

              {run && (
                <>
                  {/* Barre de progression des contrôles */}
                  {(() => {
                    const totalChecks = Math.max(1, run.exceptions.length + 4);
                    const openIssues = blockers.length + openWarnings.length;
                    const clearChecks = Math.max(0, totalChecks - openIssues);
                    const pct = Math.round((clearChecks / totalChecks) * 100);
                    return (
                      <div className="rounded-2xl border border-[#E6E0D4] bg-card p-4 shadow-xs">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span className="flex items-center gap-2 font-semibold text-[#1E2D6B] tabular-nums">
                            <Sparkles className="size-4 text-[#C29B59]" />
                            {clearChecks} sur {totalChecks} contrôles conformes
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {blockers.length > 0
                              ? `Résolvez ${blockers.length} point(s) bloquant(s) avant de clôturer la journée.`
                              : openWarnings.length > 0
                                ? `Acquittez ou corrigez ${openWarnings.length} avertissement(s).`
                                : 'Tous les contrôles sont au vert — vous pouvez procéder à la clôture.'}
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFECE5]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              blockers.length > 0
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* Bloquants & Avertissements côte à côte */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <section className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-card p-4 shadow-xs">
                      <div className="flex items-center justify-between gap-2 border-b border-[#E6E0D4]/70 pb-2.5">
                        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1E2D6B]">
                          <Ban className="size-4 text-destructive" />
                          Bloquants ({blockers.length})
                        </h2>
                        {canRun && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 border-[#E6E0D4] text-xs"
                            disabled={busy}
                            onClick={() =>
                              runAction('Contrôles revalidés', () =>
                                revalidate(run.id),
                              )
                            }
                          >
                            <RefreshCw className="mr-1.5 size-3.5" />
                            Revalider
                          </Button>
                        )}
                      </div>

                      {blockers.length === 0 ? (
                        <p className="py-4 text-sm text-muted-foreground">
                          Aucun bloquant ouvert.
                        </p>
                      ) : (
                        <ul className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                          {blockers.map((e) => (
                            <li
                              key={e.id}
                              className="flex items-start justify-between gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm"
                            >
                              <span className="leading-snug">{e.message}</span>
                              <Badge
                                variant="destructive"
                                className="shrink-0 text-[11px]"
                              >
                                {formatExceptionCode(e.code)}
                              </Badge>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="flex flex-col gap-3 rounded-2xl border border-[#E6E0D4] bg-card p-4 shadow-xs">
                      <div className="flex items-center justify-between gap-2 border-b border-[#E6E0D4]/70 pb-2.5">
                        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1E2D6B]">
                          <AlertTriangle className="size-4 text-warning" />
                          Avertissements ({warnings.length})
                        </h2>
                      </div>

                      {warnings.length === 0 ? (
                        <p className="py-4 text-sm text-muted-foreground">
                          Aucun avertissement.
                        </p>
                      ) : (
                        <ul className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                          {warnings.map((e) => (
                            <li
                              key={e.id}
                              className="flex items-start justify-between gap-3 rounded-xl border border-warning/30 bg-warning/5 p-3 text-sm"
                            >
                              <div className="space-y-1">
                                <p className="leading-snug">{e.message}</p>
                                <p className="text-xs text-muted-foreground">
                                  {formatExceptionCode(e.code)}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <Badge
                                  variant="warning"
                                  className="text-[11px]"
                                >
                                  {EXCEPTION_STATUS_LABEL[e.status] ?? e.status}
                                </Badge>
                                {canRun && e.status === 'OPEN' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 border-[#E6E0D4] text-xs"
                                    onClick={() => setAckTarget(e)}
                                  >
                                    Acquitter
                                  </Button>
                                )}
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </div>

                  {/* Barre de progression des étapes techniques du passage de nuit */}
                  {canRun && (
                    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E0D4] bg-[#FAF8F4] p-4">
                      <div>
                        <p className="text-sm font-semibold text-[#1E2D6B]">
                          Opérations du passage de nuit
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Exécutez séquentiellement la passation (posting), la
                          réconciliation puis la préparation de clôture.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          className="bg-[#1E2D6B] text-white hover:bg-[#172355]"
                          disabled={
                            busy ||
                            run.status !== 'EXCEPTIONS' ||
                            blockers.length > 0
                          }
                          disabledReason={
                            busy
                              ? undefined
                              : blockers.length > 0
                                ? `Résolvez d'abord les ${blockers.length} point(s) bloquant(s)`
                                : run.status !== 'EXCEPTIONS'
                                  ? "Disponible uniquement à l'étape de revue des exceptions"
                                  : undefined
                          }
                          onClick={() =>
                            runAction('Passation comptable validée', () =>
                              posting(run.id),
                            )
                          }
                        >
                          Posting
                        </Button>
                        <Button
                          variant="outline"
                          className="border-[#1E2D6B]/30 bg-white text-[#1E2D6B]"
                          disabled={busy || run.status !== 'POSTING'}
                          disabledReason={
                            busy
                              ? undefined
                              : run.status !== 'POSTING'
                                ? 'Effectuez le posting avant la réconciliation'
                                : undefined
                          }
                          onClick={() =>
                            runAction('Réconciliation calculée', () =>
                              reconcile(run.id),
                            )
                          }
                        >
                          Réconciliation
                        </Button>
                        <Button
                          variant="outline"
                          className="border-[#C29B59] bg-white text-[#1E2D6B]"
                          disabled={busy || run.status !== 'RECONCILIATION'}
                          disabledReason={
                            busy
                              ? undefined
                              : run.status !== 'RECONCILIATION'
                                ? 'Effectuez la réconciliation avant de préparer la clôture'
                                : undefined
                          }
                          onClick={() =>
                            runAction('Prêt pour clôture', () =>
                              prepareClosing(run.id),
                            )
                          }
                        >
                          Préparer la clôture
                        </Button>
                      </div>
                    </section>
                  )}

                  {run.reportSnapshot && (
                    <SnapshotSummary snapshot={run.reportSnapshot} />
                  )}

                  {canClose && run.status === 'CLOSING' && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
                      <div>
                        <p className="font-serif text-base font-semibold text-destructive">
                          Clôture définitive de la journée comptable
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Action irréversible — archive la journée courante et
                          ouvre automatiquement le jour suivant.
                        </p>
                      </div>
                      <Button
                        variant="destructive"
                        disabled={busy}
                        onClick={() => setCloseDialogOpen(true)}
                      >
                        Clôturer
                      </Button>
                    </div>
                  )}

                  {run.status === 'COMPLETED' && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                      <CheckCircle2 className="size-4 shrink-0" />
                      Journée comptable clôturée avec succès.
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </TabsPanel>

        <TabsPanel value="history">
          <div className="flex flex-col gap-4 pt-4">
            {/* Panneau rapport sélectionné */}
            {reportLoading && (
              <div className="rounded-2xl border border-[#E6E0D4] bg-card p-6 text-sm text-muted-foreground">
                Chargement du rapport de clôture…
              </div>
            )}

            {selectedReport && !reportLoading && (
              <div className="space-y-3 rounded-2xl border border-[#C29B59]/50 bg-[#FAF8F4] p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileBarChart2 className="size-4 text-[#C29B59]" />
                    <h3 className="font-serif text-base font-semibold text-[#1E2D6B]">
                      Rapport de clôture —{' '}
                      {formatFrenchDate(selectedReport.businessDate)}
                    </h3>
                    {selectedReport.reportVersion !== null && (
                      <Badge
                        variant="outline"
                        className="border-[#E6E0D4] bg-white text-xs"
                      >
                        Version {selectedReport.reportVersion}
                      </Badge>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() => setSelectedReport(null)}
                  >
                    <X className="mr-1 size-3.5" />
                    Fermer le rapport
                  </Button>
                </div>
                <SnapshotSummary snapshot={selectedReport.snapshot} />
              </div>
            )}

            {history.length === 0 ? (
              <div className="rounded-2xl border border-[#E6E0D4] bg-card p-6">
                <EmptyState
                  title="Aucune journée clôturée"
                  description="L'historique des clôtures apparaît dès la première bascule de nuit."
                />
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-card shadow-xs">
                <div className="max-h-[480px] overflow-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="sticky top-0 z-10 border-b border-[#E6E0D4] bg-[#FAF8F4] text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3">Date comptable</th>
                        <th className="px-4 py-3">Statut</th>
                        <th className="px-4 py-3">Origine</th>
                        <th className="px-4 py-3">Dernier passage</th>
                        <th className="px-4 py-3">Clôturée le</th>
                        <th className="px-4 py-3 text-right">Rapport</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6E0D4]/60">
                      {paginatedHistory.map((day) => {
                        const latestRun = day.nightAuditRuns[0];
                        return (
                          <tr
                            key={day.id}
                            className="transition-colors hover:bg-[#FAF8F4]/60"
                          >
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1E2D6B] tabular-nums">
                              {day.date.slice(0, 10)}
                            </td>
                            <td className="px-4 py-3">
                              <Badge variant="secondary" className="text-xs">
                                {BUSINESS_DAY_STATUS_LABEL[day.status] ??
                                  day.status}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {BUSINESS_DAY_SOURCE_LABEL[day.source] ??
                                day.source}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              {latestRun
                                ? (RUN_STATUS_LABEL[latestRun.status] ??
                                  latestRun.status)
                                : '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                              {day.closedAt
                                ? new Date(day.closedAt).toLocaleString('fr-FR')
                                : '—'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {latestRun ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 border-[#E6E0D4] text-xs text-[#1E2D6B]"
                                  onClick={() =>
                                    void handleOpenReport(latestRun.id)
                                  }
                                >
                                  Voir le rapport
                                </Button>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  —
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination bornée (25 lignes/page) */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E0D4] bg-[#FAF8F4]/70 px-4 py-2.5 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    {history.length} journée(s) archivée(s) · Page{' '}
                    {safeHistoryPage} sur {totalHistoryPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 border-[#E6E0D4] bg-white text-xs"
                      disabled={safeHistoryPage <= 1}
                      onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="mr-1 size-3.5" />
                      Précédent
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 border-[#E6E0D4] bg-white text-xs"
                      disabled={safeHistoryPage >= totalHistoryPages}
                      onClick={() =>
                        setHistoryPage((p) =>
                          Math.min(totalHistoryPages, p + 1),
                        )
                      }
                    >
                      Suivant
                      <ChevronRight className="ml-1 size-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </TabsPanel>
      </Tabs>

      {ackTarget && run && (
        <AcknowledgeForm
          open
          exceptionMessage={ackTarget.message}
          onClose={() => setAckTarget(null)}
          onSubmit={async (motif) => {
            await acknowledgeWarning(run.id, ackTarget.id, motif);
          }}
          onDone={() => {
            setAckTarget(null);
            void refetchCurrent();
          }}
        />
      )}

      {closeDialogOpen && run && (
        <CloseForm
          open
          onClose={() => setCloseDialogOpen(false)}
          onSubmit={async (motif) => {
            await closeNightAudit(run.id, motif);
          }}
          onDone={() => {
            setCloseDialogOpen(false);
            void Promise.all([refetchCurrent(), refetchHistory(true)]);
          }}
        />
      )}
    </div>
  );
}

function SnapshotSummary({ snapshot }: { snapshot: ReconciliationSnapshot }) {
  const items = [
    {
      label: 'Arrivées / Check-ins',
      value: `${snapshot.exploitation.checkins} / ${snapshot.exploitation.arrivalsExpected}`,
    },
    {
      label: 'Départs / Check-outs',
      value: `${snapshot.exploitation.checkouts} / ${snapshot.exploitation.departuresExpected}`,
    },
    {
      label: 'Chambres occupées',
      value: String(snapshot.chambres.occupied),
    },
    {
      label: 'Fiches police manquantes',
      value: String(snapshot.conformite.policeMissing),
    },
    {
      label: 'Prestations facturées (MAD)',
      value: snapshot.finance.folioCharges,
    },
    {
      label: 'Encaissements (MAD)',
      value: snapshot.finance.payments,
    },
    {
      label: 'Factures émises',
      value: String(snapshot.finance.invoicesIssued),
    },
    {
      label: 'Bloquants ouverts',
      value: String(snapshot.conformite.blockersOpen),
    },
  ];

  return (
    <section className="rounded-2xl border border-[#E6E0D4] bg-card p-4 shadow-xs">
      <h3 className="mb-3 font-serif text-base font-semibold text-[#1E2D6B]">
        Synthèse de réconciliation journalière
      </h3>
      <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-[#E6E0D4]/70 bg-[#FAF8F4]/60 p-3"
          >
            <p className="text-xs text-muted-foreground">{item.label}</p>
            <p className="mt-1 font-mono text-base font-semibold text-[#1E2D6B] tabular-nums">
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

interface AcknowledgeFormProps {
  open: boolean;
  exceptionMessage: string;
  onClose: () => void;
  onSubmit: (motif: string) => Promise<void>;
  onDone: () => void;
}

function AcknowledgeForm({
  open,
  exceptionMessage,
  onClose,
  onSubmit,
  onDone,
}: AcknowledgeFormProps) {
  const [motif, setMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSubmit = motif.trim().length >= 10;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(motif);
      toastManager.add({ title: 'Avertissement acquitté', type: 'success' });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormModal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Acquitter l'avertissement"
      description={exceptionMessage}
      onSubmit={handleSubmit}
      cancelLabel="Fermer"
      submitLabel="Acquitter"
      submitting={submitting}
      submittingLabel="Enregistrement…"
      submitDisabled={!canSubmit}
      submitDisabledReason="Saisissez un motif d'au moins 10 caractères"
      error={error}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="ackMotif">Motif (≥ 10 caractères)</Label>
        <Input
          id="ackMotif"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. Fiche police en cours de saisie manuelle"
          required
        />
      </div>
    </FormModal>
  );
}

interface CloseFormProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (motif: string) => Promise<void>;
  onDone: () => void;
}

function CloseForm({ open, onClose, onSubmit, onDone }: CloseFormProps) {
  const [motif, setMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSubmit = motif.trim().length >= 10;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(motif);
      toastManager.add({
        title: 'Journée comptable clôturée',
        type: 'success',
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormModal
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title="Confirmer la clôture de la journée comptable"
      description="Cette action est irréversible : la journée courante sera clôturée et le jour suivant ouvert automatiquement."
      onSubmit={handleSubmit}
      cancelLabel="Annuler"
      submitLabel="Clôturer"
      submitVariant="destructive"
      submitting={submitting}
      submittingLabel="Clôture…"
      submitDisabled={!canSubmit}
      submitDisabledReason="Saisissez un motif d'au moins 10 caractères"
      error={error}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="closeMotif">Motif (≥ 10 caractères)</Label>
        <Input
          id="closeMotif"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Ex. Contrôle de nuit complet, aucun bloquant"
          required
        />
      </div>
    </FormModal>
  );
}
