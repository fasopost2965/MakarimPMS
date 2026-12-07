import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  Download,
  Printer,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  exportDgiJournal,
  getCashierControl,
  getMainCourante,
  getRestaurantPrep,
} from '../api';
import type {
  CashierControlReport,
  MainCouranteReport,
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

      {/* Onglets */}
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
                  mainCourante.rows.map((r) => (
                    <tr
                      key={r.stayId}
                      className="transition-colors hover:bg-[#FAF8F4]/60"
                    >
                      <td className="px-3 py-2 font-semibold text-[#1E2D6B] tabular-nums">
                        {r.chambre}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-[#141C2F]">
                          {r.client}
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
                  ))
                )}
              </tbody>
            </table>
          </div>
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
    </section>
  );
}
