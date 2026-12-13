import { apiRequest } from '@/lib/api-client';
import type {
  Branding,
  ChannelRoomTypeMapping,
  CreateChannelRoomTypeMappingInput,
  CreateSeasonRateInput,
  CreateTaxRateInput,
  CreateUserInput,
  HotelConfig,
  RbacMatrix,
  SeasonRate,
  TaxRateConfig,
  UpdateHotelConfigInput,
  UpdateRolePermissionsInput,
  UpdateSeasonRateInput,
  UpdateTaxRateInput,
  UpdateUserInput,
  UserAccount,
} from './types';

export function getHotelConfig() {
  return apiRequest<HotelConfig>('/hotel-config');
}

// @Public() côté backend — appelable avant authentification (écran de
// connexion) comme après (shell applicatif, évite le trou RBAC des rôles
// sans parameters:read).
export function getBranding() {
  return apiRequest<Branding>('/branding');
}

export function updateHotelConfig(input: UpdateHotelConfigInput) {
  return apiRequest<HotelConfig>('/hotel-config', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function listTaxRates() {
  return apiRequest<TaxRateConfig[]>('/tax-rates');
}

export function createTaxRate(input: CreateTaxRateInput) {
  return apiRequest<TaxRateConfig>('/tax-rates', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateTaxRate(id: number, input: UpdateTaxRateInput) {
  return apiRequest<TaxRateConfig>(`/tax-rates/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function listSeasonRates(roomTypeId?: number) {
  const qs = roomTypeId ? `?roomTypeId=${roomTypeId}` : '';
  return apiRequest<SeasonRate[]>(`/season-rates${qs}`);
}

export function createSeasonRate(input: CreateSeasonRateInput) {
  return apiRequest<SeasonRate>('/season-rates', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateSeasonRate(id: number, input: UpdateSeasonRateInput) {
  return apiRequest<SeasonRate>(`/season-rates/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteSeasonRate(id: number, motif: string) {
  return apiRequest<void>(`/season-rates/${id}`, {
    method: 'DELETE',
    body: JSON.stringify({ motif }),
  });
}

export function listChannelMappings() {
  return apiRequest<ChannelRoomTypeMapping[]>('/channel-manager/mappings');
}

export function createChannelMapping(input: CreateChannelRoomTypeMappingInput) {
  return apiRequest<ChannelRoomTypeMapping>('/channel-manager/mappings', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function deleteChannelMapping(id: number, motif: string) {
  return apiRequest<void>(`/channel-manager/mappings/${id}`, {
    method: 'DELETE',
    body: JSON.stringify({ motif }),
  });
}

export function getRbacMatrix() {
  return apiRequest<RbacMatrix>('/auth/rbac-matrix');
}

export function listUsers() {
  return apiRequest<UserAccount[]>('/auth/users');
}

export function createUser(input: CreateUserInput) {
  return apiRequest<UserAccount>('/auth/users', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateUser(id: number, input: UpdateUserInput) {
  return apiRequest<UserAccount>(`/auth/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function updateRolePermissions(
  roleId: number,
  input: UpdateRolePermissionsInput,
) {
  return apiRequest<{
    id: number;
    nom: string;
    actionsParModule: Record<string, string[]>;
  }>(`/auth/roles/${roleId}/permissions`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}
