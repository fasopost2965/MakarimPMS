import { apiRequest, apiRequestBlob } from '@/lib/api-client';
import type {
  CreateGroupInput,
  GroupDetail,
  GroupListItem,
  StatutGroupe,
  UpdateRoomingListRow,
} from './types';

export function listGroups(statut?: StatutGroupe) {
  const qs = statut ? `?statut=${encodeURIComponent(statut)}` : '';
  return apiRequest<GroupListItem[]>(`/groups${qs}`);
}

export function getGroup(id: number) {
  return apiRequest<GroupDetail>(`/groups/${id}`);
}

export function createGroup(input: CreateGroupInput) {
  return apiRequest<GroupDetail>('/groups', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateGroupRoomingList(
  id: number,
  allocations: UpdateRoomingListRow[],
) {
  return apiRequest<GroupDetail>(`/groups/${id}/rooming-list`, {
    method: 'POST',
    body: JSON.stringify({ allocations }),
  });
}

export function checkInGroup(id: number, allocationIds?: number[]) {
  return apiRequest<{
    group: GroupDetail;
    checkedInCount: number;
    errors: Array<{ allocationId: number; message: string }>;
  }>(`/groups/${id}/check-in`, {
    method: 'POST',
    body: JSON.stringify({ allocationIds }),
  });
}

export function checkOutGroup(
  id: number,
  options?: {
    allocationIds?: number[];
    miseEnCompte?: boolean;
    force?: boolean;
    motif?: string;
  },
) {
  return apiRequest<{
    group: GroupDetail;
    checkedOutCount: number;
    errors: Array<{ allocationId: number; stayId: number; message: string }>;
  }>(`/groups/${id}/check-out`, {
    method: 'POST',
    body: JSON.stringify(options ?? {}),
  });
}

export function generateGroupNominativeInvoice(
  id: number,
  typeFacture?: 'DETAILLEE' | 'SYNTHETIQUE' | 'PROFORMA',
) {
  return apiRequest<{ id: number; numero: string; montantTotal: string }>(
    `/groups/${id}/nominative-invoice`,
    {
      method: 'POST',
      body: JSON.stringify(typeFacture ? { typeFacture } : {}),
    },
  );
}

export function downloadGroupNominativePdf(id: number, code: string) {
  return apiRequestBlob(
    `/groups/${id}/nominative-invoice/pdf`,
    `facture-nominative-${code}.pdf`,
  );
}
