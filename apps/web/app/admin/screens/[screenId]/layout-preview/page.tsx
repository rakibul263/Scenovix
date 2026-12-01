'use client';

import { ArrowLeft, Grid3x3, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { LayoutPreview } from '@/components/admin/layout/layout-preview';
import { EmptyStateCard } from '@/components/admin/status-badges';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { useScreenLayoutVersion, useScreenLayoutWorkspace } from '@/hooks/use-cinema-layouts';

function LayoutPreviewInner() {
  const router = useRouter();
  const params = useParams<{ screenId: string }>();
  const searchParams = useSearchParams();
  const screenId = params?.screenId ?? '';
  const requestedVersionId = searchParams.get('versionId') ?? undefined;

  const workspaceQuery = useScreenLayoutWorkspace(screenId);
  const versionQuery = useScreenLayoutVersion(screenId, requestedVersionId);

  const activeLayout = requestedVersionId
    ? versionQuery.data
    : (workspaceQuery.data?.currentPublishedVersion ?? workspaceQuery.data?.activeEditorVersion);

  const versions = workspaceQuery.data?.versions ?? [];

  return (
    <AdminShell
      title={
        workspaceQuery.data
          ? `Layout Preview · ${workspaceQuery.data.screen.name}`
          : 'Interactive Layout Preview'
      }
      subtitle="Customer-ready read-only seat layout visualization with zoom, pan, and category legend."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {versions.length > 0 ? (
            <Select
              aria-label="Select layout version to preview"
              value={requestedVersionId ?? activeLayout?.version.id ?? ''}
              onChange={(e) => {
                router.push(
                  `/admin/screens/${screenId}/layout-preview?versionId=${e.target.value}`,
                );
              }}
              className="w-48"
            >
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  v{v.versionNumber} · {v.isCurrentPublished ? 'Published' : v.status} (
                  {v.totalCapacity} seats)
                </option>
              ))}
            </Select>
          ) : null}
          <Button variant="outline" size="sm" asChild>
            <Link href={`/admin/screens/${screenId}`}>
              <ArrowLeft className="h-4 w-4" />
              Screen Details
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href={`/admin/screens/${screenId}/layout-builder`}>
              <Grid3x3 className="h-4 w-4" />
              Edit in Builder
            </Link>
          </Button>
        </div>
      }
    >
      {workspaceQuery.isLoading || (requestedVersionId && versionQuery.isLoading) ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Rendering interactive layout preview...</span>
        </div>
      ) : !activeLayout ? (
        <EmptyStateCard
          title="Layout preview unavailable"
          description="No layout exists for this screen yet. Open the Layout Builder to create one."
        />
      ) : (
        <LayoutPreview layout={activeLayout} />
      )}
    </AdminShell>
  );
}

export default function AdminScreenLayoutPreviewPage() {
  return (
    <Suspense fallback={null}>
      <LayoutPreviewInner />
    </Suspense>
  );
}
