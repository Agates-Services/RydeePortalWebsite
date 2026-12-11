import { queryOptions } from '@tanstack/react-query';
import { request } from './client';
import { listAll } from './paging';
import type { SafetyParty, Ticket, TicketCategory, TicketMessage, TicketPriority, TicketStatus } from './types';

export interface NewTicket {
  from: SafetyParty;
  userId?: string;
  name?: string;
  phone?: string;
  rideId?: string;
  rideCode?: string;
  category: TicketCategory;
  priority: TicketPriority;
  subject: string;
  text: string;
}

export interface TicketPatch {
  status?: TicketStatus;
  priority?: TicketPriority;
  agentId?: string | null;
}

type WithMessages = { ticket: Ticket; messages: TicketMessage[] };

export const ticketsKeys = {
  all: ['tickets'] as const,
  list: () => [...ticketsKeys.all, 'list'] as const,
  detail: (id: string) => [...ticketsKeys.all, 'detail', id] as const,
};

export const ticketsApi = {
  list: (signal?: AbortSignal) => listAll<Ticket>('/tickets', {}, signal),
  get: (id: string, signal?: AbortSignal) => request<WithMessages>(`/tickets/${id}`, { signal }),
  create: (body: NewTicket) => request<WithMessages>('/tickets', { method: 'POST', body }).then((r) => r.ticket),
  reply: (id: string, text: string) =>
    request<{ ticket: Ticket; message: TicketMessage }>(`/tickets/${id}/messages`, {
      method: 'POST',
      body: { text },
    }),
  patch: (id: string, body: TicketPatch) =>
    request<{ ticket: Ticket }>(`/tickets/${id}`, { method: 'PATCH', body }).then((r) => r.ticket),
};

export const ticketsQuery = () =>
  queryOptions({
    queryKey: ticketsKeys.list(),
    queryFn: ({ signal }) => ticketsApi.list(signal),
    refetchInterval: 30_000,
  });

export const ticketQuery = (id: string) =>
  queryOptions({ queryKey: ticketsKeys.detail(id), queryFn: ({ signal }) => ticketsApi.get(id, signal) });
