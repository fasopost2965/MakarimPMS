import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  FileCheck2,
  ScanLine,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { FileUpload } from '@/components/ui/file-upload';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { PoliceRecordForm } from '@/features/police/components/PoliceRecordForm';
import type { OcrPrefill } from '@/features/police/components/PoliceRecordForm';
import { listStaysEnCours } from '@/features/checkin/api';
import type { Stay } from '@/features/checkin/types';
import { scanDocument } from '../api';
import type { DocumentOcrResult, TypeDocumentScan } from '../types';

// Sentinelle : base-ui Select n'accepte pas une valeur vide comme option
// "Détection automatique" — traduite en `undefined` (le parseur détecte le
// format tout seul) avant l'appel API, même convention que features/audit.
const AUTO = '__AUTO__';

const CHAMPS: { cle: keyof DocumentOcrResult; label: string }[] = [
  { cle: 'numeroPiece', label: 'Numéro de pièce' },
  { cle: 'nom', label: 'Nom' },
  { cle: 'prenom', label: 'Prénom' },
  { cle: 'nationalite', label: 'Nationalité' },
  { cle: 'dateNaissance', label: 'Date de naissance' },
  { cle: 'sexe', label: 'Sexe' },
  { cle: 'dateExpiration', label: "Date d'expiration" },
];

// Mapping du format MRZ détecté (document-ocr) vers TypePiece (police) —
// deux énumérations volontairement distinctes (features/document-ocr/types.ts
// vs features/police/types.ts) puisque seuls CIN/PASSEPORT portent une zone
// MRZ lisible par ce scanner, alors que TypePiece couvre aussi SEJOUR/AUTRE.
function typePieceFromFormat(
  format: DocumentOcrResult['formatDetecte'],
): 'CIN' | 'PASSEPORT' | null {
  if (format === 'TD1_CIN') return 'CIN';
  if (format === 'TD3_PASSEPORT') return 'PASSEPORT';
  return null;
}

// Barrière explicite avant affichage (défense en profondeur, au-delà du
// simple commentaire explicatif déjà présent avant CH-068 — insuffisant
// pour CodeQL js/xss-through-dom, qui a re-signalé l'alerte "nouvelle" dès
// que ce fichier a été retouché) : previewUrl vient exclusivement de
// URL.createObjectURL(fichier) juste au-dessus, jamais du contenu ni du nom
// du fichier choisi, mais on le revalide quand même ici — seul un blob:
// généré par le navigateur est jamais rendu, n'importe quelle autre valeur
// (même hypothétique) est rejetée.
function toSafeBlobUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'blob:' ? parsed.href : null;
  } catch {
    return null;
  }
}

// CH-068 (batch 3 design handoff, ScanIdentite.dc.html) — combine le scan
// OCR (F5, déjà existant) et la fiche de police (CH-003, déjà existante,
// jusqu'ici uniquement accessible séjour par séjour depuis
// StayDetailsDialog) en un seul écran de réception : scanner → relire →
// reporter dans la fiche du séjour choisi → enregistrer. Écran purement
// consultatif côté scan : l'image n'est jamais enregistrée, aucun champ
// n'est écrit automatiquement — seul un clic explicite sur « Reporter »
// pré-remplit le formulaire, et seul l'enregistrement de la fiche (bouton
// dédié, PoliceRecordForm) écrit réellement (upsertPoliceRecord inchangé,
// seul point d'écriture).
export function DocumentOcrPage() {
  const [fichier, setFichier] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [typeDocument, setTypeDocument] = useState<string>(AUTO);
  const [result, setResult] = useState<DocumentOcrResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showBrut, setShowBrut] = useState(false);

  const [stays, setStays] = useState<Stay[]>([]);
  const [staysLoading, setStaysLoading] = useState(true);
  const [staysError, setStaysError] = useState<string | null>(null);
  const [selectedStayId, setSelectedStayId] = useState<string>('');
  const [ocrPrefill, setOcrPrefill] = useState<OcrPrefill | null>(null);

  const refetchStays = useCallback(async () => {
    setStaysLoading(true);
    setStaysError(null);
    try {
      const data = await listStaysEnCours();
      setStays(data);
    } catch (err) {
      setStaysError(
        err instanceof Error ? err.message : 'Erreur de chargement',
      );
    } finally {
      setStaysLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetchStays();
  }, [refetchStays]);

  const selectedStay = useMemo(
    () => stays.find((s) => String(s.id) === selectedStayId) ?? null,
    [stays, selectedStayId],
  );

  const safePreviewUrl = useMemo(
    () => (previewUrl ? toSafeBlobUrl(previewUrl) : null),
    [previewUrl],
  );

  function handleFileChange(f: File | null) {
    setFichier(f);
    setResult(null);
    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
  }

  async function handleScan() {
    if (!fichier) return;
    setLoading(true);
    setError(null);
    try {
      const res = await scanDocument(
        fichier,
        typeDocument === AUTO ? undefined : (typeDocument as TypeDocumentScan),
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec du scan');
    } finally {
      setLoading(false);
    }
  }

  function handleReport() {
    if (!result) return;
    setOcrPrefill({
      numeroPiece: result.numeroPiece,
      typePiece: typePieceFromFormat(result.formatDetecte),
      nationalite: result.nationalite,
      dateNaissance: result.dateNaissance,
    });
  }

  return (
    <div className="flex h-full flex-col overflow-auto bg-[#FAF8F4]/50">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-5 p-4 sm:p-6">
        <header className="flex shrink-0 flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex items-center gap-2">
              <span
                className="h-0.5 w-6 rounded-full bg-[#C29B59]"
                aria-hidden="true"
              />
              <span className="text-[11px] font-semibold tracking-widest text-[#C29B59] uppercase">
                Réception · Conformité DGSN
              </span>
            </div>
            <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-[28px]">
              Scan Pièce d&apos;Identité &amp; OCR
            </h1>
            <p className="text-xs text-[#535C6E]">
              Lecture optique de la zone MRZ (CNIE ou Passeport) et report
              assisté dans la fiche de police du séjour.
            </p>
          </div>

          <Badge
            variant="outline"
            className="border-[#C29B59]/50 bg-white px-3 py-1 text-xs font-medium text-[#1E2D6B]"
          >
            <ShieldCheck className="mr-1.5 size-3.5 text-[#C29B59]" />
            Consultatif · Validation manuelle requise
          </Badge>
        </header>

        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Colonne gauche : Upload & Capture pièce d'identité */}
          <section className="flex flex-col gap-4 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)] lg:col-span-5">
            <div className="flex items-center justify-between gap-2 border-b border-[#E6E0D4]/80 pb-3">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-lg bg-[#FAF8F4] text-[#1E2D6B]">
                  <ScanLine className="size-4 text-[#C29B59]" />
                </span>
                <div>
                  <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                    1. Capture pièce d&apos;identité
                  </h2>
                  <p className="text-[11px] text-[#535C6E]">
                    Seuls CNIE et Passeport portent une zone MRZ lisible.
                  </p>
                </div>
              </div>
            </div>

            <div
              className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-1"
              role="group"
              aria-label="Type de document"
            >
              {[
                { value: 'CIN', label: 'CNIE' },
                { value: 'PASSEPORT', label: 'Passeport' },
                { value: AUTO, label: 'Auto' },
              ].map((option) => {
                const active = typeDocument === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTypeDocument(option.value)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? 'bg-[#1E2D6B] text-white shadow-xs'
                        : 'text-[#535C6E] hover:bg-white/80 hover:text-[#141C2F]',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <FileUpload
              id="ocr-fichier"
              accept="image/jpeg,image/png,image/webp"
              value={fichier}
              onChange={handleFileChange}
              hint="JPEG, PNG ou WebP (8 Mo max) — zone MRZ nette et lisible"
            />

            {safePreviewUrl && (
              <div className="flex justify-center rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/60 p-3">
                <img
                  src={safePreviewUrl}
                  alt="Aperçu du document"
                  className="max-h-52 w-fit rounded-lg object-contain outline outline-1 -outline-offset-1 outline-black/10 dark:outline-white/10"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-[#535C6E]">
                L&apos;image n&apos;est jamais stockée sur le serveur.
              </p>
              <Button
                size="sm"
                disabled={!fichier || loading}
                onClick={handleScan}
              >
                <ScanLine className="size-3.5" />
                {loading ? 'Analyse en cours…' : 'Scanner'}
              </Button>
            </div>

            {error && (
              <ErrorState
                title="Échec du scan"
                description={error}
                onRetry={fichier ? handleScan : undefined}
                retryLabel="Reprendre le scan"
              />
            )}
          </section>

          {/* Colonne droite : Données extraites & Report Fiche de Police */}
          <div className="flex flex-col gap-5 lg:col-span-7">
            <section className="flex flex-col gap-4 rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-[var(--shadow-card)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4]/80 pb-3">
                <div className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-[#FAF8F4] text-[#1E2D6B]">
                    <FileCheck2 className="size-4 text-[#C29B59]" />
                  </span>
                  <div>
                    <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                      2. Données extraites (MRZ)
                    </h2>
                    <p className="text-[11px] text-[#535C6E]">
                      Vérifiez les champs lus avant report vers la fiche.
                    </p>
                  </div>
                </div>

                {result && (
                  <div className="flex flex-wrap items-center gap-2">
                    {result.formatDetecte && (
                      <Badge
                        variant="outline"
                        className="border-[#E6E0D4] bg-[#FAF8F4] text-[#141C2F]"
                      >
                        {result.formatDetecte === 'TD1_CIN'
                          ? 'CNIE (TD1)'
                          : 'Passeport (TD3)'}
                      </Badge>
                    )}
                    <Badge
                      variant={result.checksumValide ? 'success' : 'outline'}
                    >
                      {result.checksumValide
                        ? 'Checksum valide'
                        : 'Checksum invalide ou absent'}
                    </Badge>
                  </div>
                )}
              </div>

              {!result ? (
                <div className="rounded-xl border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/50 px-4 py-8 text-center">
                  <p className="text-sm text-[#535C6E]">
                    Aucun document scanné pour l&apos;instant. Importez une
                    pièce d&apos;identité à gauche puis cliquez sur « Scanner ».
                  </p>
                </div>
              ) : (
                <>
                  {result.avertissement && (
                    <p className="border-warning/40 bg-warning/10 text-warning rounded-xl border p-3 text-xs">
                      {result.avertissement}
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {CHAMPS.map(({ cle, label }) => (
                      <div
                        key={cle}
                        className="flex flex-col gap-0.5 rounded-xl border border-[#E6E0D4]/80 bg-[#FAF8F4]/50 px-3 py-2"
                      >
                        <span className="text-[11px] font-medium text-[#535C6E]">
                          {label}
                        </span>
                        <span className="text-sm font-semibold text-[#141C2F] tabular-nums">
                          {(result[cle] as string | null) ?? '—'}
                        </span>
                      </div>
                    ))}
                  </div>

                  {result.lignesMrz.length > 0 && (
                    <div>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="border-[#E6E0D4] bg-white text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]"
                        onClick={() => setShowBrut(!showBrut)}
                      >
                        {showBrut
                          ? 'Masquer la zone MRZ brute'
                          : 'Voir la zone MRZ brute'}
                      </Button>
                      {showBrut && (
                        <pre className="mt-2 overflow-x-auto rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-3 font-mono text-xs text-[#141C2F]">
                          {result.lignesMrz.join('\n')}
                        </pre>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E0D4]/80 pt-3">
                    <p className="text-[11px] text-[#535C6E]">
                      {selectedStayId
                        ? 'Prêt à pré-remplir la fiche du séjour sélectionné.'
                        : 'Sélectionnez un séjour ci-dessous pour activer le report.'}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="border-[#C29B59] bg-[#FAF8F4] text-[#1E2D6B] hover:bg-[#1E2D6B] hover:text-white"
                      disabled={!selectedStayId}
                      onClick={handleReport}
                    >
                      <ArrowDownToLine className="size-3.5" />
                      Reporter dans la fiche de police
                    </Button>
                  </div>
                </>
              )}
            </section>

            <section className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
                <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                  3. Fiche de police
                  {selectedStay
                    ? ` — ${selectedStay.guest.prenom} ${selectedStay.guest.nom}`
                    : ''}
                </h2>
                {selectedStay && (
                  <Badge
                    variant="outline"
                    className="border-[#C29B59]/50 bg-white text-[#1E2D6B] tabular-nums"
                  >
                    Chambre {selectedStay.room.numero}
                  </Badge>
                )}
              </div>

              <div className="flex flex-col gap-4 p-5">
                <div className="flex max-w-md flex-col gap-1.5">
                  <Label
                    htmlFor="stay-picker"
                    className="text-xs font-medium text-[#535C6E]"
                  >
                    Séjour en cours
                  </Label>
                  {staysLoading ? (
                    <Skeleton className="h-9 w-full" />
                  ) : staysError ? (
                    <p className="text-destructive text-sm">{staysError}</p>
                  ) : stays.length === 0 ? (
                    <p className="text-sm text-[#535C6E]">
                      Aucun séjour en cours.
                    </p>
                  ) : (
                    <Select
                      value={selectedStayId}
                      onValueChange={(v) => v && setSelectedStayId(v)}
                      items={stays.map((s) => ({
                        value: String(s.id),
                        label: `${s.guest.prenom} ${s.guest.nom} — chambre ${s.room.numero}${s.policeRecord ? ' ✓' : ''}`,
                      }))}
                    >
                      <SelectTrigger
                        id="stay-picker"
                        className="w-full border-[#E6E0D4]"
                      >
                        <SelectValue placeholder="Choisir un séjour" />
                      </SelectTrigger>
                      <SelectContent>
                        {stays.map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>
                            {s.guest.prenom} {s.guest.nom} — chambre{' '}
                            {s.room.numero}
                            {s.policeRecord ? ' ✓' : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                {selectedStay ? (
                  <PoliceRecordForm
                    stayId={selectedStay.id}
                    reservationId={selectedStay.reservationId}
                    onSaved={refetchStays}
                    ocrPrefill={ocrPrefill}
                  />
                ) : (
                  <p className="rounded-xl border border-dashed border-[#E6E0D4] bg-[#FAF8F4]/50 px-4 py-6 text-center text-sm text-[#535C6E]">
                    Sélectionnez un séjour en cours pour afficher et compléter
                    sa fiche de police.
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
