import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  Download,
  Eye,
  Printer,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormModal } from '@/components/ui/form-modal';
import {
  exportDgiJournal,
  getCashierControl,
  getMainCourante,
  getRestaurantPrep,
} from '../api';
import type {
  CashierControlReport,
  MainCouranteReport,
  MainCouranteRow,
  RestaurantPrepReport,
} from '../types';

const MOYEN_LABEL: Record<string, string> = {
  ESPECES: 'Espèces',
  CARTE: 'Carte bancaire',
  VIREMENT: 'Virement',
  CHEQUE: 'Chèque',
  ACOMPTE: 'Acompte',
};

const FORMULE_COURT: Record<string, string> = {
  ROOM_ONLY: 'RO',
  BED_AND_BREAKFAST: 'BB',
  HALF_BOARD: 'DP',
  FULL_BOARD: 'PC',
};

const FORMULE_LABEL: Record<string, string> = {
  ROOM_ONLY: 'Chambre seule (RO)',
  BED_AND_BREAKFAST: 'Petit-déjeuner (BB)',
  HALF_BOARD: 'Demi-pension (DP)',
  FULL_BOARD: 'Pension complète (PC)',
};

type EncaissementRow = CashierControlReport['encaissements'][number];

function formatDateTime(iso: string): string {
  if (!iso) return '—';
  if (iso.includes('T')) {
    const [d, t] = iso.split('T');
    return `${d} à ${t.slice(0, 5)}`;
  }
  return iso;
}

interface Props {
  dateDebut: string;
  dateFin: string;
  refreshTick: number;
}

export function OperationalReportsSection({
  dateDebut,
  dateFin,
  refreshTick,
}: Props) {
  const [tab, setTab] = useState<'main-courante' | 'caisse' | 'restaurant'>(
    'main-courante',
  );
  const [mainCourante, setMainCourante] = useState<MainCouranteReport | null>(
    null,
  );
  const [cashier, setCashier] = useState<CashierControlReport | null>(null);
  const [restoPrep, setRestoPrep] = useState<RestaurantPrepReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportingDgi, setExportingDgi] = useState(false);

  // Drill-down modal state
  const [selectedEncaissement, setSelectedEncaissement] =
    useState<EncaissementRow | null>(null);
  const [selectedStay, setSelectedStay] = useState<MainCouranteRow | null>(
    null,
  );
  const [highlightedTarget, setHighlightedTarget] = useState<{
    chambre: string;
    client: string;
  } | null>(null);

  const hasPeriod = Boolean(dateDebut && dateFin);

  const load = useCallback(async () => {
    if (!dateDebut || !dateFin) return;
    setLoading(true);
    const [mc, cc, rp] = await Promise.allSettled([
      getMainCourante(dateFin),
      getCashierControl(dateDebut, dateFin),
      getRestaurantPrep(dateFin),
    ]);
    if (mc.status === 'fulfilled') setMainCourante(mc.value);
    if (cc.status === 'fulfilled') setCashier(cc.value);
    if (rp.status === 'fulfilled') setRestoPrep(rp.value);
    setLoading(false);
  }, [dateDebut, dateFin]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, refreshTick]);

  async function handleExportDgi() {
    if (!hasPeriod) return;
    setExportingDgi(true);
    try {
      await exportDgiJournal(dateDebut, dateFin);
    } finally {
      setExportingDgi(false);
    }
  }

  const matchedStayForEncaissement = useMemo(() => {
    if (!selectedEncaissement || !mainCourante) return null;
    return (
      mainCourante.rows.find(
        (r) =>
          r.chambre === selectedEncaissement.chambre &&
          r.client.toLowerCase() === selectedEncaissement.client.toLowerCase(),
      ) ??
      mainCourante.rows.find(
        (r) => r.chambre === selectedEncaissement.chambre,
      ) ??
      null
    );
  }, [selectedEncaissement, mainCourante]);

  const linkedEncaissementsForStay = useMemo(() => {
    if (!selectedStay || !cashier) return [];
    return cashier.encaissements.filter(
      (e) =>
        e.chambre === selectedStay.chambre ||
        e.client.toLowerCase() === selectedStay.client.toLowerCase(),
    );
  }, [selectedStay, cashier]);

  function handleJumpToMainCourante(encaissement: EncaissementRow) {
    setHighlightedTarget({
      chambre: encaissement.chambre,
      client: encaissement.client,
    });
    setSelectedEncaissement(null);
    setTab('main-courante');
  }

  function isRowHighlighted(row: MainCouranteRow): boolean {
    if (!highlightedTarget) return false;
    return (
      row.chambre === highlightedTarget.chambre ||
      row.client.toLowerCase() === highlightedTarget.client.toLowerCase()
    );
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span
            className="mt-1 h-5 w-1 shrink-0 rounded-full bg-[#C29B59]"
            aria-hidden="true"
          />
          <div>
            <h2 className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
              États d&apos;exploitation &amp; Contrôle Caisse
            </h2>
            <p className="text-xs text-[#535C6E]">
              Main courante journalière, réconciliation Z-caisse par moyen et
              caissier, préparation cuisine et export comptable DGI complet.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-[#E6E0D4] text-[#141C2F] hover:bg-[#FAF8F4]"
            onClick={() => window.print()}
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Imprimer
          </Button>
          <Button
            type="button"
            size="sm"
            variant="default"
            onClick={() => void handleExportDgi()}
            disabled={exportingDgi || !hasPeriod}
            disabledReason={
              !hasPeriod
                ? 'Sélectionnez une période (Du / Au) pour exporter le journal DGI.'
                : 'Export DGI en cours…'
            }
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            {exportingDgi ? 'Export DGI…' : 'Export Comptable DGI (CSV)'}
          </Button>
        </div>
      </div>

      {/* Sous-onglets */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E6E0D4]">
        <button
          type="button"
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors tabular-nums ${
            tab === 'main-courante'
              ? 'border-[#1E2D6B] text-[#1E2D6B]'
              : 'border-transparent text-[#535C6E] hover:text-[#141C2F]'
          }`}
          onClick={() => setTab('main-courante')}
        >
          <ClipboardList className="h-4 w-4" />
          Main Courante ({mainCourante?.totaux.chambres ?? 0})
        </button>
        <button
          type="button"
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors tabular-nums ${
            tab === 'caisse'
              ? 'border-[#1E2D6B] text-[#1E2D6B]'
              : 'border-transparent text-[#535C6E] hover:text-[#141C2F]'
          }`}
          onClick={() => setTab('caisse')}
        >
          <Wallet className="h-4 w-4" />
          Contrôle Caisse ({cashier?.nbTransactions ?? 0})
        </button>
        <button
          type="button"
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors tabular-nums ${
            tab === 'restaurant'
              ? 'border-[#1E2D6B] text-[#1E2D6B]'
              : 'border-transparent text-[#535C6E] hover:text-[#141C2F]'
          }`}
          onClick={() => setTab('restaurant')}
        >
          <UtensilsCrossed className="h-4 w-4" />
          Préparation Restaurant ({restoPrep?.totaux.petitDejeuner ?? 0} PD)
        </button>
      </div>

      {loading && (
        <p className="text-xs text-[#535C6E]">
          Actualisation des états opérationnels…
        </p>
      )}

      {/* 1. MAIN COURANTE */}
      {tab === 'main-courante' && mainCourante && (
        <div className="space-y-3">
          {highlightedTarget && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C29B59]/50 bg-[#FAF8F4] px-3.5 py-2 text-xs text-[#141C2F]">
              <span>
                Ligne mise en évidence depuis le Contrôle Caisse :{' '}
                <strong className="text-[#1E2D6B]">
                  Chambre {highlightedTarget.chambre} —{' '}
                  {highlightedTarget.client}
                </strong>
              </span>
              <button
                type="button"
                className="font-medium text-[#535C6E] underline hover:text-[#141C2F]"
                onClick={() => setHighlightedTarget(null)}
              >
                Effacer la sélection
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3.5">
              <p className="text-xs font-medium text-[#535C6E]">
                Chambres actives
              </p>
              <p className="mt-1 text-lg font-semibold text-[#141C2F] tabular-nums">
                {mainCourante.totaux.chambres}{' '}
                <span className="text-xs font-normal text-[#535C6E]">
                  ({mainCourante.totaux.adultes} ad.,{' '}
                  {mainCourante.totaux.enfants} enf.)
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3.5">
              <p className="text-xs font-medium text-[#535C6E]">
                Total TTC Séjours
              </p>
              <p className="mt-1 text-lg font-semibold text-[#141C2F] tabular-nums">
                {mainCourante.totaux.totalTtc.toFixed(2)} MAD
              </p>
            </div>
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3.5">
              <p className="text-xs font-medium text-[#535C6E]">Encaissé</p>
              <p className="mt-1 text-lg font-semibold text-[#166E4D] tabular-nums">
                {mainCourante.totaux.paiements.toFixed(2)} MAD
              </p>
            </div>
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3.5">
              <p className="text-xs font-medium text-[#535C6E]">
                Solde débiteur
              </p>
              <p className="mt-1 text-lg font-semibold text-[#9A742E] tabular-nums">
                {mainCourante.totaux.soldeDu.toFixed(2)} MAD
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[#535C6E] uppercase">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Ch.</th>
                  <th className="px-3 py-2.5 font-semibold">
                    Client / Société
                  </th>
                  <th className="px-3 py-2.5 font-semibold">Formule</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Héb.</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Resto
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Extras
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Taxes
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Total TTC
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">Payé</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Solde dû
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                {mainCourante.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-3 py-6 text-center text-[#535C6E]"
                    >
                      Aucun séjour actif ou en départ sur cette date.
                    </td>
                  </tr>
                ) : (
                  mainCourante.rows.map((r) => {
                    const highlighted = isRowHighlighted(r);
                    return (
                      <tr
                        key={r.stayId}
                        data-highlighted={highlighted ? 'true' : undefined}
                        tabIndex={0}
                        role="button"
                        aria-label={`Voir le détail du séjour chambre ${r.chambre} — ${r.client}`}
                        onClick={() => setSelectedStay(r)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedStay(r);
                          }
                        }}
                        className={`cursor-pointer transition-colors ${
                          highlighted
                            ? 'bg-[#C29B59]/15 ring-1 ring-inset ring-[#C29B59] hover:bg-[#C29B59]/20'
                            : 'hover:bg-[#FAF8F4]/80'
                        }`}
                      >
                        <td className="px-3 py-2 font-semibold text-[#1E2D6B] tabular-nums">
                          <div className="flex items-center gap-1.5">
                            <span>{r.chambre}</span>
                            {highlighted && (
                              <span className="h-2 w-2 rounded-full bg-[#C29B59]" />
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1.5 font-medium text-[#141C2F]">
                            <span>{r.client}</span>
                            {highlighted && (
                              <Badge
                                variant="outline"
                                className="border-[#C29B59] bg-[#FAF8F4] text-[10px] text-[#9A742E]"
                              >
                                Sélectionné
                              </Badge>
                            )}
                          </div>
                          {r.societe && (
                            <div className="text-[11px] text-[#535C6E]">
                              {r.societe}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant="outline"
                            className="border-[#E6E0D4] bg-[#FAF8F4] text-[11px] text-[#141C2F]"
                          >
                            {FORMULE_COURT[r.formule] ?? r.formule}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.hebergement.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.restauration.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.extras.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {r.taxes.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {r.totalTtc.toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#166E4D] tabular-nums">
                          {r.paiements.toFixed(2)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold tabular-nums ${
                            r.soldeDu > 0 ? 'text-[#9A742E]' : 'text-[#166E4D]'
                          }`}
                        >
                          {r.soldeDu.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-[#535C6E]">
            Cliquez sur une ligne de séjour pour consulter la fiche
            justificative détaillée.
          </p>
        </div>
      )}

      {/* 2. CONTRÔLE DE CAISSE (Z-CAISSE) */}
      {tab === 'caisse' && cashier && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-[#1E2D6B]/30 bg-[#1E2D6B]/5 p-3.5">
              <p className="text-xs font-medium text-[#1E2D6B]">
                Total Encaissé
              </p>
              <p className="mt-1 text-base font-bold text-[#141C2F] tabular-nums">
                {cashier.totalGeneral.toFixed(2)} MAD
              </p>
              <p className="text-[11px] text-[#535C6E] tabular-nums">
                {cashier.nbTransactions} opération(s)
              </p>
            </div>
            {cashier.parMoyen.map((m) => (
              <div
                key={m.moyen}
                className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3.5"
              >
                <p className="text-xs font-medium text-[#535C6E]">
                  {MOYEN_LABEL[m.moyen] ?? m.moyen}
                </p>
                <p className="mt-1 text-base font-semibold text-[#141C2F] tabular-nums">
                  {m.total.toFixed(2)} MAD
                </p>
                <p className="text-[11px] text-[#535C6E] tabular-nums">
                  {m.count} règlement(s)
                </p>
              </div>
            ))}
          </div>

          {/* Tableau par caissier */}
          <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[#535C6E] uppercase">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Caissier</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Ops</th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Espèces
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Carte
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Virement
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Chèque
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold">
                    Total MAD
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                {cashier.parCaissier.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-[#535C6E]"
                    >
                      Aucun encaissement enregistré sur cette période.
                    </td>
                  </tr>
                ) : (
                  cashier.parCaissier.map((c) => (
                    <tr
                      key={c.email ?? c.caissier}
                      className="transition-colors hover:bg-[#FAF8F4]/60"
                    >
                      <td className="px-3 py-2 font-medium">{c.caissier}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {c.count}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {c.especes.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {c.carte.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {c.virement.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {c.cheque.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-[#1E2D6B] tabular-nums">
                        {c.total.toFixed(2)} MAD
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Détail des encaissements — lignes cliquables pour justificatif */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif text-sm font-semibold text-[#141C2F]">
                Journal des encaissements ({cashier.encaissements.length})
              </h3>
              <span className="text-[11px] text-[#535C6E]">
                Cliquez sur un règlement client pour ouvrir le justificatif
                complet
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[#535C6E] uppercase">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">
                      Date &amp; Heure
                    </th>
                    <th className="px-3 py-2.5 font-semibold">Client</th>
                    <th className="px-3 py-2.5 font-semibold">Chambre</th>
                    <th className="px-3 py-2.5 font-semibold">Facture</th>
                    <th className="px-3 py-2.5 font-semibold">Moyen</th>
                    <th className="px-3 py-2.5 font-semibold">Caissier</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Montant
                    </th>
                    <th className="w-10 px-3 py-2.5 text-right font-semibold">
                      <span className="sr-only">Détail</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                  {cashier.encaissements.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-3 py-6 text-center text-[#535C6E]"
                      >
                        Aucun encaissement détaillé sur cette période.
                      </td>
                    </tr>
                  ) : (
                    cashier.encaissements.map((enc) => (
                      <tr
                        key={enc.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`Justificatif encaissement ${enc.client} chambre ${enc.chambre} ${enc.montant.toFixed(2)} MAD`}
                        onClick={() => setSelectedEncaissement(enc)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedEncaissement(enc);
                          }
                        }}
                        className="cursor-pointer transition-colors hover:bg-[#FAF8F4]"
                      >
                        <td className="px-3 py-2 whitespace-nowrap text-[#535C6E] tabular-nums">
                          {formatDateTime(enc.date)}
                        </td>
                        <td className="px-3 py-2 font-medium text-[#141C2F]">
                          {enc.client}
                        </td>
                        <td className="px-3 py-2 font-semibold text-[#1E2D6B] tabular-nums">
                          {enc.chambre}
                        </td>
                        <td className="px-3 py-2 text-[#535C6E] tabular-nums">
                          {enc.facture ?? '—'}
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant="outline"
                            className="border-[#E6E0D4] bg-[#FAF8F4] text-[11px] text-[#141C2F]"
                          >
                            {MOYEN_LABEL[enc.moyen] ?? enc.moyen}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-[#535C6E]">
                          {enc.caissier}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[#166E4D] tabular-nums">
                          {enc.montant.toFixed(2)} MAD
                        </td>
                        <td className="px-3 py-2 text-right text-[#1E2D6B]">
                          <Eye className="inline h-3.5 w-3.5" />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. PRÉPARATION RESTAURANT */}
      {tab === 'restaurant' && restoPrep && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3.5">
              <p className="text-xs font-medium text-[#535C6E]">
                Petits-déjeuners
              </p>
              <p className="mt-1 text-2xl font-semibold text-[#141C2F] tabular-nums">
                {restoPrep.totaux.petitDejeuner}
              </p>
            </div>
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3.5">
              <p className="text-xs font-medium text-[#535C6E]">
                Déjeuners (PC)
              </p>
              <p className="mt-1 text-2xl font-semibold text-[#141C2F] tabular-nums">
                {restoPrep.totaux.dejeuner}
              </p>
            </div>
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3.5">
              <p className="text-xs font-medium text-[#535C6E]">
                Dîners (DP / PC)
              </p>
              <p className="mt-1 text-2xl font-semibold text-[#141C2F] tabular-nums">
                {restoPrep.totaux.diner}
              </p>
            </div>
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3.5">
              <p className="text-xs font-medium text-[#535C6E]">
                Clients présents
              </p>
              <p className="mt-1 text-lg font-semibold text-[#141C2F] tabular-nums">
                {restoPrep.totaux.couvertsTotal}{' '}
                <span className="text-xs font-normal text-[#535C6E]">
                  ({restoPrep.totaux.adultes} ad., {restoPrep.totaux.enfants}{' '}
                  enf.)
                </span>
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E6E0D4]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E0D4] bg-[#FAF8F4] text-[#535C6E] uppercase">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Chambre</th>
                  <th className="px-3 py-2.5 font-semibold">Client</th>
                  <th className="px-3 py-2.5 font-semibold">Formule</th>
                  <th className="px-3 py-2.5 text-center font-semibold">
                    Couverts
                  </th>
                  <th className="px-3 py-2.5 text-center font-semibold">
                    Petit-déj.
                  </th>
                  <th className="px-3 py-2.5 text-center font-semibold">
                    Déjeuner
                  </th>
                  <th className="px-3 py-2.5 text-center font-semibold">
                    Dîner
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E0D4]/70 text-[#141C2F]">
                {restoPrep.chambres.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-[#535C6E]"
                    >
                      Aucune chambre en séjour actif.
                    </td>
                  </tr>
                ) : (
                  restoPrep.chambres.map((ch) => (
                    <tr
                      key={ch.stayId}
                      className="transition-colors hover:bg-[#FAF8F4]/60"
                    >
                      <td className="px-3 py-2 font-semibold text-[#1E2D6B] tabular-nums">
                        {ch.chambre}
                      </td>
                      <td className="px-3 py-2 font-medium">{ch.client}</td>
                      <td className="px-3 py-2">
                        <Badge
                          variant="outline"
                          className="border-[#E6E0D4] bg-[#FAF8F4] text-[11px] text-[#141C2F]"
                        >
                          {FORMULE_COURT[ch.formule] ?? ch.formule}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-center tabular-nums">
                        {ch.couverts} ({ch.adultes}A/{ch.enfants}E)
                      </td>
                      <td className="px-3 py-2 text-center font-semibold text-[#166E4D]">
                        {ch.petitDejeuner ? '✓' : '—'}
                      </td>
                      <td className="px-3 py-2 text-center font-semibold text-[#166E4D]">
                        {ch.dejeuner ? '✓' : '—'}
                      </td>
                      <td className="px-3 py-2 text-center font-semibold text-[#166E4D]">
                        {ch.diner ? '✓' : '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modale Justificatif Encaissement (Contrôle Caisse) */}
      <FormModal
        open={selectedEncaissement !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedEncaissement(null);
        }}
        size="lg"
        title={
          selectedEncaissement
            ? `Justificatif d'encaissement #${selectedEncaissement.id}`
            : "Justificatif d'encaissement"
        }
        description="Détail complet du règlement constaté en caisse et rapprochement Main Courante."
        footer={
          selectedEncaissement ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedEncaissement(null)}
              >
                Fermer
              </Button>
              <Button
                type="button"
                variant="default"
                className="bg-[#1E2D6B] text-white hover:bg-[#1E2D6B]/90"
                onClick={() => handleJumpToMainCourante(selectedEncaissement)}
              >
                Voir dans la Main Courante
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            </>
          ) : undefined
        }
      >
        {selectedEncaissement && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E2D6B]/20 bg-[#1E2D6B]/[0.04] px-4 py-3">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
                  Montant encaissé
                </p>
                <p className="font-serif text-2xl font-semibold text-[#166E4D] tabular-nums">
                  {selectedEncaissement.montant.toFixed(2)} MAD
                </p>
              </div>
              <Badge
                variant="outline"
                className="border-[#C29B59]/60 bg-white px-3 py-1 text-xs font-semibold text-[#1E2D6B]"
              >
                {MOYEN_LABEL[selectedEncaissement.moyen] ??
                  selectedEncaissement.moyen}
              </Badge>
            </div>

            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4]/60 px-3.5 py-2.5">
                <dt className="text-[11px] text-[#535C6E]">Client</dt>
                <dd className="mt-0.5 font-semibold text-[#141C2F]">
                  {selectedEncaissement.client}
                </dd>
              </div>
              <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4]/60 px-3.5 py-2.5">
                <dt className="text-[11px] text-[#535C6E]">Chambre</dt>
                <dd className="mt-0.5 font-semibold text-[#1E2D6B] tabular-nums">
                  Chambre {selectedEncaissement.chambre}
                </dd>
              </div>
              <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4]/60 px-3.5 py-2.5">
                <dt className="text-[11px] text-[#535C6E]">
                  Référence facture / séjour
                </dt>
                <dd className="mt-0.5 font-semibold text-[#141C2F] tabular-nums">
                  {selectedEncaissement.facture ??
                    (matchedStayForEncaissement
                      ? `Séjour #${matchedStayForEncaissement.stayId}`
                      : 'Non facturé')}
                </dd>
              </div>
              <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4]/60 px-3.5 py-2.5">
                <dt className="text-[11px] text-[#535C6E]">
                  Caissier &amp; horodatage
                </dt>
                <dd className="mt-0.5 font-medium text-[#141C2F] tabular-nums">
                  {selectedEncaissement.caissier} ·{' '}
                  {formatDateTime(selectedEncaissement.date)}
                </dd>
              </div>
            </dl>

            {matchedStayForEncaissement ? (
              <div className="space-y-2 rounded-xl border border-[#E6E0D4] bg-white p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#141C2F]">
                    Prestations &amp; ventilation séjour (Main Courante)
                  </span>
                  <span className="text-[#535C6E]">
                    {FORMULE_LABEL[matchedStayForEncaissement.formule] ??
                      matchedStayForEncaissement.formule}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded-lg bg-[#FAF8F4] px-2.5 py-1.5">
                    <span className="block text-[10px] text-[#535C6E]">
                      Hébergement
                    </span>
                    <span className="font-semibold tabular-nums">
                      {matchedStayForEncaissement.hebergement.toFixed(2)} MAD
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] px-2.5 py-1.5">
                    <span className="block text-[10px] text-[#535C6E]">
                      Restauration
                    </span>
                    <span className="font-semibold tabular-nums">
                      {matchedStayForEncaissement.restauration.toFixed(2)} MAD
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] px-2.5 py-1.5">
                    <span className="block text-[10px] text-[#535C6E]">
                      Extras &amp; Taxes
                    </span>
                    <span className="font-semibold tabular-nums">
                      {(
                        matchedStayForEncaissement.extras +
                        matchedStayForEncaissement.taxes
                      ).toFixed(2)}{' '}
                      MAD
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#FAF8F4] px-2.5 py-1.5">
                    <span className="block text-[10px] text-[#535C6E]">
                      Solde restant
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        matchedStayForEncaissement.soldeDu > 0
                          ? 'text-[#9A742E]'
                          : 'text-[#166E4D]'
                      }`}
                    >
                      {matchedStayForEncaissement.soldeDu.toFixed(2)} MAD
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/60 px-3.5 py-2.5 text-xs text-[#535C6E]">
                Règlement rattaché à la chambre {selectedEncaissement.chambre} (
                {selectedEncaissement.client}). Cliquez sur « Voir dans la Main
                Courante » pour vérifier la position du séjour.
              </p>
            )}
          </div>
        )}
      </FormModal>

      {/* Modale Justificatif Séjour (Main Courante) */}
      <FormModal
        open={selectedStay !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedStay(null);
        }}
        size="lg"
        title={
          selectedStay
            ? `Fiche Main Courante — Chambre ${selectedStay.chambre}`
            : 'Fiche Main Courante'
        }
        description={
          selectedStay
            ? `${selectedStay.client}${selectedStay.societe ? ` · ${selectedStay.societe}` : ''} — Séjour #${selectedStay.stayId}`
            : undefined
        }
        cancelLabel="Fermer"
      >
        {selectedStay && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4]/70 px-3 py-2">
                <span className="block text-[10px] text-[#535C6E] uppercase">
                  Formule &amp; Catégorie
                </span>
                <span className="font-semibold text-[#141C2F]">
                  {FORMULE_LABEL[selectedStay.formule] ?? selectedStay.formule}{' '}
                  · {selectedStay.categorie}
                </span>
              </div>
              <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4]/70 px-3 py-2">
                <span className="block text-[10px] text-[#535C6E] uppercase">
                  Dates séjour
                </span>
                <span className="font-semibold text-[#141C2F] tabular-nums">
                  {selectedStay.dateCheckin.slice(0, 10)} →{' '}
                  {selectedStay.dateCheckoutPrevue.slice(0, 10)}
                </span>
              </div>
              <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4]/70 px-3 py-2">
                <span className="block text-[10px] text-[#535C6E] uppercase">
                  Occupants
                </span>
                <span className="font-semibold text-[#141C2F] tabular-nums">
                  {selectedStay.adultes} adulte(s), {selectedStay.enfants}{' '}
                  enfant(s)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-[#E6E0D4] bg-white px-3 py-2">
                <span className="block text-[10px] text-[#535C6E]">
                  Hébergement
                </span>
                <span className="font-semibold tabular-nums">
                  {selectedStay.hebergement.toFixed(2)} MAD
                </span>
              </div>
              <div className="rounded-lg border border-[#E6E0D4] bg-white px-3 py-2">
                <span className="block text-[10px] text-[#535C6E]">
                  Restauration
                </span>
                <span className="font-semibold tabular-nums">
                  {selectedStay.restauration.toFixed(2)} MAD
                </span>
              </div>
              <div className="rounded-lg border border-[#E6E0D4] bg-white px-3 py-2">
                <span className="block text-[10px] text-[#535C6E]">Extras</span>
                <span className="font-semibold tabular-nums">
                  {selectedStay.extras.toFixed(2)} MAD
                </span>
              </div>
              <div className="rounded-lg border border-[#E6E0D4] bg-white px-3 py-2">
                <span className="block text-[10px] text-[#535C6E]">Taxes</span>
                <span className="font-semibold tabular-nums">
                  {selectedStay.taxes.toFixed(2)} MAD
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-[#1E2D6B]/20 bg-[#FAF8F4] p-3">
              <div>
                <span className="block text-[10px] text-[#535C6E] uppercase">
                  Total TTC
                </span>
                <span className="text-sm font-bold text-[#141C2F] tabular-nums">
                  {selectedStay.totalTtc.toFixed(2)} MAD
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#535C6E] uppercase">
                  Encaissé
                </span>
                <span className="text-sm font-bold text-[#166E4D] tabular-nums">
                  {selectedStay.paiements.toFixed(2)} MAD
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-[#535C6E] uppercase">
                  Solde dû
                </span>
                <span
                  className={`text-sm font-bold tabular-nums ${
                    selectedStay.soldeDu > 0
                      ? 'text-[#9A742E]'
                      : 'text-[#166E4D]'
                  }`}
                >
                  {selectedStay.soldeDu.toFixed(2)} MAD
                </span>
              </div>
            </div>

            {linkedEncaissementsForStay.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-[#141C2F]">
                  Règlements enregistrés ({linkedEncaissementsForStay.length})
                </p>
                <div className="divide-y divide-[#E6E0D4]/70 rounded-xl border border-[#E6E0D4]">
                  {linkedEncaissementsForStay.map((enc) => (
                    <div
                      key={enc.id}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <div>
                        <span className="font-medium text-[#141C2F]">
                          {MOYEN_LABEL[enc.moyen] ?? enc.moyen}
                        </span>{' '}
                        <span className="text-[#535C6E]">
                          · {enc.caissier} ({formatDateTime(enc.date)})
                        </span>
                      </div>
                      <span className="font-semibold text-[#166E4D] tabular-nums">
                        {enc.montant.toFixed(2)} MAD
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </FormModal>
    </section>
  );
}
