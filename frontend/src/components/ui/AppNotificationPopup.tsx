import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  dismissNotificationPopup,
  getActiveNotificationPopup,
  subscribeNotifications,
  type NotificationEntry,
  type NotificationSeverity,
} from '@/lib/app-notifications';

const SEVERITY_META: Record<
  NotificationSeverity,
  {
    label: string;
    icon: typeof Info;
    badgeBg: string;
    iconColor: string;
    borderTop: string;
  }
> = {
  success: {
    label: 'Confirmation',
    icon: CheckCircle2,
    badgeBg: 'bg-emerald-50 border-emerald-200',
    iconColor: 'text-emerald-700',
    borderTop: 'border-t-emerald-600',
  },
  info: {
    label: 'Information',
    icon: Info,
    badgeBg: 'bg-[#1E2D6B]/10 border-[#1E2D6B]/20',
    iconColor: 'text-[#1E2D6B]',
    borderTop: 'border-t-[#1E2D6B]',
  },
  warning: {
    label: 'Avertissement',
    icon: AlertTriangle,
    badgeBg: 'bg-[#C29B59]/15 border-[#C29B59]/35',
    iconColor: 'text-[#9A7435]',
    borderTop: 'border-t-[#C29B59]',
  },
  error: {
    label: 'Alerte critique',
    icon: XCircle,
    badgeBg: 'bg-destructive/10 border-destructive/25',
    iconColor: 'text-destructive',
    borderTop: 'border-t-destructive',
  },
};

function formatStatusLabel(status?: number): string | null {
  if (status === undefined) return null;
  if (status === 0) return 'Hors-ligne';
  return `HTTP ${status}`;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AppNotificationPopup() {
  const [popup, setPopup] = useState<NotificationEntry | null>(() =>
    getActiveNotificationPopup(),
  );
  const [showDetails, setShowDetails] = useState(false);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    return subscribeNotifications((snapshot) => {
      setPopup(snapshot.activePopup);
      setShowDetails(false);
    });
  }, []);

  useEffect(() => {
    if (!popup) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        dismissNotificationPopup();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [popup]);

  if (!popup || typeof document === 'undefined') {
    return null;
  }

  const meta = SEVERITY_META[popup.severity];
  const Icon = meta.icon;
  const statusLabel = formatStatusLabel(popup.status);
  const timeLabel = formatTime(popup.createdAt);
  const hasTechnicalDetails = Boolean(popup.details || popup.source);

  return createPortal(
    <div
      role="presentation"
      data-slot="app-notification-popup"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#141C2F]/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          dismissNotificationPopup();
        }
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={popup.description ? descriptionId : undefined}
        className={`w-full max-w-md overflow-hidden rounded-2xl border border-[#E6E0D4] border-t-4 bg-white shadow-2xl ${meta.borderTop}`}
      >
        <div className="flex items-start gap-3.5 border-b border-[#E6E0D4] bg-[#FAF8F4] px-5 py-4">
          <div
            className={`mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl border ${meta.badgeBg}`}
          >
            <Icon className={`size-5 ${meta.iconColor}`} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-[#C29B59] uppercase">
                {meta.label}
              </span>
              {statusLabel && (
                <span className="rounded-full border border-[#E6E0D4] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1E2D6B] tabular-nums">
                  {statusLabel}
                </span>
              )}
              {timeLabel && (
                <span className="text-[11px] text-[#5A6275] tabular-nums">
                  {timeLabel}
                </span>
              )}
            </div>
            <h2
              id={titleId}
              className="mt-1 font-serif text-lg leading-snug font-semibold text-[#141C2F]"
            >
              {popup.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={dismissNotificationPopup}
            aria-label="Fermer la fenêtre de notification"
            className="rounded-md p-1 text-[#5A6275] transition-colors hover:bg-[#E6E0D4]/50 hover:text-[#141C2F]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-3.5 px-5 py-4">
          {popup.description && (
            <p
              id={descriptionId}
              className="text-sm leading-relaxed text-[#2C3447]"
            >
              {popup.description}
            </p>
          )}

          {hasTechnicalDetails && (
            <div className="rounded-xl border border-[#E6E0D4] bg-[#FAF8F4]/70">
              <button
                type="button"
                onClick={() => setShowDetails((prev) => !prev)}
                aria-expanded={showDetails}
                className="flex w-full items-center justify-between px-3.5 py-2 text-xs font-medium text-[#1E2D6B] transition-colors hover:bg-[#FAF8F4]"
              >
                <span>
                  {showDetails
                    ? 'Masquer les détails techniques'
                    : 'Afficher les détails techniques'}
                </span>
                {showDetails ? (
                  <ChevronUp className="size-3.5" />
                ) : (
                  <ChevronDown className="size-3.5" />
                )}
              </button>
              {showDetails && (
                <pre className="max-h-36 overflow-auto border-t border-[#E6E0D4] px-3.5 py-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-[#4A5368]">
                  {popup.details ?? popup.source}
                </pre>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E6E0D4] bg-[#FAF8F4]/60 px-5 py-3">
          {popup.action && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => {
                const action = popup.action;
                dismissNotificationPopup();
                action?.onClick();
              }}
            >
              {popup.action.label}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={dismissNotificationPopup}
          >
            Fermer
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
