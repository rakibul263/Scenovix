import type { PublicBranchDetailDto, PublicBranchSummaryDto } from '@scenovix/shared';

import { apiRequest } from '@/lib/api-client';

export function listPublicBranches(signal?: AbortSignal) {
  return apiRequest<PublicBranchSummaryDto[]>('/public/branches', { signal });
}

export function getPublicBranchBySlug(slug: string, signal?: AbortSignal) {
  return apiRequest<PublicBranchDetailDto>(`/public/branches/${encodeURIComponent(slug)}`, {
    signal,
  });
}
