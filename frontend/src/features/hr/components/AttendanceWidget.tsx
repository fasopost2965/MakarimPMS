import { useCallback, useEffect, useState } from 'react';
import { Clock, Pause, Play, Square } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  demarrerService,
  mettreEnPause,
  reprendreService,
  statutCourant,
  terminerService,
} from '../api';
import type { StatutCourant } from '../types';

const STATUT_CONFIG: Record<
  StatutCourant['statut'],
  { label: string; variant: 'success' | 'warning' | 'secondary' | 'outline' }
> = {
  NON_DEMARRE: { label: 'Non démarré', variant: 'outline' },
  ACTIF: { label: 'En service', variant: 'success' },
  EN_PAUSE: { label: 'En pause', variant: 'warning' },
  TERMINE: { label: 'Terminé', variant: 'secondary' },
};

// Pointage self-service (ADR-007) — visible en permanence dans la barre de
// navigation pour tout le personnel, pas seulement le rôle RH : chaque
// employé pointe sur sa propre fiche, jamais au nom d'un collègue.
export function AttendanceWidget() {
  const [statut, setStatut] = useState<StatutCourant | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    try {
      setStatut(await statutCourant());
    } catch {
      // Aucune fiche employé active associée à ce compte (ex. Administrateur
      // sans dossier RH) — le widget reste silencieusement masqué.
      setStatut(null);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetch();
  }, [refetch]);

  async function run(action: () => Promise<unknown>) {
    setLoading(true);
    setError(null);
    try {
      await action();
      await refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setLoading(false);
    }
  }

  if (!statut || statut.hasEmployee === false) return null;

  const cfg = STATUT_CONFIG[statut.statut];
  const startedLabel = statut.startedAt
    ? new Date(statut.startedAt).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="flex items-center gap-2 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/90 px-2.5 py-1 text-sm shadow-2xs">
      <Clock className="size-3.5 shrink-0 text-[#C29B59]" aria-hidden="true" />
      <Badge variant={cfg.variant} className="tabular-nums">
        {cfg.label}
        {startedLabel && statut.statut !== 'NON_DEMARRE'
          ? ` · ${startedLabel}`
          : ''}
      </Badge>
      {statut.statut === 'NON_DEMARRE' && (
        <Button
          size="xs"
          disabled={loading}
          disabledReason="Action de pointage en cours…"
          onClick={() => run(demarrerService)}
        >
          <Play className="size-3" />
          Démarrer
        </Button>
      )}
      {statut.statut === 'ACTIF' && (
        <>
          <Button
            size="xs"
            variant="outline"
            disabled={loading}
            disabledReason="Action de pointage en cours…"
            onClick={() => run(mettreEnPause)}
          >
            <Pause className="size-3" />
            Pause
          </Button>
          <Button
            size="xs"
            disabled={loading}
            disabledReason="Action de pointage en cours…"
            onClick={() => run(terminerService)}
          >
            <Square className="size-3" />
            Terminer
          </Button>
        </>
      )}
      {statut.statut === 'EN_PAUSE' && (
        <Button
          size="xs"
          disabled={loading}
          disabledReason="Action de pointage en cours…"
          onClick={() => run(reprendreService)}
        >
          <Play className="size-3" />
          Reprendre
        </Button>
      )}
      {error && (
        <span role="alert" className="text-destructive text-xs font-medium">
          {error}
        </span>
      )}
    </div>
  );
}
