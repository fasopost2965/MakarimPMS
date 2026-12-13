import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarRange,
  Lock,
  Percent,
  BedDouble,
  Plus,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  Globe2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormModal } from '@/components/ui/form-modal';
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
  createTaxRate,
  createUser,
  deleteChannelMapping,
  deleteSeasonRate,
  getHotelConfig,
  getRbacMatrix,
  listChannelMappings,
  listSeasonRates,
  listTaxRates,
  listUsers,
  updateHotelConfig,
  updateRolePermissions,
  updateSeasonRate,
  updateTaxRate,
  updateUser,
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
  TaxMode,
  TaxRateConfig,
  UpdateSeasonRateInput,
  UserAccount,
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

type ParametersTab =
  'identite' | 'taxes' | 'tarifs' | 'canaux' | 'chambres' | 'roles';

interface SubNavItem {
  id: ParametersTab;
  label: string;
  icon: typeof Building2;
}

const SUBNAV_ITEMS: SubNavItem[] = [
  { id: 'identite', label: "Identité de l'hôtel", icon: Building2 },
  { id: 'taxes', label: 'Taux & taxes', icon: Percent },
  { id: 'tarifs', label: 'Grille tarifaire', icon: CalendarRange },
  { id: 'canaux', label: 'Canaux OTA', icon: Globe2 },
  { id: 'chambres', label: 'Chambres & types', icon: BedDouble },
  { id: 'roles', label: 'Utilisateurs & rôles', icon: Users },
];

export function ParametersPage({
  onBrandingUpdated,
}: {
  onBrandingUpdated?: (branding: Branding) => void;
} = {}) {
  const [activeTab, setActiveTab] = useState<ParametersTab>('identite');

  return (
    <div className="animate-makarim-in mx-auto flex h-full w-full max-w-[1440px] flex-col gap-6 overflow-auto p-5 text-[#141C2F] sm:p-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E0D4] pb-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-6 rounded-full bg-[#C29B59]" />
            <span className="text-[11px] font-bold tracking-[0.14em] text-[#7B5E2A] uppercase">
              Administration &amp; Gouvernance
            </span>
          </div>
          <h1 className="font-serif mt-0.5 text-2xl font-semibold tracking-tight text-[#141C2F] sm:text-3xl">
            Paramètres de l&apos;établissement
          </h1>
          <p className="text-xs text-[#535C6E]">
            Identité légale, fiscalité marocaine, tarification saisonnière,
            canaux OTA, comptes utilisateurs et matrice d&apos;habilitations.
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
        <div
          aria-label="Sections des paramètres"
          role="tablist"
          aria-orientation="vertical"
          className="sticky top-0 flex flex-col gap-1 rounded-2xl border border-[#E6E0D4] bg-white p-2.5 shadow-[var(--shadow-card)]"
        >
          <span className="px-2.5 pt-1 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#535C6E] uppercase">
            Sections
          </span>
          {SUBNAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(id)}
                className={`relative flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors ${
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
              </button>
            );
          })}
        </div>

        <div role="tabpanel" className="flex min-w-0 flex-col gap-6">
          {activeTab === 'identite' && (
            <HotelIdentitySection onBrandingUpdated={onBrandingUpdated} />
          )}
          {activeTab === 'taxes' && <TaxRatesSection />}
          {activeTab === 'tarifs' && <SeasonRatesSection />}
          {activeTab === 'canaux' && <ChannelManagerSection />}
          {activeTab === 'chambres' && (
            <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
              <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
                    <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                      Chambres &amp; types
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-[#535C6E]">
                    Inventaire des chambres par étage et catégories tarifaires
                    de base
                  </p>
                </div>
              </div>
              <div className="p-5">
                <RoomsSection />
              </div>
            </div>
          )}
          {activeTab === 'roles' && <UsersAndRolesSection />}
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
  const [initialConfig, setInitialConfig] = useState<HotelConfig | null>(null);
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
      .then((data) => {
        setConfig(data);
        setInitialConfig(data);
      })
      .catch((err: unknown) =>
        setLoadError(
          err instanceof Error ? err.message : 'Erreur de chargement',
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  const hasFiscalChange = useMemo(() => {
    if (!config || !initialConfig) return false;
    return (
      config.ice !== initialConfig.ice ||
      config.identifiantFiscal !== initialConfig.identifiantFiscal ||
      config.rc !== initialConfig.rc ||
      (config.formatNumeroFacture ?? 'FAC-YYYYMM-NNNNNN') !==
        (initialConfig.formatNumeroFacture ?? 'FAC-YYYYMM-NNNNNN') ||
      config.devise !== initialConfig.devise
    );
  }, [config, initialConfig]);

  const motifRequired = hasFiscalChange;
  const motifTooShort = motifRequired && motif.trim().length < 10;

  if (loading)
    return (
      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
        <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
            <h2 className="font-serif text-base font-semibold text-[#141C2F]">
              Identité de l&apos;hôtel
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#535C6E]">
            Fiche légale, fiscale et personnalisation visuelle
          </p>
        </div>
        <p className="px-5 py-4 text-sm text-[#535C6E]">Chargement…</p>
      </div>
    );
  if (loadError)
    return (
      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
        <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
            <h2 className="font-serif text-base font-semibold text-[#141C2F]">
              Identité de l&apos;hôtel
            </h2>
          </div>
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
    if (!config || motifTooShort || bgError || bgValidating) return;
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
        ...(motif.trim().length > 0 ? { motif: motif.trim() } : {}),
      });
      setConfig(updated);
      setInitialConfig(updated);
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
    <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
          <h2 className="font-serif text-base font-semibold text-[#141C2F]">
            Identité de l&apos;hôtel
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-[#535C6E]">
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
            {bgDraft !== null &&
              (bgDraft !== undefined || Boolean(config.loginBackgroundUrl)) && (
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
                {(
                  bgDraft !== undefined
                    ? Boolean(bgDraft)
                    : Boolean(config.loginBackgroundUrl)
                )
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
              {motifRequired
                ? 'Motif (≥ 10 caractères, obligatoire — modification fiscale ou légale ADR-005)'
                : "Motif (optionnel pour les changements d'apparence ou coordonnées)"}
            </Label>
            <Input
              id="motif"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder={
                motifRequired
                  ? 'Ex. Mise à jour du RC suite au renouvellement 2026'
                  : 'Optionnel — une trace automatique sera enregistrée dans le journal d’audit'
              }
              required={motifRequired}
            />
          </div>
          <Button
            type="submit"
            disabled={
              saving || motifTooShort || Boolean(bgError) || bgValidating
            }
            disabledReason={
              bgError
                ? "Corrigez l'image de fond Login invalide avant d'enregistrer"
                : motifTooShort
                  ? 'Saisissez un motif d’au moins 10 caractères pour toute modification fiscale ou légale'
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

const TAX_MODE_LABEL: Record<TaxMode, string> = {
  POURCENTAGE: 'Pourcentage (%)',
  MONTANT_FIXE: 'Montant fixe (MAD)',
};

function formatTaxDisplay(rate: TaxRateConfig): string {
  if (rate.mode === 'MONTANT_FIXE') {
    return `${rate.taux} MAD`;
  }
  if (rate.mode === 'POURCENTAGE') {
    return `${rate.taux}%`;
  }
  return `${rate.taux}${TAX_TYPE_UNIT[rate.type] ?? ''}`;
}

function TaxRatesSection() {
  const [rates, setRates] = useState<TaxRateConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modale de création (« + Nouvelle taxe »)
  const [createOpen, setCreateOpen] = useState(false);
  const [createType, setCreateType] = useState('');
  const [createMode, setCreateMode] = useState<TaxMode>('POURCENTAGE');
  const [createTaux, setCreateTaux] = useState('');
  const [createApplicableA, setCreateApplicableA] = useState('');
  const [createApplicableParDefaut, setCreateApplicableParDefaut] =
    useState(true);
  const [createCollectePourTresor, setCreateCollectePourTresor] =
    useState(false);
  const [createActif, setCreateActif] = useState(true);
  const [createMotif, setCreateMotif] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Modale de modification d'une taxe existante
  const [editingRate, setEditingRate] = useState<TaxRateConfig | null>(null);
  const [tauxDraft, setTauxDraft] = useState('');
  const [modeDraft, setModeDraft] = useState<TaxMode>('POURCENTAGE');
  const [applicableADraft, setApplicableADraft] = useState('');
  const [applicableParDefautDraft, setApplicableParDefautDraft] =
    useState(true);
  const [collectePourTresorDraft, setCollectePourTresorDraft] = useState(false);
  const [actifDraft, setActifDraft] = useState(true);
  const [editMotif, setEditMotif] = useState('');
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

  function openCreateModal() {
    setCreateType('');
    setCreateMode('POURCENTAGE');
    setCreateTaux('');
    setCreateApplicableA('');
    setCreateApplicableParDefaut(true);
    setCreateCollectePourTresor(false);
    setCreateActif(true);
    setCreateMotif('');
    setCreateError(null);
    setCreateOpen(true);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !createType.trim() ||
      !createTaux.trim() ||
      createMotif.trim().length < 10
    )
      return;
    setCreating(true);
    setCreateError(null);
    try {
      await createTaxRate({
        type: createType.trim(),
        mode: createMode,
        taux: createTaux.trim(),
        applicableA: createApplicableA.trim() || undefined,
        applicableParDefaut: createApplicableParDefaut,
        collectePourTresor: createCollectePourTresor,
        actif: createActif,
        motif: createMotif.trim(),
      });
      setCreateOpen(false);
      await refetch();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setCreating(false);
    }
  }

  function startEditing(rate: TaxRateConfig) {
    setEditingRate(rate);
    setTauxDraft(rate.taux);
    setModeDraft(rate.mode ?? 'POURCENTAGE');
    setApplicableADraft(rate.applicableA ?? '');
    setApplicableParDefautDraft(rate.applicableParDefaut ?? true);
    setCollectePourTresorDraft(rate.collectePourTresor ?? false);
    setActifDraft(rate.actif ?? true);
    setEditMotif('');
    setRowError(null);
  }

  const editHasChanges = editingRate
    ? tauxDraft !== editingRate.taux ||
      modeDraft !== (editingRate.mode ?? 'POURCENTAGE') ||
      applicableADraft.trim() !== (editingRate.applicableA ?? '').trim() ||
      applicableParDefautDraft !== (editingRate.applicableParDefaut ?? true) ||
      collectePourTresorDraft !== (editingRate.collectePourTresor ?? false) ||
      actifDraft !== (editingRate.actif ?? true)
    : false;

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRate || !editHasChanges || editMotif.trim().length < 10) return;
    setSaving(true);
    setRowError(null);
    try {
      await updateTaxRate(editingRate.id, {
        taux: tauxDraft.trim(),
        mode: modeDraft,
        applicableA: applicableADraft.trim() || null,
        applicableParDefaut: applicableParDefautDraft,
        collectePourTresor: collectePourTresorDraft,
        actif: actifDraft,
        motif: editMotif.trim(),
      });
      setEditingRate(null);
      setEditMotif('');
      await refetch();
    } catch (err) {
      setRowError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setSaving(false);
    }
  }

  const saveDisabledReason = saving
    ? undefined
    : !editHasChanges
      ? "Modifiez au moins un paramètre avant d'enregistrer"
      : editMotif.trim().length < 10
        ? 'Saisissez un motif d’au moins 10 caractères'
        : undefined;

  const createDisabledReason = creating
    ? undefined
    : !createType.trim()
      ? 'Saisissez un code ou libellé de taxe'
      : !createTaux.trim()
        ? 'Saisissez un taux ou montant'
        : createMotif.trim().length < 10
          ? 'Saisissez un motif d’au moins 10 caractères'
          : undefined;

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
            <h2 className="font-serif text-base font-semibold text-[#141C2F]">
              Taux &amp; taxes
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#535C6E]">
            TVA, taxe de séjour (TS), TPT et taxes locales configurables sans
            migration
          </p>
        </div>
        <Button type="button" size="sm" onClick={openCreateModal}>
          <Plus className="mr-1.5 size-3.5" />
          Nouvelle taxe
        </Button>
      </div>

      {loading ? (
        <p className="px-5 py-4 text-sm text-[#535C6E]">Chargement…</p>
      ) : loadError ? (
        <p className="text-destructive px-5 py-4 text-sm">{loadError}</p>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[760px] grid-cols-[1.4fr_110px_1.1fr_1.1fr_95px_95px] gap-2 bg-[#FAF8F4]/60 px-5 py-2.5 text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
            <span>Type</span>
            <span>Taux</span>
            <span>Applicable à</span>
            <span>Règles</span>
            <span>Statut</span>
            <span className="text-right">Action</span>
          </div>
          {rates.map((rate) => (
            <div
              key={rate.id}
              className={`grid min-w-[760px] grid-cols-[1.4fr_110px_1.1fr_1.1fr_95px_95px] items-center gap-2 border-t border-[#E6E0D4] px-5 py-2.5 text-sm ${editingRate?.id === rate.id ? 'bg-[#1E2D6B]/5' : ''}`}
            >
              <div className="flex flex-col">
                <span className="font-medium text-[#141C2F]">
                  {TAX_TYPE_LABEL[rate.type] ?? rate.type}
                </span>
                <span className="text-[11px] text-[#535C6E]">
                  {rate.type} ·{' '}
                  {rate.mode === 'MONTANT_FIXE' ? 'Fixe' : 'Pourcentage'}
                </span>
              </div>
              <span className="font-semibold text-[#1E2D6B] tabular-nums">
                {formatTaxDisplay(rate)}
              </span>
              <span className="truncate text-xs text-[#535C6E]">
                {rate.applicableA ?? '—'}
              </span>
              <div className="flex flex-wrap gap-1">
                <Badge
                  variant={rate.applicableParDefaut ? 'info' : 'secondary'}
                  className="text-[10px]"
                >
                  {rate.applicableParDefaut ? 'Par défaut' : 'Optionnelle'}
                </Badge>
                {rate.collectePourTresor && (
                  <Badge variant="warning" className="text-[10px]">
                    Trésor
                  </Badge>
                )}
              </div>
              <div>
                <Badge variant={rate.actif ? 'success' : 'secondary'}>
                  {rate.actif ? 'Actif' : 'Suspendu'}
                </Badge>
              </div>
              <div className="flex justify-end">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => startEditing(rate)}
                >
                  Modifier
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="border-t border-[#E6E0D4] bg-[#FAF8F4]/50 px-5 py-3 text-[11px] text-[#535C6E]">
        Non rétroactif : les lignes de folio déjà calculées gardent leur taux
        figé. Toute création ou modification fiscale exige un motif tracé dans
        l&apos;audit (ADR-005).
      </p>

      <FormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Nouvelle taxe configurable"
        description="Créez une nouvelle taxe (ex. taxe touristique régionale, éco-participation) immédiatement exploitable à la facturation."
        onSubmit={handleCreateSubmit}
        submitLabel="Créer la taxe"
        submitting={creating}
        submittingLabel="Création…"
        submitDisabled={
          !createType.trim() ||
          !createTaux.trim() ||
          createMotif.trim().length < 10
        }
        submitDisabledReason={createDisabledReason}
        error={createError}
        size="lg"
      >
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="newTaxType">Code / libellé</Label>
            <Input
              id="newTaxType"
              value={createType}
              onChange={(e) => setCreateType(e.target.value)}
              placeholder="Ex. TAXE_TOURISTIQUE_REG"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="newTaxMode">Mode de calcul</Label>
            <Select
              value={createMode}
              onValueChange={(v) => {
                if (v === 'POURCENTAGE' || v === 'MONTANT_FIXE')
                  setCreateMode(v);
              }}
            >
              <SelectTrigger id="newTaxMode">
                <SelectValue>
                  {(v: string | null) =>
                    v === 'MONTANT_FIXE'
                      ? TAX_MODE_LABEL.MONTANT_FIXE
                      : TAX_MODE_LABEL.POURCENTAGE
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="POURCENTAGE">
                  {TAX_MODE_LABEL.POURCENTAGE}
                </SelectItem>
                <SelectItem value="MONTANT_FIXE">
                  {TAX_MODE_LABEL.MONTANT_FIXE}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="newTaxTaux">
              {createMode === 'MONTANT_FIXE' ? 'Montant (MAD)' : 'Taux (%)'}
            </Label>
            <Input
              id="newTaxTaux"
              value={createTaux}
              onChange={(e) => setCreateTaux(e.target.value)}
              placeholder={createMode === 'MONTANT_FIXE' ? '15.00' : '10.00'}
              className="tabular-nums"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="newTaxApplicableA">Applicable à</Label>
            <Input
              id="newTaxApplicableA"
              value={createApplicableA}
              onChange={(e) => setCreateApplicableA(e.target.value)}
              placeholder="Ex. Hébergement, Restauration, Adultes / nuit"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-lg border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3 text-xs">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={createApplicableParDefaut}
              onChange={(e) => setCreateApplicableParDefaut(e.target.checked)}
              className="size-4 accent-[#1E2D6B]"
            />
            <span>Applicable par défaut à chaque génération de facture</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={createCollectePourTresor}
              onChange={(e) => setCreateCollectePourTresor(e.target.checked)}
              className="size-4 accent-[#1E2D6B]"
            />
            <span>
              Collectée pour le compte du Trésor public (isolée dans le rapport
              DGI)
            </span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={createActif}
              onChange={(e) => setCreateActif(e.target.checked)}
              className="size-4 accent-[#1E2D6B]"
            />
            <span>Taxe active dès la création</span>
          </label>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="newTaxMotif">Motif (≥ 10 caractères)</Label>
          <Input
            id="newTaxMotif"
            value={createMotif}
            onChange={(e) => setCreateMotif(e.target.value)}
            placeholder="Ex. Délibération communale 2026 instaurant la taxe régionale"
            required
          />
        </div>
      </FormModal>

      <FormModal
        open={Boolean(editingRate)}
        onOpenChange={(open) => {
          if (!open) setEditingRate(null);
        }}
        title={
          editingRate
            ? `Modifier — ${TAX_TYPE_LABEL[editingRate.type] ?? editingRate.type}`
            : 'Modifier la taxe'
        }
        description="Le code de taxe est immuable. Tous les autres paramètres (taux, mode, périmètre, statut) sont modifiables avec motif d'audit."
        onSubmit={handleSaveEdit}
        submitLabel="Enregistrer"
        submitting={saving}
        submitDisabled={!editHasChanges || editMotif.trim().length < 10}
        submitDisabledReason={saveDisabledReason}
        error={rowError}
        size="lg"
      >
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="editTaxMode">Mode de calcul</Label>
            <Select
              value={modeDraft}
              onValueChange={(v) => {
                if (v === 'POURCENTAGE' || v === 'MONTANT_FIXE')
                  setModeDraft(v);
              }}
            >
              <SelectTrigger id="editTaxMode">
                <SelectValue>
                  {(v: string | null) =>
                    v === 'MONTANT_FIXE'
                      ? TAX_MODE_LABEL.MONTANT_FIXE
                      : TAX_MODE_LABEL.POURCENTAGE
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="POURCENTAGE">
                  {TAX_MODE_LABEL.POURCENTAGE}
                </SelectItem>
                <SelectItem value="MONTANT_FIXE">
                  {TAX_MODE_LABEL.MONTANT_FIXE}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tauxDraft">
              {modeDraft === 'MONTANT_FIXE'
                ? 'Nouveau montant (MAD)'
                : 'Nouveau taux (%)'}
            </Label>
            <Input
              id="tauxDraft"
              value={tauxDraft}
              onChange={(e) => setTauxDraft(e.target.value)}
              className="tabular-nums"
              required
            />
          </div>
          <div className="col-span-2 flex flex-col gap-1.5">
            <Label htmlFor="editTaxApplicableA">Applicable à</Label>
            <Input
              id="editTaxApplicableA"
              value={applicableADraft}
              onChange={(e) => setApplicableADraft(e.target.value)}
              placeholder="Ex. Hébergement, Restauration, Toutes prestations"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-lg border border-[#E6E0D4] bg-[#FAF8F4]/70 p-3 text-xs">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={applicableParDefautDraft}
              onChange={(e) => setApplicableParDefautDraft(e.target.checked)}
              className="size-4 accent-[#1E2D6B]"
            />
            <span>Applicable par défaut à la facturation</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={collectePourTresorDraft}
              onChange={(e) => setCollectePourTresorDraft(e.target.checked)}
              className="size-4 accent-[#1E2D6B]"
            />
            <span>Collectée pour le compte du Trésor public (DGI)</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={actifDraft}
              onChange={(e) => setActifDraft(e.target.checked)}
              className="size-4 accent-[#1E2D6B]"
            />
            <span>Taxe active (décocher pour suspendre sans supprimer)</span>
          </label>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="taxMotif">Motif (≥ 10 caractères)</Label>
          <Input
            id="taxMotif"
            value={editMotif}
            onChange={(e) => setEditMotif(e.target.value)}
            placeholder="Ex. Révision annuelle, arrêté municipal 2026"
            required
          />
        </div>
      </FormModal>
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
    <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
          <h2 className="font-serif text-base font-semibold text-[#141C2F]">
            Grille tarifaire
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-[#535C6E]">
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
          <div className="max-h-[480px] overflow-auto">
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
                  <span className="truncate text-[#141C2F]">
                    {rate.libelle}
                  </span>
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
    <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
      <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
          <h2 className="font-serif text-base font-semibold text-[#141C2F]">
            Canaux OTA
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-[#535C6E]">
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
          <div className="max-h-[480px] overflow-auto">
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

const ACTION_SHORT_LABEL: Record<string, string> = {
  read: 'Lecture',
  write: 'Écriture',
  delete: 'Suppr.',
  export: 'Export',
  validate: 'Valid.',
};

function UsersAndRolesSection() {
  const [matrix, setMatrix] = useState<RbacMatrix | null>(null);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Comptes utilisateurs
  const [userActionError, setUserActionError] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newNom, setNewNom] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRoleId, setNewRoleId] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserError, setCreateUserError] = useState<string | null>(null);

  // Matrice RBAC interactive
  const [moduleFilter, setModuleFilter] = useState('');
  const [draftByRole, setDraftByRole] = useState<Record<number, string[]>>({});
  const [savingRoleId, setSavingRoleId] = useState<number | null>(null);
  const [rbacFeedback, setRbacFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const buildRoleDrafts = useCallback((m: RbacMatrix) => {
    const next: Record<number, string[]> = {};
    for (const role of m.roles) {
      const keys: string[] = [];
      for (const [mod, actions] of Object.entries(role.actionsParModule)) {
        for (const action of actions) {
          keys.push(`${mod}:${action}`);
        }
      }
      next[role.id] = keys.sort();
    }
    return next;
  }, []);

  const refetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [matrixData, usersData] = await Promise.all([
        getRbacMatrix(),
        listUsers(),
      ]);
      setMatrix(matrixData);
      setUsers(usersData);
      setDraftByRole(buildRoleDrafts(matrixData));
      setNewRoleId(
        (prev) =>
          prev || (matrixData.roles[0] ? String(matrixData.roles[0].id) : ''),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, [buildRoleDrafts]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refetchAll();
  }, [refetchAll]);

  const actionsByModule = useMemo(() => {
    if (!matrix) return {} as Record<string, string[]>;
    const map: Record<string, Set<string>> = {};
    for (const mod of matrix.modules) {
      map[mod] = new Set<string>();
    }
    if (matrix.allPermissions && matrix.allPermissions.length > 0) {
      for (const p of matrix.allPermissions) {
        if (!map[p.module]) map[p.module] = new Set<string>();
        map[p.module].add(p.action);
      }
    } else {
      for (const role of matrix.roles) {
        for (const [mod, actions] of Object.entries(role.actionsParModule)) {
          if (!map[mod]) map[mod] = new Set<string>();
          for (const action of actions) map[mod].add(action);
        }
      }
    }
    const result: Record<string, string[]> = {};
    for (const mod of matrix.modules) {
      const list = [...(map[mod] ?? [])];
      result[mod] = list.length > 0 ? list.sort() : ['read', 'write'];
    }
    return result;
  }, [matrix]);

  const filteredModules = useMemo(() => {
    if (!matrix) return [];
    const q = moduleFilter.trim().toLowerCase();
    if (!q) return matrix.modules;
    return matrix.modules.filter((m) => m.toLowerCase().includes(q));
  }, [matrix, moduleFilter]);

  function openCreateUserModal() {
    setNewNom('');
    setNewEmail('');
    setNewPassword('');
    setNewRoleId(matrix?.roles[0] ? String(matrix.roles[0].id) : '');
    setCreateUserError(null);
    setCreateUserOpen(true);
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (
      !newNom.trim() ||
      !newEmail.trim() ||
      newPassword.length < 8 ||
      !newRoleId
    )
      return;
    setCreatingUser(true);
    setCreateUserError(null);
    try {
      await createUser({
        nom: newNom.trim(),
        email: newEmail.trim(),
        motDePasse: newPassword,
        roleId: Number(newRoleId),
      });
      setCreateUserOpen(false);
      await refetchAll();
    } catch (err) {
      setCreateUserError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleChangeUserRole(user: UserAccount, nextRoleId: number) {
    if (nextRoleId === user.roleId) return;
    setUpdatingUserId(user.id);
    setUserActionError(null);
    try {
      const updated = await updateUser(user.id, { roleId: nextRoleId });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
    } catch (err) {
      setUserActionError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setUpdatingUserId(null);
    }
  }

  async function handleToggleUserActif(user: UserAccount) {
    setUpdatingUserId(user.id);
    setUserActionError(null);
    try {
      const updated = await updateUser(user.id, { actif: !user.actif });
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
    } catch (err) {
      setUserActionError(err instanceof Error ? err.message : 'Erreur');
    } finally {
      setUpdatingUserId(null);
    }
  }

  function togglePermission(roleId: number, module: string, action: string) {
    const key = `${module}:${action}`;
    setRbacFeedback(null);
    setDraftByRole((prev) => {
      const current = prev[roleId] ?? [];
      const exists = current.includes(key);
      const next = exists
        ? current.filter((k) => k !== key)
        : [...current, key].sort();
      return { ...prev, [roleId]: next };
    });
  }

  function isRoleDirty(role: RbacMatrix['roles'][number]): boolean {
    const original: string[] = [];
    for (const [mod, actions] of Object.entries(role.actionsParModule)) {
      for (const action of actions) original.push(`${mod}:${action}`);
    }
    original.sort();
    const draft = [...(draftByRole[role.id] ?? [])].sort();
    if (original.length !== draft.length) return true;
    return original.some((k, idx) => k !== draft[idx]);
  }

  async function handleSaveRolePermissions(role: RbacMatrix['roles'][number]) {
    setSavingRoleId(role.id);
    setRbacFeedback(null);
    try {
      const keys = draftByRole[role.id] ?? [];
      const permissions = keys.map((k) => {
        const idx = k.indexOf(':');
        return { module: k.slice(0, idx), action: k.slice(idx + 1) };
      });
      await updateRolePermissions(role.id, { permissions });
      const fresh = await getRbacMatrix();
      setMatrix(fresh);
      setDraftByRole(buildRoleDrafts(fresh));
      setRbacFeedback({
        type: 'success',
        message: `Permissions du rôle « ${role.nom} » enregistrées.`,
      });
    } catch (err) {
      setRbacFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erreur',
      });
    } finally {
      setSavingRoleId(null);
    }
  }

  if (loading) {
    return (
      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
        <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
            <h2 className="font-serif text-base font-semibold text-[#141C2F]">
              Utilisateurs &amp; rôles
            </h2>
          </div>
        </div>
        <p className="px-5 py-4 text-sm text-[#535C6E]">Chargement…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
        <div className="border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
            <h2 className="font-serif text-base font-semibold text-[#141C2F]">
              Utilisateurs &amp; rôles
            </h2>
          </div>
        </div>
        <p className="text-destructive px-5 py-4 text-sm">{error}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Carte 1 : Comptes utilisateurs & Attribution des rôles */}
      <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
              <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                Comptes utilisateurs &amp; Attribution des rôles
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#535C6E]">
              Créez des comptes, réassignez un rôle ou activez / désactivez un
              accès
            </p>
          </div>
          <Button type="button" size="sm" onClick={openCreateUserModal}>
            <UserPlus className="mr-1.5 size-3.5" />
            Nouvel utilisateur
          </Button>
        </div>

        {userActionError && (
          <div className="border-b border-[#F6C8C5] bg-[#FDECEB] px-5 py-2.5 text-xs font-medium text-[#8F241D]">
            {userActionError}
          </div>
        )}

        {users.length === 0 ? (
          <p className="px-5 py-4 text-sm text-[#535C6E]">
            Aucun compte utilisateur enregistré.
          </p>
        ) : (
          <div className="max-h-[440px] overflow-auto">
            <div className="grid min-w-[700px] grid-cols-[1.2fr_1.5fr_200px_90px_115px] gap-2 bg-[#FAF8F4]/60 px-5 py-2.5 text-[11px] font-semibold tracking-wide text-[#535C6E] uppercase">
              <span>Nom</span>
              <span>Email</span>
              <span>Rôle attribué</span>
              <span>Statut</span>
              <span className="text-right">Action</span>
            </div>
            {users.map((u) => {
              const busy = updatingUserId === u.id;
              return (
                <div
                  key={u.id}
                  className="grid min-w-[700px] grid-cols-[1.2fr_1.5fr_200px_90px_115px] items-center gap-2 border-t border-[#E6E0D4] px-5 py-2.5 text-sm"
                >
                  <span className="font-medium text-[#141C2F]">{u.nom}</span>
                  <span className="truncate text-xs text-[#535C6E]">
                    {u.email}
                  </span>
                  <div>
                    <Select
                      value={String(u.roleId)}
                      disabled={busy}
                      onValueChange={(val) => {
                        if (val) void handleChangeUserRole(u, Number(val));
                      }}
                    >
                      <SelectTrigger
                        aria-label={`Rôle de ${u.nom}`}
                        className="h-8 text-xs"
                      >
                        <SelectValue>
                          {(val: string | null) =>
                            matrix?.roles.find((r) => String(r.id) === val)
                              ?.nom ?? u.role.nom
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {(matrix?.roles ?? []).map((r) => (
                          <SelectItem key={r.id} value={String(r.id)}>
                            {r.nom}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Badge variant={u.actif ? 'success' : 'secondary'}>
                      {u.actif ? 'Actif' : 'Inactif'}
                    </Badge>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="xs"
                      variant={u.actif ? 'outline' : 'default'}
                      disabled={busy}
                      onClick={() => void handleToggleUserActif(u)}
                    >
                      {u.actif ? 'Désactiver' : 'Activer'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Carte 2 : Matrice des permissions par rôle (RBAC) */}
      {matrix && (
        <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-5 py-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="h-0.5 w-4 rounded-full bg-[#C29B59]" />
                <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                  Matrice des permissions par rôle (RBAC)
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[#535C6E]">
                Ajustez les habilitations des rôles opérationnels ; le rôle
                Administrateur reste verrouillé en accès total
              </p>
            </div>
          </div>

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

          {rbacFeedback && (
            <div
              role={rbacFeedback.type === 'error' ? 'alert' : 'status'}
              className={`border-b px-5 py-2.5 text-xs font-medium ${
                rbacFeedback.type === 'error'
                  ? 'border-[#F6C8C5] bg-[#FDECEB] text-[#8F241D]'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {rbacFeedback.message}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 border-b border-[#E6E0D4] bg-[#FAF8F4] px-5 py-2.5 text-left font-semibold tracking-wide text-[#535C6E] uppercase">
                    Module
                  </th>
                  {matrix.roles.map((role) => {
                    const isAdmin = role.nom === 'Administrateur';
                    const dirty = !isAdmin && isRoleDirty(role);
                    const isSaving = savingRoleId === role.id;
                    return (
                      <th
                        key={role.id}
                        className="border-b border-l border-[#E6E0D4] bg-[#FAF8F4] px-2.5 py-2.5 text-center align-top font-semibold tracking-wide text-[#1E2D6B]"
                      >
                        <div className="flex flex-col items-center gap-1.5">
                          <span className="uppercase">{role.nom}</span>
                          {isAdmin ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#C29B59]/15 px-2 py-0.5 text-[10px] font-medium text-[#8C6D32]">
                              <Lock className="size-2.5" />
                              Accès total
                            </span>
                          ) : (
                            <Button
                              type="button"
                              size="xs"
                              variant={dirty ? 'default' : 'outline'}
                              disabled={!dirty || isSaving}
                              aria-label={`Enregistrer les permissions de ${role.nom}`}
                              onClick={() =>
                                void handleSaveRolePermissions(role)
                              }
                            >
                              {isSaving ? 'Enregistrement…' : 'Enregistrer'}
                            </Button>
                          )}
                        </div>
                      </th>
                    );
                  })}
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
                  filteredModules.map((module) => {
                    const availableActions = actionsByModule[module] ?? [
                      'read',
                      'write',
                    ];
                    return (
                      <tr
                        key={module}
                        className="transition-colors hover:bg-[#FAF8F4]/70"
                      >
                        <td className="sticky left-0 border-b border-[#E6E0D4] bg-white px-5 py-2.5 font-medium text-[#141C2F]">
                          {module}
                        </td>
                        {matrix.roles.map((role) => {
                          const isAdmin = role.nom === 'Administrateur';
                          if (isAdmin) {
                            return (
                              <td
                                key={role.id}
                                className="border-b border-l border-[#E6E0D4] px-2.5 py-2 text-center"
                                title="Administrateur — accès total non modifiable"
                              >
                                <span className="inline-flex size-6 items-center justify-center rounded-full bg-[#C29B59] text-white shadow-xs">
                                  <ShieldCheck className="size-3.5" />
                                </span>
                              </td>
                            );
                          }
                          const roleKeys = draftByRole[role.id] ?? [];
                          return (
                            <td
                              key={role.id}
                              className="border-b border-l border-[#E6E0D4] px-2.5 py-2"
                            >
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                {availableActions.map((action) => {
                                  const checked = roleKeys.includes(
                                    `${module}:${action}`,
                                  );
                                  return (
                                    <label
                                      key={action}
                                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#141C2F]"
                                      title={`${role.nom} · ${module}:${action}`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        aria-label={`${role.nom} ${module} ${action}`}
                                        onChange={() =>
                                          togglePermission(
                                            role.id,
                                            module,
                                            action,
                                          )
                                        }
                                        className="size-3.5 accent-[#1E2D6B]"
                                      />
                                      <span>
                                        {ACTION_SHORT_LABEL[action] ?? action}
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[#E6E0D4] bg-[#FAF8F4]/50 px-5 py-3 text-[11px] text-[#535C6E]">
            Les changements de permissions s&apos;appliquent immédiatement aux
            prochaines requêtes des utilisateurs concernés et sont tracés dans
            le journal d&apos;audit.
          </p>
        </div>
      )}

      <FormModal
        open={createUserOpen}
        onOpenChange={setCreateUserOpen}
        title="Nouvel utilisateur"
        description="Créez un compte de connexion et attribuez-lui son rôle métier."
        onSubmit={handleCreateUser}
        submitLabel="Créer le compte"
        submitting={creatingUser}
        submittingLabel="Création…"
        submitDisabled={
          !newNom.trim() ||
          !newEmail.trim() ||
          newPassword.length < 8 ||
          !newRoleId
        }
        submitDisabledReason={
          !newNom.trim()
            ? 'Saisissez le nom complet'
            : !newEmail.trim()
              ? "Saisissez l'adresse email"
              : newPassword.length < 8
                ? 'Le mot de passe doit contenir au moins 8 caractères'
                : undefined
        }
        error={createUserError}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="newUserNom">Nom complet</Label>
          <Input
            id="newUserNom"
            value={newNom}
            onChange={(e) => setNewNom(e.target.value)}
            placeholder="Ex. Nadia Benali"
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="newUserEmail">Email</Label>
          <Input
            id="newUserEmail"
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="nadia@hotelmakarim.ma"
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="newUserPassword">
            Mot de passe initial (≥ 8 caractères)
          </Label>
          <Input
            id="newUserPassword"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 8 caractères"
            minLength={8}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="newUserRole">Rôle</Label>
          <Select
            value={newRoleId}
            onValueChange={(v) => {
              if (v) setNewRoleId(v);
            }}
          >
            <SelectTrigger id="newUserRole">
              <SelectValue>
                {(v: string | null) =>
                  matrix?.roles.find((r) => String(r.id) === v)?.nom ??
                  'Sélectionner un rôle'
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(matrix?.roles ?? []).map((r) => (
                <SelectItem key={r.id} value={String(r.id)}>
                  {r.nom}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </FormModal>
    </div>
  );
}
