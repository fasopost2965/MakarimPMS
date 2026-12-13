import { Toast as ToastPrimitive } from '@base-ui/react/toast';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
  XIcon,
} from 'lucide-react';

import { AppNotificationPopup } from '@/components/ui/AppNotificationPopup';
import { cn } from '@/lib/utils';

// Notification transverse (dette Lot 0, docs/frontend-plan/
// COMPOSANTS_PARTAGES_MANQUANTS.md — "toast") unifiée avec le bus central
// `app-notifications.ts` (docs/frontend-plan/SYSTEME_NOTIFICATIONS_POPUPS.md).
// `toastManager` reste un singleton exporté : n'importe quel composant ou
// service peut déclencher un toast sans hook local. `<Toaster />` (monté une
// seule fois dans App.tsx) porte également `<AppNotificationPopup />` afin
// d'activer les popups critiques globalement sans toucher à App.tsx.
export const toastManager = ToastPrimitive.createToastManager();

const TOAST_TONES = {
  success: {
    border: 'border-l-emerald-600',
    iconBg: 'bg-emerald-50 text-emerald-700',
    Icon: CheckCircle2,
  },
  info: {
    border: 'border-l-[#1E2D6B]',
    iconBg: 'bg-[#1E2D6B]/10 text-[#1E2D6B]',
    Icon: Info,
  },
  warning: {
    border: 'border-l-[#C29B59]',
    iconBg: 'bg-[#C29B59]/15 text-[#9A7435]',
    Icon: AlertTriangle,
  },
  error: {
    border: 'border-l-destructive',
    iconBg: 'bg-destructive/10 text-destructive',
    Icon: XCircle,
  },
} as const;

type ToastToneKey = keyof typeof TOAST_TONES;

function resolveToastTone(type?: string) {
  if (type && type in TOAST_TONES) {
    return TOAST_TONES[type as ToastToneKey];
  }
  return TOAST_TONES.info;
}

export function Toaster() {
  return (
    <>
      <ToastPrimitive.Provider toastManager={toastManager}>
        <ToastPrimitive.Portal>
          <ToastPrimitive.Viewport className="fixed right-4 bottom-4 z-[70] flex w-full max-w-sm flex-col gap-2.5 outline-none">
            <ToastList />
          </ToastPrimitive.Viewport>
        </ToastPrimitive.Portal>
      </ToastPrimitive.Provider>
      <AppNotificationPopup />
    </>
  );
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager();

  return toasts.map((toast) => {
    const { border, iconBg, Icon } = resolveToastTone(toast.type);
    return (
      <ToastPrimitive.Root
        key={toast.id}
        toast={toast}
        className={cn(
          'relative flex items-start gap-2.5 rounded-xl border border-[#E6E0D4] border-l-4 bg-white p-3.5 pr-9 text-sm text-[#141C2F] shadow-lg ring-1 ring-[#1E2D6B]/5',
          border,
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg',
            iconBg,
          )}
        >
          <Icon className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          {toast.title && (
            <ToastPrimitive.Title className="leading-snug font-semibold text-[#141C2F]" />
          )}
          {toast.description && (
            <ToastPrimitive.Description className="mt-0.5 text-xs leading-relaxed text-[#5A6275]" />
          )}
        </div>
        <ToastPrimitive.Close
          aria-label="Fermer la notification"
          className="absolute top-2.5 right-2.5 rounded-md p-1 text-[#5A6275] transition-colors hover:bg-[#FAF8F4] hover:text-[#141C2F]"
        >
          <XIcon className="size-3.5" />
        </ToastPrimitive.Close>
      </ToastPrimitive.Root>
    );
  });
}
