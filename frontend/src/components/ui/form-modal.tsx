import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type FormModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

const SIZE_CLASSES: Record<FormModalSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-xl',
  '2xl': 'sm:max-w-2xl',
};

export interface FormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Gestionnaire de soumission. Si fourni, enveloppe le corps et le pied de modale dans un <form>. */
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  /** Libellé du bouton principal de validation. */
  submitLabel?: React.ReactNode;
  /** Libellé du bouton d'annulation. */
  cancelLabel?: React.ReactNode;
  /** Variante du bouton principal (`default` plein Bleu Makarim ou `destructive` saturé). */
  submitVariant?: 'default' | 'destructive';
  /** État de soumission en cours. */
  submitting?: boolean;
  /** Libellé affiché pendant la soumission. */
  submittingLabel?: React.ReactNode;
  /** Désactive le bouton de soumission. */
  submitDisabled?: boolean;
  /** Raison visible expliquant pourquoi la soumission est désactivée. */
  submitDisabledReason?: string;
  /** Message d'erreur affiché dans un bandeau d'alerte au-dessus du pied de modale. */
  error?: string | null;
  /** Largeur de la modale (défaut : `md`). */
  size?: FormModalSize;
  /** Pied de modale personnalisé (remplace les boutons Annuler / Soumettre par défaut). */
  footer?: React.ReactNode;
  /** Classes CSS additionnelles pour le conteneur DialogContent. */
  className?: string;
  /** Classes CSS additionnelles pour le corps scrollable. */
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * Socle unique des modales de formulaire Makarim PMS (Direction 1 : Bleu Logo
 * `#1E2D6B`, Ivoire `#FAF8F4`, Or brossé `#C29B59`, Playfair Display + Geist
 * `tabular-nums`).
 */
export function FormModal({
  open,
  onOpenChange,
  title,
  description,
  onSubmit,
  submitLabel = 'Enregistrer',
  cancelLabel = 'Annuler',
  submitVariant = 'default',
  submitting = false,
  submittingLabel = 'Enregistrement…',
  submitDisabled = false,
  submitDisabledReason,
  error,
  size = 'md',
  footer,
  className,
  bodyClassName,
  children,
}: FormModalProps) {
  const isSubmitDisabled = submitting || submitDisabled;
  const effectiveDisabledReason = submitting
    ? undefined
    : submitDisabled
      ? submitDisabledReason
      : undefined;

  const bodyAndFooter = (
    <>
      <div
        data-slot="form-modal-body"
        className={cn(
          'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-4 tabular-nums',
          bodyClassName,
        )}
      >
        {children}
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-[#F6C8C5] bg-[#FDECEB] px-3 py-2 text-xs font-medium text-[#8F241D]"
          >
            {error}
          </p>
        )}
      </div>

      {footer !== undefined ? (
        <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-t border-[#E6E0D4] bg-[#FAF8F4] px-6 py-3.5">
          {footer}
        </DialogFooter>
      ) : (
        <DialogFooter className="mx-0 mb-0 shrink-0 rounded-b-xl border-t border-[#E6E0D4] bg-[#FAF8F4] px-6 py-3.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            {cancelLabel}
          </Button>
          {onSubmit && (
            <Button
              type="submit"
              variant={submitVariant}
              disabled={isSubmitDisabled}
              disabledReason={effectiveDisabledReason}
            >
              {submitting ? submittingLabel : submitLabel}
            </Button>
          )}
        </DialogFooter>
      )}
    </>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'z-50 flex max-h-[88vh] flex-col gap-0 overflow-hidden border border-[#E6E0D4] bg-white p-0 shadow-[0_20px_50px_-14px_rgba(30,45,107,0.22)]',
          SIZE_CLASSES[size],
          className,
        )}
      >
        {/* Double filet signature Palace Makarim */}
        <div className="h-1 w-full shrink-0 bg-[#1E2D6B]" aria-hidden="true" />
        <div
          className="h-0.5 w-full shrink-0 bg-[#C29B59]"
          aria-hidden="true"
        />

        <DialogHeader className="shrink-0 border-b border-[#E6E0D4] bg-[#FAF8F4]/70 px-6 py-4 pr-12">
          <DialogTitle className="font-serif text-lg font-semibold tracking-tight text-[#141C2F]">
            {title}
          </DialogTitle>
          {description && (
            <DialogDescription className="text-xs leading-relaxed text-[#535C6E]">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>

        {onSubmit ? (
          <form
            onSubmit={onSubmit}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            {bodyAndFooter}
          </form>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {bodyAndFooter}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
