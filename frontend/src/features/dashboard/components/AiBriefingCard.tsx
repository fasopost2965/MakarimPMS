import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, RotateCcw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThinkingLoader } from '@/components/ui/thinking-loader';
import type { DashboardResume } from '../types';
import type { Tab } from '@/App';

interface AiBriefingCardProps {
  resume: DashboardResume;
  toCleanCount: number;
  blockedRoomsCount: number;
  urgentTicketsCount: number;
  canReadRooms: boolean;
  canReadCheckin: boolean;
  canReadHousekeeping: boolean;
  canReadMaintenance: boolean;
  canReadBilling: boolean;
  onNavigate: (tab: Tab) => void;
  onOpenRoomsView: () => void;
}

const BRIEFING_PHASES = [
  'Analyse du taux d’occupation…',
  'Vérification des arrivées & départs…',
  'Priorisation gouvernance & maintenance…',
];

type BriefingStatus = 'idle' | 'analyzing' | 'ready';

export function AiBriefingCard({
  resume,
  toCleanCount,
  blockedRoomsCount,
  urgentTicketsCount,
  canReadRooms,
  canReadCheckin,
  canReadHousekeeping,
  canReadMaintenance,
  canReadBilling,
  onNavigate,
  onOpenRoomsView,
}: AiBriefingCardProps) {
  const [status, setStatus] = useState<BriefingStatus>('idle');
  const [runKey, setRunKey] = useState(0);

  useEffect(() => {
    if (status !== 'analyzing') return;
    const timer = window.setTimeout(() => {
      setStatus('ready');
    }, 1950);
    return () => window.clearTimeout(timer);
  }, [status, runKey]);

  const insights = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      tone: 'brand' | 'gold' | 'alert';
      actionLabel?: string;
      onAction?: () => void;
    }> = [];

    items.push({
      id: 'occupancy',
      title: `Occupation à ${resume.tauxOccupation}% (${resume.chambresOccupees}/${resume.totalChambres} chambres)`,
      detail:
        resume.tauxOccupation >= 80
          ? 'Forte affluence aujourd’hui — anticiper la mise à disposition des chambres libres.'
          : 'Capacité disponible pour les réservations de dernière minute et walk-ins.',
      tone: 'brand',
      actionLabel: canReadRooms ? 'Plan par étage' : undefined,
      onAction: canReadRooms ? onOpenRoomsView : undefined,
    });

    items.push({
      id: 'movements',
      title: `${resume.arriveesAujourdhui} arrivée${resume.arriveesAujourdhui > 1 ? 's' : ''} · ${resume.departsAujourdhui} départ${resume.departsAujourdhui > 1 ? 's' : ''} aujourd’hui`,
      detail:
        resume.arriveesAujourdhui > 0 || resume.departsAujourdhui > 0
          ? 'Coordonner l’accueil réception et la clôture des folios de départ.'
          : 'Flux réception calme — moment idéal pour contrôler les dossiers en cours.',
      tone: 'gold',
      actionLabel: canReadCheckin ? 'Ouvrir Check-in' : undefined,
      onAction: canReadCheckin ? () => onNavigate('checkin') : undefined,
    });

    if (urgentTicketsCount > 0 || blockedRoomsCount > 0) {
      items.push({
        id: 'maintenance',
        title: `${urgentTicketsCount} ticket${urgentTicketsCount > 1 ? 's' : ''} urgent${urgentTicketsCount > 1 ? 's' : ''} · ${blockedRoomsCount} chambre${blockedRoomsCount > 1 ? 's' : ''} bloquée${blockedRoomsCount > 1 ? 's' : ''}`,
        detail:
          'Traiter les interventions prioritaires pour libérer les chambres hors service.',
        tone: 'alert',
        actionLabel: canReadMaintenance ? 'Maintenance' : undefined,
        onAction: canReadMaintenance
          ? () => onNavigate('maintenance')
          : undefined,
      });
    } else if (toCleanCount > 0 || resume.chambresANettoyer > 0) {
      const cleanTotal = Math.max(toCleanCount, resume.chambresANettoyer);
      items.push({
        id: 'housekeeping',
        title: `${cleanTotal} chambre${cleanTotal > 1 ? 's' : ''} à remettre en état`,
        detail:
          'Prioriser les chambres attendues pour les prochains check-in du quart.',
        tone: 'gold',
        actionLabel: canReadHousekeeping ? 'Gouvernance' : undefined,
        onAction: canReadHousekeeping
          ? () => onNavigate('housekeeping')
          : undefined,
      });
    } else {
      items.push({
        id: 'billing',
        title: `Encaissement du jour : ${Number(resume.encaisseAujourdhui || 0).toLocaleString('fr-FR')} MAD`,
        detail:
          'Aucune alerte urgente en gouvernance ou maintenance sur ce quart.',
        tone: 'brand',
        actionLabel: canReadBilling ? 'Facturation' : undefined,
        onAction: canReadBilling ? () => onNavigate('billing') : undefined,
      });
    }

    return items;
  }, [
    resume,
    toCleanCount,
    blockedRoomsCount,
    urgentTicketsCount,
    canReadRooms,
    canReadCheckin,
    canReadHousekeeping,
    canReadMaintenance,
    canReadBilling,
    onNavigate,
    onOpenRoomsView,
  ]);

  function handleRunBriefing() {
    setRunKey((k) => k + 1);
    setStatus('analyzing');
  }

  return (
    <section
      aria-label="Briefing IA Makarim"
      className="rounded-2xl border border-[#E6E0D4] bg-gradient-to-r from-[#FAF8F4] via-white to-[#FAF8F4] p-4 shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[#E6D2A8] bg-[#F7EFE0] text-[#8A682B]">
            <Sparkles className="size-4" aria-hidden="true" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-base font-semibold text-[#141C2F]">
                Briefing IA du quart
              </h2>
              <span className="rounded-full border border-[#E6D2A8] bg-[#FAF4E8] px-2 py-0.5 text-[10.5px] font-semibold tracking-wide text-[#8A682B] uppercase">
                AffectUI
              </span>
            </div>
            <p className="text-xs text-[#535C6E]">
              Synthèse opérationnelle instantanée basée sur vos indicateurs
              réels du jour.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {status !== 'idle' && (
            <ThinkingLoader
              key={runKey}
              phases={BRIEFING_PHASES}
              interval={620}
              done={status === 'ready'}
              doneLabel={(s) => `Synthèse prête (${s}s)`}
              size="sm"
              variant="pill"
            />
          )}

          <Button
            type="button"
            size="sm"
            variant={status === 'idle' ? 'default' : 'outline'}
            onClick={handleRunBriefing}
            disabled={status === 'analyzing'}
            className={
              status === 'idle'
                ? 'h-8 rounded-lg bg-[#1E2D6B] px-3 text-xs font-semibold text-white hover:bg-[#152154]'
                : 'h-8 rounded-lg border-[#DED7C9] bg-white px-3 text-xs font-medium text-[#141C2F] hover:bg-[#F4F0E8]'
            }
          >
            {status === 'idle' ? (
              <>
                <Sparkles className="mr-1.5 size-3.5 text-[#E6D2A8]" />
                Lancer le briefing
              </>
            ) : (
              <>
                <RotateCcw className="mr-1.5 size-3.5" />
                Relancer
              </>
            )}
          </Button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {status === 'ready' && (
          <motion.div
            key={`briefing-results-${runKey}`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E6E0D4]/80 pt-4 md:grid-cols-3">
              {insights.map((item, idx) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.3,
                    delay: idx * 0.07,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#E6E0D4] bg-white p-3.5 shadow-2xs"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#141C2F]">
                      {item.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#535C6E]">
                      {item.detail}
                    </p>
                  </div>
                  {item.actionLabel && item.onAction && (
                    <button
                      type="button"
                      onClick={item.onAction}
                      className="inline-flex w-fit cursor-pointer items-center gap-1 text-xs font-semibold text-[#1E2D6B] transition-colors hover:text-[#8A682B]"
                    >
                      {item.actionLabel}
                      <ArrowRight className="size-3.5" />
                    </button>
                  )}
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
