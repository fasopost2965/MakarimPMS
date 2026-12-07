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
    setExportingDgi(true);
    try {
      await exportDgiJournal(dateDebut, dateFin);
    } finally {
      setExportingDgi(false);
    }
  }

  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-base font-semibold tracking-tight text-[#141C2F]">
            États d&apos;exploitation &amp; Contrôle Caisse
          </h2>
          <p className="text-xs text-muted-foreground">
            Main courante journalière, réconciliation Z-caisse par moyen et
            caissier, préparation cuisine et export comptable DGI complet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => window.print()}
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Imprimer
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleExportDgi()}
            disabled={exportingDgi || !dateDebut || !dateFin}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            {exportingDgi ? 'Export DGI…' : 'Export Comptable DGI (CSV)'}
          </Button>
        </div>
      </div>

      {/* Onglets */}
      <div className="flex flex-wrap items-center gap-2 border-b">
        <button
          type="button"
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
            tab === 'main-courante'
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
          onClick={() => setTab('main-courante')}
        >
          <ClipboardList className="h-4 w-4" />
          Main Courante ({mainCourante?.totaux.chambres ?? 0})
        </button>
        <button
          type="button"
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
            tab === 'caisse'
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
          onClick={() => setTab('caisse')}
        >
          <Wallet className="h-4 w-4" />
          Contrôle Caisse ({cashier?.nbTransactions ?? 0})
        </button>
        <button
          type="button"
          className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
            tab === 'restaurant'
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
          onClick={() => setTab('restaurant')}
        >
          <UtensilsCrossed className="h-4 w-4" />
          Préparation Restaurant ({restoPrep?.totaux.petitDejeuner ?? 0} PD)
        </button>
      </div>

      {loading && (
        <p className="text-xs text-muted-foreground">
          Actualisation des états opérationnels…
        </p>
      )}

      {/* 1. MAIN COURANTE */}
      {tab === 'main-courante' && mainCourante && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Chambres actives</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {mainCourante.totaux.chambres}{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  ({mainCourante.totaux.adultes} ad., {mainCourante.totaux.enfants} enf.)
                </span>
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Total TTC Séjours</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums">
                {mainCourante.totaux.totalTtc.toFixed(2)} MAD
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Encaissé</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-emerald-700">
                {mainCourante.totaux.paiements.toFixed(2)} MAD
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Solde débiteur</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-700">
                {mainCourante.totaux.soldeDu.toFixed(2)} MAD
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Ch.</th>
                  <th className="px-3 py-2">Client / Société</th>
                  <th className="px-3 py-2">Formule</th>
                  <th className="px-3 py-2 text-right">Héb.</th>
                  <th className="px-3 py-2 text-right">Resto</th>
                  <th className="px-3 py-2 text-right">Extras</th>
                  <th className="px-3 py-2 text-right">Taxes</th>
                  <th className="px-3 py-2 text-right">Total TTC</th>
                  <th className="px-3 py-2 text-right">Payé</th>
                  <th className="px-3 py-2 text-right">Solde dû</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {mainCourante.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-3 py-6 text-center text-muted-foreground"
                    >
                      Aucun séjour actif ou en départ sur cette date.
                    </td>
                  </tr>
                ) : (
                  mainCourante.rows.map((r) => (
                    <tr key={r.stayId}>
                      <td className="px-3 py-2 font-mono font-semibold">
                        {r.chambre}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{r.client}</div>
                        {r.societe && (
                          <div className="text-[11px] text-muted-foreground">
                            {r.societe}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <Badge variant="outline" className="text-[11px]">
                          {FORMULE_COURT[r.formule] ?? r.formule}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.hebergement.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.restauration.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.extras.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.taxes.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
                        {r.totalTtc.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-700">
                        {r.paiements.toFixed(2)}
                      </td>
                      <td
                        className={`px-3 py-2 text-right font-mono font-semibold tabular-nums ${
                          r.soldeDu > 0 ? 'text-amber-700' : 'text-emerald-700'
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
            <div className="rounded-lg border bg-primary/5 p-3">
              <p className="text-xs text-muted-foreground">Total Encaissé</p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums">
                {cashier.totalGeneral.toFixed(2)} MAD
              </p>
              <p className="text-[11px] text-muted-foreground">
                {cashier.nbTransactions} opération(s)
              </p>
            </div>
            {cashier.parMoyen.map((m) => (
              <div key={m.moyen} className="rounded-lg border bg-muted/20 p-3">
                <p className="text-xs text-muted-foreground">
                  {MOYEN_LABEL[m.moyen] ?? m.moyen}
                </p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums">
                  {m.total.toFixed(2)} MAD
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {m.count} règlement(s)
                </p>
              </div>
            ))}
          </div>

          {/* Tableau par caissier */}
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Caissier</th>
                  <th className="px-3 py-2 text-right">Ops</th>
                  <th className="px-3 py-2 text-right">Espèces</th>
                  <th className="px-3 py-2 text-right">Carte</th>
                  <th className="px-3 py-2 text-right">Virement</th>
                  <th className="px-3 py-2 text-right">Chèque</th>
                  <th className="px-3 py-2 text-right">Total MAD</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {cashier.parCaissier.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-muted-foreground"
                    >
                      Aucun encaissement enregistré sur cette période.
                    </td>
                  </tr>
                ) : (
                  cashier.parCaissier.map((c) => (
                    <tr key={c.email ?? c.caissier}>
                      <td className="px-3 py-2 font-medium">{c.caissier}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {c.count}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {c.especes.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {c.carte.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {c.virement.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {c.cheque.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums">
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
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Petits-déjeuners</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums">
                {restoPrep.totaux.petitDejeuner}
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Déjeuners (PC)</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums">
                {restoPrep.totaux.dejeuner}
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Dîners (DP / PC)</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums">
                {restoPrep.totaux.diner}
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 p-3">
              <p className="text-xs text-muted-foreground">Clients présents</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">
                {restoPrep.totaux.couvertsTotal}{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  ({restoPrep.totaux.adultes} ad., {restoPrep.totaux.enfants} enf.)
                </span>
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Chambre</th>
                  <th className="px-3 py-2">Client</th>
                  <th className="px-3 py-2">Formule</th>
                  <th className="px-3 py-2 text-center">Couverts</th>
                  <th className="px-3 py-2 text-center">Petit-déj.</th>
                  <th className="px-3 py-2 text-center">Déjeuner</th>
                  <th className="px-3 py-2 text-center">Dîner</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {restoPrep.chambres.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-6 text-center text-muted-foreground"
                    >
                      Aucune chambre en séjour actif.
                    </td>
                  </tr>
                ) : (
                  restoPrep.chambres.map((ch) => (
                    <tr key={ch.stayId}>
                      <td className="px-3 py-2 font-mono font-semibold">
                        {ch.chambre}
                      </td>
                      <td className="px-3 py-2 font-medium">{ch.client}</td>
                      <td className="px-3 py-2">
                        <Badge variant="outline" className="text-[11px]">
                          {FORMULE_COURT[ch.formule] ?? ch.formule}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-center tabular-nums">
                        {ch.couverts} ({ch.adultes}A/{ch.enfants}E)
                      </td>
                      <td className="px-3 py-2 text-center">
                        {ch.petitDejeuner ? '✓' : '—'}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {ch.dejeuner ? '✓' : '—'}
                      </td>
                      <td className="px-3 py-2 text-center">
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
