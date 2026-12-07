import { useState } from 'react';
import { FormModal } from '@/components/ui/form-modal';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  MOTIF_PRESETS,
  QuickMotifChips,
} from '@/components/shared/QuickMotifChips';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  confirmLabel: string;
  confirmVariant?: 'default' | 'destructive';
  onConfirm: (motif: string) => void;
  submitting: boolean;
  // Erreur serveur de l'action en cours : affichée DANS la fenêtre, jamais
  // derrière elle (la fenêtre modale masque le reste de la page).
  actionError?: string | null;
  // Raison pour laquelle l'action est impossible pour cet utilisateur : le
  // bouton est désactivé et la raison est affichée (au lieu d'un refus serveur).
  blockedReason?: string | null;
}

export function HousekeepingReasonDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  confirmVariant = 'default',
  onConfirm,
  submitting,
  actionError,
  blockedReason,
}: Props) {
  const [motif, setMotif] = useState('');

  const isValid = motif.trim().length >= 3 && !blockedReason;
  const submitDisabledReason = blockedReason
    ? blockedReason
    : motif.trim().length < 3
      ? 'Saisissez un motif d’au moins 3 caractères'
      : undefined;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValid) return;
    onConfirm(motif.trim());
  }

  function handleOpenChange(next: boolean) {
    if (!next && !submitting) {
      setMotif('');
      onClose();
    }
  }

  return (
    <FormModal
      open={open}
      onOpenChange={handleOpenChange}
      title={title}
      description={description}
      onSubmit={handleSubmit}
      submitLabel={confirmLabel}
      submitVariant={confirmVariant}
      submitting={submitting}
      submittingLabel="Validation…"
      submitDisabled={!isValid}
      submitDisabledReason={submitDisabledReason}
      error={actionError}
    >
      {blockedReason && (
        <p role="alert" className="text-sm font-medium text-amber-700">
          {blockedReason}
        </p>
      )}
      <div className="grid gap-2">
        <Label htmlFor="reason">Motif</Label>
        <QuickMotifChips
          presets={MOTIF_PRESETS.housekeeping}
          value={motif}
          onSelect={setMotif}
        />
        <Input
          id="reason"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          placeholder="Choisir un motif rapide ou saisir…"
          disabled={submitting}
        />
      </div>
    </FormModal>
  );
}
