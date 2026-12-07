import { apiRequest, apiRequestBlob } from '@/lib/api-client';
import type { DirectorAgentActivityResponse } from '@/features/agent-activity/types';
import type {
  CashierControlReport,
  FinancialSummary,
  MainCouranteReport,
  PoliceRegisterEntry,
  RestaurantPrepReport,
  TaxesReport,
  YieldForecast,
} from './types';

export function getFinancialSummary(dateDebut: string, dateFin: string) {
  return apiRequest<FinancialSummary>(
    `/reporting/financial-summary?dateDebut=${dateDebut}&dateFin=${dateFin}`,
  );
}

export function exportGrandLivre(dateDebut: string, dateFin: string) {
  return apiRequestBlob(
    `/reporting/export?dateDebut=${dateDebut}&dateFin=${dateFin}`,
    `grand-livre-${dateDebut}_${dateFin}.csv`,
  );
}

export function exportPoliceReport(date: string) {
  return apiRequestBlob(
    `/reporting/police-report?date=${date}`,
    `rapport-police-${date}.csv`,
  );
}

// CH-054 — endpoints déjà exposés côté backend (reporting.controller.ts),
// jamais consommés côté frontend jusqu'ici.
export function getTaxesReport(
  dateDebut: string,
  dateFin: string,
  taxeId?: number,
) {
  const qs = new URLSearchParams({ dateDebut, dateFin });
  if (taxeId !== undefined) qs.set('taxeId', String(taxeId));
  return apiRequest<TaxesReport>(`/reporting/taxes?${qs.toString()}`);
}

export function getPoliceRegister(dateDebut: string, dateFin: string) {
  const qs = new URLSearchParams({ dateDebut, dateFin, format: 'json' });
  return apiRequest<PoliceRegisterEntry[]>(
    `/reporting/police-register?${qs.toString()}`,
  );
}

export function exportPoliceRegister(dateDebut: string, dateFin: string) {
  return apiRequestBlob(
    `/reporting/police-register?dateDebut=${dateDebut}&dateFin=${dateFin}`,
    `registre-police-${dateDebut}_${dateFin}.csv`,
  );
}

export function getYieldForecast(
  dateDebut: string,
  dateFin: string,
  roomTypeId?: number,
) {
  const qs = new URLSearchParams({ dateDebut, dateFin });
  if (roomTypeId !== undefined) qs.set('roomTypeId', String(roomTypeId));
  return apiRequest<YieldForecast>(
    `/reporting/yield-forecast?${qs.toString()}`,
  );
}

// Lot B4 — Main Courante, Contrôle Caisse, Préparation Restaurant & Export DGI
export function getMainCourante(date?: string) {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest<MainCouranteReport>(`/reporting/main-courante${qs}`);
}

export function getCashierControl(dateDebut: string, dateFin: string) {
  return apiRequest<CashierControlReport>(
    `/reporting/cashier-control?dateDebut=${dateDebut}&dateFin=${dateFin}`,
  );
}

export function getRestaurantPrep(date?: string) {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiRequest<RestaurantPrepReport>(`/reporting/restaurant-prep${qs}`);
}

export function exportDgiJournal(dateDebut: string, dateFin: string) {
  return apiRequestBlob(
    `/reporting/export-dgi?dateDebut=${dateDebut}&dateFin=${dateFin}`,
    `export-comptable-dgi-${dateDebut}_${dateFin}.csv`,
  );
}

export function getDirectorAgentActivity(
  userId?: number,
  from?: string,
  to?: string,
) {
  const qs = new URLSearchParams();
  if (userId !== undefined) qs.set('userId', String(userId));
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  const query = qs.toString();
  return apiRequest<DirectorAgentActivityResponse>(
    `/reporting/agent-activity${query ? `?${query}` : ''}`,
  );
}
