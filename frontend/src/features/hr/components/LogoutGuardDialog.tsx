import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { mettreEnPause, reprendreService, terminerService } from '../api';
import type { StatutTimeShift } from '../types';

interface Props {
  open: boolean;
  shiftStatut?: StatutTimeShift | null;
  onCancel: () => void;
  onResolved: () => void;
}

// BR-RH-004 (ADR-007 §3.5/§8) : une déconnexion pendant un service actif est
// bloquée — l'employé doit explicitement clôturer ou mettre en pause son
// service avant que le frontend ne détruise la session locale.
// Lot A — déblocage du statut EN_PAUSE (INV-TSH-003 interdit terminerService()
// directement depuis EN_PAUSE : on reprend puis on termine en une action, ou
// on confirme la déconnexion en laissant le service en pause).
export function LogoutGuardDialog({
  open,
  shiftStatut,
  onCancel,
  onResolved,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPaused = shiftStatut === 'EN_PAUSE';

  async function run(action: () => Promise<unknown>) {
    setLoading(true);
    setError(null);
    try {
      await action();
      onResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isPaused ? 'Service en pause' : 'Service en cours'}
          </DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          {isPaused
            ? 'Votre service de pointage est actuellement en pause. Souhaitez-vous le clôturer ou vous déconnecter en le laissant en pause ?'
            : 'Un service de pointage est actif sur ce compte. Clôturez-le ou mettez-le en pause avant de vous déconnecter.'}
        </p>
        {error && <p className="text-destructive text-sm">{error}</p>}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={loading}
          >
            Annuler
          </Button>
          {isPaused ? (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={onResolved}
              >
                Laisser en pause et quitter
              </Button>
              <Button
                type="button"
                disabled={loading}
                onClick={() =>
                  run(async () => {
                    await reprendreService();
                    await terminerService();
                  })
                }
              >
                Reprendre et terminer
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => run(mettreEnPause)}
              >
                Mettre en pause
              </Button>
              <Button
                type="button"
                disabled={loading}
                onClick={() => run(terminerService)}
              >
                Terminer mon service
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
