import type {
  PaginatedResponse,
  PublicBranchSummaryDto,
  PublicMovieSummaryDto,
} from '@scenovix/shared';
import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

async function safeFetch<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE_URL}${path}`, { next: { revalidate: 300 } });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: T };
    return json.data ?? null;
  } catch {
    return null;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, changeFrequency: 'hourly', priority: 1.0 },
    { url: `${SITE_URL}/movies`, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${SITE_URL}/now-showing`, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${SITE_URL}/coming-soon`, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE_URL}/branches`, changeFrequency: 'daily', priority: 0.8 },
  ];

  const [moviesPage, branches] = await Promise.all([
    safeFetch<PaginatedResponse<PublicMovieSummaryDto>>('/public/movies?limit=48'),
    safeFetch<PublicBranchSummaryDto[]>('/public/branches'),
  ]);

  const movieRoutes: MetadataRoute.Sitemap = (moviesPage?.items ?? []).map((movie) => ({
    url: `${SITE_URL}/movies/${movie.slug}`,
    changeFrequency: 'daily',
    priority: 0.8,
  }));

  const branchRoutes: MetadataRoute.Sitemap = (branches ?? []).map((branch) => ({
    url: `${SITE_URL}/branches/${branch.slug}`,
    changeFrequency: 'daily',
    priority: 0.7,
  }));

  return [...baseRoutes, ...movieRoutes, ...branchRoutes];
}
