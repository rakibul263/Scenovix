import type { PublicBranchDetailDto } from '@scenovix/shared';
import type { Metadata } from 'next';

import { BranchDetailClient } from '@/components/catalogue/branch-detail-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

async function fetchBranchMetadata(slug: string): Promise<PublicBranchDetailDto | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/public/branches/${encodeURIComponent(slug)}`, {
      next: { revalidate: 60 },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { data?: PublicBranchDetailDto };
    return payload.data ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ branchSlug: string }>;
}): Promise<Metadata> {
  const { branchSlug } = await params;
  const branch = await fetchBranchMetadata(branchSlug);

  if (!branch) {
    return {
      title: 'Cinema Branch Details',
      description: 'View cinema venue details, screens, and local showtimes on Scenovix.',
    };
  }

  const description = `${branch.name} in ${branch.city} (${branch.cinemaCount} halls, ${branch.screenCount} screens). Explore local showtimes in ${branch.timezone}.`;

  return {
    title: `${branch.name} · ${branch.city}`,
    description,
    alternates: {
      canonical: `/branches/${branch.slug}`,
    },
    openGraph: {
      title: `${branch.name} — Scenovix Cinemas`,
      description,
    },
  };
}

export default async function BranchDetailPage({
  params,
}: {
  params: Promise<{ branchSlug: string }>;
}) {
  const { branchSlug } = await params;
  return <BranchDetailClient branchSlug={branchSlug} />;
}
