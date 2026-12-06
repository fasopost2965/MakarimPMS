import { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Trash2, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  addCoOccupantPoliceRecord,
  deletePoliceRecord,
  downloadPoliceRecordPdf,
  getPoliceRecord,
  getSelfCheckinPending,
  listPoliceRecords,
  upsertPoliceRecord,
} from '../api';
import type { PoliceRecord, TypeOccupant, TypePiece } from '../types';

const TYPE_PIECE_LABEL: Record<TypePiece, string> = {
  CIN: 'CIN',
  PASSEPORT: 'Passeport',
  SEJOUR: 'Titre de séjour',
  AUTRE: 'Autre',
};

// Signal de report OCR (CH-068, ScanIdentitePage) — chaque clic sur
// « Reporter dans la fiche de police » crée un nouvel objet (identité
// distincte à chaque report, même si les valeurs sont identiques au
// précédent) pour que l'effet ci-dessous se redéclenche systématiquement.
export interface OcrPrefill {
  numeroPiece: string | null;
  typePiece: TypePiece | null;
  nationalite: string | null;
  dateNaissance: string | null;
}

interface Props {
  stayId: number;
  reservationId: number | null;
  onSaved?: () => void;
  ocrPrefill?: OcrPrefill | null;
}

interface FormState {
  numeroPiece: string;
  typePiece: TypePiece | '';
  nationalite: string;
  dateNaissance: string;
  paysProvenance: string;
  villeProvenance: string;
  paysDestination: string;
  villeDestination: string;
}

const EMPTY_FORM: FormState = {
  numeroPiece: '',
  typePiece: '',
  nationalite: '',
  dateNaissance: '',
  paysProvenance: '',
  villeProvenance: '',
  paysDestination: '',
  villeDestination: '',
};

type FieldErrors = Partial<Record<keyof FormState, string>>;

const REQUIRED_FIELD_LABEL: Record<string, string> = {
  numeroPiece: 'Le numéro de pièce',
  typePiece: 'Le type de pièce',
  nationalite: 'La nationalité',
  dateNaissance: 'La date de naissance',
};

function validateForm(form: FormState): FieldErrors {
  const errors: FieldErrors = {};
  for (const field of Object.keys(
    REQUIRED_FIELD_LABEL,
  ) as (keyof FormState)[]) {
    if (!form[field]) {
      errors[field] = `${REQUIRED_FIELD_LABEL[field]} est obligatoire.`;
    }
  }
  return errors;
}

function formFromRecord(record: PoliceRecord): FormState {
  return {
    numeroPiece: record.numeroPiece,
    typePiece: record.typePiece,
    nationalite: record.nationalite,
    dateNaissance: record.dateNaissance.slice(0, 10),
    paysProvenance: record.paysProvenance ?? '',
    villeProvenance: record.villeProvenance ?? '',
    paysDestination: record.paysDestination ?? '',
    villeDestination: record.villeDestination ?? '',
  };
}

// CH-003 (docs/governance/REGISTRE_CHANTIERS.md) — permet la saisie réelle
// du registre légal de police (obligation DGSN) depuis l'interface. Une
// seule route POST fait à la fois création et mise à jour (contrainte
// @unique(stayId) côté backend), donc ce composant n'a pas de distinction
// explicite "créer" vs "modifier" au niveau de l'appel — seulement au niveau
// de l'affichage (bouton, message).
export function PoliceRecordForm({
  stayId,
  reservationId,
  onSaved,
  ocrPrefill,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [record, setRecord] = useState<PoliceRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [prefilledFromSelfCheckin, setPrefilledFromSelfCheckin] =
    useState(false);
  const [prefilledFromOcr, setPrefilledFromOcr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  // Lot B3 — Co-occupants DGSN (1-to-N)
  const [coOccupants, setCoOccupants] = useState<PoliceRecord[]>([]);
  const [addingCoOcc, setAddingCoOcc] = useState(false);
  const [coOccSaving, setCoOccSaving] = useState(false);
  const [coOccForm, setCoOccForm] = useState<{
    nomComplet: string;
    typeOccupant: TypeOccupant;
    typePiece: TypePiece;
    numeroPiece: string;
    nationalite: string;
    dateNaissance: string;
  }>({
    nomComplet: '',
    typeOccupant: 'ADULTE',
    typePiece: 'CIN',
    numeroPiece: '',
    nationalite: 'Marocaine',
    dateNaissance: '',
  });

  function updateField<K extends keyof FormState>(
    field: K,
    value: FormState[K],
  ) {
    setForm((f) => ({ ...f, [field]: value }));
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setFieldErrors({});
    try {
      const [existing, allRecords] = await Promise.all([
        getPoliceRecord(stayId),
        typeof listPoliceRecords === 'function'
          ? listPoliceRecords(stayId)
          : Promise.resolve([]),
      ]);
      setCoOccupants(
        (allRecords ?? []).filter((r) => r.estPrincipal === false),
      );
      if (existing) {
        setRecord(existing);
        setForm(formFromRecord(existing));
        setPrefilledFromSelfCheckin(false);
        setPrefilledFromOcr(false);
        return;
      }

      setRecord(null);
      // Pré-remplissage F6 uniquement quand rien n'a encore été saisi côté
      // réception, et seulement pour un séjour issu d'une réservation (un
      // walk-in n'a jamais de lien self check-in).
      if (reservationId !== null) {
        const pending = await getSelfCheckinPending(reservationId);
        if (pending) {
          setForm({
            numeroPiece: pending.numeroPiece ?? '',
            typePiece: pending.typePiece ?? '',
            nationalite: '',
            dateNaissance: pending.dateNaissance?.slice(0, 10) ?? '',
            paysProvenance: pending.paysProvenance ?? '',
            villeProvenance: pending.villeProvenance ?? '',
            paysDestination: pending.paysDestination ?? '',
            villeDestination: pending.villeDestination ?? '',
          });
          setPrefilledFromSelfCheckin(true);
          setPrefilledFromOcr(false);
          return;
        }
      }
      setForm(EMPTY_FORM);
      setPrefilledFromSelfCheckin(false);
      setPrefilledFromOcr(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, [stayId, reservationId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  // Un report OCR écrase toujours les champs correspondants (contrairement
  // au pré-remplissage self check-in ci-dessus, déclenché passivement au
  // chargement) — c'est une action explicite de l'utilisateur (clic sur
  // « Reporter »), jamais automatique.
  useEffect(() => {
    if (!ocrPrefill) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm((f) => ({
      ...f,
      numeroPiece: ocrPrefill.numeroPiece || f.numeroPiece,
      typePiece: ocrPrefill.typePiece ?? f.typePiece,
      nationalite: ocrPrefill.nationalite || f.nationalite,
      dateNaissance: ocrPrefill.dateNaissance || f.dateNaissance,
    }));
    setFieldErrors({});
    setPrefilledFromSelfCheckin(false);
    setPrefilledFromOcr(true);
  }, [ocrPrefill]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errors = validateForm(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await upsertPoliceRecord(stayId, {
        numeroPiece: form.numeroPiece,
        // validateForm() ci-dessus garantit déjà typePiece non vide (sinon
        // early return) — TS ne peut pas suivre cette garantie à travers
        // l'appel de fonction, d'où le cast plutôt qu'un vrai risque runtime.
        typePiece: form.typePiece as TypePiece,
        nationalite: form.nationalite,
        dateNaissance: form.dateNaissance,
        paysProvenance: form.paysProvenance || undefined,
        villeProvenance: form.villeProvenance || undefined,
        paysDestination: form.paysDestination || undefined,
        villeDestination: form.villeDestination || undefined,
      });
      setRecord(saved);
      setForm(formFromRecord(saved));
      setPrefilledFromSelfCheckin(false);
      setPrefilledFromOcr(false);
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur d'enregistrement");
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadPdf(recordId?: number) {
    setDownloading(true);
    setError(null);
    try {
      await downloadPoliceRecordPdf(stayId, recordId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de téléchargement');
    } finally {
      setDownloading(false);
    }
  }

  async function handleAddCoOccupant(e: React.FormEvent) {
    e.preventDefault();
    if (
      !coOccForm.nomComplet.trim() ||
      !coOccForm.numeroPiece.trim() ||
      !coOccForm.nationalite.trim() ||
      !coOccForm.dateNaissance
    ) {
      setError(
        'Veuillez renseigner le nom complet, le numéro de pièce, la nationalité et la date de naissance du co-occupant.',
      );
      return;
    }
    setCoOccSaving(true);
    setError(null);
    try {
      await addCoOccupantPoliceRecord(stayId, {
        nomComplet: coOccForm.nomComplet.trim(),
        typeOccupant: coOccForm.typeOccupant,
        typePiece: coOccForm.typePiece,
        numeroPiece: coOccForm.numeroPiece.trim(),
        nationalite: coOccForm.nationalite.trim(),
        dateNaissance: coOccForm.dateNaissance,
        estPrincipal: false,
      });
      setAddingCoOcc(false);
      setCoOccForm({
        nomComplet: '',
        typeOccupant: 'ADULTE',
        typePiece: 'CIN',
        numeroPiece: '',
        nationalite: 'Marocaine',
        dateNaissance: '',
      });
      await load();
      onSaved?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erreur d'ajout du co-occupant",
      );
    } finally {
      setCoOccSaving(false);
    }
  }

  async function handleDeleteCoOccupant(recordId: number) {
    setError(null);
    try {
      await deletePoliceRecord(recordId);
      setCoOccupants((prev) => prev.filter((r) => r.id !== recordId));
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de suppression');
    }
  }

  if (loading) {
    return <p className="text-muted-foreground text-sm">Chargement…</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {!record && (
        <p className="text-warning text-sm">
          Aucune fiche de police enregistrée pour ce séjour — obligation légale
          DGSN.
        </p>
      )}
      {prefilledFromSelfCheckin && (
        <p className="text-muted-foreground text-xs">
          Champs pré-remplis depuis les informations soumises par le client
          (self check-in) — à vérifier avant enregistrement.
        </p>
      )}
      {prefilledFromOcr && (
        <p className="text-muted-foreground text-xs">
          Champs mis à jour depuis la lecture OCR de la pièce — à vérifier avant
          enregistrement.
        </p>
      )}

      <form className="flex flex-col gap-3" onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-2 gap-3">
          <FormField
            id="numeroPiece"
            label="Numéro de pièce"
            required
            error={fieldErrors.numeroPiece}
          >
            <Input
              id="numeroPiece"
              value={form.numeroPiece}
              onChange={(e) => updateField('numeroPiece', e.target.value)}
              aria-invalid={Boolean(fieldErrors.numeroPiece)}
              aria-describedby={
                fieldErrors.numeroPiece ? 'numeroPiece-error' : undefined
              }
            />
          </FormField>

          <FormField
            id="typePiece"
            label="Type de pièce"
            required
            error={fieldErrors.typePiece}
          >
            <Select
              value={form.typePiece}
              onValueChange={(v) =>
                updateField('typePiece', (v as TypePiece) ?? '')
              }
              items={Object.entries(TYPE_PIECE_LABEL).map(([value, label]) => ({
                value,
                label,
              }))}
            >
              <SelectTrigger
                id="typePiece"
                className="w-full"
                aria-invalid={Boolean(fieldErrors.typePiece)}
                aria-describedby={
                  fieldErrors.typePiece ? 'typePiece-error' : undefined
                }
              >
                <SelectValue placeholder="Choisir un type" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(TYPE_PIECE_LABEL).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField
            id="nationalite"
            label="Nationalité"
            required
            error={fieldErrors.nationalite}
          >
            <Input
              id="nationalite"
              value={form.nationalite}
              onChange={(e) => updateField('nationalite', e.target.value)}
              aria-invalid={Boolean(fieldErrors.nationalite)}
              aria-describedby={
                fieldErrors.nationalite ? 'nationalite-error' : undefined
              }
            />
          </FormField>

          <FormField
            id="dateNaissance"
            label="Date de naissance"
            required
            error={fieldErrors.dateNaissance}
          >
            <Input
              id="dateNaissance"
              type="date"
              value={form.dateNaissance}
              onChange={(e) => updateField('dateNaissance', e.target.value)}
              aria-invalid={Boolean(fieldErrors.dateNaissance)}
              aria-describedby={
                fieldErrors.dateNaissance ? 'dateNaissance-error' : undefined
              }
            />
          </FormField>

          <FormField id="paysProvenance" label="Pays de provenance">
            <Input
              id="paysProvenance"
              value={form.paysProvenance}
              onChange={(e) => updateField('paysProvenance', e.target.value)}
            />
          </FormField>

          <FormField id="villeProvenance" label="Ville de provenance">
            <Input
              id="villeProvenance"
              value={form.villeProvenance}
              onChange={(e) => updateField('villeProvenance', e.target.value)}
            />
          </FormField>

          <FormField id="paysDestination" label="Pays de destination">
            <Input
              id="paysDestination"
              value={form.paysDestination}
              onChange={(e) => updateField('paysDestination', e.target.value)}
            />
          </FormField>

          <FormField id="villeDestination" label="Ville de destination">
            <Input
              id="villeDestination"
              value={form.villeDestination}
              onChange={(e) => updateField('villeDestination', e.target.value)}
            />
          </FormField>
        </div>

        {error && <p className="text-destructive text-sm">{error}</p>}

        <div className="flex items-center gap-2">
          <Button type="submit" disabled={saving}>
            {saving
              ? 'Enregistrement…'
              : record
                ? 'Mettre à jour la fiche'
                : 'Enregistrer la fiche'}
          </Button>
          {record && (
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleDownloadPdf()}
              disabled={downloading}
            >
              {downloading ? 'Génération…' : 'Télécharger le PDF'}
            </Button>
          )}
        </div>
      </form>

      {/* Lot B3 — Co-occupants Police DGSN (1-to-N) */}
      <div className="mt-2 border-t pt-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-muted-foreground" />
            <h4 className="text-sm font-semibold">
              Co-occupants enregistrés ({coOccupants.length})
            </h4>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setAddingCoOcc((v) => !v)}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            {addingCoOcc ? 'Annuler' : 'Ajouter un co-occupant'}
          </Button>
        </div>

        {coOccupants.length === 0 && !addingCoOcc && (
          <p className="text-muted-foreground text-xs">
            Aucun co-occupant déclaré pour cette chambre (conjoint, enfant, accompagnant).
          </p>
        )}

        {coOccupants.length > 0 && (
          <div className="mb-3 space-y-2">
            {coOccupants.map((occ) => (
              <div
                key={occ.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {occ.nomComplet || `Occupant #${occ.id}`}
                  </span>
                  <Badge
                    variant={
                      occ.typeOccupant === 'ENFANT' ? 'secondary' : 'outline'
                    }
                  >
                    {occ.typeOccupant === 'ENFANT' ? 'Enfant' : 'Adulte'}
                  </Badge>
                  <span className="text-muted-foreground font-mono text-xs">
                    {TYPE_PIECE_LABEL[occ.typePiece]} : {occ.numeroPiece}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    ({occ.nationalite})
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() => void handleDownloadPdf(occ.id)}
                    title="Télécharger la fiche de police PDF"
                  >
                    <Download className="mr-1 h-3.5 w-3.5" />
                    PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                    onClick={() => void handleDeleteCoOccupant(occ.id)}
                    title="Supprimer ce co-occupant"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {addingCoOcc && (
          <form
            onSubmit={handleAddCoOccupant}
            className="space-y-3 rounded-lg border bg-muted/20 p-3"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Nouveau co-occupant (Registre DGSN)
            </p>
            <div className="grid grid-cols-2 gap-3">
              <FormField id="coOccNom" label="Nom complet" required>
                <Input
                  id="coOccNom"
                  placeholder="Ex. Nadia El Amrani"
                  value={coOccForm.nomComplet}
                  onChange={(e) =>
                    setCoOccForm((f) => ({ ...f, nomComplet: e.target.value }))
                  }
                />
              </FormField>
              <FormField id="coOccTypeOcc" label="Catégorie" required>
                <Select
                  value={coOccForm.typeOccupant}
                  onValueChange={(v) =>
                    setCoOccForm((f) => ({
                      ...f,
                      typeOccupant: (v as TypeOccupant) || 'ADULTE',
                    }))
                  }
                >
                  <SelectTrigger id="coOccTypeOcc" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ADULTE">Adulte</SelectItem>
                    <SelectItem value="ENFANT">Enfant</SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="coOccTypePiece" label="Type de pièce" required>
                <Select
                  value={coOccForm.typePiece}
                  onValueChange={(v) =>
                    setCoOccForm((f) => ({
                      ...f,
                      typePiece: (v as TypePiece) || 'CIN',
                    }))
                  }
                >
                  <SelectTrigger id="coOccTypePiece" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(TYPE_PIECE_LABEL).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField id="coOccNumeroPiece" label="Numéro de pièce" required>
                <Input
                  id="coOccNumeroPiece"
                  placeholder="Ex. L998877"
                  value={coOccForm.numeroPiece}
                  onChange={(e) =>
                    setCoOccForm((f) => ({ ...f, numeroPiece: e.target.value }))
                  }
                />
              </FormField>
              <FormField id="coOccNationalite" label="Nationalité" required>
                <Input
                  id="coOccNationalite"
                  value={coOccForm.nationalite}
                  onChange={(e) =>
                    setCoOccForm((f) => ({ ...f, nationalite: e.target.value }))
                  }
                />
              </FormField>
              <FormField
                id="coOccDateNaissance"
                label="Date de naissance"
                required
              >
                <Input
                  id="coOccDateNaissance"
                  type="date"
                  value={coOccForm.dateNaissance}
                  onChange={(e) =>
                    setCoOccForm((f) => ({
                      ...f,
                      dateNaissance: e.target.value,
                    }))
                  }
                />
              </FormField>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setAddingCoOcc(false)}
              >
                Annuler
              </Button>
              <Button type="submit" size="sm" disabled={coOccSaving}>
                {coOccSaving ? 'Enregistrement…' : 'Enregistrer le co-occupant'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
