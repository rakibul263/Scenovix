'use client';

import type {
  ApproveCashierShiftInput,
  CloseCashierShiftInput,
  CreateCashAdjustmentInput,
  CreatePosSaleInput,
  CreatePosTerminalInput,
  OpenCashierShiftInput,
  QuotePosSaleInput,
  RecordReceiptPrintInput,
  UpdatePosTerminalInput,
} from '@scenovix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import * as posApi from '@/lib/api/pos.api';
import { useAuth } from '@/providers/auth-provider';

export function usePosDashboard(branchId?: string) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'dashboard', branchId ?? 'default'],
    queryFn: () => posApi.getPosDashboard(accessToken, branchId),
    enabled: Boolean(isAuthenticated && accessToken),
  });
}

export function usePosActiveShift(branchId?: string) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'shifts', 'active', branchId ?? 'default'],
    queryFn: () => posApi.getActivePosShift(accessToken, branchId),
    enabled: Boolean(isAuthenticated && accessToken),
  });
}

export function usePosTerminals(branchId?: string) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'terminals', branchId ?? 'default'],
    queryFn: () => posApi.listPosTerminals(accessToken, branchId),
    enabled: Boolean(isAuthenticated && accessToken),
  });
}

export function usePosShowtimes(params?: {
  branchId?: string;
  movieId?: string;
  date?: string;
  search?: string;
}) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'showtimes', params ?? {}],
    queryFn: () => posApi.listPosShowtimes(accessToken, params),
    enabled: Boolean(isAuthenticated && accessToken),
  });
}

export function usePosShowtimeSeatMap(showtimeId: string | null) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'showtime', 'seat-map', showtimeId],
    queryFn: () => posApi.getPosShowtimeSeatMap(accessToken, showtimeId!),
    enabled: Boolean(isAuthenticated && accessToken && showtimeId),
  });
}

export function usePosSalesList(params?: {
  branchId?: string;
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  paymentMethod?: string;
  channel?: string;
  fromDate?: string;
  toDate?: string;
}) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'sales', params ?? {}],
    queryFn: () => posApi.listPosSales(accessToken, params),
    enabled: Boolean(isAuthenticated && accessToken),
  });
}

export function usePosSaleDetail(bookingId: string | null) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'sales', 'detail', bookingId],
    queryFn: () => posApi.getPosSaleDetail(accessToken, bookingId!),
    enabled: Boolean(isAuthenticated && accessToken && bookingId),
  });
}

export function usePosShiftsList(params?: {
  branchId?: string;
  status?: string;
  approvalStatus?: string;
  page?: number;
  limit?: number;
}) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'shifts', 'list', params ?? {}],
    queryFn: () => posApi.listPosShifts(accessToken, params),
    enabled: Boolean(isAuthenticated && accessToken),
  });
}

export function usePosShiftDetail(shiftId: string | null) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'shifts', 'detail', shiftId],
    queryFn: () => posApi.getPosShiftDetail(accessToken, shiftId!),
    enabled: Boolean(isAuthenticated && accessToken && shiftId),
  });
}

export function usePosReceipt(bookingId: string | null) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'receipt', bookingId],
    queryFn: () => posApi.getPosReceipt(accessToken, bookingId!),
    enabled: Boolean(isAuthenticated && accessToken && bookingId),
  });
}

export function usePosReports(params?: { branchId?: string; fromDate?: string; toDate?: string }) {
  const { accessToken, isAuthenticated } = useAuth();
  return useQuery({
    queryKey: ['pos', 'reports', params ?? {}],
    queryFn: () => posApi.getPosReports(accessToken, params),
    enabled: Boolean(isAuthenticated && accessToken),
  });
}

export function usePosMutations() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();

  const invalidateAllPos = () => qc.invalidateQueries({ queryKey: ['pos'] });
  const invalidateSeatAvailability = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['pos', 'showtime', 'seat-map'] }),
      qc.invalidateQueries({ queryKey: ['pos', 'showtimes'] }),
    ]);

  const openShift = useMutation({
    mutationFn: (input: OpenCashierShiftInput) => posApi.openPosShift(accessToken, input),
    onSuccess: invalidateAllPos,
  });

  const addCashAdjustment = useMutation({
    mutationFn: (args: { shiftId: string; input: CreateCashAdjustmentInput }) =>
      posApi.createPosCashAdjustment(accessToken, args.shiftId, args.input),
    onSuccess: invalidateAllPos,
  });

  const closeShift = useMutation({
    mutationFn: (args: { shiftId: string; input: CloseCashierShiftInput }) =>
      posApi.closePosShift(accessToken, args.shiftId, args.input),
    onSuccess: invalidateAllPos,
  });

  const approveShift = useMutation({
    mutationFn: (args: { shiftId: string; input: ApproveCashierShiftInput }) =>
      posApi.approvePosShift(accessToken, args.shiftId, args.input),
    onSuccess: invalidateAllPos,
  });

  const createTerminal = useMutation({
    mutationFn: (input: CreatePosTerminalInput & { branchId?: string }) =>
      posApi.createPosTerminal(accessToken, input),
    onSuccess: invalidateAllPos,
  });

  const updateTerminal = useMutation({
    mutationFn: (args: { terminalId: string; input: UpdatePosTerminalInput }) =>
      posApi.updatePosTerminal(accessToken, args.terminalId, args.input),
    onSuccess: invalidateAllPos,
  });

  const holdSeats = useMutation({
    mutationFn: (args: { showtimeId: string; seatIds: string[]; idempotencyKey: string }) =>
      posApi.createPosHold({ ...args, accessToken }),
    onSuccess: invalidateSeatAvailability,
  });

  const releaseHold = useMutation({
    mutationFn: (args: { holdId: string; idempotencyKey: string }) =>
      posApi.releasePosHold({ ...args, accessToken }),
    onSuccess: invalidateSeatAvailability,
  });

  const quoteSale = useMutation({
    mutationFn: (input: QuotePosSaleInput) => posApi.quotePosSale(accessToken, input),
  });

  const createSale = useMutation({
    mutationFn: (args: { input: CreatePosSaleInput; idempotencyKey: string }) =>
      posApi.createPosSale(accessToken, args.input, args.idempotencyKey),
    onSuccess: invalidateAllPos,
  });

  const verifySalePayment = useMutation({
    mutationFn: (args: {
      bookingId: string;
      simulatedOutcome?: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING';
    }) =>
      posApi.verifyPosSalePayment(accessToken, args.bookingId, {
        simulatedOutcome: args.simulatedOutcome,
      }),
    onSuccess: invalidateAllPos,
  });

  const cancelPendingSale = useMutation({
    mutationFn: (args: { bookingId: string; reason?: string }) =>
      posApi.cancelPendingPosSale(accessToken, args.bookingId, args.reason),
    onSuccess: invalidateAllPos,
  });

  const refundSale = useMutation({
    mutationFn: (args: {
      bookingId: string;
      reason: string;
      amount?: string;
      idempotencyKey: string;
    }) =>
      posApi.refundPosSale(
        accessToken,
        args.bookingId,
        { reason: args.reason, ...(args.amount ? { amount: args.amount } : {}) },
        args.idempotencyKey,
      ),
    onSuccess: invalidateAllPos,
  });

  const printReceipt = useMutation({
    mutationFn: (args: { bookingId: string; input: RecordReceiptPrintInput }) =>
      posApi.recordPosReceiptPrint(accessToken, args.bookingId, args.input),
    onSuccess: invalidateAllPos,
  });

  return {
    openShift,
    addCashAdjustment,
    closeShift,
    approveShift,
    createTerminal,
    updateTerminal,
    holdSeats,
    releaseHold,
    quoteSale,
    createSale,
    verifySalePayment,
    cancelPendingSale,
    refundSale,
    printReceipt,
  };
}
