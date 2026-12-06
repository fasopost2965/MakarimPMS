import { useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { CreateCompanyInput } from '../types';

const ICE_REGEX = /^\d{15}$/;

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: (input: CreateCompanyInput) => Promise<void>;
  submitting: boolean;
  error: string | null;
}

export function CompanyFormDialog({
  open,
  onClose,
  onConfirm,
  submitting,
  error,
}: Props) {
  const [raisonSociale, setRaisonSociale] = useState('');
  const [ice, setIce] = useState('');
  const [adresse, setAdresse] = useState('');
  const [delaiPaiementJours, setDelaiPaiementJours] = useState('30');
  const [conditionsPaiement, setConditionsPaiement] = useState(
    'Virement 30 jours fin de mois',
  );
  const [plafondCredit, setPlafondCredit] = useState('');

  const trimmedIce = ice.trim();
  const iceInvalid = trimmedIce.length > 0 && !ICE_REGEX.test(trimmedIce);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!raisonSociale.trim() || iceInvalid) return;
    await onConfirm({
      raisonSociale: raisonSociale.trim(),
      ice: trimmedIce || undefined,
      adresse: adresse.trim() || undefined,
      delaiPaiementJours: Number(delaiPaiementJours) || 30,
      conditionsPaiement: conditionsPaiement.trim() || undefined,
      plafondCredit:
        plafondCredit.trim() !== '' ? Number(plafondCredit) : undefined,
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Nouveau compte entreprise (B2B)</DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 flex flex-col gap-1.5">
              <Label htmlFor="new-company-rs">Raison sociale</Label>
              <Input
                id="new-company-rs"
                value={raisonSociale}
                onChange={(e) => setRaisonSociale(e.target.value)}
                placeholder="Ex. Province de Tétouan, Amendis, ONEE…"
                required
              />
            </div>

            <div className="col-span-2 flex flex-col gap-1.5">
              <Label htmlFor="new-company-ice">
                ICE (15 chiffres exactement)
              </Label>
              <Input
                id="new-company-ice"
                value={ice}
                onChange={(e) => setIce(e.target.value.replace(/\s+/g, ''))}
                placeholder="002270052000083"
                maxLength={15}
                className="font-mono tabular-nums"
              />
              {iceInvalid && (
                <p className="text-destructive text-xs">
                  L'ICE marocain doit contenir exactement 15 chiffres (
                  {trimmedIce.length}/15).
                </p>
              )}
            </div>

            <div className="col-span-2 flex flex-col gap-1.5">
              <Label htmlFor="new-company-addr">Adresse de facturation</Label>
              <Input
                id="new-company-addr"
                value={adresse}
                onChange={(e) => setAdresse(e.target.value)}
                placeholder="Avenue Mohammed V, Tétouan"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-company-delai">
                Délai de paiement (jours)
              </Label>
              <Input
                id="new-company-delai"
                type="number"
                min={0}
                max={365}
                value={delaiPaiementJours}
                onChange={(e) => setDelaiPaiementJours(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-company-plafond">
                Plafond de crédit (MAD)
              </Label>
              <Input
                id="new-company-plafond"
                type="number"
                step="0.01"
                min={0}
                value={plafondCredit}
                onChange={(e) => setPlafondCredit(e.target.value)}
                placeholder="Illimité si vide"
              />
            </div>

            <div className="col-span-2 flex flex-col gap-1.5">
              <Label htmlFor="new-company-cond">Conditions de règlement</Label>
              <Input
                id="new-company-cond"
                value={conditionsPaiement}
                onChange={(e) => setConditionsPaiement(e.target.value)}
                placeholder="Virement 30 jours fin de mois"
              />
            </div>
          </div>

          {error && <p className="text-destructive text-sm">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Annuler
            </Button>
            <Button
              type="submit"
              disabled={submitting || !raisonSociale.trim() || iceInvalid}
            >
              {submitting ? 'Création…' : 'Créer le compte'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
