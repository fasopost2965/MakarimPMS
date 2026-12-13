import { useState } from 'react';
import { FormModal } from '@/components/ui/form-modal';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import type { Room } from '../../reservations/types';

interface Props {
  room: Room | null;
  onClose: () => void;
  onConfirm: (roomId: number, motif: string) => void;
  submitting: boolean;
}

export function HousekeepingTaskCreateDialog({
  room,
  onClose,
  onConfirm,
  submitting,
}: Props) {
  const [motif, setMotif] = useState('');

  const isValid = motif.trim().length >= 10;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValid || !room) return;
    onConfirm(room.id, motif.trim());
  }

  function handleOpenChange(next: boolean) {
    if (!next && !submitting) {
      setMotif('');
      onClose();
    }
  }

  return (
    <FormModal
      open={room !== null}
      onOpenChange={handleOpenChange}
      title="Créer une tâche de ménage"
      onSubmit={handleSubmit}
      submitLabel="Créer la tâche"
      submitting={submitting}
      submittingLabel="Création…"
      submitDisabled={!isValid}
      submitDisabledReason="Saisissez un motif d’au moins 10 caractères"
    >
      <div className="grid gap-2">
        <Label>Chambre</Label>
        <Input value={room ? room.numero : ''} disabled />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="create-reason">Motif (minimum 10 caractères)</Label>
        <Input
          id="create-reason"
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          disabled={submitting}
        />
      </div>
    </FormModal>
  );
}
