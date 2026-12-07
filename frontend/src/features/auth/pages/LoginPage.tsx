import { useCallback, useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Building2, Sparkles, UtensilsCrossed, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { login, rolesActifs } from '../api';
import { setCsrfToken, setLoggedInHint } from '@/lib/token-storage';
import type { RoleActif } from '../types';

interface Props {
  onLoginSuccess: () => void;
  onForgotPassword: () => void;
  // Design Marine & Or — logo/nom configurables (GET /parameters/branding,
  // Paramètres), chargés avant authentification (route @Public()). `null`/
  // absent tant que non chargé ou non configuré : fallback sur le nom en
  // dur "Hôtel Makarim", jamais de plantage sur un logo absent.
  logoUrl?: string | null;
  raisonSociale?: string;
}

// DESIGN-005 (intégration Prototype D3 validée, /design-preview/d3) —
// entrée par espace métier, purement visuelle : chaque tuile n'est affichée
// que si le rôle correspondant existe réellement côté serveur (GET
// /auth/roles-actifs, déjà appelé par ce composant avant ce lot), jamais
// une liste inventée. Sélectionner une tuile ne fait QUE remplacer le
// contenu du panneau de droite par le formulaire — cela ne modifie, ne
// présélectionne ni n'autorise rien : le formulaire reste email + mot de
// passe, soumis tel quel à POST /auth/login, et l'accès réel reste
// entièrement déterminé côté serveur par PermissionsGuard (RBAC), exactement
// comme avant ce lot.
//
// FINAL UI CLOSURE — le panneau de droite a une hauteur fixe
// (`min-h-[300px]`, identique que ce soit l'invite ou le formulaire) : la
// bascule invite → formulaire REMPLACE le contenu, elle ne l'allonge
// jamais — d'où le zéro scroll conservé sur 100vh à chaque état.
const ESPACES: {
  roleName: string;
  label: string;
  icon: LucideIcon;
  description: string;
}[] = [
  {
    roleName: 'Réception',
    label: 'Réception',
    icon: Users,
    description: 'Arrivées, départs, réservations',
  },
  {
    roleName: 'RESTAURATEUR',
    label: 'Restaurant',
    icon: UtensilsCrossed,
    description: 'Salle et service',
  },
  {
    roleName: 'Administrateur',
    label: 'Administration',
    icon: Building2,
    description: 'Paramètres, RH, finance',
  },
  {
    roleName: 'Gouvernante',
    label: 'Housekeeping',
    icon: Sparkles,
    description: 'Ménage et contrôle des chambres',
  },
];

// Landing page dynamique par profil (cahier des charges §5.2.1) : les rôles
// affichés proviennent de GET /auth/roles-actifs — un rôle sans permission
// accordée (ex. Maintenance/RH tant que ces modules n'existent pas) ne
// s'affiche pas ici. Cette liste est informative ; l'authentification reste
// email + mot de passe, le rôle est déterminé côté serveur par le compte.
export function LoginPage({
  onLoginSuccess,
  onForgotPassword,
  logoUrl,
  raisonSociale,
}: Props) {
  const [roles, setRoles] = useState<RoleActif[]>([]);
  // Distinct de `roles.length === 0` : `roles` démarre vide AVANT que
  // l'appel réseau ait résolu, pas seulement quand il n'y a réellement
  // aucun rôle. Sans cette distinction, `showForm` ci-dessous bascule
  // brièvement à `true` (aucun espace connu au tout premier rendu) puis à
  // `false` dès que les rôles arrivent — un utilisateur assez rapide voit
  // le formulaire apparaître puis disparaître, remplacé par l'invite. Bug
  // réel corrigé ici (pas seulement un artefact de test e2e).
  const [rolesLoaded, setRolesLoaded] = useState(false);
  const [selectedEspace, setSelectedEspace] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRoles = useCallback(async () => {
    try {
      setRoles(await rolesActifs());
    } catch {
      // Non bloquant : la connexion reste possible même si cet appel échoue.
    } finally {
      setRolesLoaded(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRoles();
  }, [loadRoles]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { csrfToken } = await login(email, motDePasse);
      setCsrfToken(csrfToken);
      setLoggedInHint();
      onLoginSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion');
    } finally {
      setSubmitting(false);
    }
  }

  // Filtré contre les rôles réellement actifs — jamais affiché si le rôle
  // n'existe pas côté serveur (ex. instance sans module Restaurant activé).
  const espacesDisponibles = ESPACES.filter((espace) =>
    roles.some((r) => r.nom === espace.roleName),
  );

  // Le formulaire n'apparaît qu'après sélection d'un espace — sauf si
  // aucun espace n'est disponible UNE FOIS les rôles chargés (`rolesLoaded`)
  // : dans ce cas, aucune sélection n'est possible, le formulaire reste
  // donc directement accessible plutôt que de bloquer la connexion derrière
  // une étape impossible à franchir. Avant que les rôles n'aient résolu,
  // `espacesDisponibles` est vide sans qu'on sache encore s'il le restera —
  // le formulaire ne doit donc pas s'afficher prématurément (voir le
  // commentaire sur `rolesLoaded` plus haut).
  const showForm =
    selectedEspace !== null || (rolesLoaded && espacesDisponibles.length === 0);
  const selected = espacesDisponibles.find(
    (e) => e.roleName === selectedEspace,
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#FAF8F4]">
      {/* Colonne espaces métier — Bleu Logo Makarim (#1E2D6B) & Or brossé */}
      {espacesDisponibles.length > 0 && (
        <div className="hidden w-[370px] shrink-0 flex-col justify-center gap-7 border-r border-[#2C3E86] bg-[#1E2D6B] px-10 sm:flex">
          <div className="flex items-center gap-3 text-white">
            {logoUrl ? (
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm">
                <img
                  src={logoUrl}
                  alt="Logo"
                  className="size-full object-contain"
                />
              </span>
            ) : (
              <span className="bg-white text-[#1E2D6B] flex size-11 shrink-0 items-center justify-center rounded-xl font-serif text-lg font-bold shadow-sm">
                M
              </span>
            )}
            <span>
              <span className="font-serif block text-lg font-semibold tracking-tight text-white">
                {raisonSociale ?? 'Hôtel Makarim'}
              </span>
              <span className="block text-[11px] tracking-widest text-[#E6D2A8]/85 uppercase">
                Tétouan · Hôtellerie &amp; Gestion
              </span>
            </span>
          </div>

          <div className="border-t border-white/10 pt-5">
            <h1 className="font-serif text-2xl font-semibold text-white">
              Bienvenue
            </h1>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/65">
              Sélectionnez votre espace métier pour accéder à votre poste.
              L&apos;accès réel reste déterminé par votre compte.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {espacesDisponibles.map((espace) => {
              const Icon = espace.icon;
              const active = selectedEspace === espace.roleName;
              return (
                <button
                  key={espace.roleName}
                  type="button"
                  onClick={() => setSelectedEspace(espace.roleName)}
                  className={`flex items-center gap-3.5 rounded-xl border px-4 py-3 text-left transition-all duration-150 ${
                    active
                      ? 'border-[#C29B59] bg-white/14 shadow-sm'
                      : 'border-white/12 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.08]'
                  }`}
                >
                  <span
                    className={`flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                      active
                        ? 'bg-[#C29B59] text-[#141C2F]'
                        : 'bg-white/10 text-white/80'
                    }`}
                  >
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-semibold text-white">
                      {espace.label}
                    </span>
                    <span className="block truncate text-[11px] leading-tight text-white/60">
                      {espace.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Colonne formulaire — Ivoire chaud lumineux (#FAF8F4) */}
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden bg-[#FAF8F4] p-6 sm:p-10">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              'radial-gradient(80% 70% at 85% 15%, rgba(194,155,89,0.16) 0%, transparent 60%), radial-gradient(70% 60% at 15% 85%, rgba(30,45,107,0.08) 0%, transparent 60%)',
          }}
        />

        {/* Repli mobile/tablette */}
        <div className="relative mb-5 flex w-full max-w-[420px] flex-col items-center gap-4 sm:hidden">
          <div className="flex items-center gap-2.5 text-[#1E2D6B]">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Logo"
                className="size-9 shrink-0 rounded-lg object-contain"
              />
            ) : (
              <span className="bg-[#1E2D6B] text-white flex size-9 shrink-0 items-center justify-center rounded-lg font-serif text-sm font-bold">
                M
              </span>
            )}
            <span className="font-serif text-base font-semibold">
              {raisonSociale ?? 'Hôtel Makarim'}
            </span>
          </div>
          {espacesDisponibles.length > 0 && (
            <div className="grid w-full grid-cols-2 gap-2">
              {espacesDisponibles.map((espace) => {
                const Icon = espace.icon;
                const active = selectedEspace === espace.roleName;
                return (
                  <button
                    key={espace.roleName}
                    type="button"
                    onClick={() => setSelectedEspace(espace.roleName)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition-colors ${
                      active
                        ? 'border-[#1E2D6B] bg-[#1E2D6B] text-white'
                        : 'border-[#E6E0D4] bg-white text-[#141C2F]'
                    }`}
                  >
                    <Icon className="size-4" />
                    <span className="text-[11px] font-semibold">
                      {espace.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Carte de connexion lumineuse Hôtellerie Luxe */}
        <div className="animate-makarim-in relative flex min-h-[340px] w-full max-w-[410px] flex-col justify-center rounded-2xl border border-[#E6E0D4] bg-white p-8 shadow-[0_12px_36px_-10px_rgba(30,45,107,0.12)]">
          <div className="mb-5 h-1 w-12 rounded-full bg-[#C29B59]" />
          {showForm ? (
            <>
              {selected && (
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-[#EAEFF9] text-[#1E2D6B]">
                    <selected.icon className="size-3.5" />
                  </span>
                  <p className="text-xs font-semibold tracking-wide text-[#1E2D6B] uppercase">
                    Espace {selected.label}
                  </p>
                </div>
              )}
              <h2 className="font-serif text-2xl font-semibold text-[#141C2F]">
                Connexion
              </h2>
              <p className="mt-1 mb-6 text-sm text-[#535C6E]">
                Entrez vos identifiants pour accéder à l&apos;Hôtel Makarim
              </p>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="email" className="text-xs font-medium text-[#141C2F]">
                    Email
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="username"
                    placeholder="vous@hotelmakarim.com"
                    className="h-11 rounded-lg border-[#DED7C9] bg-[#FAF8F4]/60 text-[#141C2F] placeholder:text-[#7B8394] focus:bg-white"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label
                    htmlFor="motDePasse"
                    className="text-xs font-medium text-[#141C2F]"
                  >
                    Mot de passe
                  </Label>
                  <Input
                    id="motDePasse"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="h-11 rounded-lg border-[#DED7C9] bg-[#FAF8F4]/60 text-[#141C2F] placeholder:text-[#7B8394] focus:bg-white"
                    value={motDePasse}
                    onChange={(e) => setMotDePasse(e.target.value)}
                    required
                  />
                </div>

                {error && <p className="text-destructive text-sm">{error}</p>}

                <Button
                  type="submit"
                  disabled={submitting}
                  className="mt-1 h-11 rounded-lg bg-[#1E2D6B] text-white hover:bg-[#152154]"
                >
                  {submitting ? 'Connexion…' : 'Se connecter'}
                </Button>

                <div className="flex items-center justify-between pt-1">
                  {espacesDisponibles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedEspace(null)}
                      className="text-left text-xs text-[#535C6E] hover:text-[#1E2D6B]"
                    >
                      ← Changer d&apos;espace
                    </button>
                  )}
                  <Button
                    type="button"
                    variant="link"
                    className="ml-auto text-xs text-[#535C6E] hover:text-[#1E2D6B]"
                    onClick={onForgotPassword}
                  >
                    Mot de passe oublié ?
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-[#EAEFF9] text-[#1E2D6B]">
                <Users className="size-5" />
              </span>
              <p className="font-serif text-lg font-semibold text-[#141C2F]">
                Sélectionnez votre espace
              </p>
              <p className="max-w-[260px] text-xs leading-relaxed text-[#535C6E]">
                Choisissez votre métier dans la colonne de gauche pour ouvrir
                votre accès sécurisé.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
