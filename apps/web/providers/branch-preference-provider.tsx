'use client';

import type { PublicBranchSummaryDto } from '@scenovix/shared';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { useCustomerBranches } from '@/hooks/use-customer-experience';
import { readCookie } from '@/lib/api-client';
import { isValidUuid } from '@/lib/navigation-security';

const BRANCH_PREFERENCE_COOKIE = 'scenovix_branch_pref';

function writeBranchPreferenceCookie(branchId: string | null) {
  if (typeof document === 'undefined') {
    return;
  }
  if (!branchId) {
    document.cookie = `${BRANCH_PREFERENCE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    return;
  }
  // 30-day customer browsing preference cookie (never stored in localStorage and never trusted for auth).
  document.cookie = `${BRANCH_PREFERENCE_COOKIE}=${encodeURIComponent(branchId)}; Path=/; Max-Age=${30 * 24 * 60 * 60}; SameSite=Lax`;
}

interface BranchPreferenceContextValue {
  branches: PublicBranchSummaryDto[];
  isLoadingBranches: boolean;
  isErrorBranches: boolean;
  selectedBranchId: string;
  selectedBranch: PublicBranchSummaryDto | null;
  setSelectedBranchId: (branchId: string) => void;
  clearSelectedBranch: () => void;
  refetchBranches: () => void;
}

const BranchPreferenceContext = createContext<BranchPreferenceContextValue | null>(null);

export function BranchPreferenceProvider({ children }: { children: ReactNode }) {
  const branchesQuery = useCustomerBranches();
  const [selectedBranchId, setSelectedBranchIdState] = useState<string>(() => {
    const fromCookie = readCookie(BRANCH_PREFERENCE_COOKIE);
    return isValidUuid(fromCookie) ? (fromCookie as string) : '';
  });

  const branches = useMemo(() => branchesQuery.data ?? [], [branchesQuery.data]);

  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? null,
    [branches, selectedBranchId],
  );

  const effectiveSelectedBranchId =
    branchesQuery.isSuccess && selectedBranchId && !selectedBranch ? '' : selectedBranchId;

  // Clear stale cookie side-effect when an inactive/unknown branch cookie no longer matches an active branch.
  useEffect(() => {
    if (branchesQuery.isSuccess && selectedBranchId && !selectedBranch) {
      writeBranchPreferenceCookie(null);
    }
  }, [branchesQuery.isSuccess, selectedBranch, selectedBranchId]);

  const setSelectedBranchId = useCallback((branchId: string) => {
    const normalized = isValidUuid(branchId) ? branchId.trim() : '';
    setSelectedBranchIdState(normalized);
    writeBranchPreferenceCookie(normalized || null);
  }, []);

  const clearSelectedBranch = useCallback(() => {
    setSelectedBranchIdState('');
    writeBranchPreferenceCookie(null);
  }, []);

  const value = useMemo<BranchPreferenceContextValue>(
    () => ({
      branches,
      isLoadingBranches: branchesQuery.isLoading,
      isErrorBranches: branchesQuery.isError,
      selectedBranchId: effectiveSelectedBranchId,
      selectedBranch,
      setSelectedBranchId,
      clearSelectedBranch,
      refetchBranches: () => {
        void branchesQuery.refetch();
      },
    }),
    [
      branches,
      branchesQuery,
      clearSelectedBranch,
      effectiveSelectedBranchId,
      selectedBranch,
      setSelectedBranchId,
    ],
  );

  return (
    <BranchPreferenceContext.Provider value={value}>{children}</BranchPreferenceContext.Provider>
  );
}

export function useBranchPreference(): BranchPreferenceContextValue {
  const ctx = useContext(BranchPreferenceContext);
  if (!ctx) {
    throw new Error('useBranchPreference must be used inside BranchPreferenceProvider.');
  }
  return ctx;
}
