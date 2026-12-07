import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Tab } from '@/App';
import {
  FloatingWindowsHost,
  useFloatingWindows,
  type FloatingModuleId,
} from './index';

function TestHarness({
  onNavigate,
}: {
  onNavigate: (tab: Tab) => void;
}) {
  const floating = useFloatingWindows();

  return (
    <div data-testid="app-shell">
      <button type="button" onClick={() => floating.openWindow('restaurant')}>
        Open Restaurant
      </button>
      <button type="button" onClick={() => floating.openWindow('checkin')}>
        Open Checkin
      </button>
      <button type="button" onClick={() => floating.openWindow('reservations')}>
        Open Reservations
      </button>
      <button type="button" onClick={() => floating.openWindow('housekeeping')}>
        Open Housekeeping
      </button>
      <button type="button" onClick={() => floating.openWindow('my-activity')}>
        Open MyActivity
      </button>

      <FloatingWindowsHost
        windows={floating.windows}
        permissions={[
          'restaurant:write',
          'checkin:read',
          'reservations:read',
          'housekeeping:read',
        ]}
        onFocus={floating.focusWindow}
        onMove={floating.moveWindow}
        onMinimize={floating.minimizeWindow}
        onRestore={floating.restoreWindow}
        onToggleExpand={floating.toggleExpandWindow}
        onIntegrate={(id, tab) => {
          floating.closeWindow(id);
          onNavigate(tab);
        }}
        onClose={floating.closeWindow}
        renderModule={(id: FloatingModuleId) => (
          <div data-testid={`module-body-${id}`}>Contenu {id}</div>
        )}
      />
    </div>
  );
}

describe('FloatingWindowsHost & useFloatingWindows', () => {
  it('ouvre une fenêtre flottante via portal, la réduit dans le dock puis la restaure', () => {
    const onNavigate = vi.fn();
    const { container } = render(<TestHarness onNavigate={onNavigate} />);

    fireEvent.click(screen.getByText('Open Restaurant'));

    const win = document.querySelector(
      '[data-slot="floating-window"][data-module-id="restaurant"]',
    );
    expect(win).not.toBeNull();
    // Rendu via createPortal dans document.body (hors du container parent)
    expect(container.contains(win)).toBe(false);
    expect(screen.getByTestId('module-body-restaurant')).toBeInTheDocument();

    // Réduire dans le dock
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Réduire Restaurant & Room Service',
      }),
    );
    expect(
      document.querySelector('[data-slot="floating-window"]'),
    ).toBeNull();
    const dock = document.querySelector('[data-slot="floating-dock"]');
    expect(dock).not.toBeNull();

    // Restaurer en 1 clic depuis le dock
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Restaurer Restaurant & Room Service',
      }),
    );
    expect(
      document.querySelector(
        '[data-slot="floating-window"][data-module-id="restaurant"]',
      ),
    ).not.toBeNull();
    expect(document.querySelector('[data-slot="floating-dock"]')).toBeNull();
  });

  it('bascule entre taille compacte et agrandie, puis intègre en plein écran', () => {
    const onNavigate = vi.fn();
    render(<TestHarness onNavigate={onNavigate} />);

    fireEvent.click(screen.getByText('Open Checkin'));
    const win = document.querySelector(
      '[data-slot="floating-window"][data-module-id="checkin"]',
    );
    expect(win?.getAttribute('data-expanded')).toBe('false');

    // Agrandir
    fireEvent.click(
      screen.getByRole('button', { name: 'Agrandir Check-in & séjours' }),
    );
    expect(win?.getAttribute('data-expanded')).toBe('true');

    // Revenir à la taille normale
    fireEvent.click(
      screen.getByRole('button', { name: 'Taille normale Check-in & séjours' }),
    );
    expect(win?.getAttribute('data-expanded')).toBe('false');

    // Intégrer en plein écran -> ferme la fenêtre et navigue vers l'onglet
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Intégrer Check-in & séjours en plein écran',
      }),
    );
    expect(onNavigate).toHaveBeenCalledWith('checkin');
    expect(
      document.querySelector('[data-slot="floating-window"]'),
    ).toBeNull();
  });

  it('limite à 3 fenêtres simultanées et permet la fermeture individuelle', () => {
    const onNavigate = vi.fn();
    render(<TestHarness onNavigate={onNavigate} />);

    fireEvent.click(screen.getByText('Open Restaurant'));
    fireEvent.click(screen.getByText('Open Checkin'));
    fireEvent.click(screen.getByText('Open Reservations'));
    expect(
      document.querySelectorAll('[data-slot="floating-window"]').length,
    ).toBe(3);

    // Ouvrir une 4e fenêtre remplace la plus ancienne (restaurant)
    fireEvent.click(screen.getByText('Open Housekeeping'));
    const activeWindows = document.querySelectorAll(
      '[data-slot="floating-window"]',
    );
    expect(activeWindows.length).toBe(3);
    expect(
      document.querySelector(
        '[data-slot="floating-window"][data-module-id="restaurant"]',
      ),
    ).toBeNull();
    expect(
      document.querySelector(
        '[data-slot="floating-window"][data-module-id="housekeeping"]',
      ),
    ).not.toBeNull();

    // Fermer une fenêtre
    fireEvent.click(
      screen.getByRole('button', { name: 'Fermer Housekeeping' }),
    );
    expect(
      document.querySelectorAll('[data-slot="floating-window"]').length,
    ).toBe(2);
  });

  it('borne strictement le zIndex entre 30 et 39 (< z-50 des dialogs) et évite transform en mode agrandi', () => {
    const onNavigate = vi.fn();
    render(<TestHarness onNavigate={onNavigate} />);

    fireEvent.click(screen.getByText('Open Restaurant'));
    fireEvent.click(screen.getByText('Open Checkin'));

    const restaurantWin = document.querySelector<HTMLElement>(
      '[data-slot="floating-window"][data-module-id="restaurant"]',
    )!;
    const checkinWin = document.querySelector<HTMLElement>(
      '[data-slot="floating-window"][data-module-id="checkin"]',
    )!;

    // 20 focus successifs : zIndex doit rester strictement dans [30, 39]
    for (let i = 0; i < 20; i++) {
      fireEvent.mouseDown(i % 2 === 0 ? restaurantWin : checkinWin);
    }

    const zRestaurant = Number(restaurantWin.style.zIndex);
    const zCheckin = Number(checkinWin.style.zIndex);
    expect(zRestaurant).toBeGreaterThanOrEqual(30);
    expect(zRestaurant).toBeLessThanOrEqual(39);
    expect(zCheckin).toBeGreaterThanOrEqual(30);
    expect(zCheckin).toBeLessThanOrEqual(39);
    expect(zCheckin).toBeGreaterThan(zRestaurant);

    // Mode agrandi : pas de transform (évite de piéger les dialogs fixed), centrage left/right/marginInline
    fireEvent.click(
      screen.getByRole('button', { name: 'Agrandir Check-in & séjours' }),
    );
    expect(checkinWin.style.transform).toBe('');
    expect(checkinWin.style.top).toBe('7vh');
    expect(checkinWin.style.left).toBe('0px');
    expect(checkinWin.style.right).toBe('0px');
    expect(checkinWin.style.marginInline).toBe('auto');

    // Dock borné à z-[39]
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Réduire Restaurant & Room Service',
      }),
    );
    const dock = document.querySelector('[data-slot="floating-dock"]');
    expect(dock?.className).toContain('z-[39]');
  });

  it('affiche le libellé Plein écran, Retour au tableau, Fermer et le sélecteur rapide entre fenêtres', () => {
    const onNavigate = vi.fn();
    render(<TestHarness onNavigate={onNavigate} />);

    fireEvent.click(screen.getByText('Open Restaurant'));
    fireEvent.click(screen.getByText('Open Checkin'));

    // Bouton explicite « Plein écran » dans la barre de titre
    const integrateBtn = screen.getByRole('button', {
      name: 'Intégrer Check-in & séjours en plein écran',
    });
    expect(integrateBtn).toHaveTextContent('Plein écran');

    // Réduire Restaurant puis le restaurer depuis la barre de navigation rapide de Check-in
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Réduire Restaurant & Room Service',
      }),
    );
    expect(
      document.querySelector(
        '[data-slot="floating-window"][data-module-id="restaurant"]',
      ),
    ).toBeNull();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Basculer vers Restaurant & Room Service (réduite)',
      }),
    );
    expect(
      document.querySelector(
        '[data-slot="floating-window"][data-module-id="restaurant"]',
      ),
    ).not.toBeNull();

    // Bouton « Retour au tableau » ferme la fenêtre flottante
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Retour au tableau depuis Restaurant & Room Service',
      }),
    );
    expect(
      document.querySelector(
        '[data-slot="floating-window"][data-module-id="restaurant"]',
      ),
    ).toBeNull();

    // Bouton « Fermer » dans le pied de fenêtre ferme la dernière fenêtre
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Fermer la fenêtre Check-in & séjours',
      }),
    );
    expect(
      document.querySelector('[data-slot="floating-window"]'),
    ).toBeNull();
  });
});
