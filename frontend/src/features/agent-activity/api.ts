import { apiRequest } from '@/lib/api-client';
import type { AgentActivityReport } from './types';

export function getMyAgentActivity(from?: string, to?: string) {
  const qs = new URLSearchParams();
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  const query = qs.toString();
  return apiRequest<AgentActivityReport>(
    `/reporting/agent-activity/me${query ? `?${query}` : ''}`,
  );
}
