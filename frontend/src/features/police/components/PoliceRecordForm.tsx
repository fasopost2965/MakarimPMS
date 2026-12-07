import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  IdCard,
  MapPin,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  addCoOccupantPoliceRecord,
  deletePoliceRecord,
  downloadPoliceRecordCsv,
  downloadPoliceRecordPdf,
  getPoliceRecord,
  getSelfCheckinPending,
  listPoliceRecords,
  upsertPoliceRecord,
} from '../api';
import {
  isKnownCountry,
  isKnownNationality,
  OTHER_COUNTRIES,
  OTHER_OPTION_VALUE,
  PRIORITY_COUNTRIES,
} from '../data/countries';
import type { PoliceRecord, TypeOccupant, TypePiece } from '../types';

const TYPE_PIECE_LABEL: Record<TypePiece, string> = {
  CIN: 'CIN',
  PASSEPORT: 'Passeport',
  SEJOUR: 'Titre de séjour',
  AUTRE: 'Autre',
};

const PALACE_SELECT_CLASS =
  'flex h-9 w-full rounded-md border border-[#D9D1C3] bg-white px-3 py-1 text-sm text-[#141C2F] shadow-xs transition-colors focus-visible:border-[#1E2D6B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C29B59]/40 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive';

// Signal de report OCR — chaque clic sur « Reporter dans la fiche de police »
// crée un nouvel objet pour redéclencher l'effet systématiquement.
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

function NationalitySelect({
  id,
  value,
  onChange,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const hasCustomLegacyValue = Boolean(value) && !isKnownNationality(value);
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={PALACE_SELECT_CLASS}
    >
      <option value="">Sélectionner une nationalité…</option>
      {hasCustomLegacyValue && <option value={value}>{value}</option>}
      <optgroup label="Principaux pays">
        {PRIORITY_COUNTRIES.map((entry) => (
          <option key={entry.code} value={entry.nationality}>
            {entry.nationality} ({entry.country})
          </option>
        ))}
      </optgroup>
      <optgroup label="Tous les pays">
        {OTHER_COUNTRIES.map((entry) => (
          <option key={entry.code} value={entry.nationality}>
            {entry.nationality} ({entry.country})
          </option>
        ))}
      </optgroup>
      <option value={OTHER_OPTION_VALUE}>{OTHER_OPTION_VALUE}</option>
    </select>
  );
}

function CountrySelect({
  id,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  const hasCustomLegacyValue = Boolean(value) && !isKnownCountry(value);
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={PALACE_SELECT_CLASS}
    >
      <option value="">{placeholder}</option>
      {hasCustomLegacyValue && <option value={value}>{value}</option>}
      <optgroup label="Principaux pays">
        {PRIORITY_COUNTRIES.map((entry) => (
          <option key={entry.code} value={entry.country}>
            {entry.country}
          </option>
        ))}
      </optgroup>
      <optgroup label="Tous les pays">
        {OTHER_COUNTRIES.map((entry) => (
          <option key={entry.code} value={entry.country}>
            {entry.country}
          </option>
        ))}
      </optgroup>
      <option value={OTHER_OPTION_VALUE}>{OTHER_OPTION_VALUE}</option>
    </select>
  );
}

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
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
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
    setDownloadingPdf(true);
    setError(null);
    try {
      await downloadPoliceRecordPdf(stayId, recordId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erreur de téléchargement PDF',
      );
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleDownloadCsv() {
    setDownloadingCsv(true);
    setError(null);
    try {
      await downloadPoliceRecordCsv(stayId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur d'export CSV");
    } finally {
      setDownloadingCsv(false);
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
    return (
      <div className="flex h-40 items-center justify-center rounded-2xl border border-[#E6E0D4] bg-white">
        <p className="text-muted-foreground text-sm">
          Chargement de la fiche de police…
        </p>
      </div>
    );
  }

  const formId = `police-record-form-${stayId}`;

  return (
    <div className="flex max-h-[75vh] flex-col overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-sm">
      {/* En-tête fixe — Modèle Officiel DGSN Hôtel Makarim Tétouan */}
      <div className="shrink-0 border-b-2 border-[#C29B59] bg-[#1E2D6B] px-5 py-3.5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#C29B59]/50 bg-white/10">
              <ShieldCheck className="h-5 w-5 text-[#F0DCAC]" />
            </div>
            <div>
              <h3 className="font-serif text-base font-semibold leading-tight tracking-wide text-white">
                Fiche Individuelle de Police
              </h3>
              <p className="text-[11px] font-medium tracking-wider text-[#F0DCAC] uppercase">
                Hôtel Makarim Tétouan · Déclaration DGSN Maroc
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-xs font-medium text-white tabular-nums">
              Séjour #{stayId}
            </span>
            {record ? (
              <Badge className="border-emerald-300/40 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/25">
                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                Enregistrée
              </Badge>
            ) : (
              <Badge className="border-amber-300/50 bg-amber-500/20 text-amber-100 hover:bg-amber-500/25">
                <Clock className="mr-1 h-3.5 w-3.5" />À compléter
              </Badge>
            )}
          </div>
        </div>
      </div>

      {/* Corps scrollable */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {!record && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
            Aucune fiche de police enregistrée pour ce séjour — déclaration
            légale obligatoire auprès de la DGSN.
          </div>
        )}
        {prefilledFromSelfCheckin && (
          <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-3.5 py-2 text-xs text-[#5A6275]">
            Champs pré-remplis depuis les informations soumises par le client
            (pré-enregistrement) — à vérifier avant validation.
          </div>
        )}
        {prefilledFromOcr && (
          <div className="rounded-lg border border-[#E6E0D4] bg-[#FAF8F4] px-3.5 py-2 text-xs text-[#5A6275]">
            Champs mis à jour depuis la lecture OCR de la pièce — à vérifier
            avant enregistrement.
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2.5 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        <form
          id={formId}
          className="space-y-5"
          onSubmit={handleSubmit}
          noValidate
        >
          {/* Section 1 : Identité & État civil */}
          <section className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/50">
            <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#C29B59]" />
                <h4 className="font-serif text-sm font-semibold text-[#1E2D6B]">
                  1. Identité &amp; État civil
                </h4>
              </div>
              <Badge
                variant="outline"
                className="border-[#C29B59]/50 bg-white text-[11px] font-medium text-[#1E2D6B]"
              >
                Client principal
                {record?.nomComplet ? ` · ${record.nomComplet}` : ''}
              </Badge>
            </div>
            <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2">
              <FormField
                id="nationalite"
                label="Nationalité"
                required
                error={fieldErrors.nationalite}
              >
                <NationalitySelect
                  id="nationalite"
                  value={form.nationalite}
                  onChange={(val) => updateField('nationalite', val)}
                  invalid={Boolean(fieldErrors.nationalite)}
                  describedBy={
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
                  className="border-[#D9D1C3] bg-white tabular-nums"
                  value={form.dateNaissance}
                  onChange={(e) => updateField('dateNaissance', e.target.value)}
                  aria-invalid={Boolean(fieldErrors.dateNaissance)}
                  aria-describedby={
                    fieldErrors.dateNaissance
                      ? 'dateNaissance-error'
                      : undefined
                  }
                />
              </FormField>
            </div>
          </section>

          {/* Section 2 : Pièce d'identité officielle */}
          <section className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/50">
            <div className="flex items-center gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4] px-4 py-2.5">
              <IdCard className="h-4 w-4 text-[#C29B59]" />
              <h4 className="font-serif text-sm font-semibold text-[#1E2D6B]">
                2. Pièce d&apos;identité officielle
              </h4>
            </div>
            <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2">
              <FormField
                id="typePiece"
                label="Type de pièce"
                required
                error={fieldErrors.typePiece}
              >
                <select
                  id="typePiece"
                  value={form.typePiece}
                  onChange={(e) =>
                    updateField('typePiece', e.target.value as TypePiece | '')
                  }
                  aria-invalid={Boolean(fieldErrors.typePiece) || undefined}
                  aria-describedby={
                    fieldErrors.typePiece ? 'typePiece-error' : undefined
                  }
                  className={PALACE_SELECT_CLASS}
                >
                  <option value="">Choisir un type…</option>
                  {(Object.entries(TYPE_PIECE_LABEL) as [TypePiece, string][]).map(
                    ([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </FormField>

              <FormField
                id="numeroPiece"
                label="Numéro de pièce"
                required
                error={fieldErrors.numeroPiece}
              >
                <Input
                  id="numeroPiece"
                  placeholder="Ex. L123456 ou AB987654"
                  className="border-[#D9D1C3] bg-white font-mono"
                  value={form.numeroPiece}
                  onChange={(e) => updateField('numeroPiece', e.target.value)}
                  aria-invalid={Boolean(fieldErrors.numeroPiece)}
                  aria-describedby={
                    fieldErrors.numeroPiece ? 'numeroPiece-error' : undefined
                  }
                />
              </FormField>
            </div>
          </section>

          {/* Section 3 : Itinéraire — Provenance & Destination */}
          <section className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/50">
            <div className="flex items-center gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4] px-4 py-2.5">
              <MapPin className="h-4 w-4 text-[#C29B59]" />
              <h4 className="font-serif text-sm font-semibold text-[#1E2D6B]">
                3. Itinéraire — Provenance &amp; Destination
              </h4>
            </div>
            <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2">
              <FormField id="paysProvenance" label="Pays de provenance">
                <CountrySelect
                  id="paysProvenance"
                  value={form.paysProvenance}
                  onChange={(val) => updateField('paysProvenance', val)}
                  placeholder="Sélectionner un pays…"
                />
              </FormField>

              <FormField id="villeProvenance" label="Ville de provenance">
                <Input
                  id="villeProvenance"
                  placeholder="Ex. Casablanca, Paris, Madrid"
                  className="border-[#D9D1C3] bg-white"
                  value={form.villeProvenance}
                  onChange={(e) =>
                    updateField('villeProvenance', e.target.value)
                  }
                />
              </FormField>

              <FormField id="paysDestination" label="Pays de destination">
                <CountrySelect
                  id="paysDestination"
                  value={form.paysDestination}
                  onChange={(val) => updateField('paysDestination', val)}
                  placeholder="Sélectionner un pays…"
                />
              </FormField>

              <FormField id="villeDestination" label="Ville de destination">
                <Input
                  id="villeDestination"
                  placeholder="Ex. Tétouan, Tanger, Marrakech"
                  className="border-[#D9D1C3] bg-white"
                  value={form.villeDestination}
                  onChange={(e) =>
                    updateField('villeDestination', e.target.value)
                  }
                />
              </FormField>
            </div>
          </section>
        </form>

        {/* Section 4 : Co-occupants de la chambre (1-to-N) */}
        <section className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/50">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#C29B59]" />
              <h4 className="font-serif text-sm font-semibold text-[#1E2D6B]">
                4. Co-occupants de la chambre ({coOccupants.length})
              </h4>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-[#C29B59]/60 bg-white text-[#1E2D6B] hover:bg-[#FAF8F4]"
              onClick={() => setAddingCoOcc((v) => !v)}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              {addingCoOcc ? 'Annuler' : 'Ajouter un co-occupant'}
            </Button>
          </div>

          <div className="space-y-3 p-4">
            {coOccupants.length === 0 && !addingCoOcc && (
              <p className="text-muted-foreground text-xs">
                Aucun co-occupant déclaré pour cette chambre (conjoint, enfant,
                accompagnant).
              </p>
            )}

            {coOccupants.length > 0 && (
              <div className="space-y-2">
                {coOccupants.map((occ) => (
                  <div
                    key={occ.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E6E0D4] bg-white px-3 py-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[#141C2F]">
                        {occ.nomComplet || 'Co-occupant'}
                      </span>
                      <Badge
                        variant={
                          occ.typeOccupant === 'ENFANT'
                            ? 'secondary'
                            : 'outline'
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
                        className="h-7 px-2 text-xs text-[#1E2D6B]"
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
                className="space-y-3 rounded-lg border border-[#E6E0D4] bg-white p-3.5"
              >
                <p className="text-xs font-semibold tracking-wide text-[#1E2D6B] uppercase">
                  Nouveau co-occupant (Déclaration DGSN)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <FormField id="coOccNom" label="Nom complet" required>
                    <Input
                      id="coOccNom"
                      placeholder="Ex. Nadia El Amrani"
                      className="border-[#D9D1C3]"
                      value={coOccForm.nomComplet}
                      onChange={(e) =>
                        setCoOccForm((f) => ({
                          ...f,
                          nomComplet: e.target.value,
                        }))
                      }
                    />
                  </FormField>
                  <FormField id="coOccTypeOcc" label="Catégorie" required>
                    <select
                      id="coOccTypeOcc"
                      value={coOccForm.typeOccupant}
                      onChange={(e) =>
                        setCoOccForm((f) => ({
                          ...f,
                          typeOccupant:
                            (e.target.value as TypeOccupant) || 'ADULTE',
                        }))
                      }
                      className={PALACE_SELECT_CLASS}
                    >
                      <option value="ADULTE">Adulte</option>
                      <option value="ENFANT">Enfant</option>
                    </select>
                  </FormField>
                  <FormField id="coOccTypePiece" label="Type de pièce" required>
                    <select
                      id="coOccTypePiece"
                      value={coOccForm.typePiece}
                      onChange={(e) =>
                        setCoOccForm((f) => ({
                          ...f,
                          typePiece: (e.target.value as TypePiece) || 'CIN',
                        }))
                      }
                      className={PALACE_SELECT_CLASS}
                    >
                      {(
                        Object.entries(TYPE_PIECE_LABEL) as [
                          TypePiece,
                          string,
                        ][]
                      ).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField
                    id="coOccNumeroPiece"
                    label="Numéro de pièce"
                    required
                  >
                    <Input
                      id="coOccNumeroPiece"
                      placeholder="Ex. L998877"
                      className="border-[#D9D1C3] font-mono"
                      value={coOccForm.numeroPiece}
                      onChange={(e) =>
                        setCoOccForm((f) => ({
                          ...f,
                          numeroPiece: e.target.value,
                        }))
                      }
                    />
                  </FormField>
                  <FormField
                    id="coOccNationalite"
                    label="Nationalité"
                    required
                  >
                    <NationalitySelect
                      id="coOccNationalite"
                      value={coOccForm.nationalite}
                      onChange={(val) =>
                        setCoOccForm((f) => ({ ...f, nationalite: val }))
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
                      className="border-[#D9D1C3] tabular-nums"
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
                  <Button
                    type="submit"
                    size="sm"
                    disabled={coOccSaving}
                    className="bg-[#1E2D6B] text-white hover:bg-[#162354]"
                  >
                    {coOccSaving
                      ? 'Enregistrement…'
                      : 'Enregistrer le co-occupant'}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </section>
      </div>

      {/* Pied de page sticky fixe en bas — Actions toujours visibles */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E6E0D4] bg-[#FAF8F4] px-5 py-3">
        <Button
          type="submit"
          form={formId}
          disabled={saving}
          className="bg-[#1E2D6B] text-white hover:bg-[#162354]"
        >
          <Save className="mr-1.5 h-4 w-4" />
          {saving
            ? 'Enregistrement…'
            : record
              ? 'Mettre à jour la fiche'
              : 'Enregistrer la fiche'}
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="border-[#C29B59] bg-white text-[#1E2D6B] hover:bg-[#FAF8F4]"
            onClick={() => void handleDownloadPdf()}
            disabled={!record || downloadingPdf}
            title={
              record
                ? 'Télécharger la fiche individuelle officielle au format PDF'
                : "Enregistrez d'abord la fiche pour générer le PDF"
            }
          >
            <FileText className="mr-1.5 h-4 w-4 text-[#C29B59]" />
            {downloadingPdf ? 'Génération…' : 'Télécharger PDF (officiel)'}
          </Button>

          <Button
            type="button"
            variant="outline"
            className="border-[#E6E0D4] bg-white text-[#1E2D6B] hover:bg-[#FAF8F4]"
            onClick={() => void handleDownloadCsv()}
            disabled={!record || downloadingCsv}
            title={
              record
                ? 'Exporter la fiche et les co-occupants au format CSV (Excel)'
                : "Enregistrez d'abord la fiche pour exporter le CSV"
            }
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4 text-[#1E2D6B]" />
            {downloadingCsv ? 'Export…' : 'Exporter CSV'}
          </Button>
        </div>
      </div>
    </div>
  );
}
