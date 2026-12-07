import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormModal } from './form-modal';

describe('FormModal', () => {
  it('affiche le titre, la description, le corps et déclenche onSubmit', () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const onOpenChange = vi.fn();

    render(
      <FormModal
        open
        onOpenChange={onOpenChange}
        title="Nouvelle réservation"
        description="Renseignez les informations du séjour."
        onSubmit={onSubmit}
        submitLabel="Créer la réservation"
      >
        <input aria-label="Nom" defaultValue="Test" />
      </FormModal>,
    );

    expect(screen.getByText('Nouvelle réservation')).toBeInTheDocument();
    expect(
      screen.getByText('Renseignez les informations du séjour.'),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Créer la réservation' }),
    );
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('affiche le bandeau d’erreur et la raison de désactivation du bouton', () => {
    render(
      <FormModal
        open
        onOpenChange={vi.fn()}
        title="Annuler"
        onSubmit={vi.fn()}
        submitVariant="destructive"
        submitLabel="Confirmer"
        submitDisabled
        submitDisabledReason="Veuillez saisir un motif d'au moins 10 caractères"
        error="Erreur serveur"
      >
        <div>Contenu</div>
      </FormModal>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Erreur serveur');
    const submitBtn = screen.getByRole('button', { name: 'Confirmer' });
    expect(submitBtn).toBeDisabled();
    expect(submitBtn).toHaveAttribute(
      'data-disabled-reason',
      "Veuillez saisir un motif d'au moins 10 caractères",
    );
  });
});
