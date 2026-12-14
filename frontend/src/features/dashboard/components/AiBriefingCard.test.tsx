import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AiBriefingCard } from './AiBriefingCard';
import type { DashboardResume } from '../types';

const SAMPLE_RESUME: DashboardResume = {
  totalChambres: 24,
  chambresOccupees: 18,
  chambresANettoyer: 2,
  tauxOccupation: 75,
  arriveesAujourdhui: 5,
  departsAujourdhui: 3,
  encaisseAujourdhui: '14500.00',
};

describe('AiBriefingCard (AffectUI ThinkingLoader)', () => {
  it('déclenche le briefing IA puis affiche les synthèses opérationnelles réelles', () => {
    vi.useFakeTimers();
    const onNavigate = vi.fn();
    const onOpenRoomsView = vi.fn();

    render(
      <AiBriefingCard
        resume={SAMPLE_RESUME}
        toCleanCount={2}
        blockedRoomsCount={0}
        urgentTicketsCount={0}
        canReadRooms
        canReadCheckin
        canReadHousekeeping
        canReadMaintenance
        canReadBilling
        onNavigate={onNavigate}
        onOpenRoomsView={onOpenRoomsView}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Lancer le briefing/i }));

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(
      screen.getByText(/Occupation à 75% \(18\/24 chambres\)/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/5 arrivées · 3 départs aujourd’hui/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Ouvrir Check-in/i }));
    expect(onNavigate).toHaveBeenCalledWith('checkin');

    vi.useRealTimers();
  });
});
