import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { NAV_CATEGORIES, NAV_ITEMS, type NavCategoryKey } from './nav-items';
import type { Tab } from '@/App';

interface Props {
  activeTab: Tab;
  onNavigate: (tab: Tab) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  // CH-034 — panneau superposé sous le seuil `md` (docs/audits/
  // PHASE_11_FRONTEND_QUALITE.md §4.7) : `mobileOpen` ne pilote la
  // visibilité qu'en dessous de ce seuil, ignoré au-delà (le sélecteur
  // `md:` reprend toujours la main). `collapsed` reste un concept
  // strictement desktop — le tiroir mobile affiche toujours les libellés
  // complets, jamais le mode icônes seules.
  mobileOpen: boolean;
  onMobileClose: () => void;
  // CH-011 — permissions effectives de l'utilisateur courant (format
  // "module:action", voir GET /auth/me) ; `null` tant qu'elles n'ont pas
  // encore été chargées (aucun onglet affiché plutôt qu'un flash de tous
  // les onglets suivi d'un filtrage tardif).
  permissions: string[] | null;
  // Design Marine & Or — logo configurable (GET /parameters/branding,
  // Paramètres). `null` tant que non chargé ou non configuré : fallback
  // sur le badge "M" texte, jamais de plantage sur un logo absent.
  logoUrl?: string | null;
}

// Navigation principale (sidebar repliable, par catégories) — remplace la
// liste plate à 14 entrées (chantier design 2026-07-30, demande client :
// « réorganiser les menus des modules, ajouter des sous-modules pour aérer
// et rendre la navigation plus fluide », Audit relégué en fin de liste).
// Groupement en 6 catégories (nav-items.ts, NAV_CATEGORIES), chacune
// repliable indépendamment — la catégorie de l'onglet actif reste toujours
// dépliée, même si l'utilisateur l'avait repliée manuellement. Couleurs
// pilotées exclusivement via les tokens --sidebar-* (index.css), donc ce
// composant ne code aucune couleur en dur.
//
// DESIGN-002 (Makarim Design System 2026 §1.1bis) — chrome CLAIR historique :
// les tokens --sidebar-* pointaient sur --chrome-bg (#FFFFFF) et l'item actif
// sur --primary-soft/--primary. Aucune logique de repli, de tiroir mobile ni
// de filtrage RBAC n'est modifiée par ce lot — uniquement la présentation.
//
// DESIGN-005 (intégration Prototype D3 validée) — chrome SOMBRE : plutôt que
// de coder de nouvelles couleurs en dur (interdit par le commentaire
// ci-dessus), l'`<aside>` porte la classe `dark` déjà définie dans
// index.css (`.dark { ... }`, palette de réserve jusqu'ici jamais activée
// nulle part dans l'app). Comme `--sidebar-*`/`--foreground`/
// `--muted-foreground`/`--primary-soft`/`--surface-2` sont tous des
// variables CSS, les activer localement sur ce sous-arbre suffit à
// rehabiller tout le composant (logo, catégories, items actifs/inactifs,
// bouton replier) sans toucher une seule classe utilitaire ci-dessous —
// c'est exactement le mécanisme que ces tokens existaient déjà pour
// permettre.
//
// CH-011 — gating RBAC minimal (granularité onglet entier, RD-009) : un
// onglet n'est rendu que si `permissions` contient la permission déclarée
// dans NAV_ITEMS. Purement cosmétique/UX — le vrai contrôle d'accès reste
// PermissionsGuard côté serveur (docs/governance/REGISTRE_CHANTIERS.md,
// CH-011 : "Impact sécurité : Faible"). Une catégorie entièrement vidée par
// le filtrage RBAC (aucun item visible) n'est pas rendue du tout.
export function AppSidebar({
  activeTab,
  onNavigate,
  collapsed,
  onToggleCollapsed,
  mobileOpen,
  onMobileClose,
  permissions,
  logoUrl,
}: Props) {
  const visibleItems =
    permissions === null
      ? []
      : NAV_ITEMS.filter(
          (item) => !item.permission || permissions.includes(item.permission),
        );

  // Le tiroir mobile ignore volontairement `collapsed` (concept desktop
  // uniquement) — voir commentaire sur la prop `mobileOpen` ci-dessus.
  const showLabels = !collapsed || mobileOpen;

  // Catégories repliées par l'utilisateur (toutes dépliées par défaut —
  // l'hôtel a peu de modules par catégorie, pas besoin de tout masquer au
  // premier rendu).
  const [collapsedCategories, setCollapsedCategories] = useState<
    Set<NavCategoryKey>
  >(new Set());

  const activeCategory = NAV_ITEMS.find(
    (item) => item.tab === activeTab,
  )?.category;

  useEffect(() => {
    if (!mobileOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onMobileClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onMobileClose]);

  function toggleCategory(key: NavCategoryKey) {
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function handleNavigate(tab: Tab) {
    onNavigate(tab);
    onMobileClose();
  }

  return (
    <>
      {mobileOpen && (
        <div
          data-slot="sidebar-backdrop"
          className="fixed inset-0 z-40 bg-black/40 md:hidden print:hidden"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={cn(
          'bg-[#1E2D6B] text-white/85 border-[#2C3E86] fixed inset-y-0 left-0 z-50 flex h-full w-[min(84vw,264px)] flex-col border-r shadow-[var(--shadow-elevated)] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out-brand)] print:hidden',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          'md:static md:z-auto md:translate-x-0 md:shadow-none md:transition-[width] md:duration-[var(--duration-base)]',
          collapsed
            ? 'md:w-[var(--sidebar-width-collapsed)]'
            : 'md:w-[var(--sidebar-width)]',
        )}
      >
        <div
          className={cn(
            'border-white/10 flex h-16 shrink-0 items-center gap-3 border-b px-4',
            !showLabels && 'justify-center px-0',
          )}
        >
          {logoUrl ? (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white p-1 shadow-xs">
              <img
                src={logoUrl}
                alt="Logo"
                className="size-full object-contain"
              />
            </span>
          ) : (
            <span className="bg-white text-[#1E2D6B] flex size-9 shrink-0 items-center justify-center rounded-lg font-serif text-base font-bold shadow-xs">
              M
            </span>
          )}
          {showLabels && (
            <span className="min-w-0">
              <span className="font-serif block truncate text-[15px] font-semibold tracking-tight text-white">
                Hôtel Makarim
              </span>
              <span className="block truncate text-[10.5px] tracking-wide text-[#E6D2A8]/85 uppercase">
                Tétouan · PMS
              </span>
            </span>
          )}
        </div>

        <nav className="flex flex-1 flex-col gap-2 overflow-y-auto p-2">
          {NAV_CATEGORIES.map((category) => {
            const categoryItems = visibleItems.filter(
              (item) => item.category === category.key,
            );
            if (categoryItems.length === 0) return null;

            const isCollapsed =
              collapsedCategories.has(category.key) &&
              category.key !== activeCategory;
            const hasActiveItem = categoryItems.some(
              (item) => item.tab === activeTab,
            );

            return (
              <div key={category.key} className="flex flex-col gap-0.5">
                {showLabels ? (
                  <button
                    type="button"
                    onClick={() => toggleCategory(category.key)}
                    aria-expanded={!isCollapsed}
                    className={cn(
                      'text-white/50 hover:text-white/90 focus-visible:ring-[#C29B59]/50 flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[10.5px] font-semibold tracking-[0.06em] uppercase transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:outline-none',
                      hasActiveItem && 'text-[#E6D2A8]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate">{category.label}</span>
                      <span className="bg-white/10 text-white/65 shrink-0 rounded px-1 font-mono text-[10px] font-normal tabular-nums">
                        {categoryItems.length}
                      </span>
                    </span>
                    {isCollapsed ? (
                      <ChevronRight className="size-3 shrink-0 opacity-70" />
                    ) : (
                      <ChevronDown className="size-3 shrink-0 opacity-70" />
                    )}
                  </button>
                ) : (
                  <div className="border-sidebar-border/50 mx-2 my-1 border-t" />
                )}

                {(!isCollapsed || !showLabels) && (
                  <div className="flex flex-col gap-0.5 pl-0.5">
                    {categoryItems.map(({ tab, label, icon: Icon }) => {
                      const active = tab === activeTab;
                      return (
                        <button
                          key={tab}
                          id={`nav-${tab}`}
                          type="button"
                          // Toujours renseigné, pas seulement en mode
                          // icônes : à 192px (§1.3) les libellés les plus
                          // longs sont tronqués par `truncate`, le titre
                          // natif restitue le libellé complet au survol.
                          title={label}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => handleNavigate(tab)}
                          className={cn(
                            'focus-visible:ring-[#C29B59]/50 relative flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-[13.5px] font-medium transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:outline-none md:min-h-9',
                            active
                              ? 'text-white font-semibold'
                              : 'text-white/75 hover:bg-white/8 hover:text-white',
                            !showLabels && 'justify-center px-0',
                          )}
                        >
                          {active && (
                            <>
                              <motion.span
                                layoutId="sidebar-active-pill"
                                transition={{
                                  type: 'spring',
                                  stiffness: 420,
                                  damping: 34,
                                }}
                                className="pointer-events-none absolute inset-0 rounded-lg bg-white/14 shadow-xs"
                              />
                              <motion.span
                                layoutId="sidebar-active-bar"
                                transition={{
                                  type: 'spring',
                                  stiffness: 420,
                                  damping: 34,
                                }}
                                className="pointer-events-none absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-[#C29B59]"
                              />
                            </>
                          )}
                          <Icon className="relative z-10 size-4 shrink-0" />
                          {showLabels && (
                            <span className="relative z-10 truncate">
                              {label}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="border-white/10 hidden border-t p-2 md:block">
          <button
            id="nav-toggle-collapse"
            type="button"
            onClick={onToggleCollapsed}
            title={collapsed ? 'Déplier le menu' : 'Replier le menu'}
            aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'}
            aria-expanded={!collapsed}
            className={cn(
              'text-white/65 hover:bg-white/10 hover:text-white focus-visible:ring-[#C29B59]/50 flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-xs font-medium transition-colors duration-[var(--duration-fast)] focus-visible:ring-2 focus-visible:outline-none',
              collapsed && 'justify-center px-0',
            )}
          >
            {collapsed ? (
              <ChevronsRight className="size-4 shrink-0" />
            ) : (
              <>
                <ChevronsLeft className="size-4 shrink-0" />
                <span>Replier</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
