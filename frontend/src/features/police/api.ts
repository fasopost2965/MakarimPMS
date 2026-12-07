import { apiRequest, apiRequestBlob } from '@/lib/api-client';
import type {
  PoliceRecord,
  SelfCheckinPending,
  UpsertPoliceRecordInput,
} from './types';

// GET /police/:stayId renvoie 404 tant qu'aucune fiche n'a été saisie —
// traité comme "pas encore de fiche" plutôt que comme une erreur (seul mode
// d'échec réel de cette route pour un stayId valide).
export async function getPoliceRecord(
  stayId: number,
): Promise<PoliceRecord | null> {
  try {
    return await apiRequest<PoliceRecord>(`/police/${stayId}`);
  } catch {
    return null;
  }
}

export function upsertPoliceRecord(
  stayId: number,
  input: UpsertPoliceRecordInput,
) {
  return apiRequest<PoliceRecord>(`/police/${stayId}`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function downloadPoliceRecordPdf(stayId: number, recordId?: number) {
  const qs = recordId ? `?recordId=${recordId}` : '';
  return apiRequestBlob(
    `/police/${stayId}/pdf${qs}`,
    `fiche-police-sejour-${stayId}${recordId ? `-occ-${recordId}` : ''}.pdf`,
  );
}

export function downloadPoliceRecordCsv(stayId: number) {
  return apiRequestBlob(
    `/police/${stayId}/csv`,
    `fiche-police-sejour-${stayId}.csv`,
  );
}

// Lot B3 — Co-occupants Police DGSN (1-to-N)
export async function listPoliceRecords(
  stayId: number,
): Promise<PoliceRecord[]> {
  try {
    return await apiRequest<PoliceRecord[]>(`/police/${stayId}/records`);
  } catch {
    return [];
  }
}

export function addCoOccupantPoliceRecord(
  stayId: number,
  input: UpsertPoliceRecordInput,
) {
  return apiRequest<PoliceRecord>(`/police/${stayId}/records`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function deletePoliceRecord(recordId: number) {
  return apiRequest<{ deleted: true; id: number }>(
    `/police/records/${recordId}`,
    {
      method: 'DELETE',
    },
  );
}

// F6 — données pré-remplies par le client via le lien de self check-in
// (voir docs/governance/..., self-checkin.md). Null si le séjour ne vient
// pas d'une réservation, ou si aucune soumission self-checkin n'existe.
export async function getSelfCheckinPending(
  reservationId: number,
): Promise<SelfCheckinPending | null> {
  return apiRequest<SelfCheckinPending | null>(
    `/reservations/${reservationId}/self-checkin-pending`,
  );
}
