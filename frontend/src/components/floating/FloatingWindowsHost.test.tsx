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
});
