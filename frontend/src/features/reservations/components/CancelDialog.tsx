import { Alert } from '@/components/ui/alert';
import { FormModal } from '@/components/ui/form-modal';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  MOTIF_PRESETS,
  QuickMotifChips,
} from '@/components/shared/QuickMotifChips';
import type { Reservation } from '../types';

interface Props {
  reservation: Reservation | null;
  motif: string;
  setMotif: (value: string) => void;
  cancelling: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

// DESIGN-007 — extrait tel quel de l'ancien ReservationsCalendarPage.tsx
// (aucun changement de logique) pour être réutilisable depuis Liste,
// Planning et ReservationContextPanel sans le dupliquer trois fois.
export function CancelDialog({
  reservation,
  motif,
  setMotif,
  cancelling,
  error,
  onClose,
  onConfirm,
}: Props) {
  const motifTooShort = motif.trim().length < 3;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (cancelling || motifTooShort) return;
    onConfirm();
  }

  return (
    <FormModal
      open={reservation !== null}
      onOpenChange={(open) => !open && !cancelling && onClose()}
      title="Annuler la réservation"
      onSubmit={handleSubmit}
      cancelLabel="Fermer"
      submitLabel="Confirmer l’annulation"
      submittingLabel="Annulation…"
      submitVariant="destructive"
      submitting={cancelling}
      submitDisabled={motifTooShort}
      submitDisabledReason="Saisissez un motif d’au moins 3 caractères"
      error={error}
    >
      <Alert
        tone="warning"
        title="Action irréversible"
        description={
          reservation
            ? `${reservation.guest.nom} ${reservation.guest.prenom} · chambre ${reservation.room.numero}`
            : undefined
        }
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor="cancel-motif">Motif de l’annulation</Label>
        <QuickMotifChips
          presets={MOTIF_PRESETS.reservationCancel}
          value={motif}
          onSelect={setMotif}
        />
        <Input
          id="cancel-motif"
          value={motif}
          onChange={(event) => setMotif(event.target.value)}
          placeholder="Choisir un motif rapide ci-dessus ou saisir…"
          minLength={3}
          required
          disabled={cancelling}
        />
      </div>
    </FormModal>
  );
}
