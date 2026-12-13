import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DiffViewer } from './diff-viewer';

describe('DiffViewer — CH-032 (composant partagé, dette Lot 0)', () => {
  it('affiche les valeurs avant/après pour chaque champ modifié', () => {
    render(
      <DiffViewer
        before={{ statut: 'EMISE', montantTotal: '450.00' }}
        after={{ statut: 'ANNULEE_PAR_AVOIR', montantTotal: '450.00' }}
      />,
    );

    expect(screen.getByText('statut')).toBeInTheDocument();
    expect(screen.getByText('EMISE')).toBeInTheDocument();
    expect(screen.getByText('ANNULEE_PAR_AVOIR')).toBeInTheDocument();
    expect(screen.getAllByText('450.00')).toHaveLength(2);
  });

  it("détecte un champ ajouté (absent du côté 'avant')", () => {
    render(<DiffViewer before={{ a: '1' }} after={{ a: '1', b: '2' }} />);
    expect(screen.getByText('b')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('se replie sur un affichage brut si avant/après ne sont pas des objets', () => {
    render(<DiffViewer before="ancienne-valeur" after="nouvelle-valeur" />);
    expect(screen.getByText('ancienne-valeur')).toBeInTheDocument();
    expect(screen.getByText('nouvelle-valeur')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('applique fieldLabels, formate les booléens en Oui/Non et masque les data URI image', () => {
    render(
      <DiffViewer
        before={{
          actif: false,
          logoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUA',
          businessDate: '2026-12-07',
        }}
        after={{
          actif: true,
          logoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD',
          businessDate: '2026-12-08',
        }}
        fieldLabels={{
          actif: 'Actif',
          logoUrl: "Logo de l'hôtel",
          businessDate: 'Date comptable',
        }}
      />,
    );

    expect(screen.getByText('Actif')).toBeInTheDocument();
    expect(screen.getByText("Logo de l'hôtel")).toBeInTheDocument();
    expect(screen.getByText('Date comptable')).toBeInTheDocument();
    expect(screen.getByText('Non')).toBeInTheDocument();
    expect(screen.getByText('Oui')).toBeInTheDocument();
    expect(screen.getAllByText('Image téléversée')).toHaveLength(2);
    expect(screen.getByText('07/12/2026')).toBeInTheDocument();
    expect(screen.getByText('08/12/2026')).toBeInTheDocument();
  });
});
