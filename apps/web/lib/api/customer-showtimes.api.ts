import type { PublicShowtimeDetailDto, PublicShowtimeDto } from '@scenovix/shared';

import { apiRequest } from '@/lib/api-client';

export interface CustomerShowtimesQuery {
  movieId?: string;
  branchId?: string;
  date?: string;
  language?: string;
}

export function listPublicShowtimes(query: CustomerShowtimesQuery = {}, signal?: AbortSignal) {
  const sp = new URLSearchParams();
  if (query.movieId?.trim()) sp.set('movieId', query.movieId.trim());
  if (query.branchId?.trim()) sp.set('branchId', query.branchId.trim());
  if (query.date?.trim()) sp.set('date', query.date.trim());
  if (query.language?.trim()) sp.set('language', query.language.trim());
  const qs = sp.toString();
  return apiRequest<PublicShowtimeDto[]>(`/public/showtimes${qs ? `?${qs}` : ''}`, { signal });
}

export function getPublicShowtimeDetail(showtimeId: string, signal?: AbortSignal) {
  return apiRequest<PublicShowtimeDetailDto>(
    `/public/showtimes/${encodeURIComponent(showtimeId)}`,
    {
      signal,
    },
  );
}
