import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, Lock, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { login, rolesActifs } from '../api';
import { setCsrfToken, setLoggedInHint } from '@/lib/token-storage';
import type { RoleActif } from '../types';
import makarimLogoMark from '@/assets/brand/logo-makarim-mark.png';
import hotelHeroPhoto from '@/assets/brand/hotel-makarim-hero.jpg';
import { DEFAULT_LOGIN_BACKGROUND_URL } from '@/features/parameters/login-background-validation';

interface Props {
  onLoginSuccess: () => void;
  onForgotPassword: () => void;
  logoUrl?: string | null;
  raisonSociale?: string;
  loginBackgroundUrl?: string | null;
}

const ROLE_LABELS: Record<string, string> = {
  Réception: 'Réception',
  RESTAURATEUR: 'Restaurant',
  Administrateur: 'Administration',
  Gouvernante: 'Housekeeping',
};

function getShiftLabel(hour: number): string {
  if (hour >= 7 && hour < 15) return 'Quart Matin · 07h–15h';
  if (hour >= 15 && hour < 23) return 'Quart Soir · 15h–23h';
  return 'Quart Nuit · 23h–07h';
}

export function LoginPage({
  onLoginSuccess,
  onForgotPassword,
  logoUrl,
  raisonSociale,
  loginBackgroundUrl,
}: Props) {
  const [roles, setRoles] = useState<RoleActif[]>([]);
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [heroFallback, setHeroFallback] = useState(false);

  const loadRoles = useCallback(async () => {
    try {
      setRoles(await rolesActifs());
    } catch {
      // Non bloquant : la connexion reste possible même si cet appel échoue.
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRoles();
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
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

  const brandLogo = logoUrl || makarimLogoMark;
  const hotelName = raisonSociale ?? 'Hôtel Makarim';
  const configuredBg =
    loginBackgroundUrl?.trim() || DEFAULT_LOGIN_BACKGROUND_URL;
  const heroImageSrc = heroFallback ? hotelHeroPhoto : configuredBg;
  const timeStr = now.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const activeSpaces = Object.entries(ROLE_LABELS)
    .filter(([roleName]) => roles.some((r) => r.nom === roleName))
    .map(([, label]) => label);

  return (
    <div className="flex min-h-screen w-full overflow-hidden bg-[#FAF8F4]">
      {/* Colonne gauche — Photographie éditoriale Hôtel Makarim Tétouan */}
      <div className="relative hidden w-[54%] shrink-0 overflow-hidden bg-[#131D47] lg:flex lg:flex-col lg:justify-between">
        <motion.img
          src={heroImageSrc}
          alt={hotelName}
          onError={() => setHeroFallback(true)}
          initial={{ scale: 1.08, opacity: 0.85 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 size-full object-cover object-center"
        />
        {/* Voile dégradé Bleu Logo Makarim en haut et en bas pour lisibilité éditoriale */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(19,29,71,0.78) 0%, rgba(19,29,71,0.18) 38%, rgba(19,29,71,0.28) 62%, rgba(19,29,71,0.92) 100%)',
          }}
        />

        {/* En-tête de marque : Logo officiel + Titre + Horloge & Quart */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 flex items-center justify-between p-10"
        >
          <div className="flex items-center gap-3.5">
            <span className="flex size-13 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white p-2 shadow-lg">
              <img
                src={brandLogo}
                alt={`Logo ${hotelName}`}
                className="size-full object-contain"
              />
            </span>
            <div>
              <span className="font-serif block text-xl font-semibold tracking-tight text-white drop-shadow-xs">
                {hotelName}
              </span>
              <span className="block text-[11px] font-medium tracking-[0.18em] text-[#F0DCAC] uppercase">
                Tétouan · Maroc
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-full border border-white/20 bg-[#131D47]/55 px-3.5 py-1.5 text-xs text-white backdrop-blur-md">
            <Clock className="size-3.5 text-[#F0DCAC]" aria-hidden="true" />
            <span className="font-mono font-semibold tabular-nums">
              {timeStr}
            </span>
            <span className="text-white/40">·</span>
            <span className="text-[11px] text-[#F0DCAC]">
              {getShiftLabel(now.getHours())}
            </span>
          </div>
        </motion.div>

        {/* Bas de panneau : Signature éditoriale + espaces disponibles */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 p-10"
        >
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.65, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: 'left' }}
            className="mb-4 h-0.5 w-14 bg-[#C29B59]"
          />
          <h1 className="font-serif max-w-md text-3xl leading-snug font-semibold text-white drop-shadow-xs">
            L&apos;art de recevoir, piloté avec précision.
          </h1>
          <p className="mt-2.5 max-w-md text-sm leading-relaxed text-white/80">
            Réception, réservations, gouvernance, restauration et facturation
            réunis dans un espace unique dédié aux équipes de l&apos;{hotelName}
            .
          </p>

          {activeSpaces.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {activeSpaces.map((label, idx) => (
                <motion.span
                  key={label}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.4,
                    delay: 0.45 + idx * 0.07,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11.5px] font-medium text-white/90 backdrop-blur-sm"
                >
                  {label}
                </motion.span>
              ))}
            </div>
          )}
        </motion.div>
      </div>

      {/* Colonne droite — Carte de connexion lumineuse Ivoire & Or */}
      <div className="relative flex flex-1 flex-col items-center justify-center p-6 sm:p-10">
        <div
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            background:
              'radial-gradient(75% 65% at 85% 15%, rgba(194,155,89,0.16) 0%, transparent 60%), radial-gradient(70% 60% at 15% 85%, rgba(30,45,107,0.08) 0%, transparent 60%)',
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-[420px]"
        >
          {/* En-tête mobile/tablette */}
          <div className="mb-6 flex flex-col items-center gap-2.5 text-center lg:hidden">
            <span className="flex size-14 items-center justify-center rounded-2xl border border-[#E6E0D4] bg-white p-2 shadow-sm">
              <img
                src={brandLogo}
                alt={`Logo ${hotelName}`}
                className="size-full object-contain"
              />
            </span>
            <div>
              <p className="font-serif text-xl font-semibold text-[#1E2D6B]">
                {hotelName}
              </p>
              <p className="text-[11px] tracking-[0.14em] text-[#8C7242] uppercase">
                Tétouan · Système de Gestion Hôtelière
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[0_18px_48px_-14px_rgba(30,45,107,0.14)]">
            {/* Double filet signature Palace en haut de carte */}
            <div className="h-1.5 w-full bg-[#1E2D6B]" />
            <div className="h-0.5 w-full bg-[#C29B59]" />

            <div className="p-8 sm:p-9">
              <div className="mb-6 flex items-center gap-3">
                <span className="hidden size-11 shrink-0 items-center justify-center rounded-xl border border-[#E6E0D4] bg-[#FAF8F4] p-1.5 lg:flex">
                  <img
                    src={brandLogo}
                    alt={`Logo ${hotelName}`}
                    className="size-full object-contain"
                  />
                </span>
                <div>
                  <h2 className="font-serif text-2xl font-semibold tracking-tight text-[#141C2F]">
                    Connexion
                  </h2>
                  <p className="text-xs text-[#535C6E]">
                    Accès sécurisé · Votre espace s&apos;adapte à votre profil
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label
                    htmlFor="email"
                    className="text-xs font-semibold text-[#141C2F]"
                  >
                    Adresse email
                  </Label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#8C7242]"
                      aria-hidden="true"
                    />
                    <Input
                      id="email"
                      type="email"
                      autoComplete="username"
                      placeholder="vous@hotelmakarim.ma"
                      className="h-11 rounded-lg border-[#DED7C9] bg-[#FAF8F4]/70 pl-10 text-[#141C2F] placeholder:text-[#7B8394] focus:border-[#1E2D6B] focus:bg-white"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="motDePasse"
                      className="text-xs font-semibold text-[#141C2F]"
                    >
                      Mot de passe
                    </Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="h-auto px-1.5 py-0.5 text-xs font-medium text-[#8C7242] hover:bg-[#FAF8F4] hover:text-[#1E2D6B]"
                      onClick={onForgotPassword}
                    >
                      Mot de passe oublié ?
                    </Button>
                  </div>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#8C7242]"
                      aria-hidden="true"
                    />
                    <Input
                      id="motDePasse"
                      type="password"
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="h-11 rounded-lg border-[#DED7C9] bg-[#FAF8F4]/70 pl-10 text-[#141C2F] placeholder:text-[#7B8394] focus:border-[#1E2D6B] focus:bg-white"
                      value={motDePasse}
                      onChange={(e) => setMotDePasse(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <AnimatePresence>
                  {error && (
                    <motion.p
                      key="login-error"
                      role="alert"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2 }}
                      className="rounded-lg border border-[#F6C8C5] bg-[#FDECEB] px-3 py-2 text-xs font-medium text-[#8F241D]"
                    >
                      {error}
                    </motion.p>
                  )}
                </AnimatePresence>

                <motion.div
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.15 }}
                >
                  <Button
                    type="submit"
                    disabled={submitting}
                    className="mt-2 h-11 w-full rounded-lg bg-[#1E2D6B] text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#152154]"
                  >
                    {submitting ? 'Connexion en cours…' : 'Se connecter'}
                  </Button>
                </motion.div>
              </form>
            </div>
          </div>

          <p className="mt-5 text-center text-[11px] text-[#7B8394]">
            {hotelName} · Système de Gestion Hôtelière (PMS)
          </p>
        </motion.div>
      </div>
    </div>
  );
}
