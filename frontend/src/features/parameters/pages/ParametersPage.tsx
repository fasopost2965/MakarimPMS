import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarRange,
  Check,
  Eye,
  Globe2,
  Percent,
  BedDouble,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FileUpload } from '@/components/ui/file-upload';
import { DateRangeField } from '@/components/ui/date-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  createChannelMapping,
  createSeasonRate,
  deleteChannelMapping,
  deleteSeasonRate,
  getHotelConfig,
  getRbacMatrix,
  listChannelMappings,
  listSeasonRates,
  listTaxRates,
  updateHotelConfig,
  updateSeasonRate,
  updateTaxRate,
} from '../api';
import { listRooms } from '../../reservations/api';
import type {
  Branding,
  CanalOTA,
  ChannelRoomTypeMapping,
  CreateChannelRoomTypeMappingInput,
  CreateSeasonRateInput,
  HotelConfig,
  RbacMatrix,
  SeasonRate,
  TaxRateConfig,
  UpdateSeasonRateInput,
} from '../types';
import {
  DEFAULT_LOGIN_BACKGROUND_URL,
  LOGIN_BG_MAX_HEIGHT,
  LOGIN_BG_MAX_SIZE_MB,
  LOGIN_BG_MAX_WIDTH,
  LOGIN_BG_MIN_HEIGHT,
  LOGIN_BG_MIN_WIDTH,
  validateLoginBackgroundFile,
  validateLoginBackgroundUrlInput,
} from '../login-background-validation';
import type { RoomType } from '../../reservations/types';
import { RoomsSection } from '../../rooms/components/RoomsSection';

const CANAL_OTA_LABEL: Record<CanalOTA, string> = {
  BOOKING_COM: 'Booking.com',
  EXPEDIA: 'Expedia',
  AIRBNB: 'Airbnb',
};

// Teinte de pastille par canal — reprend les variants sémantiques déjà en
// place (aucun nouveau token), les 3 hue les plus proches des couleurs
// exactes de Canaux.dc.html (bleu Booking.com/or Expedia/rouge Airbnb).
const CANAL_OTA_BADGE_VARIANT: Record<
  CanalOTA,
  'info' | 'warning' | 'destructive'
> = {
  BOOKING_COM: 'info',
  EXPEDIA: 'warning',
  AIRBNB: 'destructive',
};

// Design Marine & Or — logo de l'hôtel, même convention CH-055 (data URI
// base64, conversion File → data URI côté client, jamais de persistance
// disque). Plafond aligné sur LOGO_MAX_LENGTH côté backend (~2,2 Mo source).
const LOGO_MAX_SIZE_MB = 2;
const LOGO_MAX_SIZE_BYTES = LOGO_MAX_SIZE_MB * 1024 * 1024;

const TAX_TYPE_LABEL: Record<string, string> = {
  TVA_HEBERGEMENT: 'TVA hébergement',
  TVA_RESTAURATION: 'TVA restauration (PD / DP / PC)',
  TVA_ANNEXE: 'TVA services annexes',
  TAXE_SEJOUR: 'Taxe de séjour (TS)',
  TPT: 'Taxe de promotion touristique (TPT)',
};

const TAX_TYPE_UNIT: Record<string, string> = {
  TVA_HEBERGEMENT: '%',
  TVA_RESTAURATION: '%',
  TVA_ANNEXE: '%',
  TAXE_SEJOUR: ' MAD/adulte/nuit',
  TPT: ' MAD/adulte/nuit',
};

interface SubNavItem {
  id: string;
  label: string;
  icon: typeof Building2;
}

const SUBNAV_ITEMS: SubNavItem[] = [
  { id: 'identite', label: "Identité de l'hôtel", icon: Building2 },
  { id: 'taxes', label: 'Taux & taxes', icon: Percent },
  { id: 'tarifs', label: 'Grille tarifaire', icon: CalendarRange },
  { id: 'canaux', label: 'Canaux OTA', icon: Globe2 },
  { id: 'chambres', label: 'Chambres & types', icon: BedDouble },
  { id: 'roles', label: 'Rôles & permissions', icon: ShieldCheck },
];

// Paramétrage de l'hôtel : identité légale, TVA/taxe de séjour, grille
// tarifaire saisonnière, canaux OTA. Module dédié parameters
// (docs/modules/parameters.md, Administrateur seul en écriture) — toute
// modification exige un motif écrit (≥ 10 caractères), consigné dans
// AuditLog. Refonte batch 3 (design_handoff_batch3/Parametres.dc.html) :
// commutateur d'onglets remplacé par une page unique à sections empilées
// avec sous-navigation ancrée sticky, pour les 4 sous-modules couverts par
// la maquette. « Chambres & types » (RoomsSection) reste hors périmètre de
// la maquette — conservé tel quel, simplement replacé dans la même page
// plutôt que silencieusement retiré (même discipline que le rapport
// « arrivées du jour » conservé en CH-066 malgré son absence du mockup).
export function ParametersPage({
  onBrandingUpdated,
}: {
  onBrandingUpdated?: (branding: Branding) => void;
} = {}) {
  const [activeSection, setActiveSection] = useState<string>(SUBNAV_ITEMS[0].id);

  return (
    <div className="flex h-full flex-col gap-6 overflow-auto bg-[#FAF8F4] p-6 text-[#141C2F]">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-6 rounded-full bg-[#C29B59]" />
            <span className="text-[11px] font-semibold tracking-[0.16em] text-[#C29B59] uppercase">
              Administration &amp; Gouvernance
            </span>
          </div>
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F]">
            Paramètres de l&apos;établissement
          </h1>
          <p className="text-xs text-[#535C6E]">
            Identité légale, fiscalité marocaine, tarification saisonnière,
            canaux OTA et matrice d&apos;habilitations.
          </p>
        </div>
        <Badge
          variant="warning"
          className="border border-[#C29B59]/40 bg-[#FAF8F4] px-3 py-1 text-xs font-medium text-[#1E2D6B]"
        >
          <ShieldCheck className="mr-1.5 size-3.5 text-[#C29B59]" />
          Écriture réservée à l&apos;Administrateur
        </Badge>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[236px_minmax(0,1fr)]">
        <nav
          aria-label="Sections des paramètres"
          className="sticky top-0 flex flex-col gap-1 rounded-xl border border-[#E6E0D4] bg-white p-2 shadow-xs"
        >
          <span className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#535C6E] uppercase">
            Sections
          </span>
          {SUBNAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeSection === id;
            return (
              <a
                key={id}
                href={`#${id}`}
                aria-current={isActive ? 'location' : undefined}
                onClick={() => setActiveSection(id)}
                className={`relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium no-underline transition-colors ${
                  isActive
                    ? 'bg-[#1E2D6B]/8 font-semibold text-[#1E2D6B]'
                    : 'text-[#535C6E] hover:bg-[#FAF8F4] hover:text-[#141C2F]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r-full transition-colors ${
                    isActive ? 'bg-[#C29B59]' : 'bg-transparent'
                  }`}
                />
                <Icon
                  className={`size-4 shrink-0 ${
                    isActive ? 'text-[#1E2D6B]' : 'text-[#535C6E]'
                  }`}
                />
                <span>{label}</span>
              </a>
            );
          })}
        </nav>

        <div className="flex min-w-0 flex-col gap-6">
          <section id="identite" className="scroll-mt-4">
            <HotelIdentitySection onBrandingUpdated={onBrandingUpdated} />
          </section>
          <section id="taxes" className="scroll-mt-4">
            <TaxRatesSection />
          </section>
          <section id="tarifs" className="scroll-mt-4">
            <SeasonRatesSection />
          </section>
          <section id="canaux" className="scroll-mt-4">
            <ChannelManagerSection />
          </section>
          <section id="chambres" className="scroll-mt-4">
            <div className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xs">
              <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
                <div>
                  <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                    Chambres &amp; types
                  </h2>
                  <p className="text-xs text-[#535C6E]">
                    Inventaire des chambres par étage et catégories tarifaires
                    de base
                  </p>
                </div>
              </div>
              <div className="p-5">
                <RoomsSection />
              </div>
            </div>
          </section>
          <section id="roles" className="scroll-mt-4">
            <RbacMatrixSection />
          </section>
        </div>
      </div>
    </div>
  );
}

function HotelIdentitySection({
  onBrandingUpdated,
}: {
  onBrandingUpdated?: (branding: Branding) => void;
}) {
  const [config, setConfig] = useState<HotelConfig | null>(null);
  const [motif, setMotif] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [bgFile, setBgFile] = useState<File | null>(null);
  const [bgUrlInput, setBgUrlInput] = useState('');
  const [bgDraft, setBgDraft] = useState<string | null | undefined>(undefined);
  const [bgMeta, setBgMeta] = useState<string | null>(null);
  const [bgError, setBgError] = useState<string | null>(null);
  const [bgValidating, setBgValidating] = useState(false);

  useEffect(() => {
    getHotelConfig()
      .then(setConfig)
      .catch((err: unknown) =>
        setLoadError(
          err instanceof Error ? err.message : 'Erreur de chargement',
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  if (loading)
    return (
      <div className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xs">
        <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
          <h2 className="font-serif text-base font-semibold text-[#141C2F]">
            Identité de l&apos;hôtel
          </h2>
          <p className="text-xs text-[#535C6E]">
            Fiche légale, fiscale et personnalisation visuelle
          </p>
        </div>
        <p className="px-5 py-4 text-sm text-[#535C6E]">Chargement…</p>
      </div>
    );
  if (loadError)
    return (
      <div className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xs">
        <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
          <h2 className="font-serif text-base font-semibold text-[#141C2F]">
            Identité de l&apos;hôtel
          </h2>
        </div>
        <p className="text-destructive px-5 py-4 text-sm">{loadError}</p>
      </div>
    );
  if (!config) return null;

  async function handleBgFileChange(file: File | null) {
    setBgFile(file);
    setBgError(null);
    setBgMeta(null);
    if (!file) {
      setBgDraft(undefined);
      return;
    }
    setBgValidating(true);
    const result = await validateLoginBackgroundFile(file);
    setBgValidating(false);
    if (!result.ok) {
      setBgError(result.error);
      setBgDraft(undefined);
      return;
    }
    setBgUrlInput('');
    setBgDraft(result.dataUrl);
    setBgMeta(`Image validée : ${result.width}×${result.height} px`);
  }

  function handleApplyBgUrl() {
    setBgError(null);
    setBgMeta(null);
    const result = validateLoginBackgroundUrlInput(bgUrlInput);
    if (!result.ok) {
      setBgError(result.error);
      return;
    }
    setBgFile(null);
    setBgDraft(result.normalized);
    setBgMeta('URL externe prête à être enregistrée');
  }

  function handleResetBgToDefault() {
    setBgFile(null);
    setBgUrlInput('');
    setBgError(null);
    setBgDraft(null);
    setBgMeta("L'image par défaut sera rétablie après enregistrement");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!config || motif.length < 10 || bgError || bgValidating) return;
    setSaving(true);
    setSaveError(null);
    setLogoError(null);
    setSaved(false);

    let logoUrl = config.logoUrl ?? undefined;
    if (logoFile) {
      if (logoFile.size > LOGO_MAX_SIZE_BYTES) {
        setLogoError(
          `Le logo dépasse la taille maximale (${LOGO_MAX_SIZE_MB} Mo)`,
        );
        setSaving(false);
        return;
      }
      try {
        logoUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = reader.result;
            if (typeof result === 'string') {
              resolve(result);
            } else {
              reject(new Error('Erreur lors de la lecture du fichier'));
            }
          };
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(logoFile);
        });
      } catch (err) {
        setLogoError(
          err instanceof Error ? err.message : 'Erreur lors du chargement',
        );
        setSaving(false);
        return;
      }
    }

    try {
      const updated = await updateHotelConfig({
        raisonSociale: config.raisonSociale,
        ice: config.ice,
        identifiantFiscal: config.identifiantFiscal,
        rc: config.rc,
        cnss: config.cnss || undefined,
        patente: config.patente || undefined,
        telephone: config.telephone || undefined,
        fax: config.fax || undefined,
        email: config.email || undefined,
        siteWeb: config.siteWeb || undefined,
        formatNumeroFacture: config.formatNumeroFacture,
        adresse: config.adresse,
        logoUrl,
        ...(bgDraft !== undefined ? { loginBackgroundUrl: bgDraft } : {}),
        categorieEtoiles: config.categorieEtoiles,
        devise: config.devise,
        formatDate: config.formatDate,
        motif,
      });
      setConfig(updated);
      onBrandingUpdated?.({
        raisonSociale: updated.raisonSociale,
        logoUrl: updated.logoUrl,
        loginBackgroundUrl: updated.loginBackgroundUrl ?? null,
      });
      setMotif('');
      setLogoFile(null);
      setBgFile(null);
      setBgUrlInput('');
      setBgDraft(undefined);
      setBgMeta(null);
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xs">
      <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
        <h2 className="font-serif text-base font-semibold text-[#141C2F]">
          Identité de l&apos;hôtel
        </h2>
        <p className="text-xs text-[#535C6E]">
          Fiche légale, fiscale (DGI) et personnalisation visuelle
        </p>
      </div>

      <form className="flex flex-col gap-4 p-5" onSubmit={handleSubmit}>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="raisonSociale">Raison sociale</Label>
            <Input
              id="raisonSociale"
              value={config.raisonSociale}
              onChange={(e) =>
                setConfig({ ...config, raisonSociale: e.target.value })
              }
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="categorieEtoiles">Catégorie (étoiles)</Label>
            <Input
              id="categorieEtoiles"
              type="number"
              min={1}
              value={config.categorieEtoiles}
              onChange={(e) =>
                setConfig({
                  ...config,
                  categorieEtoiles: Number(e.target.value),
                })
              }
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ice">ICE</Label>
            <Input
              id="ice"
              value={config.ice}
              onChange={(e) => setConfig({ ...config, ice: e.target.value })}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="identifiantFiscal">Identifiant fiscal</Label>
            <Input
              id="identifiantFiscal"
              value={config.identifiantFiscal}
              onChange={(e) =>
                setConfig({ ...config, identifiantFiscal: e.target.value })
              }
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rc">Registre de commerce (RC)</Label>
            <Input
              id="rc"
              value={config.rc}
              onChange={(e) => setConfig({ ...config, rc: e.target.value })}
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="patente">Patente (Taxe professionnelle)</Label>
            <Input
              id="patente"
              value={config.patente ?? ''}
              onChange={(e) =>
                setConfig({ ...config, patente: e.target.value })
              }
              placeholder="Ex. 51102480"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cnss">N° CNSS</Label>
            <Input
              id="cnss"
              value={config.cnss ?? ''}
              onChange={(e) => setConfig({ ...config, cnss: e.target.value })}
              placeholder="Ex. 1322850"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="telephone">Téléphone</Label>
            <Input
              id="telephone"
              value={config.telephone ?? ''}
              onChange={(e) =>
                setConfig({ ...config, telephone: e.target.value })
              }
              placeholder="Ex. +212 539 96 15 15"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fax">Fax</Label>
            <Input
              id="fax"
              value={config.fax ?? ''}
              onChange={(e) => setConfig({ ...config, fax: e.target.value })}
              placeholder="Optionnel"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="hotelEmail">Email officiel</Label>
            <Input
              id="hotelEmail"
              type="email"
              value={config.email ?? ''}
              onChange={(e) => setConfig({ ...config, email: e.target.value })}
              placeholder="contact@hotelmakarim.ma"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="siteWeb">Site web</Label>
            <Input
              id="siteWeb"
              value={config.siteWeb ?? ''}
              onChange={(e) =>
                setConfig({ ...config, siteWeb: e.target.value })
              }
              placeholder="https://hotelmakarim.ma"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="devise">Devise</Label>
            <Input
              id="devise"
              value={config.devise}
              onChange={(e) => setConfig({ ...config, devise: e.target.value })}
              required
            />
          </div>
          <div className="col-span-2 flex flex-col gap-1.5">
            <Label htmlFor="adresse">Adresse</Label>
            <Input
              id="adresse"
              value={config.adresse}
              onChange={(e) =>
                setConfig({ ...config, adresse: e.target.value })
              }
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="formatDate">Format de date</Label>
            <Input
              id="formatDate"
              value={config.formatDate}
              onChange={(e) =>
                setConfig({ ...config, formatDate: e.target.value })
              }
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="formatNumeroFacture">
              Numérotation des factures (DGI)
            </Label>
            <Select
              value={config.formatNumeroFacture ?? 'FAC-YYYYMM-NNNNNN'}
              onValueChange={(value) => {
                if (value === 'FAC-YYYYMM-NNNNNN' || value === 'NNN/AA') {
                  setConfig({ ...config, formatNumeroFacture: value });
                }
              }}
            >
              <SelectTrigger id="formatNumeroFacture">
                <SelectValue>
                  {(value: string | null) =>
                    value === 'NNN/AA'
                      ? 'NNN/AA (Annuel Makarim — ex. 001/26)'
                      : 'FAC-AAAAMM-NNNNNN (Mensuel — ex. FAC-202612-000001)'
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="FAC-YYYYMM-NNNNNN">
                  FAC-AAAAMM-NNNNNN (Mensuel — ex. FAC-202612-000001)
                </SelectItem>
                <SelectItem value="NNN/AA">
                  NNN/AA (Annuel Makarim — ex. 001/26)
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-[#E6E0D4] pt-4">
          <Label htmlFor="logo">Logo de l'hôtel</Label>
          {config.logoUrl && !logoFile && (
            <img
              src={config.logoUrl}
              alt="Logo actuel"
              className="h-16 w-16 rounded object-contain"
            />
          )}
          <FileUpload
            id="logo"
            accept="image/jpeg,image/png,image/webp"
            value={logoFile}
            onChange={setLogoFile}
            hint={`Max ${LOGO_MAX_SIZE_MB} Mo (JPEG, PNG, WebP) — utilisé dans la sidebar, l'écran de connexion et les factures PDF`}
          />
          {logoError && <p className="text-destructive text-sm">{logoError}</p>}
        </div>

        <div className="flex flex-col gap-3 border-t border-[#E6E0D4] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Label htmlFor="loginBackgroundFile">
                Image de fond de l&apos;écran de connexion
              </Label>
              <p className="text-muted-foreground mt-0.5 text-xs">
                Formats acceptés : JPEG, PNG, WebP · Paysage (largeur ≥ hauteur)
                · Min {LOGIN_BG_MIN_WIDTH}×{LOGIN_BG_MIN_HEIGHT} px · Max{' '}
                {LOGIN_BG_MAX_WIDTH}×{LOGIN_BG_MAX_HEIGHT} px · Max{' '}
                {LOGIN_BG_MAX_SIZE_MB} Mo.
              </p>
            </div>
            {(bgDraft !== null &&
              (bgDraft !== undefined || Boolean(config.loginBackgroundUrl))) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetBgToDefault}
              >
                Réinitialiser par défaut
              </Button>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-[240px_1fr]">
            <div className="relative overflow-hidden rounded-lg border border-[#E6E0D4] bg-[#131D47] aspect-[16/10]">
              <img
                src={
                  bgDraft !== undefined
                    ? bgDraft || DEFAULT_LOGIN_BACKGROUND_URL
                    : config.loginBackgroundUrl || DEFAULT_LOGIN_BACKGROUND_URL
                }
                alt="Aperçu de l'image de fond de connexion"
                className="size-full object-cover object-center"
              />
              <span className="absolute bottom-2 left-2 rounded-full bg-[#131D47]/80 px-2 py-0.5 text-[10px] font-medium text-[#FAF8F4]">
                {(bgDraft !== undefined
                  ? Boolean(bgDraft)
                  : Boolean(config.loginBackgroundUrl))
                  ? 'Image personnalisée'
                  : 'Image par défaut'}
              </span>
            </div>

            <div className="flex flex-col gap-2.5">
              <FileUpload
                id="loginBackgroundFile"
                accept="image/jpeg,image/png,image/webp"
                value={bgFile}
                onChange={(f) => {
                  void handleBgFileChange(f);
                }}
                hint={`Téléverser une image (JPEG, PNG, WebP — max ${LOGIN_BG_MAX_SIZE_MB} Mo, min ${LOGIN_BG_MIN_WIDTH}×${LOGIN_BG_MIN_HEIGHT} px)`}
              />

              <div className="flex items-end gap-2">
                <div className="flex flex-1 flex-col gap-1">
                  <Label htmlFor="loginBackgroundUrlInput" className="text-xs">
                    Ou saisir une URL d&apos;image (HTTPS)
                  </Label>
                  <Input
                    id="loginBackgroundUrlInput"
                    type="url"
                    value={bgUrlInput}
                    onChange={(e) => setBgUrlInput(e.target.value)}
                    placeholder="https://…"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleApplyBgUrl}
                  disabled={!bgUrlInput.trim()}
                  disabledReason="Saisissez une URL HTTPS avant de l'appliquer"
                >
                  Prévisualiser URL
                </Button>
              </div>

              {bgValidating && (
                <p className="text-muted-foreground text-xs">
                  Vérification du format et des dimensions…
                </p>
              )}
              {bgMeta && !bgError && (
                <p className="text-success text-xs font-medium">{bgMeta}</p>
              )}
              {bgError && (
                <p
                  role="alert"
                  className="rounded-md border border-[#F6C8C5] bg-[#FDECEB] px-2.5 py-1.5 text-xs font-medium text-[#8F241D]"
                >
                  {bgError}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_auto] items-end gap-2.5 border-t border-[#E6E0D4] pt-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="motif">
              Motif (≥ 10 caractères, obligatoire — modification tracée dans
              l'audit)
            </Label>
            <Input
              id="motif"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Ex. Mise à jour du RC suite au renouvellement 2026"
              required
            />
          </div>
          <Button
            type="submit"
            disabled={saving || motif.length < 10 || Boolean(bgError) || bgValidating}
            disabledReason={
              bgError
                ? "Corrigez l'image de fond Login invalide avant d'enregistrer"
                : motif.length < 10
                  ? 'Saisissez un motif d’au moins 10 caractères'
                  : undefined
            }
          >
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </div>

        {saveError && <p className="text-destructive text-sm">{saveError}</p>}
        {saved && <p className="text-success text-sm">Enregistré.</p>}
      </form>
    </div>
  );
}

function TaxRatesSection() {
  const [rates, setRates] = useState<TaxRateConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [tauxDraft, setTauxDraft] = useState('');
  const [motif, setMotif] = useState('');
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setRates(await listTaxRates());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetch();
  }, [refetch]);

  const editingRate = rates.find((r) => r.id === editingId) ?? null;

  function startEditing(rate: TaxRateConfig) {
    setEditingId(rate.id);
    setTauxDraft(rate.taux);
    setMotif('');
    setRowError(null);
  }

  async function handleSave() {
    if (!editingRate || motif.length < 10) return;
    setSaving(true);
    setRowError(null);
    try {
      await updateTaxRate(editingRate.id, tauxDraft, motif);
      setEditingId(null);
      setMotif('');
      await refetch();
    } catch (err) {
      setRowError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSaving(false);
    }
  }

  const saveDisabledReason = saving
    ? undefined
    : tauxDraft === editingRate?.taux
      ? "Modifiez le taux avant d'enregistrer"
      : motif.length < 10
        ? 'Saisissez un motif d’au moins 10 caractères'
        : undefined;

  return (
    <div className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xs">
      <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
        <h2 className="font-serif text-base font-semibold text-[#141C2F]">
          Taux &amp; taxes
        </h2>
        <p className="text-xs text-[#535C6E]">
          TVA, taxe de séjour (TS) et taxe de promotion touristique (TPT)
        </p>
      </div>

      {loading ? (
        <p className="px-5 py-4 text-sm text-[#535C6E]">Chargement…</p>
      ) : loadError ? (
        <p className="text-destructive px-5 py-4 text-sm">{loadError}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <div className="grid min-w-[620px] grid-cols-[180px_130px_1fr_110px_110px] gap-2 bg-[#FAF8F4]/60 px-5 py-2.5 text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
              <span>Type</span>
              <span>Taux</span>
              <span>Applicable à</span>
              <span>Actif depuis</span>
              <span className="text-right">Action</span>
            </div>
            {rates.map((rate) => (
              <div
                key={rate.id}
                className={`grid min-w-[620px] grid-cols-[180px_130px_1fr_110px_110px] items-center gap-2 border-t border-[#E6E0D4] px-5 py-2.5 text-sm ${editingId === rate.id ? 'bg-[#1E2D6B]/5' : ''}`}
              >
                <span className="font-medium text-[#141C2F]">
                  {TAX_TYPE_LABEL[rate.type] ?? rate.type}
                </span>
                <span className="font-semibold text-[#1E2D6B] tabular-nums">
                  {rate.taux}
                  {TAX_TYPE_UNIT[rate.type] ?? ''}
                </span>
                <span className="truncate text-xs text-[#535C6E]">
                  {rate.applicableA ?? '—'}
                </span>
                <span className="text-xs whitespace-nowrap text-[#535C6E] tabular-nums">
                  {new Date(rate.actifDepuis).toLocaleDateString('fr-FR')}
                </span>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => startEditing(rate)}
                  >
                    Modifier{editingId === rate.id ? ' ▾' : ''}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {editingRate && (
            <div className="flex flex-col gap-3 border-t border-[#E6E0D4] bg-[#FAF8F4]/60 p-5">
              <span className="text-[11px] font-semibold tracking-wide text-[#1E2D6B] uppercase">
                Modifier —{' '}
                {TAX_TYPE_LABEL[editingRate.type] ?? editingRate.type}
              </span>
              <div className="grid grid-cols-[140px_1fr_auto_auto] items-end gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label htmlFor="tauxDraft" className="text-xs font-normal">
                    Nouveau taux
                  </Label>
                  <Input
                    id="tauxDraft"
                    value={tauxDraft}
                    onChange={(e) => setTauxDraft(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="taxMotif" className="text-xs font-normal">
                    Motif (≥ 10 caractères)
                  </Label>
                  <Input
                    id="taxMotif"
                    value={motif}
                    onChange={(e) => setMotif(e.target.value)}
                    placeholder="Ex. Révision annuelle, arrêté municipal 2026"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditingId(null)}
                >
                  Annuler
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  disabled={
                    saving ||
                    tauxDraft === editingRate.taux ||
                    motif.length < 10
                  }
                  disabledReason={saveDisabledReason}
                  onClick={() => void handleSave()}
                >
                  {saving ? 'Enregistrement…' : 'Enregistrer'}
                </Button>
              </div>
              {rowError && (
                <p className="text-destructive text-sm">{rowError}</p>
              )}
              <p className="text-[11px] text-[#535C6E]">
                Le type de taxe est immuable — seul le taux se modifie. Non
                rétroactif : les lignes de folio déjà calculées gardent leur
                taux figé.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

interface SeasonRateEditDraft {
  libelle: string;
  dateDebut: string;
  dateFin: string;
  prixNuit: string;
}

function SeasonRatesSection() {
  const [seasonRates, setSeasonRates] = useState<SeasonRate[]>([]);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<SeasonRateEditDraft>({
    libelle: '',
    dateDebut: '',
    dateFin: '',
    prixNuit: '',
  });
  const [editMotif, setEditMotif] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteMotif, setDeleteMotif] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [createRoomTypeId, setCreateRoomTypeId] = useState('');
  const [createLibelle, setCreateLibelle] = useState('');
  const [createDateDebut, setCreateDateDebut] = useState('');
  const [createDateFin, setCreateDateFin] = useState('');
  const [createPrixNuit, setCreatePrixNuit] = useState('');
  const [createMotif, setCreateMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ratesData, roomsData] = await Promise.all([
        listSeasonRates(),
        listRooms(),
      ]);
      setSeasonRates(ratesData);
      const uniqueTypes = new Map<number, RoomType>();
      for (const room of roomsData)
        uniqueTypes.set(room.roomType.id, room.roomType);
      const types = [...uniqueTypes.values()];
      setRoomTypes(types);
      setCreateRoomTypeId(
        (prev) => prev || (types[0] ? String(types[0].id) : ''),
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetch();
  }, [refetch]);

  function startEditing(rate: SeasonRate) {
    setDeletingId(null);
    setEditingId(rate.id);
    setEditDraft({
      libelle: rate.libelle,
      dateDebut: rate.dateDebut.slice(0, 10),
      dateFin: rate.dateFin.slice(0, 10),
      prixNuit: rate.prixNuit,
    });
    setEditMotif('');
    setActionError(null);
  }

  function startDeleting(rate: SeasonRate) {
    setEditingId(null);
    setDeletingId(rate.id);
    setDeleteMotif('');
    setActionError(null);
  }

  async function handleSaveEdit() {
    if (editingId === null || editMotif.length < 10) return;
    setSavingEdit(true);
    setActionError(null);
    try {
      const input: UpdateSeasonRateInput = { ...editDraft, motif: editMotif };
      await updateSeasonRate(editingId, input);
      setEditingId(null);
      setEditMotif('');
      await refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (deletingId === null || deleteMotif.length < 10) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteSeasonRate(deletingId, deleteMotif);
      setDeletingId(null);
      setDeleteMotif('');
      await refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setDeleting(false);
    }
  }

  const canCreate =
    createRoomTypeId &&
    createLibelle &&
    createDateDebut &&
    createDateFin &&
    createDateFin >= createDateDebut &&
    createPrixNuit &&
    createMotif.length >= 10;

  const createDisabledReason = submitting
    ? undefined
    : !createRoomTypeId
      ? 'Sélectionnez un type de chambre'
      : !createLibelle.trim()
        ? 'Renseignez le libellé de la période'
        : !createDateDebut || !createDateFin
          ? 'Renseignez les dates de début et de fin'
          : createDateFin < createDateDebut
            ? 'La date de fin doit être postérieure ou égale au début'
            : !createPrixNuit
              ? 'Renseignez le prix par nuit'
              : createMotif.length < 10
                ? 'Saisissez un motif d’au moins 10 caractères'
                : undefined;

  const editDisabledReason = savingEdit
    ? undefined
    : editMotif.length < 10
      ? 'Saisissez un motif d’au moins 10 caractères'
      : undefined;

  const deleteDisabledReason = deleting
    ? undefined
    : deleteMotif.length < 10
      ? 'Saisissez un motif d’au moins 10 caractères'
      : undefined;

  async function handleCreate(input: CreateSeasonRateInput) {
    setFormError(null);
    setSubmitting(true);
    try {
      await createSeasonRate(input);
      setCreateLibelle('');
      setCreateDateDebut('');
      setCreateDateFin('');
      setCreatePrixNuit('');
      setCreateMotif('');
      await refetch();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  const roomTypeName = (id: number) =>
    roomTypes.find((rt) => rt.id === id)?.nom ?? `Type #${id}`;

  return (
    <div className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xs">
      <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
        <h2 className="font-serif text-base font-semibold text-[#141C2F]">
          Grille tarifaire
        </h2>
        <p className="text-xs text-[#535C6E]">
          Périodes saisonnières et tarifs par nuitée selon la catégorie de
          chambre
        </p>
      </div>

      {loading ? (
        <p className="px-5 py-4 text-sm text-[#535C6E]">Chargement…</p>
      ) : loadError ? (
        <p className="text-destructive px-5 py-4 text-sm">{loadError}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <div className="grid min-w-[740px] grid-cols-[130px_1fr_105px_105px_110px_175px] gap-2 bg-[#FAF8F4]/60 px-5 py-2.5 text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
              <span>Type</span>
              <span>Libellé</span>
              <span>Début</span>
              <span>Fin</span>
              <span>Prix/nuit</span>
              <span className="text-right">Action</span>
            </div>
            {seasonRates.length === 0 ? (
              <p className="px-5 py-4 text-sm text-[#535C6E]">
                Aucun tarif saisonnier.
              </p>
            ) : (
              seasonRates.map((rate) => (
                <div
                  key={rate.id}
                  className={`grid min-w-[740px] grid-cols-[130px_1fr_105px_105px_110px_175px] items-center gap-2 border-t border-[#E6E0D4] px-5 py-2.5 text-sm ${editingId === rate.id || deletingId === rate.id ? 'bg-[#1E2D6B]/5' : ''}`}
                >
                  <span className="font-medium text-[#141C2F]">
                    {roomTypeName(rate.roomTypeId)}
                  </span>
                  <span className="truncate text-[#141C2F]">{rate.libelle}</span>
                  <span className="text-xs text-[#535C6E] tabular-nums">
                    {rate.dateDebut.slice(0, 10)}
                  </span>
                  <span className="text-xs text-[#535C6E] tabular-nums">
                    {rate.dateFin.slice(0, 10)}
                  </span>
                  <span className="font-semibold text-[#1E2D6B] tabular-nums">
                    {rate.prixNuit} MAD
                  </span>
                  <div className="flex justify-end gap-1.5">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => startEditing(rate)}
                    >
                      Modifier{editingId === rate.id ? ' ▾' : ''}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="destructive"
                      onClick={() => startDeleting(rate)}
                    >
                      Supprimer{deletingId === rate.id ? ' ▾' : ''}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          {actionError && (
            <p className="text-destructive px-5 pt-3 text-sm">{actionError}</p>
          )}

          {editingId !== null ? (
            <div className="flex flex-col gap-3 border-t border-[#E6E0D4] bg-[#FAF8F4]/60 p-5">
              <span className="text-[11px] font-semibold tracking-wide text-[#1E2D6B] uppercase">
                Modifier la période
              </span>
              <div className="flex flex-wrap gap-2.5">
                <div className="flex min-w-[160px] flex-1 flex-col gap-1">
                  <Label htmlFor="editLibelle" className="text-xs font-normal">
                    Libellé
                  </Label>
                  <Input
                    id="editLibelle"
                    value={editDraft.libelle}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, libelle: e.target.value })
                    }
                  />
                </div>
                <DateRangeField
                  idPrefix="edit-season-rate"
                  startValue={editDraft.dateDebut}
                  endValue={editDraft.dateFin}
                  onStartChange={(v) =>
                    setEditDraft({ ...editDraft, dateDebut: v })
                  }
                  onEndChange={(v) =>
                    setEditDraft({ ...editDraft, dateFin: v })
                  }
                />
                <div className="flex min-w-[110px] flex-col gap-1">
                  <Label htmlFor="editPrixNuit" className="text-xs font-normal">
                    Prix/nuit (MAD)
                  </Label>
                  <Input
                    id="editPrixNuit"
                    type="number"
                    step="0.01"
                    value={editDraft.prixNuit}
                    onChange={(e) =>
                      setEditDraft({ ...editDraft, prixNuit: e.target.value })
                    }
                    className="tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label
                    htmlFor="editSeasonMotif"
                    className="text-xs font-normal"
                  >
                    Motif (≥ 10 caractères)
                  </Label>
                  <Input
                    id="editSeasonMotif"
                    value={editMotif}
                    onChange={(e) => setEditMotif(e.target.value)}
                    placeholder="Ex. Correction du prix suite à erreur de saisie"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditingId(null)}
                >
                  Annuler
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  disabled={savingEdit || editMotif.length < 10}
                  disabledReason={editDisabledReason}
                  onClick={() => void handleSaveEdit()}
                >
                  {savingEdit ? 'Enregistrement…' : 'Enregistrer'}
                </Button>
              </div>
              <p className="text-[11px] text-[#535C6E]">
                Refusée si la nouvelle période chevauche une autre période
                existante du même type de chambre.
              </p>
            </div>
          ) : deletingId !== null ? (
            <div className="flex flex-col gap-3 border-t border-[#E6E0D4] bg-[#FAF8F4]/60 p-5">
              <span className="text-destructive text-[11px] font-semibold tracking-wide uppercase">
                Confirmer la suppression de la période
              </span>
              <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label
                    htmlFor="deleteSeasonMotif"
                    className="text-xs font-normal"
                  >
                    Motif (≥ 10 caractères)
                  </Label>
                  <Input
                    id="deleteSeasonMotif"
                    value={deleteMotif}
                    onChange={(e) => setDeleteMotif(e.target.value)}
                    placeholder="Motif de suppression"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDeletingId(null)}
                >
                  Annuler
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={deleting || deleteMotif.length < 10}
                  disabledReason={deleteDisabledReason}
                  onClick={() => void handleConfirmDelete()}
                >
                  {deleting ? 'Suppression…' : 'Supprimer'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 border-t border-[#E6E0D4] bg-[#FAF8F4]/60 p-5">
              <span className="text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
                Nouvelle période tarifaire
              </span>
              <div className="flex flex-wrap gap-2.5">
                <div className="flex min-w-[140px] flex-1 flex-col gap-1">
                  <Label
                    htmlFor="createRoomType"
                    className="text-xs font-normal"
                  >
                    Type de chambre
                  </Label>
                  <Select
                    value={createRoomTypeId}
                    onValueChange={(v) => v && setCreateRoomTypeId(v)}
                    items={roomTypes.map((rt) => ({
                      value: String(rt.id),
                      label: rt.nom,
                    }))}
                  >
                    <SelectTrigger
                      id="createRoomType"
                      className="h-[34px] w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roomTypes.map((rt) => (
                        <SelectItem key={rt.id} value={String(rt.id)}>
                          {rt.nom}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex min-w-[160px] flex-1 flex-col gap-1">
                  <Label
                    htmlFor="createLibelle"
                    className="text-xs font-normal"
                  >
                    Libellé
                  </Label>
                  <Input
                    id="createLibelle"
                    value={createLibelle}
                    onChange={(e) => setCreateLibelle(e.target.value)}
                    placeholder="Ex. Haute saison été"
                  />
                </div>
                <DateRangeField
                  idPrefix="create-season-rate"
                  startValue={createDateDebut}
                  endValue={createDateFin}
                  onStartChange={setCreateDateDebut}
                  onEndChange={setCreateDateFin}
                />
                <div className="flex min-w-[110px] flex-col gap-1">
                  <Label
                    htmlFor="createPrixNuit"
                    className="text-xs font-normal"
                  >
                    Prix/nuit (MAD)
                  </Label>
                  <Input
                    id="createPrixNuit"
                    type="number"
                    min="0"
                    step="0.01"
                    value={createPrixNuit}
                    onChange={(e) => setCreatePrixNuit(e.target.value)}
                    className="tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-[1fr_auto] items-end gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label
                    htmlFor="createSeasonMotif"
                    className="text-xs font-normal"
                  >
                    Motif (≥ 10 caractères)
                  </Label>
                  <Input
                    id="createSeasonMotif"
                    value={createMotif}
                    onChange={(e) => setCreateMotif(e.target.value)}
                    placeholder="Ex. Grille été 2026 validée par la direction"
                  />
                </div>
                <Button
                  size="sm"
                  variant="default"
                  disabled={submitting || !canCreate}
                  disabledReason={createDisabledReason}
                  onClick={() =>
                    void handleCreate({
                      roomTypeId: Number(createRoomTypeId),
                      libelle: createLibelle,
                      dateDebut: createDateDebut,
                      dateFin: createDateFin,
                      prixNuit: createPrixNuit,
                      motif: createMotif,
                    })
                  }
                >
                  {submitting ? 'Création…' : 'Créer la période'}
                </Button>
              </div>
              {formError && (
                <p className="text-destructive text-sm">{formError}</p>
              )}
              <p className="text-[11px] text-[#535C6E]">
                Refusée si elle chevauche une période existante du même type de
                chambre.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// CH-009 (F10, channel-manager) — sans mapping configuré, un import de
// réservation OTA échoue explicitement en 404 (ChannelManagerService,
// docs/governance/REGISTRE_CHANTIERS.md) plutôt que de deviner un type de
// chambre. Permission réutilisée : parameters:write/read, même logique que
// SeasonRate/TaxRateConfig ci-dessus (configuration exceptionnelle, pas une
// opération métier quotidienne).
function ChannelManagerSection() {
  const [mappings, setMappings] = useState<ChannelRoomTypeMapping[]>([]);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteMotif, setDeleteMotif] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [createCanal, setCreateCanal] = useState<CanalOTA>('BOOKING_COM');
  const [createExternalId, setCreateExternalId] = useState('');
  const [createRoomTypeId, setCreateRoomTypeId] = useState('');
  const [createMotif, setCreateMotif] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [mappingsData, roomsData] = await Promise.all([
        listChannelMappings(),
        listRooms(),
      ]);
      setMappings(mappingsData);
      const uniqueTypes = new Map<number, RoomType>();
      for (const room of roomsData)
        uniqueTypes.set(room.roomType.id, room.roomType);
      const types = [...uniqueTypes.values()];
      setRoomTypes(types);
      setCreateRoomTypeId(
        (prev) => prev || (types[0] ? String(types[0].id) : ''),
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetch();
  }, [refetch]);

  function startDeleting(mapping: ChannelRoomTypeMapping) {
    setDeletingId(mapping.id);
    setDeleteMotif('');
    setActionError(null);
  }

  async function handleConfirmDelete() {
    if (deletingId === null || deleteMotif.length < 10) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteChannelMapping(deletingId, deleteMotif);
      setDeletingId(null);
      setDeleteMotif('');
      await refetch();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setDeleting(false);
    }
  }

  const canCreate =
    createExternalId && createRoomTypeId && createMotif.length >= 10;

  const createDisabledReason = submitting
    ? undefined
    : !createExternalId.trim()
      ? "Renseignez l'ID externe du canal"
      : !createRoomTypeId
        ? 'Sélectionnez un type de chambre local'
        : createMotif.length < 10
          ? 'Saisissez un motif d’au moins 10 caractères'
          : undefined;

  const deleteDisabledReason = deleting
    ? undefined
    : deleteMotif.length < 10
      ? 'Saisissez un motif d’au moins 10 caractères'
      : undefined;

  async function handleCreate(input: CreateChannelRoomTypeMappingInput) {
    setFormError(null);
    setSubmitting(true);
    try {
      await createChannelMapping(input);
      setCreateExternalId('');
      setCreateMotif('');
      await refetch();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xs">
      <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
        <h2 className="font-serif text-base font-semibold text-[#141C2F]">
          Canaux OTA
        </h2>
        <p className="text-xs text-[#535C6E]">
          Correspondance entre les identifiants externes OTA et les catégories
          locales
        </p>
      </div>

      {loading ? (
        <p className="px-5 py-4 text-sm text-[#535C6E]">Chargement…</p>
      ) : loadError ? (
        <p className="text-destructive px-5 py-4 text-sm">{loadError}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <div className="grid min-w-[620px] grid-cols-[140px_1fr_150px_110px_110px] gap-2 bg-[#FAF8F4]/60 px-5 py-2.5 text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
              <span>Canal</span>
              <span>ID externe</span>
              <span>Type local</span>
              <span>Créé le</span>
              <span className="text-right">Action</span>
            </div>
            {mappings.length === 0 ? (
              <p className="px-5 py-4 text-sm text-[#535C6E]">
                Aucun mapping configuré.
              </p>
            ) : (
              mappings.map((mapping) => (
                <div
                  key={mapping.id}
                  className={`grid min-w-[620px] grid-cols-[140px_1fr_150px_110px_110px] items-center gap-2 border-t border-[#E6E0D4] px-5 py-2.5 text-sm ${deletingId === mapping.id ? 'bg-[#1E2D6B]/5' : ''}`}
                >
                  <Badge
                    variant={CANAL_OTA_BADGE_VARIANT[mapping.canal]}
                    className="w-fit"
                  >
                    {CANAL_OTA_LABEL[mapping.canal]}
                  </Badge>
                  <span className="truncate font-medium text-[#141C2F]">
                    {mapping.externalRoomTypeId}
                  </span>
                  <span className="text-xs text-[#535C6E]">
                    {mapping.roomType.nom}
                  </span>
                  <span className="text-xs whitespace-nowrap text-[#535C6E] tabular-nums">
                    {new Date(mapping.createdAt).toLocaleDateString('fr-FR')}
                  </span>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="xs"
                      variant="destructive"
                      onClick={() => startDeleting(mapping)}
                    >
                      Retirer{deletingId === mapping.id ? ' ▾' : ''}
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          {actionError && (
            <p className="text-destructive px-5 pt-3 text-sm">{actionError}</p>
          )}

          {deletingId !== null ? (
            <div className="flex flex-col gap-3 border-t border-[#E6E0D4] bg-[#FAF8F4]/60 p-5">
              <span className="text-destructive text-[11px] font-semibold tracking-wide uppercase">
                Confirmer le retrait
              </span>
              <div className="grid grid-cols-[1fr_auto_auto] items-end gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label
                    htmlFor="deleteMappingMotif"
                    className="text-xs font-normal"
                  >
                    Motif (≥ 10 caractères)
                  </Label>
                  <Input
                    id="deleteMappingMotif"
                    value={deleteMotif}
                    onChange={(e) => setDeleteMotif(e.target.value)}
                    placeholder="Motif de retrait"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setDeletingId(null)}
                >
                  Annuler
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={deleting || deleteMotif.length < 10}
                  disabledReason={deleteDisabledReason}
                  onClick={() => void handleConfirmDelete()}
                >
                  {deleting ? 'Retrait…' : 'Retirer'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 border-t border-[#E6E0D4] bg-[#FAF8F4]/60 p-5">
              <span className="text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
                Nouvelle correspondance
              </span>
              <div className="flex flex-wrap gap-2.5">
                <div className="flex min-w-[140px] flex-1 flex-col gap-1">
                  <Label htmlFor="createCanal" className="text-xs font-normal">
                    Canal
                  </Label>
                  <Select
                    value={createCanal}
                    onValueChange={(v) => v && setCreateCanal(v as CanalOTA)}
                    items={Object.entries(CANAL_OTA_LABEL).map(
                      ([value, label]) => ({ value, label }),
                    )}
                  >
                    <SelectTrigger id="createCanal" className="h-[34px] w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(CANAL_OTA_LABEL).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex min-w-[160px] flex-1 flex-col gap-1">
                  <Label
                    htmlFor="createExternalId"
                    className="text-xs font-normal"
                  >
                    ID externe (canal)
                  </Label>
                  <Input
                    id="createExternalId"
                    value={createExternalId}
                    onChange={(e) => setCreateExternalId(e.target.value)}
                    placeholder="Ex. RT-DLX-7731"
                  />
                </div>
                <div className="flex min-w-[140px] flex-1 flex-col gap-1">
                  <Label
                    htmlFor="createMappingRoomType"
                    className="text-xs font-normal"
                  >
                    Type de chambre local
                  </Label>
                  <Select
                    value={createRoomTypeId}
                    onValueChange={(v) => v && setCreateRoomTypeId(v)}
                    items={roomTypes.map((rt) => ({
                      value: String(rt.id),
                      label: rt.nom,
                    }))}
                  >
                    <SelectTrigger
                      id="createMappingRoomType"
                      className="h-[34px] w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roomTypes.map((rt) => (
                        <SelectItem key={rt.id} value={String(rt.id)}>
                          {rt.nom}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-[1fr_auto] items-end gap-2.5">
                <div className="flex flex-col gap-1">
                  <Label
                    htmlFor="createMappingMotif"
                    className="text-xs font-normal"
                  >
                    Motif (≥ 10 caractères)
                  </Label>
                  <Input
                    id="createMappingMotif"
                    value={createMotif}
                    onChange={(e) => setCreateMotif(e.target.value)}
                    placeholder="Ex. Nouveau type de chambre ouvert sur Booking.com"
                  />
                </div>
                <Button
                  size="sm"
                  variant="default"
                  disabled={submitting || !canCreate}
                  disabledReason={createDisabledReason}
                  onClick={() =>
                    void handleCreate({
                      canal: createCanal,
                      externalRoomTypeId: createExternalId,
                      roomTypeId: Number(createRoomTypeId),
                      motif: createMotif,
                    })
                  }
                >
                  {submitting ? 'Création…' : 'Créer la correspondance'}
                </Button>
              </div>
              {formError && (
                <p className="text-destructive text-sm">{formError}</p>
              )}
              <p className="text-[11px] text-[#535C6E]">
                Walk-in et Direct n&apos;ont jamais de correspondance OTA —
                aucun webhook entrant pour ces deux canaux.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

type NiveauAcces = 'none' | 'read' | 'write' | 'total';

const NIVEAU_LABEL: Record<NiveauAcces, string> = {
  none: 'Aucun accès',
  read: 'Lecture',
  write: 'Écriture',
  total: 'Total (validation/suppression)',
};

function RbacAccessBadge({ niveau }: { niveau: NiveauAcces }) {
  if (niveau === 'none') {
    return (
      <span
        aria-label={NIVEAU_LABEL.none}
        className="inline-flex size-6 items-center justify-center rounded-full border border-[#E6E0D4] bg-[#FAF8F4] text-[10px] text-[#535C6E]/50"
      >
        —
      </span>
    );
  }
  if (niveau === 'read') {
    return (
      <span
        aria-label={NIVEAU_LABEL.read}
        className="inline-flex size-6 items-center justify-center rounded-full border border-[#1E2D6B]/30 bg-[#1E2D6B]/10 text-[#1E2D6B]"
      >
        <Eye className="size-3.5" />
      </span>
    );
  }
  if (niveau === 'write') {
    return (
      <span
        aria-label={NIVEAU_LABEL.write}
        className="inline-flex size-6 items-center justify-center rounded-full bg-[#1E2D6B] text-white shadow-xs"
      >
        <Check className="size-3.5" />
      </span>
    );
  }
  return (
    <span
      aria-label={NIVEAU_LABEL.total}
      className="inline-flex size-6 items-center justify-center rounded-full bg-[#C29B59] text-white shadow-xs ring-2 ring-[#C29B59]/25"
    >
      <ShieldCheck className="size-3.5" />
    </span>
  );
}

function niveauAcces(actions: string[]): NiveauAcces {
  if (actions.length === 0) return 'none';
  if (actions.some((a) => a !== 'read' && a !== 'write')) return 'total';
  if (actions.includes('write')) return 'write';
  return 'read';
}

// Handoff design final, lot 6 (Parametres.dc.html, matrice RBAC) —
// lecture seule stricte : aucune case n'est cliquable, aucune mutation
// possible depuis cet écran (INV : le seul chemin d'écriture de
// RolePermission reste `backend/prisma/seed.ts`, CLAUDE.md « RBAC »).
// Contrairement au mockup, les rôles/modules affichés sont les vrais
// (7 rôles seedés, 15 modules réels) — jamais les libellés d'exemple
// « Réception/Housekeep./Direction » du mockup, qui ne correspondent à
// aucun rôle réel de ce projet.
function RbacMatrixSection() {
  const [matrix, setMatrix] = useState<RbacMatrix | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState('');

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    getRbacMatrix()
      .then(setMatrix)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Erreur de chargement'),
      )
      .finally(() => setLoading(false));
  }, []);

  const filteredModules = useMemo(() => {
    if (!matrix) return [];
    const q = moduleFilter.trim().toLowerCase();
    if (!q) return matrix.modules;
    return matrix.modules.filter((m) => m.toLowerCase().includes(q));
  }, [matrix, moduleFilter]);

  return (
    <div className="overflow-hidden rounded-xl border border-[#E6E0D4] bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
        <div>
          <h2 className="font-serif text-base font-semibold text-[#141C2F]">
            Rôles &amp; permissions
          </h2>
          <p className="text-xs text-[#535C6E]">
            Matrice d&apos;accès par module (lecture seule)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#535C6E]">
          {(Object.keys(NIVEAU_LABEL) as NiveauAcces[]).map((niveau) => (
            <span key={niveau} className="flex items-center gap-1.5">
              <RbacAccessBadge niveau={niveau} />
              <span>{NIVEAU_LABEL[niveau]}</span>
            </span>
          ))}
        </div>
      </div>

      {loading && (
        <p className="px-5 py-4 text-sm text-[#535C6E]">Chargement…</p>
      )}
      {error && <p className="text-destructive px-5 py-4 text-sm">{error}</p>}

      {matrix && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-white px-5 py-3">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-[#535C6E]" />
              <Input
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                placeholder="Filtrer un module…"
                aria-label="Filtrer les modules"
                className="pl-8 text-xs"
              />
            </div>
            <span className="text-xs font-medium text-[#535C6E] tabular-nums">
              {filteredModules.length} / {matrix.modules.length} module(s) ·{' '}
              {matrix.roles.length} rôle(s)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 border-b border-[#E6E0D4] bg-[#FAF8F4] px-5 py-2.5 text-left font-semibold tracking-wide text-[#535C6E] uppercase">
                    Module
                  </th>
                  {matrix.roles.map((role) => (
                    <th
                      key={role.id}
                      className="border-b border-l border-[#E6E0D4] bg-[#FAF8F4] px-2.5 py-2.5 text-center font-semibold tracking-wide text-[#1E2D6B] uppercase"
                    >
                      {role.nom}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredModules.length === 0 ? (
                  <tr>
                    <td
                      colSpan={matrix.roles.length + 1}
                      className="px-5 py-6 text-center text-sm text-[#535C6E]"
                    >
                      Aucun module ne correspond à « {moduleFilter} ».
                    </td>
                  </tr>
                ) : (
                  filteredModules.map((module) => (
                    <tr
                      key={module}
                      className="transition-colors hover:bg-[#FAF8F4]/70"
                    >
                      <td className="sticky left-0 border-b border-[#E6E0D4] bg-white px-5 py-2.5 font-medium text-[#141C2F]">
                        {module}
                      </td>
                      {matrix.roles.map((role) => {
                        const niveau = niveauAcces(
                          role.actionsParModule[module] ?? [],
                        );
                        return (
                          <td
                            key={role.id}
                            className="border-b border-l border-[#E6E0D4] px-2.5 py-2 text-center"
                            title={`${role.nom} · ${module} : ${NIVEAU_LABEL[niveau]}`}
                          >
                            <RbacAccessBadge niveau={niveau} />
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="border-t border-[#E6E0D4] bg-[#FAF8F4]/50 px-5 py-3 text-[11px] text-[#535C6E]">
        Lecture seule — reflet direct des droits configurés par la direction
        système.
      </p>
    </div>
  );
}
