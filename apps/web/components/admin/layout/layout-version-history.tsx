'use client';

import type { ScreenLayoutVersionSummaryDto } from '@scenovix/shared';
import { Eye, History } from 'lucide-react';
import Link from 'next/link';

import { formatDateTime } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function LayoutVersionHistory({
  screenId,
  versions,
  activeVersionId,
}: {
  screenId: string;
  versions: ScreenLayoutVersionSummaryDto[];
  activeVersionId?: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <History className="h-4 w-4" />
          Version History
        </CardTitle>
        <CardDescription className="text-xs">
          Published versions are immutable snapshots preserved for future and historical showtimes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5 text-xs">
        {versions.length === 0 ? (
          <p className="text-muted-foreground">No saved versions yet.</p>
        ) : (
          versions.map((ver) => (
            <div
              key={ver.id}
              className={`border-border/70 flex items-center justify-between gap-2 rounded-lg border p-2.5 ${
                ver.id === activeVersionId ? 'bg-accent/50' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono font-bold">v{ver.versionNumber}</span>
                  <Badge
                    className={
                      ver.status === 'PUBLISHED'
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                        : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                    }
                  >
                    {ver.isCurrentPublished ? 'CURRENT PUBLISHED' : ver.status}
                  </Badge>
                </div>
                <p className="text-muted-foreground mt-1 truncate">
                  {ver.totalCapacity} seats · {formatDateTime(ver.publishedAt ?? ver.updatedAt)}
                </p>
              </div>
              <Button variant="ghost" size="xs" asChild>
                <Link href={`/admin/screens/${screenId}/layout-preview?versionId=${ver.id}`}>
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </Link>
              </Button>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
