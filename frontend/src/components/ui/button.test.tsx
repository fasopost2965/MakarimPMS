import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('rend un bouton primaire plein par défaut avec tabular-nums', () => {
    render(<Button>Enregistrer</Button>);
    const btn = screen.getByRole('button', { name: 'Enregistrer' });
    expect(btn.className).toContain('bg-primary');
    expect(btn.className).toContain('text-primary-foreground');
    expect(btn.className).toContain('tabular-nums');
  });

  it('rend un bouton destructif saturé', () => {
    render(<Button variant="destructive">Supprimer</Button>);
    const btn = screen.getByRole('button', { name: 'Supprimer' });
    expect(btn.className).toContain('bg-destructive');
    expect(btn.className).toContain('text-white');
    expect(btn.className).not.toContain('bg-destructive/10');
  });

  it('expose la raison de désactivation sans démonter le nœud DOM lors de la réactivation', () => {
    const { rerender } = render(
      <Button disabled disabledReason="Motif d'au moins 10 caractères requis">
        Valider
      </Button>,
    );
    const btn = screen.getByRole('button', { name: 'Valider' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute(
      'title',
      "Motif d'au moins 10 caractères requis",
    );
    expect(btn).toHaveAttribute(
      'data-disabled-reason',
      "Motif d'au moins 10 caractères requis",
    );
    expect(btn).toHaveAttribute(
      'aria-description',
      "Motif d'au moins 10 caractères requis",
    );

    rerender(<Button disabled={false}>Valider</Button>);
    expect(btn).toBeEnabled();
    expect(btn).not.toHaveAttribute('data-disabled-reason');
  });

  it('n’expose pas data-disabled-reason lorsque le bouton est actif', () => {
    render(
      <Button disabledReason="Raison ignorée si actif">Valider</Button>,
    );
    const btn = screen.getByRole('button', { name: 'Valider' });
    expect(btn).not.toHaveAttribute('data-disabled-reason');
  });
});
