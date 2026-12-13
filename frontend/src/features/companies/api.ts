import { apiRequest } from '@/lib/api-client';
import type { Invoice } from '@/features/billing/types';
import type {
  Company,
  CompanyLedgerResponse,
  CreateCompanyContactInput,
  CreateCompanyInput,
  CreateConsolidatedInvoiceInput,
  ReceivablesResponse,
  RecordCompanyPaymentInput,
  UpdateCompanyInput,
} from './types';

export function searchCompanies(q?: string) {
  const query = new URLSearchParams();
  if (q) query.set('q', q);
  const qs = query.toString();
  return apiRequest<Company[]>(`/companies${qs ? `?${qs}` : ''}`);
}

export function getReceivables(q?: string) {
  const query = new URLSearchParams();
  if (q) query.set('q', q);
  const qs = query.toString();
  return apiRequest<ReceivablesResponse>(
    `/companies/receivables${qs ? `?${qs}` : ''}`,
  );
}

export function getCompany(id: number) {
  return apiRequest<Company>(`/companies/${id}`);
}

export function getCompanyLedger(id: number) {
  return apiRequest<CompanyLedgerResponse>(`/companies/${id}/ledger`);
}

export function createCompany(input: CreateCompanyInput) {
  return apiRequest<Company>('/companies', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateCompany(id: number, input: UpdateCompanyInput) {
  return apiRequest<Company>(`/companies/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function addCompanyContact(
  companyId: number,
  input: CreateCompanyContactInput,
) {
  return apiRequest<Company['contacts'][number]>(
    `/companies/${companyId}/contacts`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export function removeCompanyContact(companyId: number, contactId: number) {
  return apiRequest<void>(`/companies/${companyId}/contacts/${contactId}`, {
    method: 'DELETE',
  });
}

export function createConsolidatedInvoice(
  companyId: number,
  input: CreateConsolidatedInvoiceInput,
) {
  return apiRequest<Invoice>(`/companies/${companyId}/consolidated-invoices`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function recordCompanyPayment(
  companyId: number,
  input: RecordCompanyPaymentInput,
) {
  return apiRequest<{ id: number; montant: string; moyen: string }>(
    `/companies/${companyId}/payments`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}
