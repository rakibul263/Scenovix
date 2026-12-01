'use client';

import type { AdminScreenSummaryDto } from '@scenovix/shared';
import { Eye, Grid3x3, MonitorPlay, Pencil, Plus } from 'lucide-react';
import Link from 'next/link';

import { EmptyStateCard, PaginationControls } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { formatScreenTypeLabel, ScreenStatusBadge } from './cinema-status-badges';

export function ScreenTable({
  items,
  page,
  limit,
  totalItems,
  totalPages,
  onPageChange,
}: {
  items: AdminScreenSummaryDto[];
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyStateCard
        icon={<MonitorPlay className="h-8 w-8" />}
        title="No screens configured"
        description="Create a screen inside any cinema hall and launch the visual layout builder."
        action={
          <Button size="sm" asChild>
            <Link href="/admin/screens/new">
              <Plus className="h-4 w-4" />
              Create Screen
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Screen</TableHead>
            <TableHead>Cinema &amp; Branch</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Layout Version</TableHead>
            <TableHead className="text-right">Published Capacity</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((screen) => (
            <TableRow key={screen.id}>
              <TableCell>
                <Link
                  href={`/admin/screens/${screen.id}`}
                  className="hover:text-primary font-medium transition-colors"
                >
                  {screen.name}
                </Link>
                <p className="text-muted-foreground font-mono text-xs">
                  {screen.code ?? `SCR-${screen.screenNumber}`} · #{screen.screenNumber}
                </p>
              </TableCell>
              <TableCell>
                <Link
                  href={`/admin/cinemas/${screen.cinemaId}`}
                  className="hover:text-primary text-sm transition-colors"
                >
                  {screen.cinemaName}
                </Link>
                <p className="text-muted-foreground text-xs">
                  {screen.branchName} ({screen.branchCode})
                </p>
              </TableCell>
              <TableCell>
                <Badge variant="outline">
                  {formatScreenTypeLabel(screen.screenType, screen.customTypeLabel)}
                </Badge>
              </TableCell>
              <TableCell className="text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {screen.publishedVersionNumber ? (
                    <Badge className="border-emerald-500/30 bg-emerald-500/15 font-mono text-emerald-300">
                      v{screen.publishedVersionNumber} Published
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">Unpublished</span>
                  )}
                  {screen.hasDraft ? (
                    <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-300">
                      Draft
                    </Badge>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="text-right font-mono font-semibold">
                {screen.totalCapacity}
              </TableCell>
              <TableCell>
                <ScreenStatusBadge status={screen.status} />
              </TableCell>
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-1.5">
                  <Button variant="default" size="xs" asChild>
                    <Link href={`/admin/screens/${screen.id}/layout-builder`}>
                      <Grid3x3 className="h-3.5 w-3.5" />
                      Builder
                    </Link>
                  </Button>
                  <Button variant="ghost" size="xs" asChild>
                    <Link href={`/admin/screens/${screen.id}`}>
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Link>
                  </Button>
                  <Button variant="outline" size="xs" asChild>
                    <Link href={`/admin/screens/${screen.id}/edit`}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <PaginationControls
        page={page}
        totalPages={totalPages}
        totalItems={totalItems}
        limit={limit}
        onPageChange={onPageChange}
      />
    </>
  );
}
