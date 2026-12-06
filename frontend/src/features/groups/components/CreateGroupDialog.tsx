import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { apiRequest } from '@/lib/api-client';
import { createGroup } from '../api';
import type {
  FormuleHebergement,
  GroupDetail,
  ModeExtrasGroupe,
} from '../types';

interface RoomTypeOption {
  id: number;
  nom: string;
  prixBase: string;
  capacite: number;
}

interface CompanyOption {
  id: number;
  raisonSociale: string;
  ice: string | null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (group: GroupDetail) => void;
}

function defaultDates() {
  const today = new Date();
  const arrivee = today.toISOString().slice(0, 10);
  const depart = new Date(today.getTime() + 2 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  return { arrivee, depart };
}

export function CreateGroupDialog({ open, onOpenChange, onCreated }: Props) {
  const defaults = defaultDates();
  const [nom, setNom] = useState('');
  const [companyId, setCompanyId] = useState<string>('none');
  const [contactNom, setContactNom] = useState('');
  const [contactTel, setContactTel] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [dateArrivee, setDateArrivee] = useState(defaults.arrivee);
  const [dateDepart, setDateDepart] = useState(defaults.depart);
  const [formule, setFormule] =
    useState<FormuleHebergement>('BED_AND_BREAKFAST');
  const [modeExtras, setModeExtras] = useState<ModeExtrasGroupe>('PAR_CHAMBRE');
  const [notes, setNotes] = useState('');
  const [blocs, setBlocs] = useState<
    Array<{ roomTypeId: string; quantite: string; tarifNuit: string }>
  >([{ roomTypeId: '', quantite: '2', tarifNuit: '' }]);

  const [roomTypes, setRoomTypes] = useState<RoomTypeOption[]>([]);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.all([
      apiRequest<RoomTypeOption[]>('/rooms/types').catch(() => []),
      apiRequest<CompanyOption[]>('/companies').catch(() => []),
    ]).then(([rts, comps]) => {
      if (!active) return;
      setRoomTypes(rts);
      setCompanies(comps);
      if (rts.length > 0) {
        setBlocs((prev) =>
          prev.map((b, i) =>
            i === 0 && !b.roomTypeId
              ? {
                  roomTypeId: String(rts[0].id),
                  quantite: b.quantite,
                  tarifNuit: String(Number(rts[0].prixBase)),
                }
              : b,
          ),
        );
      }
    });
    return () => {
      active = false;
    };
  }, [open]);

  function addBloc() {
    const first = roomTypes[0];
    setBlocs((prev) => [
      ...prev,
      {
        roomTypeId: first ? String(first.id) : '',
        quantite: '1',
        tarifNuit: first ? String(Number(first.prixBase)) : '',
      },
    ]);
  }

  function removeBloc(idx: number) {
    setBlocs((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nom.trim()) {
      setError('Le nom du dossier groupe est obligatoire.');
      return;
    }
    const parsedBlocs = blocs
      .filter((b) => b.roomTypeId && Number(b.quantite) > 0)
      .map((b) => ({
        roomTypeId: Number(b.roomTypeId),
        quantite: Number(b.quantite),
        ...(b.tarifNuit !== '' ? { tarifNuit: Number(b.tarifNuit) } : {}),
      }));
    if (parsedBlocs.length === 0) {
      setError('Ajoutez au moins un bloc de chambres.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await createGroup({
        nom: nom.trim(),
        companyId: companyId !== 'none' ? Number(companyId) : undefined,
        contactNom: contactNom.trim() || undefined,
        contactTel: contactTel.trim() || undefined,
        contactEmail: contactEmail.trim() || undefined,
        dateArrivee,
        dateDepart,
        formule,
        modeExtras,
        notes: notes.trim() || undefined,
        blocs: parsedBlocs,
      });
      onCreated(created);
      onOpenChange(false);
      setNom('');
      setContactNom('');
      setContactTel('');
      setContactEmail('');
      setNotes('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la création du dossier groupe.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pr-10">
          <DialogTitle>Nouveau dossier groupe</DialogTitle>
          <DialogDescription>
            Bloquez un contingent de chambres par catégorie (contrôle de stock
            automatique) puis importez votre rooming list.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField id="group-nom" label="Intitulé du groupe" required>
              <Input
                id="group-nom"
                placeholder="Ex. Séminaire Province de Tétouan"
                value={nom}
                onChange={(e) => setNom(e.target.value)}
              />
            </FormField>

            <FormField
              id="group-company"
              label="Compte entreprise / administration (City Ledger)"
            >
              <Select
                value={companyId}
                onValueChange={(v) => setCompanyId(v ?? 'none')}
              >
                <SelectTrigger id="group-company" className="w-full">
                  <SelectValue placeholder="Sans société rattachée" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Aucune société</SelectItem>
                  {companies.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.raisonSociale}
                      {c.ice ? ` (ICE ${c.ice})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="group-arrivee" label="Date d'arrivée" required>
              <Input
                id="group-arrivee"
                type="date"
                value={dateArrivee}
                onChange={(e) => setDateArrivee(e.target.value)}
              />
            </FormField>

            <FormField id="group-depart" label="Date de départ" required>
              <Input
                id="group-depart"
                type="date"
                value={dateDepart}
                onChange={(e) => setDateDepart(e.target.value)}
              />
            </FormField>

            <FormField id="group-formule" label="Formule hébergement">
              <Select
                value={formule}
                onValueChange={(v) => setFormule(v as FormuleHebergement)}
              >
                <SelectTrigger id="group-formule" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ROOM_ONLY">Chambre seule (RO)</SelectItem>
                  <SelectItem value="BED_AND_BREAKFAST">
                    Petit-déjeuner inclus (BB)
                  </SelectItem>
                  <SelectItem value="HALF_BOARD">Demi-pension (DP)</SelectItem>
                  <SelectItem value="FULL_BOARD">
                    Pension complète (PC)
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="group-extras" label="Gestion des extras">
              <Select
                value={modeExtras}
                onValueChange={(v) => setModeExtras(v as ModeExtrasGroupe)}
              >
                <SelectTrigger id="group-extras" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PAR_CHAMBRE">
                    Par chambre (extras à charge du client)
                  </SelectItem>
                  <SelectItem value="GLOBAL">
                    Global (tout imputé au Master Folio)
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField id="group-contact-nom" label="Chef de groupe / Contact">
              <Input
                id="group-contact-nom"
                placeholder="Ex. M. Hamid Bennani"
                value={contactNom}
                onChange={(e) => setContactNom(e.target.value)}
              />
            </FormField>

            <FormField id="group-contact-tel" label="Téléphone contact">
              <Input
                id="group-contact-tel"
                placeholder="+212 6..."
                value={contactTel}
                onChange={(e) => setContactTel(e.target.value)}
              />
            </FormField>
          </div>

          {/* Blocs de chambres */}
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Contingent de chambres à bloquer
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={addBloc}
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Ajouter une catégorie
              </Button>
            </div>
            {blocs.map((bloc, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 items-end gap-2"
              >
                <div className="col-span-6">
                  <label className="text-xs text-muted-foreground">
                    Catégorie
                  </label>
                  <Select
                    value={bloc.roomTypeId}
                    onValueChange={(v) => {
                      const rt = roomTypes.find((r) => String(r.id) === v);
                      setBlocs((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                roomTypeId: v ?? '',
                                tarifNuit: rt
                                  ? String(Number(rt.prixBase))
                                  : item.tarifNuit,
                              }
                            : item,
                        ),
                      );
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Choisir…" />
                    </SelectTrigger>
                    <SelectContent>
                      {roomTypes.map((rt) => (
                        <SelectItem key={rt.id} value={String(rt.id)}>
                          {rt.nom} ({Number(rt.prixBase).toFixed(0)} MAD/nuit)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-2">
                  <label className="text-xs text-muted-foreground">Qté</label>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={bloc.quantite}
                    onChange={(e) =>
                      setBlocs((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, quantite: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                </div>
                <div className="col-span-3">
                  <label className="text-xs text-muted-foreground">
                    Tarif/nuit (MAD)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={bloc.tarifNuit}
                    onChange={(e) =>
                      setBlocs((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? { ...item, tarifNuit: e.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                </div>
                <div className="col-span-1 flex justify-end">
                  {blocs.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-9 w-9 p-0 text-destructive"
                      onClick={() => removeBloc(idx)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Annuler
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Création…' : 'Créer le dossier groupe'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
