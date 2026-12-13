import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../api', () => ({
  getPoliceRecord: vi.fn(),
  upsertPoliceRecord: vi.fn(),
  downloadPoliceRecordPdf: vi.fn(),
  downloadPoliceRecordCsv: vi.fn(),
  listPoliceRecords: vi.fn(),
  addCoOccupantPoliceRecord: vi.fn(),
  deletePoliceRecord: vi.fn(),
  getSelfCheckinPending: vi.fn(),
}));

import { PoliceRecordForm } from './PoliceRecordForm';
import {
  downloadPoliceRecordCsv,
  downloadPoliceRecordPdf,
  getPoliceRecord,
  listPoliceRecords,
  upsertPoliceRecord,
} from '../api';
import type { PoliceRecord } from '../types';

const SAMPLE_RECORD: PoliceRecord = {
  id: 10,
  stayId: 42,
  guestId: 7,
  estPrincipal: true,
  typeOccupant: 'ADULTE',
  nomComplet: 'Youssef Benali',
  numeroPiece: 'L123456',
  typePiece: 'CIN',
  nationalite: 'Marocaine',
  dateNaissance: '1988-05-14T00:00:00.000Z',
  paysProvenance: 'Maroc',
  villeProvenance: 'Casablanca',
  paysDestination: 'Maroc',
  villeDestination: 'Tétouan',
  dateArrivee: '2026-07-01T14:00:00.000Z',
  dateDepart: '2026-07-04T12:00:00.000Z',
  createdAt: '2026-07-01T14:05:00.000Z',
  updatedAt: '2026-07-01T14:05:00.000Z',
};

describe('PoliceRecordForm — Fiche Individuelle de Police DGSN', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listPoliceRecords).mockResolvedValue([]);
  });

  it('affiche une erreur par champ obligatoire manquant à la soumission, sans appeler l’API', async () => {
    vi.mocked(getPoliceRecord).mockResolvedValue(null);
    render(<PoliceRecordForm stayId={1} reservationId={null} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/Numéro de pièce/)).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Enregistrer la fiche' }),
    );

    expect(
      await screen.findByText('Le numéro de pièce est obligatoire.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('La nationalité est obligatoire.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('La date de naissance est obligatoire.'),
    ).toBeInTheDocument();
    expect(upsertPoliceRecord).not.toHaveBeenCalled();
  });

  it("efface l'erreur d'un champ dès qu'il est renseigné, sans toucher aux autres", async () => {
    vi.mocked(getPoliceRecord).mockResolvedValue(null);
    render(<PoliceRecordForm stayId={1} reservationId={null} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/Numéro de pièce/)).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Enregistrer la fiche' }),
    );
    expect(
      await screen.findByText('Le numéro de pièce est obligatoire.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Numéro de pièce/), {
      target: { value: 'AB123456' },
    });

    expect(
      screen.queryByText('Le numéro de pièce est obligatoire.'),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText('La nationalité est obligatoire.'),
    ).toBeInTheDocument();
  });

  it('propose des sélecteurs déroulants Pays & Nationalités avec Maroc en tête et préserve une valeur personnalisée existante', async () => {
    vi.mocked(getPoliceRecord).mockResolvedValue({
      ...SAMPLE_RECORD,
      nationalite: 'Andalouse-Legacy',
      paysProvenance: 'Territoire-Custom',
    });
    render(<PoliceRecordForm stayId={42} reservationId={null} />);

    const natSelect = (await screen.findByLabelText(
      /Nationalité/,
    )) as HTMLSelectElement;
    expect(natSelect.tagName).toBe('SELECT');
    expect(natSelect.value).toBe('Andalouse-Legacy');

    const provSelect = screen.getByLabelText(
      /Pays de provenance/,
    ) as HTMLSelectElement;
    expect(provSelect.tagName).toBe('SELECT');
    expect(provSelect.value).toBe('Territoire-Custom');

    const destSelect = screen.getByLabelText(
      /Pays de destination/,
    ) as HTMLSelectElement;
    expect(destSelect.tagName).toBe('SELECT');
    expect(destSelect.value).toBe('Maroc');

    // Vérifie la présence des options prioritaires (Maroc / Marocaine, France / Française)
    expect(screen.getAllByText(/Marocaine \(Maroc\)/).length).toBeGreaterThan(
      0,
    );
    expect(screen.getAllByText(/Française \(France\)/).length).toBeGreaterThan(
      0,
    );
  });

  it('affiche le pied de page sticky avec PDF officiel et Exporter CSV actifs quand la fiche est enregistrée', async () => {
    vi.mocked(getPoliceRecord).mockResolvedValue(SAMPLE_RECORD);
    vi.mocked(downloadPoliceRecordPdf).mockResolvedValue(undefined);
    vi.mocked(downloadPoliceRecordCsv).mockResolvedValue(undefined);

    render(<PoliceRecordForm stayId={42} reservationId={null} />);

    const pdfBtn = await screen.findByRole('button', {
      name: /Télécharger PDF \(officiel\)/,
    });
    const csvBtn = screen.getByRole('button', { name: /Exporter CSV/ });

    expect(pdfBtn).not.toBeDisabled();
    expect(csvBtn).not.toBeDisabled();

    fireEvent.click(pdfBtn);
    await waitFor(() => {
      expect(downloadPoliceRecordPdf).toHaveBeenCalledWith(42, undefined);
    });

    fireEvent.click(csvBtn);
    await waitFor(() => {
      expect(downloadPoliceRecordCsv).toHaveBeenCalledWith(42);
    });
  });

  it('soumet correctement le formulaire complet avec sélecteurs déroulants', async () => {
    vi.mocked(getPoliceRecord).mockResolvedValue(null);
    vi.mocked(upsertPoliceRecord).mockResolvedValue(SAMPLE_RECORD);

    render(<PoliceRecordForm stayId={42} reservationId={null} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/Numéro de pièce/)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Nationalité/), {
      target: { value: 'Marocaine' },
    });
    fireEvent.change(screen.getByLabelText(/Date de naissance/), {
      target: { value: '1988-05-14' },
    });
    fireEvent.change(screen.getByLabelText(/Type de pièce/), {
      target: { value: 'CIN' },
    });
    fireEvent.change(screen.getByLabelText(/Numéro de pièce/), {
      target: { value: 'L123456' },
    });
    fireEvent.change(screen.getByLabelText(/Pays de provenance/), {
      target: { value: 'Maroc' },
    });
    fireEvent.change(screen.getByLabelText(/Ville de provenance/), {
      target: { value: 'Casablanca' },
    });
    fireEvent.change(screen.getByLabelText(/Pays de destination/), {
      target: { value: 'Maroc' },
    });
    fireEvent.change(screen.getByLabelText(/Ville de destination/), {
      target: { value: 'Tétouan' },
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'Enregistrer la fiche' }),
    );

    await waitFor(() => {
      expect(upsertPoliceRecord).toHaveBeenCalledWith(42, {
        numeroPiece: 'L123456',
        typePiece: 'CIN',
        nationalite: 'Marocaine',
        dateNaissance: '1988-05-14',
        paysProvenance: 'Maroc',
        villeProvenance: 'Casablanca',
        paysDestination: 'Maroc',
        villeDestination: 'Tétouan',
      });
    });
  });
});
