export interface AgentSummary {
  id: number;
  nom: string;
  email: string;
  role: string;
}

export interface AgentActivityPaymentBreakdown {
  mode: string;
  count: number;
  total: number;
}

export interface AgentActivityReservationItem {
  id: number;
  reference: string;
  guestName: string;
  roomNumber: string | null;
  dateArrivee: string;
  dateDepart: string;
  statut: string;
  montantTotal: number;
}

export interface AgentActivityAuditItem {
  id: string;
  action: string;
  targetEntity: string;
  targetId: number;
  motif: string;
  createdAt: string;
}

export interface AgentActivityReport {
  agent: AgentSummary;
  periode: { from: string; to: string };
  kpis: {
    totalEncaisse: number;
    nombreEncaissements: number;
    reservationsCreees: number;
    caReservationsEstime: number;
    checkinsEffectues: number;
    notesRestaurant: number;
    montantRestaurant: number;
    totalActions: number;
  };
  ventilationPaiements: AgentActivityPaymentBreakdown[];
  reservationsRecentes: AgentActivityReservationItem[];
  activiteRecente: AgentActivityAuditItem[];
}

export interface DirectorAgentActivityResponse {
  agents: AgentSummary[];
  report: AgentActivityReport | null;
}
