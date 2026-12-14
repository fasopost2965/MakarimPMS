import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ComponentType,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Toaster } from '@/components/ui/toast';
import { LogoutGuardDialog } from '@/features/hr/components/LogoutGuardDialog';
import { statutCourant } from '@/features/hr/api';
import type { StatutTimeShift } from '@/features/hr/types';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { ForgotPasswordPage } from '@/features/auth/pages/ForgotPasswordPage';
import { me as fetchMe } from '@/features/auth/api';
import { getBranding } from '@/features/parameters/api';
import type { Branding } from '@/features/parameters/types';
import defaultLogoUrl from '@/assets/brand/logo-makarim-mark.png';

// CH-030 (docs/audits/PHASE_11_FRONTEND_QUALITE.md §4.4) — chaque page de
// premier niveau chargée à la demande plutôt qu'au premier login : un rôle
// qui n'a accès qu'à une poignée d'onglets ne télécharge plus le JS des
// modules auxquels il n'a pas accès (vérifiable dans l'onglet réseau du
// navigateur). LoginPage/ForgotPasswordPage restent en import statique —
// nécessaires immédiatement, avant toute authentification, aucun gain à les
// découper.
const ReservationsCalendarPage = lazy(() =>
  import('@/features/reservations/pages/ReservationsCalendarPage').then(
    (m) => ({
      default: m.ReservationsCalendarPage as ComponentType<
        WithNavigationIntent<{ permissions: string[] }>
      >,
    }),
  ),
);
const GroupsPage = lazy(() =>
  import('@/features/groups/pages/GroupsPage').then((m) => ({
    default: m.GroupsPage,
  })),
);
const CheckinPage = lazy(() =>
  import('@/features/checkin/pages/CheckinPage').then((m) => ({
    default: m.CheckinPage,
  })),
);
const HousekeepingPage = lazy(() =>
  import('@/features/housekeeping/pages/HousekeepingPage').then((m) => ({
    default: m.HousekeepingPage as ComponentType<
      WithNavigationIntent<Parameters<typeof m.HousekeepingPage>[0]>
    >,
  })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/pages/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
);
const MaintenancePage = lazy(() =>
  import('@/features/maintenance/pages/MaintenancePage').then((m) => ({
    default: m.MaintenancePage,
  })),
);
const RestaurantPage = lazy(() =>
  import('@/features/restaurant/pages/RestaurantPage').then((m) => ({
    default: m.RestaurantPage,
  })),
);
const GuestsPage = lazy(() =>
  import('@/features/guests/pages/GuestsPage').then((m) => ({
    default: m.GuestsPage,
  })),
);
const CompaniesPage = lazy(() =>
  import('@/features/companies/pages/CompaniesPage').then((m) => ({
    default: m.CompaniesPage,
  })),
);
const ParametersPage = lazy(() =>
  import('@/features/parameters/pages/ParametersPage').then((m) => ({
    default: m.ParametersPage,
  })),
);
const HrPage = lazy(() =>
  import('@/features/hr/pages/HrPage').then((m) => ({ default: m.HrPage })),
);
const StockPage = lazy(() =>
  import('@/features/stock/pages/StockPage').then((m) => ({
    default: m.StockPage,
  })),
);
const PurchaseOrdersPage = lazy(() =>
  import('@/features/purchase-orders/pages/PurchaseOrdersPage').then((m) => ({
    default: m.PurchaseOrdersPage,
  })),
);
const ReportingPage = lazy(() =>
  import('@/features/reporting/pages/ReportingPage').then((m) => ({
    default: m.ReportingPage,
  })),
);
const NotificationsPage = lazy(() =>
  import('@/features/notifications/pages/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
);
const AuditPage = lazy(() =>
  import('@/features/audit/pages/AuditPage').then((m) => ({
    default: m.AuditPage,
  })),
);
const DocumentOcrPage = lazy(() =>
  import('@/features/document-ocr/pages/DocumentOcrPage').then((m) => ({
    default: m.DocumentOcrPage,
  })),
);
// DESIGN-010 — Billing Center, module top-level (route cible `/billing`,
// CLAUDE.md pas de router — navigue par ce même useState<Tab>). Remplace
// l'onglet "Facturation" embarqué jusqu'ici dans checkin/folio par un vrai
// registre transversal.
const BillingPage = lazy(() =>
  import('@/features/billing/pages/BillingPage').then((m) => ({
    default: m.BillingPage as ComponentType<
      WithNavigationIntent<{ permissions: string[] | null }>
    >,
  })),
);
// ARCH-011A — Business Date + Night Audit.
const NightAuditPage = lazy(() =>
  import('@/features/night-audit/pages/NightAuditPage').then((m) => ({
    default: m.NightAuditPage,
  })),
);
const AgentActivityPage = lazy(() =>
  import('@/features/agent-activity/pages/AgentActivityPage').then((m) => ({
    default: m.AgentActivityPage,
  })),
);
import { AppSidebar } from '@/components/layout/AppSidebar';
import { AppTopbar } from '@/components/layout/AppTopbar';
import { AppFooter } from '@/components/layout/AppFooter';
import type { NavigationIntent } from '@/components/layout/GlobalSearch';
import { NAV_ITEMS } from '@/components/layout/nav-items';

export type { NavigationIntent };

type WithNavigationIntent<P = Record<string, never>> = P & {
  navigationIntent?: NavigationIntent | null;
  onClearNavigationIntent?: () => void;
};
import { FloatingWindowsHost, useFloatingWindows } from '@/components/floating';
import { logoutRequest, onAuthFailure } from '@/lib/api-client';
import {
  clearLoggedInHint,
  hasLoggedInHint,
  setCsrfToken,
} from '@/lib/token-storage';

export type Tab =
  | 'dashboard'
  | 'reservations'
  | 'groups'
  | 'checkin'
  | 'housekeeping'
  | 'maintenance'
  | 'restaurant'
  | 'guests'
  | 'companies'
  | 'parameters'
  | 'hr'
  | 'stock'
  | 'purchase-orders'
  | 'reporting'
  | 'notifications'
  | 'audit'
  | 'document-ocr'
  | 'billing'
  | 'night-audit'
  | 'my-activity';
type AuthScreen = 'login' | 'forgot-password';

const MAX_TAB_HISTORY = 20;

// Coquille applicative : sidebar repliable (navigation principale) + topbar
// (titre de page, pointage self-service, déconnexion). Pas de routeur —
// sera introduit avec le module core (layout/routing), voir
// docs/plan-execution-claude-code.md §1 ; un simple switch d'onglet suffit
// tant qu'il n'y a pas d'URL profonde à adresser.
function App() {
  const [navState, setNavState] = useState<{ tab: Tab; history: Tab[] }>({
    tab: 'dashboard',
    history: [],
  });
  const { tab, history: tabHistory } = navState;

  const navigateToTab = useCallback((nextTab: Tab) => {
    setNavState((prev) => {
      if (prev.tab === nextTab) return prev;
      return {
        tab: nextTab,
        history: [...prev.history, prev.tab].slice(-MAX_TAB_HISTORY),
      };
    });
  }, []);

  const [navigationIntent, setNavigationIntent] =
    useState<NavigationIntent | null>(null);
  const handleGoBack = useCallback(() => {
    setNavState((prev) => {
      if (prev.history.length === 0) return prev;
      const previousTab = prev.history[prev.history.length - 1];
      return {
        tab: previousTab,
        history: prev.history.slice(0, -1),
      };
    });
    setNavigationIntent(null);
  }, []);

  const previousTab =
    tabHistory.length > 0 ? tabHistory[tabHistory.length - 1] : null;
  const previousTabLabel = previousTab
    ? NAV_ITEMS.find((item) => item.tab === previousTab)?.label
    : undefined;

  const handleNavigateIntent = useCallback(
    (intent: NavigationIntent) => {
      navigateToTab(intent.tab);
      setNavigationIntent(intent);
    },
    [navigateToTab],
  );
  const clearNavigationIntent = useCallback(() => {
    setNavigationIntent(null);
  }, []);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // CH-034 — tiroir de navigation mobile (docs/audits/PHASE_11_FRONTEND_QUALITE.md
  // §4.7), distinct de `sidebarCollapsed` (mode icônes seules, desktop
  // uniquement) — voir AppSidebar.tsx pour le détail de la séparation des
  // deux concepts.
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // CH-026(e) — les jetons vivent dans des cookies httpOnly, invisibles au
  // JS : hasLoggedInHint() est un simple indicateur non sensible (jamais
  // une décision de sécurité) pour l'hypothèse d'authentification
  // optimiste au premier rendu, évitant un flash de l'écran de connexion.
  // Si la session est en réalité expirée/invalide, le premier appel API
  // échouera en 401, déclenchera une tentative de refresh (voir
  // lib/api-client.ts), et onAuthFailure() nous ramènera ici si le refresh
  // échoue aussi.
  const [isAuthenticated, setIsAuthenticated] = useState(() =>
    hasLoggedInHint(),
  );
  const [authScreen, setAuthScreen] = useState<AuthScreen>('login');
  const [logoutGuardOpen, setLogoutGuardOpen] = useState(false);
  const [logoutShiftStatut, setLogoutShiftStatut] =
    useState<StatutTimeShift | null>(null);
  // CH-011 — permissions effectives de l'utilisateur courant, `null` tant
  // qu'elles n'ont pas encore été chargées (voir AppSidebar).
  const [permissions, setPermissions] = useState<string[] | null>(null);
  const [currentUser, setCurrentUser] = useState<{
    nom: string;
    role: string;
  } | null>(null);
  const floating = useFloatingWindows();
  const { closeAll: closeAllFloating } = floating;
  // Design Marine & Or — identité visuelle publique (nom + logo), chargée
  // une seule fois indépendamment de l'authentification (route @Public(),
  // consommée aussi bien par LoginPage que par le shell applicatif). `null`
  // tant que non chargée : les deux consommateurs se rabattent sur un
  // fallback texte/icône, jamais de plantage sur un logo absent.
  const [branding, setBranding] = useState<Branding | null>(null);
  const resolvedLogoUrl = branding?.logoUrl ?? defaultLogoUrl;

  useEffect(() => {
    getBranding()
      .then(setBranding)
      .catch(() => {
        // Dégradation silencieuse — fallback texte déjà géré par les
        // consommateurs (AppSidebar/LoginPage), pas une erreur bloquante.
      });
  }, []);

  // Favicon dynamique — reflète le logo configuré dès qu'il est chargé et
  // utilise le logo officiel committé comme repli. L'hôtel peut toujours
  // changer son logo depuis Paramètres, sans modifier le code.
  useEffect(() => {
    const link =
      document.querySelector<HTMLLinkElement>('link[rel="icon"]') ??
      (() => {
        const el = document.createElement('link');
        el.rel = 'icon';
        document.head.appendChild(el);
        return el;
      })();
    link.href = resolvedLogoUrl;
  }, [resolvedLogoUrl]);

  useEffect(() => {
    onAuthFailure(() => {
      clearLoggedInHint();
      setCsrfToken(null);
      setIsAuthenticated(false);
      setAuthScreen('login');
      setPermissions(null);
      setCurrentUser(null);
      setNavigationIntent(null);
      setNavState({ tab: 'dashboard', history: [] });
      closeAllFloating();
    });
  }, [closeAllFloating]);

  // CH-011 — recharge les permissions à chaque (re)connexion. Pas de
  // rafraîchissement périodique : un retrait de permission en cours de
  // session ne se reflète qu'au prochain login, cohérent avec le caractère
  // cosmétique/UX de ce chantier (le vrai contrôle reste PermissionsGuard,
  // vérifié en base à chaque requête serveur, jamais affaibli par ce délai
  // frontend).
  useEffect(() => {
    if (!isAuthenticated) return;
    fetchMe()
      .then((user) => {
        // CH-026(e) — seul moyen de récupérer le jeton CSRF après un
        // rechargement de page (perdu avec le contexte JS précédent, voir
        // lib/token-storage.ts) ; sans lui, la première requête mutante
        // après un F5 échouerait à tort en 403.
        setCsrfToken(user.csrfToken);
        setPermissions(user.permissions);
        const nomFromEmail = user.email
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
        setCurrentUser({
          nom: (user as { nom?: string }).nom ?? nomFromEmail,
          role: user.roleName,
        });
      })
      .catch(() => {
        setPermissions([]);
        setCurrentUser(null);
      });
  }, [isAuthenticated]);

  // Si l'onglet actif devient invisible (permissions chargées, ex. rôle
  // Gouvernante sans dashboard:read) bascule sur le premier onglet
  // réellement accessible plutôt que de laisser un écran vide sans onglet
  // actif dans la sidebar. Ajustement pendant le rendu (pas un useEffect) —
  // pattern recommandé par React pour "adjuster un state à partir d'un
  // autre state qui change" : évite un rendu intermédiaire avec l'ancien
  // onglet actif inexistant dans une sidebar déjà filtrée.
  const [permissionsAppliedTo, setPermissionsAppliedTo] = useState<
    string[] | null
  >(null);
  if (permissions !== permissionsAppliedTo) {
    setPermissionsAppliedTo(permissions);
    if (permissions !== null) {
      const activeItem = NAV_ITEMS.find((item) => item.tab === tab);
      const activeVisible = activeItem
        ? !activeItem.permission || permissions.includes(activeItem.permission)
        : false;
      if (!activeVisible) {
        const firstVisible = NAV_ITEMS.find(
          (item) => !item.permission || permissions.includes(item.permission),
        );
        if (firstVisible) {
          setNavState({ tab: firstVisible.tab, history: [] });
        }
      }
    }
  }

  function doLogout() {
    // CH-026(f) — best-effort, ne bloque jamais la déconnexion locale (voir
    // logoutRequest) : révoque le refresh token côté serveur en tâche de
    // fond pendant que l'UI bascule immédiatement sur l'écran de connexion.
    void logoutRequest();
    clearLoggedInHint();
    setCsrfToken(null);
    setIsAuthenticated(false);
    setAuthScreen('login');
    setLogoutGuardOpen(false);
    setPermissions(null);
    setCurrentUser(null);
    setNavigationIntent(null);
    setNavState({ tab: 'dashboard', history: [] });
    floating.closeAll();
  }

  // BR-RH-004 (ADR-007) : une déconnexion pendant un service de pointage
  // actif est bloquée tant que l'employé n'a pas explicitement clôturé ou
  // mis en pause son service.
  async function handleLogout() {
    try {
      const statut = await statutCourant();
      if (statut.bloqueDeconnexion) {
        setLogoutShiftStatut(statut.statut);
        setLogoutGuardOpen(true);
        return;
      }
    } catch {
      // Pas de fiche employé associée à ce compte (ex. Administrateur) —
      // rien ne bloque la déconnexion.
    }
    doLogout();
  }

  if (!isAuthenticated) {
    if (authScreen === 'forgot-password') {
      return (
        <ForgotPasswordPage
          onBackToLogin={() => setAuthScreen('login')}
          logoUrl={resolvedLogoUrl}
          raisonSociale={branding?.raisonSociale}
        />
      );
    }
    return (
      <LoginPage
        onLoginSuccess={() => setIsAuthenticated(true)}
        onForgotPassword={() => setAuthScreen('forgot-password')}
        logoUrl={resolvedLogoUrl}
        raisonSociale={branding?.raisonSociale}
        loginBackgroundUrl={branding?.loginBackgroundUrl}
      />
    );
  }

  return (
    <div className="flex h-screen">
      <AppSidebar
        activeTab={tab}
        onNavigate={navigateToTab}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileNavOpen}
        onMobileClose={() => setMobileNavOpen(false)}
        permissions={permissions}
        logoUrl={resolvedLogoUrl}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopbar
          activeTab={tab}
          onLogout={handleLogout}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onNavigate={navigateToTab}
          onNavigateIntent={handleNavigateIntent}
          canGoBack={tabHistory.length > 0}
          previousTabLabel={previousTabLabel}
          onGoBack={handleGoBack}
          permissions={permissions}
          onOpenFloating={floating.openWindow}
          openFloatingIds={floating.windows.map((w) => w.id)}
        />
        <main className="flex-1 overflow-auto print:overflow-visible">
          <div className="flex min-h-full flex-col">
            <div className="flex-1">
              {/* CH-031 — une erreur de rendu dans l'onglet actif ne doit plus
                  jamais faire tomber toute l'application (docs/audits/
                  PHASE_11_FRONTEND_QUALITE.md §4.5). resetKey=tab : changer
                  d'onglet réarme automatiquement la limite, même sans passer
                  par le bouton « Revenir au tableau de bord ». */}
              <ErrorBoundary
                resetKey={tab}
                onReset={() => navigateToTab('dashboard')}
              >
                {/* CH-030 — état de chargement explicite pendant le
                    téléchargement du chunk de l'onglet (EXIGENCES_UX.md :
                    jamais un écran blanc), même patron textuel que les états
                    `loading` déjà en place dans chaque écran (ex.
                    HousekeepingPage). */}
                <Suspense
                  fallback={
                    <p className="text-muted-foreground p-6 text-sm">
                      Chargement…
                    </p>
                  }
                >
                  {permissions === null ? (
                    <p className="text-muted-foreground p-6 text-sm">
                      Chargement…
                    </p>
                  ) : (
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={tab}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{
                          duration: 0.2,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      >
                        {tab === 'dashboard' && (
                        <DashboardPage
                          onNavigate={navigateToTab}
                          permissions={permissions}
                          userName={currentUser?.nom}
                          userRole={currentUser?.role}
                          onOpenFloating={floating.openWindow}
                        />
                      )}
                      {tab === 'my-activity' && (
                        <AgentActivityPage
                          userName={currentUser?.nom}
                          userRole={currentUser?.role}
                        />
                      )}
                      {tab === 'reservations' && (
                        <ReservationsCalendarPage
                          permissions={permissions}
                          navigationIntent={navigationIntent}
                          onClearNavigationIntent={clearNavigationIntent}
                        />
                      )}
                      {tab === 'groups' && <GroupsPage />}
                      {tab === 'checkin' && (
                        <CheckinPage
                          permissions={permissions}
                          onNavigate={navigateToTab}
                        />
                      )}
                      {tab === 'housekeeping' && (
                        <HousekeepingPage
                          permissions={permissions}
                          onNavigate={navigateToTab}
                          navigationIntent={navigationIntent}
                          onClearNavigationIntent={clearNavigationIntent}
                        />
                      )}
                      {tab === 'maintenance' && <MaintenancePage />}
                      {tab === 'restaurant' && <RestaurantPage />}
                      {tab === 'guests' && (
                        <GuestsPage
                          navigationIntent={navigationIntent}
                          onClearNavigationIntent={clearNavigationIntent}
                        />
                      )}
                      {tab === 'companies' && (
                        <CompaniesPage
                          navigationIntent={navigationIntent}
                          onClearNavigationIntent={clearNavigationIntent}
                        />
                      )}
                      {tab === 'parameters' && (
                        <ParametersPage onBrandingUpdated={setBranding} />
                      )}
                      {tab === 'hr' && <HrPage />}
                      {tab === 'stock' && <StockPage />}
                      {tab === 'purchase-orders' && <PurchaseOrdersPage />}
                      {tab === 'reporting' && <ReportingPage />}
                      {tab === 'notifications' && <NotificationsPage />}
                      {tab === 'audit' && <AuditPage />}
                      {tab === 'document-ocr' && <DocumentOcrPage />}
                      {tab === 'billing' && (
                        <BillingPage
                          permissions={permissions}
                          navigationIntent={navigationIntent}
                          onClearNavigationIntent={clearNavigationIntent}
                        />
                      )}
                        {tab === 'night-audit' && (
                          <NightAuditPage permissions={permissions} />
                        )}
                      </motion.div>
                    </AnimatePresence>
                  )}
                </Suspense>
              </ErrorBoundary>
            </div>
            <AppFooter />
          </div>
        </main>
      </div>
      <div className="print:hidden">
        <FloatingWindowsHost
          windows={floating.windows}
          permissions={permissions}
          userName={currentUser?.nom}
          userRole={currentUser?.role}
          onFocus={floating.focusWindow}
          onMove={floating.moveWindow}
          onMinimize={floating.minimizeWindow}
          onRestore={floating.restoreWindow}
          onToggleExpand={floating.toggleExpandWindow}
          onIntegrate={(id, targetTab) => {
            floating.closeWindow(id);
            navigateToTab(targetTab);
          }}
          onClose={floating.closeWindow}
        />
      </div>
      <Toaster />
      <LogoutGuardDialog
        open={logoutGuardOpen}
        shiftStatut={logoutShiftStatut}
        onCancel={() => setLogoutGuardOpen(false)}
        onResolved={doLogout}
      />
    </div>
  );
}

export default App;
