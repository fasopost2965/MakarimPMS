import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Calculator,
  Clock,
  FileText,
  Printer,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormModal } from '@/components/ui/form-modal';
import { Input } from '@/components/ui/input';
import { KpiCard, KpiCardSkeleton } from '@/components/ui/kpi-card';
import { Label } from '@/components/ui/label';
import {
  ajusterSegment,
  calculerPaie,
  createEmployee,
  historiqueEmployee,
  listEmployees,
  listSlipsValides,
  statutCourant,
  validerPaie,
} from '../api';
import type {
  Employee,
  PaySlip,
  StatutCourant,
  StatutTimeShift,
  TimeShift,
  TimeShiftSegment,
} from '../types';

type HrTab = 'employees' | 'attendance' | 'payroll';
type EmployeeStatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';
type ShiftStatusFilter = 'ALL' | 'ACTIF' | 'EN_PAUSE' | 'TERMINE';

const MOIS_LABELS = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
] as const;

const SHIFT_STATUS_META: Record<
  StatutTimeShift,
  {
    label: string;
    code: string;
    variant: 'success' | 'warning' | 'outline' | 'secondary';
  }
> = {
  ACTIF: { label: 'En cours', code: 'EN_COURS', variant: 'success' },
  EN_PAUSE: { label: 'En pause', code: 'EN_PAUSE', variant: 'warning' },
  TERMINE: { label: 'Terminé', code: 'TERMINE', variant: 'outline' },
  NON_DEMARRE: {
    label: 'Non démarré',
    code: 'NON_DEMARRE',
    variant: 'secondary',
  },
};

const SEGMENT_TYPE_LABEL: Record<TimeShiftSegment['type'], string> = {
  TRAVAIL: 'Travail',
  PAUSE: 'Pause',
};

function formatMad(value: number | string): string {
  const num = typeof value === 'string' ? Number(value) : value;
  if (!Number.isFinite(num)) return '0,00';
  return num.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateFr(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hours}h ${String(mins).padStart(2, '0')}min`;
}

function computeSegmentMinutes(seg: TimeShiftSegment): number | null {
  if (!seg.fin) return null;
  const start = new Date(seg.debut).getTime();
  const end = new Date(seg.fin).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 0;
  return (end - start) / 60000;
}

function computeShiftDurations(segments: TimeShiftSegment[]) {
  let workMinutes = 0;
  let pauseMinutes = 0;
  let hasOpenWork = false;
  for (const seg of segments) {
    const mins = computeSegmentMinutes(seg);
    if (mins === null) {
      if (seg.type === 'TRAVAIL') hasOpenWork = true;
      continue;
    }
    if (seg.type === 'TRAVAIL') workMinutes += mins;
    else pauseMinutes += mins;
  }
  return { workMinutes, pauseMinutes, hasOpenWork };
}

function getInitials(nom: string): string {
  const parts = nom.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function slipBrut(slip: PaySlip): number {
  return Number(slip.salaireBase || 0) + Number(slip.indemnites || 0);
}

function slipRetenues(slip: PaySlip): number {
  return Number(slip.retenueCnss || 0) + Number(slip.retenueAmo || 0);
}

export function HrPage() {
  const [activeTab, setActiveTab] = useState<HrTab>('employees');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [slips, setSlips] = useState<PaySlip[]>([]);
  const [currentAttendance, setCurrentAttendance] =
    useState<StatutCourant | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modale création employé
  const [createOpen, setCreateOpen] = useState(false);

  // Sélection partagée pour navigation rapide Employé -> Pointage / Paie
  const [selectedAttendanceEmpId, setSelectedAttendanceEmpId] = useState('');
  const [selectedPayrollEmpId, setSelectedPayrollEmpId] = useState('');

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      const [empList, slipList, attendanceStatus] = await Promise.all([
        listEmployees(),
        listSlipsValides(),
        statutCourant().catch(() => null),
      ]);
      setEmployees(empList);
      setSlips(slipList);
      setCurrentAttendance(attendanceStatus);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les données RH.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const refetchEmployees = useCallback(async () => {
    setEmployees(await listEmployees());
  }, []);

  const refetchSlips = useCallback(async () => {
    setSlips(await listSlipsValides());
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAll(false);
  }, [loadAll]);

  const kpi = useMemo(() => {
    const actifs = employees.filter((e) => e.actif);
    const masseBase = actifs.reduce(
      (sum, e) => sum + Number(e.salaireBase || 0),
      0,
    );
    const masseNette = slips.reduce(
      (sum, s) => sum + Number(s.salaireNet || 0),
      0,
    );
    const activeRatio =
      employees.length > 0
        ? Math.round((actifs.length / employees.length) * 100)
        : undefined;
    return {
      nbActifs: actifs.length,
      totalEmployees: employees.length,
      activeRatio,
      masseBase,
      nbSlips: slips.length,
      masseNette,
    };
  }, [employees, slips]);

  const attendanceKpi = useMemo(() => {
    if (!currentAttendance || currentAttendance.hasEmployee === false) {
      return {
        value: '—',
        tone: 'neutral' as const,
        hint: 'Aucun pointage personnel actif',
      };
    }
    const meta = SHIFT_STATUS_META[currentAttendance.statut];
    const tone =
      currentAttendance.statut === 'ACTIF'
        ? ('success' as const)
        : currentAttendance.statut === 'EN_PAUSE'
          ? ('warning' as const)
          : ('neutral' as const);
    const hint = currentAttendance.startedAt
      ? `Démarré à ${new Date(currentAttendance.startedAt).toLocaleTimeString(
          'fr-FR',
          { hour: '2-digit', minute: '2-digit' },
        )}`
      : 'Votre statut de pointage courant';
    return { value: meta.label, tone, hint };
  }, [currentAttendance]);

  function openEmployeeAttendance(empId: number) {
    setSelectedAttendanceEmpId(String(empId));
    setActiveTab('attendance');
  }

  function openEmployeePayroll(empId: number) {
    setSelectedPayrollEmpId(String(empId));
    setActiveTab('payroll');
  }

  return (
    <div className="flex h-full flex-col gap-6 overflow-auto bg-[#FAF8F4] p-6 text-[#141C2F]">
      {/* En-tête Makarim Palace */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-5">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-0.5 w-6 rounded-full bg-[#C29B59]"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold tracking-[0.16em] text-[#7B5E2A] uppercase">
              Makarim Palace · Administration RH
            </span>
          </div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-3xl">
            Ressources Humaines · Pointage &amp; Paie
          </h1>
          <p className="text-sm text-[#535C6E]">
            Gestion des dossiers employés, suivi horaire certifié et bulletins
            de paie CNSS / AMO.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => void loadAll(true)}
            disabled={refreshing}
            disabledReason="Actualisation des données RH en cours…"
            className="border-[#E6E0D4] bg-white text-[#141C2F] hover:bg-[#FAF8F4]"
          >
            <RefreshCw
              className={refreshing ? 'size-4 animate-spin' : 'size-4'}
            />
            Actualiser
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={() => setCreateOpen(true)}
          >
            <UserPlus className="size-4" />
            Nouveau dossier employé
          </Button>
        </div>
      </header>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-[#F6C8C5] bg-[#FDECEB] px-4 py-3 text-sm font-medium text-[#8F241D]"
        >
          {loadError}
        </div>
      )}

      {/* Bandeau KPI Palace (4 indicateurs) */}
      <section
        aria-label="Indicateurs Ressources Humaines"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {loading ? (
          <>
            <KpiCardSkeleton />
            <KpiCardSkeleton />
            <KpiCardSkeleton />
            <KpiCardSkeleton />
          </>
        ) : (
          <>
            <KpiCard
              label="Employés actifs"
              value={kpi.nbActifs}
              hint={`Sur ${kpi.totalEmployees} dossier${kpi.totalEmployees > 1 ? 's' : ''} RH`}
              icon={Users}
              tone="primary"
              progress={kpi.activeRatio}
              onClick={() => setActiveTab('employees')}
              className="border-[#E6E0D4] bg-white"
            />
            <KpiCard
              label="En service / Pointés"
              value={attendanceKpi.value}
              hint={attendanceKpi.hint}
              icon={Clock}
              tone={attendanceKpi.tone}
              onClick={() => setActiveTab('attendance')}
              className="border-[#E6E0D4] bg-white"
            />
            <KpiCard
              label="Fiches de paie générées"
              value={kpi.nbSlips}
              hint="Bulletins validés et archivés"
              icon={FileText}
              tone="neutral"
              onClick={() => setActiveTab('payroll')}
              className="border-[#E6E0D4] bg-white"
            />
            <KpiCard
              label="Masse salariale nette (MAD)"
              value={`${formatMad(kpi.masseNette)} MAD`}
              hint={`Base mensuelle active : ${formatMad(kpi.masseBase)} MAD`}
              icon={Wallet}
              tone="success"
              onClick={() => setActiveTab('payroll')}
              className="border-[#E6E0D4] bg-white"
            />
          </>
        )}
      </section>

      {/* Navigation par onglets Makarim Palace */}
      <div
        role="tablist"
        aria-label="Sections Ressources Humaines"
        className="flex w-fit flex-wrap items-center gap-1 rounded-xl border border-[#E6E0D4] bg-white p-1 shadow-2xs"
      >
        {(
          [
            {
              id: 'employees',
              label: 'Employés',
              count: employees.length,
              icon: Users,
            },
            {
              id: 'attendance',
              label: 'Pointage',
              count: null,
              icon: Clock,
            },
            {
              id: 'payroll',
              label: 'Paie',
              count: slips.length,
              icon: Calculator,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`hr-panel-${tab.id}`}
              id={`hr-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#1E2D6B] text-white shadow-xs'
                  : 'text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]'
              }`}
            >
              <Icon className="size-4" aria-hidden="true" />
              <span>{tab.label}</span>
              {tab.count !== null && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                    isActive
                      ? 'bg-white/15 text-[#FAF8F4]'
                      : 'bg-[#FAF8F4] text-[#535C6E]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Panneaux de contenu */}
      {activeTab === 'employees' && (
        <div
          id="hr-panel-employees"
          role="tabpanel"
          aria-labelledby="hr-tab-employees"
        >
          <EmployeesSection
            employees={employees}
            loading={loading}
            onOpenCreate={() => setCreateOpen(true)}
            onSelectAttendance={openEmployeeAttendance}
            onSelectPayroll={openEmployeePayroll}
          />
        </div>
      )}

      {activeTab === 'attendance' && (
        <div
          id="hr-panel-attendance"
          role="tabpanel"
          aria-labelledby="hr-tab-attendance"
        >
          <AttendanceHistorySection
            employees={employees}
            initialEmployeeId={selectedAttendanceEmpId}
            onEmployeeIdChange={setSelectedAttendanceEmpId}
          />
        </div>
      )}

      {activeTab === 'payroll' && (
        <div
          id="hr-panel-payroll"
          role="tabpanel"
          aria-labelledby="hr-tab-payroll"
        >
          <PayrollSection
            employees={employees}
            slips={slips}
            initialEmployeeId={selectedPayrollEmpId}
            onEmployeeIdChange={setSelectedPayrollEmpId}
            onRefetchSlips={refetchSlips}
          />
        </div>
      )}

      {/* Modale de création d'un dossier employé */}
      <CreateEmployeeModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={refetchEmployees}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Modale : Nouveau dossier employé                                          */
/* -------------------------------------------------------------------------- */

interface CreateEmployeeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => Promise<void>;
}

function CreateEmployeeModal({
  open,
  onOpenChange,
  onCreated,
}: CreateEmployeeModalProps) {
  const [userId, setUserId] = useState('');
  const [matriculeCnss, setMatriculeCnss] = useState('');
  const [salaireBase, setSalaireBase] = useState('');
  const [dateEmbauche, setDateEmbauche] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canSubmit = Boolean(
    userId.trim() && salaireBase.trim() && dateEmbauche.trim(),
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await createEmployee({
        userId: Number(userId),
        matriculeCnss: matriculeCnss.trim() || undefined,
        salaireBase: salaireBase.trim(),
        dateEmbauche,
      });
      setUserId('');
      setMatriculeCnss('');
      setSalaireBase('');
      setDateEmbauche('');
      await onCreated();
      onOpenChange(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Erreur lors de la création.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormModal
      open={open}
      onOpenChange={(next) => {
        if (!next) setFormError(null);
        onOpenChange(next);
      }}
      title="Nouveau dossier employé"
      description="Associez un compte utilisateur existant à une fiche RH avec son salaire de base et son matricule CNSS."
      size="lg"
      onSubmit={handleSubmit}
      submitLabel="Créer le dossier"
      submitting={submitting}
      submittingLabel="Création…"
      submitDisabled={!canSubmit}
      submitDisabledReason="Renseignez l'ID compte, le salaire de base et la date d'embauche."
      error={formError}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hr-userId" className="text-xs font-medium">
            ID compte utilisateur *
          </Label>
          <Input
            id="hr-userId"
            type="number"
            min={1}
            placeholder="Ex. 12"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hr-matriculeCnss" className="text-xs font-medium">
            Matricule CNSS
          </Label>
          <Input
            id="hr-matriculeCnss"
            placeholder="Ex. 123456789"
            value={matriculeCnss}
            onChange={(e) => setMatriculeCnss(e.target.value)}
            className="tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hr-salaireBase" className="text-xs font-medium">
            Salaire de base (MAD) *
          </Label>
          <Input
            id="hr-salaireBase"
            type="number"
            step="0.01"
            min={0}
            placeholder="Ex. 6500.00"
            value={salaireBase}
            onChange={(e) => setSalaireBase(e.target.value)}
            className="tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hr-dateEmbauche" className="text-xs font-medium">
            Date d&apos;embauche *
          </Label>
          <Input
            id="hr-dateEmbauche"
            type="date"
            value={dateEmbauche}
            onChange={(e) => setDateEmbauche(e.target.value)}
            className="tabular-nums"
          />
        </div>
      </div>
      <p className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-3 py-2 text-xs text-[#535C6E]">
        Un compte de connexion doit déjà exister dans l&apos;administration
        utilisateurs avant la création de la fiche RH.
      </p>
    </FormModal>
  );
}

/* -------------------------------------------------------------------------- */
/*  Onglet 1 : Employés                                                       */
/* -------------------------------------------------------------------------- */

interface EmployeesSectionProps {
  employees: Employee[];
  loading: boolean;
  onOpenCreate: () => void;
  onSelectAttendance: (employeeId: number) => void;
  onSelectPayroll: (employeeId: number) => void;
}

function EmployeesSection({
  employees,
  loading,
  onOpenCreate,
  onSelectAttendance,
  onSelectPayroll,
}: EmployeesSectionProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<EmployeeStatusFilter>('ALL');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (statusFilter === 'ACTIVE' && !emp.actif) return false;
      if (statusFilter === 'INACTIVE' && emp.actif) return false;
      if (!q) return true;
      const haystack = [
        emp.user.nom,
        emp.user.email,
        emp.matriculeCnss ?? '',
        String(emp.id),
        String(emp.userId),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [employees, search, statusFilter]);

  return (
    <section className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      {/* Barre d'outils recherche & filtre */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-4">
        <div>
          <h2 className="font-serif text-lg font-semibold text-[#141C2F]">
            Répertoire des employés
          </h2>
          <p className="text-xs text-[#535C6E] tabular-nums">
            {filtered.length} dossier{filtered.length > 1 ? 's' : ''} affiché
            {filtered.length > 1 ? 's' : ''} sur {employees.length}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64 sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-[#535C6E]"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Rechercher un employé"
              placeholder="Nom, e-mail, CNSS ou #ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="border-[#E6E0D4] bg-white pl-8"
            />
          </div>

          <div
            role="group"
            aria-label="Filtrer par statut employé"
            className="flex items-center gap-1 rounded-lg border border-[#E6E0D4] bg-white p-0.5"
          >
            {(
              [
                { id: 'ALL', label: 'Tous' },
                { id: 'ACTIVE', label: 'Actifs' },
                { id: 'INACTIVE', label: 'Inactifs' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === opt.id
                    ? 'bg-[#1E2D6B] text-white'
                    : 'text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tableau */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold tracking-wider text-[#535C6E] uppercase">
              <th className="px-5 py-3">Employé</th>
              <th className="px-4 py-3">Matricule CNSS</th>
              <th className="px-4 py-3 text-right">Salaire de base</th>
              <th className="px-4 py-3">Embauché le</th>
              <th className="px-4 py-3">Statut</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E6E0D4]">
            {loading ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-8 text-center text-sm text-[#535C6E]"
                >
                  Chargement des dossiers employés…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center">
                  <p className="text-sm font-medium text-[#141C2F]">
                    Aucun employé ne correspond à ces critères.
                  </p>
                  <p className="mt-1 text-xs text-[#535C6E]">
                    Ajustez votre recherche ou créez un nouveau dossier RH.
                  </p>
                  {employees.length === 0 && (
                    <Button
                      type="button"
                      size="sm"
                      className="mt-3"
                      onClick={onOpenCreate}
                    >
                      <UserPlus className="size-3.5" />
                      Créer un dossier employé
                    </Button>
                  )}
                </td>
              </tr>
            ) : (
              filtered.map((emp) => (
                <tr
                  key={emp.id}
                  className="transition-colors hover:bg-[#FAF8F4]/70"
                >
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex size-9 shrink-0 items-center justify-center rounded-full border border-[#C29B59]/40 bg-[#1E2D6B] text-xs font-semibold text-[#FAF8F4]"
                      >
                        {getInitials(emp.user.nom)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#141C2F]">
                          {emp.user.nom}
                        </p>
                        <p className="truncate text-xs text-[#535C6E]">
                          {emp.user.email} ·{' '}
                          <span className="tabular-nums">#{emp.id}</span>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-medium text-[#141C2F] tabular-nums">
                    {emp.matriculeCnss ? (
                      <span className="rounded-md border border-[#E6E0D4] bg-[#FAF8F4] px-2 py-0.5">
                        {emp.matriculeCnss}
                      </span>
                    ) : (
                      <span className="text-[#535C6E]">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-[#141C2F] tabular-nums">
                    {formatMad(emp.salaireBase)}{' '}
                    <span className="text-xs font-normal text-[#535C6E]">
                      MAD
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#535C6E] tabular-nums">
                    {formatDateFr(emp.dateEmbauche)}
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={emp.actif ? 'success' : 'outline'}>
                      {emp.actif ? 'Actif' : 'Inactif'}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => onSelectAttendance(emp.id)}
                      >
                        <Clock className="size-3" />
                        Pointage
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => onSelectPayroll(emp.id)}
                      >
                        <Calculator className="size-3" />
                        Paie
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Onglet 2 : Pointage (TimeShifts)                                          */
/* -------------------------------------------------------------------------- */

interface AttendanceHistorySectionProps {
  employees: Employee[];
  initialEmployeeId: string;
  onEmployeeIdChange: (id: string) => void;
}

function AttendanceHistorySection({
  employees,
  initialEmployeeId,
  onEmployeeIdChange,
}: AttendanceHistorySectionProps) {
  const [shifts, setShifts] = useState<TimeShift[]>([]);
  const [statusFilter, setStatusFilter] = useState<ShiftStatusFilter>('ALL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);

  // Modale ajustement segment
  const [adjustingSegment, setAdjustingSegment] =
    useState<TimeShiftSegment | null>(null);
  const [nouvelleFin, setNouvelleFin] = useState('');
  const [motif, setMotif] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const refetch = useCallback(async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      setShifts(await historiqueEmployee(id));
      setHasLoaded(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erreur de chargement de l'historique.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialEmployeeId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void refetch(Number(initialEmployeeId));
    }
  }, [initialEmployeeId, refetch]);

  const filteredShifts = useMemo(() => {
    if (statusFilter === 'ALL') return shifts;
    return shifts.filter((s) => s.statut === statusFilter);
  }, [shifts, statusFilter]);

  const motifLength = motif.trim().length;
  const canSaveAdjust = Boolean(
    adjustingSegment && nouvelleFin && motifLength >= 10,
  );
  const adjustDisabledReason = !nouvelleFin
    ? 'Indiquez la nouvelle heure de fin.'
    : motifLength < 10
      ? `Le motif doit contenir au moins 10 caractères (${motifLength}/10).`
      : undefined;

  async function handleAdjustSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!adjustingSegment || !canSaveAdjust) return;
    setSaving(true);
    setAdjustError(null);
    try {
      await ajusterSegment(adjustingSegment.id, {
        nouvelleFin,
        motif: motif.trim(),
      });
      setAdjustingSegment(null);
      setNouvelleFin('');
      setMotif('');
      if (initialEmployeeId) await refetch(Number(initialEmployeeId));
    } catch (err) {
      setAdjustError(
        err instanceof Error ? err.message : "Impossible d'ajuster le segment.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-4">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#141C2F]">
              Historique de pointage &amp; corrections rétroactives
            </h2>
            <p className="text-xs text-[#535C6E]">
              Sélectionnez un collaborateur pour consulter ses services, durées
              travaillées et segments.
            </p>
          </div>

          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (initialEmployeeId) void refetch(Number(initialEmployeeId));
            }}
          >
            <Label htmlFor="hr-attendance-emp" className="sr-only">
              Employé
            </Label>
            {employees.length > 0 ? (
              <select
                id="hr-attendance-emp"
                aria-label="Sélectionner un employé"
                value={initialEmployeeId}
                onChange={(e) => onEmployeeIdChange(e.target.value)}
                className="h-8 rounded-lg border border-[#E6E0D4] bg-white px-3 text-sm text-[#141C2F] outline-none focus:border-[#1E2D6B] focus:ring-2 focus:ring-[#1E2D6B]/20"
              >
                <option value="">— Choisir un employé —</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.user.nom} (#{emp.id})
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id="hr-attendance-emp"
                type="number"
                min={1}
                placeholder="ID employé"
                value={initialEmployeeId}
                onChange={(e) => onEmployeeIdChange(e.target.value)}
                className="w-28 tabular-nums"
              />
            )}
            <Button
              type="submit"
              size="default"
              variant="default"
              disabled={!initialEmployeeId || loading}
              disabledReason={
                !initialEmployeeId
                  ? 'Sélectionnez un employé pour charger son historique.'
                  : 'Chargement en cours…'
              }
            >
              Afficher
            </Button>
          </form>
        </div>

        {/* Filtre par statut de shift */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] px-5 py-2.5">
          <div className="flex items-center gap-1.5 text-xs text-[#535C6E]">
            <SlidersHorizontal className="size-3.5 text-[#C29B59]" />
            <span>Filtrer les services :</span>
          </div>
          <div
            role="group"
            aria-label="Filtrer par statut de service"
            className="flex items-center gap-1 rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] p-0.5"
          >
            {(
              [
                { id: 'ALL', label: 'Tous' },
                { id: 'ACTIF', label: 'En cours' },
                { id: 'EN_PAUSE', label: 'En pause' },
                { id: 'TERMINE', label: 'Terminés' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  statusFilter === opt.id
                    ? 'bg-[#1E2D6B] text-white'
                    : 'text-[#535C6E] hover:bg-white hover:text-[#141C2F]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="border-b border-[#F6C8C5] bg-[#FDECEB] px-5 py-3 text-sm font-medium text-[#8F241D]"
          >
            {error}
          </p>
        )}

        {loading ? (
          <p className="px-5 py-8 text-center text-sm text-[#535C6E]">
            Chargement de l&apos;historique de pointage…
          </p>
        ) : !hasLoaded ? (
          <p className="px-5 py-10 text-center text-sm text-[#535C6E]">
            Choisissez un employé ci-dessus pour consulter ses services et
            effectuer des ajustements audités.
          </p>
        ) : filteredShifts.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-[#535C6E]">
            Aucun service à afficher pour ce filtre.
          </p>
        ) : (
          <div className="divide-y divide-[#E6E0D4]">
            {filteredShifts.map((shift) => {
              const nomEmploye = employees.find(
                (e) => e.id === shift.employeeId,
              )?.user.nom;
              const statusMeta = SHIFT_STATUS_META[shift.statut];
              const { workMinutes, pauseMinutes, hasOpenWork } =
                computeShiftDurations(shift.segments);

              return (
                <div key={shift.id} className="p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-serif text-base font-semibold text-[#141C2F]">
                        Service #{shift.id}
                        {nomEmploye ? ` — ${nomEmploye}` : ''}
                      </span>
                      <span className="text-xs text-[#535C6E] tabular-nums">
                        {new Date(shift.startedAt).toLocaleString('fr-FR', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-[#E6E0D4] bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#141C2F] tabular-nums">
                        Travail :{' '}
                        <strong className="text-[#1E2D6B]">
                          {formatDurationMinutes(workMinutes)}
                          {hasOpenWork ? ' (+ en cours)' : ''}
                        </strong>
                        {pauseMinutes > 0 && (
                          <span className="ml-2 text-[#535C6E]">
                            · Pause : {formatDurationMinutes(pauseMinutes)}
                          </span>
                        )}
                      </span>
                      <Badge variant={statusMeta.variant}>
                        {statusMeta.label}
                      </Badge>
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-xl border border-[#E6E0D4]">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold tracking-wider text-[#535C6E] uppercase">
                          <th className="px-4 py-2">Type</th>
                          <th className="px-4 py-2">Plage horaire</th>
                          <th className="px-4 py-2 text-right">Durée</th>
                          <th className="px-4 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6E0D4]">
                        {shift.segments.map((seg) => {
                          const mins = computeSegmentMinutes(seg);
                          return (
                            <tr
                              key={seg.id}
                              className="transition-colors hover:bg-[#FAF8F4]/60"
                            >
                              <td className="px-4 py-2.5">
                                <Badge
                                  variant={
                                    seg.type === 'TRAVAIL'
                                      ? 'brand'
                                      : 'warning'
                                  }
                                >
                                  {SEGMENT_TYPE_LABEL[seg.type]}
                                </Badge>
                              </td>
                              <td className="px-4 py-2.5 text-xs font-medium text-[#141C2F] tabular-nums">
                                {new Date(seg.debut).toLocaleTimeString(
                                  'fr-FR',
                                  { hour: '2-digit', minute: '2-digit' },
                                )}
                                {' → '}
                                {seg.fin
                                  ? new Date(seg.fin).toLocaleTimeString(
                                      'fr-FR',
                                      { hour: '2-digit', minute: '2-digit' },
                                    )
                                  : 'en cours'}
                              </td>
                              <td className="px-4 py-2.5 text-right text-xs text-[#535C6E] tabular-nums">
                                {mins !== null
                                  ? formatDurationMinutes(mins)
                                  : 'En cours'}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  onClick={() => {
                                    setAdjustingSegment(seg);
                                    setNouvelleFin('');
                                    setMotif('');
                                    setAdjustError(null);
                                  }}
                                >
                                  Ajuster
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modale d'ajustement rétroactif de segment */}
      <FormModal
        open={Boolean(adjustingSegment)}
        onOpenChange={(next) => {
          if (!next) {
            setAdjustingSegment(null);
            setAdjustError(null);
          }
        }}
        title="Correction rétroactive de pointage"
        description={
          adjustingSegment
            ? `Segment ${SEGMENT_TYPE_LABEL[adjustingSegment.type]} débuté à ${new Date(
                adjustingSegment.debut,
              ).toLocaleTimeString('fr-FR', {
                hour: '2-digit',
                minute: '2-digit',
              })}.`
            : undefined
        }
        size="md"
        onSubmit={handleAdjustSubmit}
        submitLabel="Enregistrer la correction"
        submitting={saving}
        submittingLabel="Enregistrement…"
        submitDisabled={!canSaveAdjust}
        submitDisabledReason={adjustDisabledReason}
        error={adjustError}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hr-nouvelleFin" className="text-xs font-medium">
            Nouvelle heure de fin *
          </Label>
          <Input
            id="hr-nouvelleFin"
            type="datetime-local"
            value={nouvelleFin}
            onChange={(e) => setNouvelleFin(e.target.value)}
            className="tabular-nums"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="hr-motifAjust" className="text-xs font-medium">
              Motif de correction * (≥ 10 caractères)
            </Label>
            <span className="text-[11px] text-[#535C6E] tabular-nums">
              {motifLength} / 10 min
            </span>
          </div>
          <Input
            id="hr-motifAjust"
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
            placeholder="Ex. Oubli de pointage confirmé par le chef de réception"
          />
        </div>
        <p className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-3 py-2 text-xs text-[#535C6E]">
          Toute correction rétroactive est journalisée dans l&apos;audit —
          l&apos;horodatage serveur d&apos;origine n&apos;est jamais écrasé
          silencieusement.
        </p>
      </FormModal>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Onglet 3 : Paie (PaySlips)                                                */
/* -------------------------------------------------------------------------- */

interface PayrollSectionProps {
  employees: Employee[];
  slips: PaySlip[];
  initialEmployeeId: string;
  onEmployeeIdChange: (id: string) => void;
  onRefetchSlips: () => Promise<void>;
}

function PayrollSection({
  employees,
  slips,
  initialEmployeeId,
  onEmployeeIdChange,
  onRefetchSlips,
}: PayrollSectionProps) {
  const [mois, setMois] = useState(String(new Date().getMonth() + 1));
  const [annee, setAnnee] = useState(String(new Date().getFullYear()));
  const [indemnites, setIndemnites] = useState('');
  const [calculating, setCalculating] = useState(false);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [lastSlip, setLastSlip] = useState<PaySlip | null>(null);
  const [validatingId, setValidatingId] = useState<number | null>(null);
  const [filterEmpId, setFilterEmpId] = useState('');
  const [detailSlip, setDetailSlip] = useState<PaySlip | null>(null);

  const employeeNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const emp of employees) map.set(emp.id, emp.user.nom);
    return map;
  }, [employees]);

  const filteredSlips = useMemo(() => {
    if (!filterEmpId) return slips;
    const id = Number(filterEmpId);
    return slips.filter((s) => s.employeeId === id);
  }, [slips, filterEmpId]);

  const moisNum = Number(mois);
  const anneeNum = Number(annee);
  const canCalculate = Boolean(
    initialEmployeeId &&
      Number.isInteger(moisNum) &&
      moisNum >= 1 &&
      moisNum <= 12 &&
      Number.isInteger(anneeNum) &&
      anneeNum >= 2000,
  );
  const calcDisabledReason = !initialEmployeeId
    ? 'Sélectionnez un employé pour calculer son bulletin.'
    : !canCalculate
      ? 'Indiquez un mois (1–12) et une année valides.'
      : undefined;

  async function handleCalculer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canCalculate) return;
    setCalculating(true);
    setCalcError(null);
    try {
      setLastSlip(
        await calculerPaie({
          employeeId: Number(initialEmployeeId),
          mois: moisNum,
          annee: anneeNum,
          indemnites: indemnites.trim() || undefined,
        }),
      );
    } catch (err) {
      setCalcError(
        err instanceof Error ? err.message : 'Erreur lors du calcul de paie.',
      );
    } finally {
      setCalculating(false);
    }
  }

  async function handleValider(id: number) {
    setValidatingId(id);
    setCalcError(null);
    try {
      await validerPaie(id);
      setLastSlip(null);
      await onRefetchSlips();
    } catch (err) {
      setCalcError(
        err instanceof Error
          ? err.message
          : 'Impossible de valider ce bulletin.',
      );
    } finally {
      setValidatingId(null);
    }
  }

  return (
    <section className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      {/* Colonne gauche : Calculateur de bulletin */}
      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)] lg:col-span-5">
        <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-4">
          <h2 className="font-serif text-lg font-semibold text-[#141C2F]">
            Calculer un bulletin de paie
          </h2>
          <p className="text-xs text-[#535C6E]">
            Calcul réglementaire CNSS / AMO côté serveur avant validation
            définitive.
          </p>
        </div>

        <form onSubmit={handleCalculer} className="flex flex-col gap-4 p-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hr-payroll-emp" className="text-xs font-medium">
              Employé *
            </Label>
            {employees.length > 0 ? (
              <select
                id="hr-payroll-emp"
                value={initialEmployeeId}
                onChange={(e) => onEmployeeIdChange(e.target.value)}
                className="h-9 rounded-lg border border-[#E6E0D4] bg-white px-3 text-sm text-[#141C2F] outline-none focus:border-[#1E2D6B] focus:ring-2 focus:ring-[#1E2D6B]/20"
              >
                <option value="">— Sélectionner un employé —</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.user.nom} (#{emp.id}) — {formatMad(emp.salaireBase)} MAD
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id="hr-payroll-emp"
                type="number"
                min={1}
                placeholder="ID employé"
                value={initialEmployeeId}
                onChange={(e) => onEmployeeIdChange(e.target.value)}
                className="tabular-nums"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="hr-mois" className="text-xs font-medium">
                Mois *
              </Label>
              <select
                id="hr-mois"
                value={mois}
                onChange={(e) => setMois(e.target.value)}
                className="h-9 rounded-lg border border-[#E6E0D4] bg-white px-3 text-sm text-[#141C2F] outline-none focus:border-[#1E2D6B] focus:ring-2 focus:ring-[#1E2D6B]/20"
              >
                {MOIS_LABELS.map((label, idx) => (
                  <option key={label} value={idx + 1}>
                    {String(idx + 1).padStart(2, '0')} — {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="hr-annee" className="text-xs font-medium">
                Année *
              </Label>
              <Input
                id="hr-annee"
                type="number"
                min={2000}
                max={2100}
                value={annee}
                onChange={(e) => setAnnee(e.target.value)}
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hr-indemnites" className="text-xs font-medium">
              Indemnités &amp; primes (MAD, optionnel)
            </Label>
            <Input
              id="hr-indemnites"
              type="number"
              step="0.01"
              min={0}
              placeholder="0.00"
              value={indemnites}
              onChange={(e) => setIndemnites(e.target.value)}
              className="tabular-nums"
            />
          </div>

          {calcError && (
            <p
              role="alert"
              className="rounded-lg border border-[#F6C8C5] bg-[#FDECEB] px-3 py-2 text-xs font-medium text-[#8F241D]"
            >
              {calcError}
            </p>
          )}

          <Button
            type="submit"
            variant="default"
            disabled={calculating || !canCalculate}
            disabledReason={calculating ? 'Calcul en cours…' : calcDisabledReason}
            className="w-fit"
          >
            <Calculator className="size-4" />
            {calculating ? 'Calcul en cours…' : 'Calculer le bulletin'}
          </Button>
        </form>

        {/* Aperçu du bulletin calculé (Brouillon) */}
        {lastSlip && (
          <div className="border-t border-[#E6E0D4] bg-[#FAF8F4] p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-serif text-base font-semibold text-[#141C2F]">
                Aperçu du bulletin · {String(lastSlip.mois).padStart(2, '0')}/
                {lastSlip.annee}
              </span>
              <Badge variant={lastSlip.estValide ? 'success' : 'warning'}>
                {lastSlip.estValide ? 'Validé' : 'Brouillon'}
              </Badge>
            </div>

            <dl className="flex flex-col gap-1.5 text-sm tabular-nums">
              <div className="flex justify-between">
                <dt className="text-[#535C6E]">Salaire de base</dt>
                <dd className="font-medium text-[#141C2F]">
                  {formatMad(lastSlip.salaireBase)} MAD
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#535C6E]">Indemnités</dt>
                <dd className="font-medium text-[#141C2F]">
                  {formatMad(lastSlip.indemnites)} MAD
                </dd>
              </div>
              <div className="flex justify-between border-t border-[#E6E0D4] pt-1.5">
                <dt className="font-medium text-[#141C2F]">Salaire brut</dt>
                <dd className="font-semibold text-[#141C2F]">
                  {formatMad(slipBrut(lastSlip))} MAD
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#535C6E]">Retenue CNSS</dt>
                <dd className="text-[#8F241D]">
                  − {formatMad(lastSlip.retenueCnss)} MAD
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#535C6E]">Retenue AMO</dt>
                <dd className="text-[#8F241D]">
                  − {formatMad(lastSlip.retenueAmo)} MAD
                </dd>
              </div>
              {lastSlip.chargesPatronales && (
                <div className="flex justify-between text-xs">
                  <dt className="text-[#535C6E]">
                    Charges patronales (informatif)
                  </dt>
                  <dd className="text-[#535C6E]">
                    {formatMad(lastSlip.chargesPatronales)} MAD
                  </dd>
                </div>
              )}
              <div className="mt-1 flex items-baseline justify-between border-t border-[#C29B59]/50 pt-2">
                <dt className="font-serif text-base font-semibold text-[#1E2D6B]">
                  Net à payer
                </dt>
                <dd className="font-serif text-xl font-semibold text-[#1E2D6B]">
                  {formatMad(lastSlip.salaireNet)} MAD
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {!lastSlip.estValide && (
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  disabled={validatingId === lastSlip.id}
                  disabledReason="Validation en cours…"
                  onClick={() => void handleValider(lastSlip.id)}
                >
                  <BadgeCheck className="size-4" />
                  {validatingId === lastSlip.id
                    ? 'Validation…'
                    : 'Valider définitivement'}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => window.print()}
              >
                <Printer className="size-3.5" />
                Imprimer / PDF
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Colonne droite : Bulletins validés */}
      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)] lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-4">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#141C2F]">
              Bulletins validés
            </h2>
            <p className="text-xs text-[#535C6E] tabular-nums">
              {filteredSlips.length} bulletin
              {filteredSlips.length > 1 ? 's' : ''} archivé
              {filteredSlips.length > 1 ? 's' : ''}
            </p>
          </div>

          {employees.length > 0 && (
            <select
              aria-label="Filtrer les bulletins par employé"
              value={filterEmpId}
              onChange={(e) => setFilterEmpId(e.target.value)}
              className="h-8 rounded-lg border border-[#E6E0D4] bg-white px-3 text-xs text-[#141C2F] outline-none focus:border-[#1E2D6B]"
            >
              <option value="">Tous les employés</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.user.nom} (#{emp.id})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[11px] font-semibold tracking-wider text-[#535C6E] uppercase">
                <th className="px-5 py-3">Employé</th>
                <th className="px-3 py-3">Période</th>
                <th className="px-3 py-3 text-right">Brut</th>
                <th className="px-3 py-3 text-right">Retenues</th>
                <th className="px-3 py-3 text-right">Net à payer</th>
                <th className="px-5 py-3 text-right">Fiche</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E0D4]">
              {filteredSlips.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-[#535C6E]"
                  >
                    Aucun bulletin validé pour le moment.
                  </td>
                </tr>
              ) : (
                filteredSlips.map((s) => {
                  const nom = employeeNameById.get(s.employeeId);
                  return (
                    <tr
                      key={s.id}
                      className="transition-colors hover:bg-[#FAF8F4]/70"
                    >
                      <td className="px-5 py-3">
                        <p className="font-semibold text-[#141C2F]">
                          {nom ?? `Employé #${s.employeeId}`}
                        </p>
                        <p className="text-xs text-[#535C6E] tabular-nums">
                          #{s.employeeId} · émis le {formatDateFr(s.issuedAt)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-xs font-medium text-[#141C2F] tabular-nums">
                        {String(s.mois).padStart(2, '0')}/{s.annee}
                      </td>
                      <td className="px-3 py-3 text-right text-xs text-[#141C2F] tabular-nums">
                        {formatMad(slipBrut(s))} MAD
                      </td>
                      <td className="px-3 py-3 text-right text-xs text-[#8F241D] tabular-nums">
                        − {formatMad(slipRetenues(s))} MAD
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-[#1E2D6B] tabular-nums">
                        {formatMad(s.salaireNet)} MAD
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => setDetailSlip(s)}
                        >
                          <FileText className="size-3" />
                          Détail
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <p className="border-t border-[#E6E0D4] bg-[#FAF8F4]/50 px-5 py-3 text-xs text-[#535C6E]">
          Un bulletin validé est archivé de manière définitive — toute
          rectification ultérieure exige l&apos;émission et la validation
          d&apos;un nouveau bulletin.
        </p>
      </div>

      {/* Modale de détail & impression d'un bulletin validé */}
      <FormModal
        open={Boolean(detailSlip)}
        onOpenChange={(next) => {
          if (!next) setDetailSlip(null);
        }}
        title={
          detailSlip
            ? `Bulletin de paie · ${String(detailSlip.mois).padStart(2, '0')}/${detailSlip.annee}`
            : 'Bulletin de paie'
        }
        description={
          detailSlip
            ? `${employeeNameById.get(detailSlip.employeeId) ?? `Employé #${detailSlip.employeeId}`} — Émis le ${formatDateFr(detailSlip.issuedAt)}`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDetailSlip(null)}
            >
              Fermer
            </Button>
            <Button
              type="button"
              variant="default"
              onClick={() => window.print()}
            >
              <Printer className="size-4" />
              Imprimer / PDF
            </Button>
          </>
        }
      >
        {detailSlip && (
          <dl className="flex flex-col gap-2 text-sm tabular-nums">
            <div className="flex justify-between">
              <dt className="text-[#535C6E]">Salaire de base</dt>
              <dd className="font-medium text-[#141C2F]">
                {formatMad(detailSlip.salaireBase)} MAD
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#535C6E]">Indemnités &amp; primes</dt>
              <dd className="font-medium text-[#141C2F]">
                {formatMad(detailSlip.indemnites)} MAD
              </dd>
            </div>
            <div className="flex justify-between border-t border-[#E6E0D4] pt-2">
              <dt className="font-semibold text-[#141C2F]">Salaire brut</dt>
              <dd className="font-semibold text-[#141C2F]">
                {formatMad(slipBrut(detailSlip))} MAD
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#535C6E]">Retenue CNSS</dt>
              <dd className="text-[#8F241D]">
                − {formatMad(detailSlip.retenueCnss)} MAD
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#535C6E]">Retenue AMO</dt>
              <dd className="text-[#8F241D]">
                − {formatMad(detailSlip.retenueAmo)} MAD
              </dd>
            </div>
            <div className="flex justify-between border-t border-[#E6E0D4] pt-2">
              <dt className="text-[#535C6E]">Total retenues</dt>
              <dd className="font-medium text-[#8F241D]">
                − {formatMad(slipRetenues(detailSlip))} MAD
              </dd>
            </div>
            <div className="mt-1 flex items-baseline justify-between rounded-xl border border-[#C29B59]/40 bg-[#FAF8F4] px-4 py-3">
              <dt className="font-serif text-base font-semibold text-[#1E2D6B]">
                Net à payer
              </dt>
              <dd className="font-serif text-xl font-semibold text-[#1E2D6B]">
                {formatMad(detailSlip.salaireNet)} MAD
              </dd>
            </div>
          </dl>
        )}
      </FormModal>
    </section>
  );
}
