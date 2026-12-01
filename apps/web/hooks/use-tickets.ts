'use client';

import type {
  TicketStatusValue,
  UpdateBranchEntryPolicyInput,
  VerifyTicketManualInput,
  VerifyTicketQrInput,
  VoidTicketInput,
} from '@scenovix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as ticketsApi from '@/lib/api/tickets.api';
import { useAuth } from '@/providers/auth-provider';

export function useCustomerTickets(params?: { status?: TicketStatusValue; bookingId?: string }) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['customer', 'tickets', params ?? {}],
    queryFn: () => ticketsApi.listCustomerTickets(accessToken, params),
    enabled: Boolean(isAuthenticated && accessToken),
  });
}

export function useCustomerBookingTickets(bookingId: string, enabled = true) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['customer', 'tickets', 'booking', bookingId],
    queryFn: () => ticketsApi.getCustomerBookingTickets(accessToken, bookingId),
    enabled: Boolean(enabled && isAuthenticated && accessToken && bookingId),
  });
}

export function useCustomerTicketDetail(ticketId: string) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['customer', 'tickets', 'detail', ticketId],
    queryFn: () => ticketsApi.getCustomerTicketDetail(accessToken, ticketId),
    enabled: Boolean(isAuthenticated && accessToken && ticketId),
  });
}

export function usePublicTicketVerify(token: string) {
  return useQuery({
    queryKey: ['public', 'ticket', 'verify', token],
    queryFn: () => ticketsApi.inspectPublicTicketToken(token),
    enabled: Boolean(token),
  });
}

export function usePosTicketLookup(params: { query: string; branchId?: string }) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'tickets', 'lookup', params],
    queryFn: () => ticketsApi.lookupPosTickets(accessToken, params),
    enabled: Boolean(isAuthenticated && accessToken && params.query.trim().length >= 2),
  });
}

export function usePosTicketScanLogs(params?: {
  branchId?: string;
  page?: number;
  limit?: number;
  resultCode?: string;
}) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'tickets', 'scan-logs', params ?? {}],
    queryFn: () => ticketsApi.listPosTicketScanLogs(accessToken, params),
    enabled: Boolean(isAuthenticated && accessToken),
  });
}

export function useBranchEntryPolicy(branchId?: string) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'tickets', 'entry-policy', branchId],
    queryFn: () => ticketsApi.getBranchEntryPolicy(accessToken, branchId!),
    enabled: Boolean(isAuthenticated && accessToken && branchId),
  });
}

export function usePosTicketMutations() {
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();

  const invalidateTicketQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ['pos', 'tickets'] });
  };

  const verifyQr = useMutation({
    mutationFn: (input: VerifyTicketQrInput) => ticketsApi.verifyPosTicketQr(accessToken, input),
    onSuccess: invalidateTicketQueries,
  });

  const verifyManual = useMutation({
    mutationFn: (input: VerifyTicketManualInput) =>
      ticketsApi.verifyPosTicketManual(accessToken, input),
    onSuccess: invalidateTicketQueries,
  });

  const voidTicket = useMutation({
    mutationFn: ({ ticketId, input }: { ticketId: string; input: VoidTicketInput }) =>
      ticketsApi.voidPosTicket(accessToken, ticketId, input),
    onSuccess: invalidateTicketQueries,
  });

  const updateEntryPolicy = useMutation({
    mutationFn: ({ branchId, input }: { branchId: string; input: UpdateBranchEntryPolicyInput }) =>
      ticketsApi.updateBranchEntryPolicy(accessToken, branchId, input),
    onSuccess: invalidateTicketQueries,
  });

  return {
    verifyQr,
    verifyManual,
    voidTicket,
    updateEntryPolicy,
  };
}
