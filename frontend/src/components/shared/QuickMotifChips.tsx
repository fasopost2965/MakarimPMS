import { cn } from '@/lib/utils';

// eslint-disable-next-line react-refresh/only-export-components
export const MOTIF_PRESETS = {
  reservationCancel: [
    'Annulation à la demande du client',
    'Erreur de saisie réservation',
    'Changement de dates client',
    'Doublon de réservation',
  ],
  noShow: [
    'Client non présenté (No-show)',
    'Arrivée annulée sans préavis',
    'Client injoignable après 20h',
  ],
  stayExtend: [
    'Prolongation demandée par le client',
    'Vol ou déplacement reporté',
    'Accord direction / séjour prolongé',
  ],
  changeRoom: [
    'Demande du client',
    'Surclassement offert',
    'Problème technique chambre',
    'Chambre non prête à l’arrivée',
  ],
  billing: [
    'Erreur de saisie facturation',
    'Geste commercial direction',
    'Correction prestation / tarif',
    'Refacturation entreprise (B2B)',
  ],
  housekeeping: [
    'Nettoyage prioritaire arrivée VIP',
    'Demande du client en chambre',
    'Réorganisation équipe ménage',
    'Contrôle qualité gouvernante',
  ],
  checkoutForce: [
    'Départ client — règlement différé B2B',
    'Accord direction — solde reporté',
    'Départ express (clé déposée)',
  ],
} as const;

interface QuickMotifChipsProps {
  presets: readonly string[];
  value: string;
  onSelect: (motif: string) => void;
  className?: string;
}

export function QuickMotifChips({
  presets,
  value,
  onSelect,
  className,
}: QuickMotifChipsProps) {
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {presets.map((preset) => {
        const active = value.trim() === preset;
        return (
          <button
            key={preset}
            type="button"
            onClick={() => onSelect(preset)}
            className={cn(
              'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
              active
                ? 'border-[#1E2D6B] bg-[#1E2D6B] text-white'
                : 'border-[#E2DACB] bg-[#FAF8F4] text-[#1E2D6B] hover:border-[#C29B59] hover:bg-[#F3EFE7]',
            )}
          >
            {preset}
          </button>
        );
      })}
    </div>
  );
}
