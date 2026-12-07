import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppTopbar } from './AppTopbar';

// CH-034 — bouton d'ouverture du tiroir mobile + lanceur Fenêtres flottantes.
describe('AppTopbar — CH-034 & Fenêtres flottantes', () => {
  it("affiche le titre de l'onglet actif", () => {
    render(
      <AppTopbar
        activeTab="stock"
        onLogout={vi.fn()}
        onOpenMobileNav={vi.fn()}
        onNavigate={vi.fn()}
        permissions={null}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Stock' })).toBeInTheDocument();
  });

  it('le bouton hamburger appelle onOpenMobileNav', () => {
    const onOpenMobileNav = vi.fn();
    render(
      <AppTopbar
        activeTab="dashboard"
        onLogout={vi.fn()}
        onOpenMobileNav={onOpenMobileNav}
        onNavigate={vi.fn()}
        permissions={null}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Ouvrir la navigation' }),
    );
    expect(onOpenMobileNav).toHaveBeenCalledTimes(1);
  });

  it('ouvre le menu Fenêtres via portal et déclenche onOpenFloating', () => {
    const onOpenFloating = vi.fn();
    const { container } = render(
      <AppTopbar
        activeTab="dashboard"
        onLogout={vi.fn()}
        onOpenMobileNav={vi.fn()}
        onNavigate={vi.fn()}
        permissions={['restaurant:write', 'checkin:read']}
        onOpenFloating={onOpenFloating}
        openFloatingIds={['restaurant']}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Fenêtres flottantes' }));
    const portal = document.querySelector('[data-slot="floating-launcher-portal"]');
    expect(portal).not.toBeNull();
    expect(container.contains(portal)).toBe(false);

    expect(screen.getByText('Restaurant & Room Service')).toBeInTheDocument();
    expect(screen.getByText('Check-in & séjours')).toBeInTheDocument();
    expect(screen.getByText('Mon activité')).toBeInTheDocument();
    expect(screen.queryByText('Housekeeping')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Check-in & séjours'));
    expect(onOpenFloating).toHaveBeenCalledWith('checkin');
    expect(
      document.querySelector('[data-slot="floating-launcher-portal"]'),
    ).toBeNull();
  });
});
