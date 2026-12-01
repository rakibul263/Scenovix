'use client';

import type { AdminCinemaSummaryDto } from '@scenovix/shared';
import { Eye, Film, Pencil, Plus } from 'lucide-react';
import Link from 'next/link';

import {
  EmptyStateCard,
  formatDateTime,
  PaginationControls,
} from '@/components/admin/status-badges';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { CinemaStatusBadge } from './cinema-status-badges';

export function CinemaTable({
  items,
  page,
  limit,
  totalItems,
  totalPages,
  onPageChange,
  onToggleStatus,
}: {
  items: AdminCinemaSummaryDto[];
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
  onToggleStatus?: (cinema: AdminCinemaSummaryDto) => void;
}) {
  if (items.length === 0) {
    return (
      <EmptyStateCard
        icon={<Film className="h-8 w-8" />}
        title="No matching cinemas found"
        description="Register a cinema hall or auditorium wing inside an active branch."
        action={
          <Button size="sm" asChild>
            <Link href="/admin/cinemas/new">
              <Plus className="h-4 w-4" />
              Create Cinema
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
            <TableHead>Cinema</TableHead>
            <TableHead>Code</TableHead>
            <TableHead>Branch</TableHead>
            <TableHead>Location</TableHead>
            <TableHead className="text-right">Screens</TableHead>
            <TableHead className="text-right">Capacity</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Created</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((cinema) => (
            <TableRow key={cinema.id}>
              <TableCell>
                <Link
                  href={`/admin/cinemas/${cinema.id}`}
                  className="hover:text-primary font-medium transition-colors"
                >
                  {cinema.name}
                </Link>
              </TableCell>
              <TableCell className="font-mono text-xs">{cinema.code}</TableCell>
              <TableCell>
                <Link
                  href={`/admin/branches/${cinema.branchId}`}
                  className="hover:text-primary text-sm transition-colors"
                >
                  {cinema.branchName}
                </Link>
                <p className="text-muted-foreground font-mono text-xs">{cinema.branchCode}</p>
              </TableCell>
              <TableCell className="text-muted-foreground text-xs">
                {cinema.locationWithinBranch || '—'}
              </TableCell>
              <TableCell className="text-right font-mono">{cinema.screenCount}</TableCell>
              <TableCell className="text-right font-mono">{cinema.totalCapacity}</TableCell>
              <TableCell>
                <CinemaStatusBadge status={cinema.status} />
              </TableCell>
              <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                {formatDateTime(cinema.createdAt)}
              </TableCell>
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-1.5">
                  <Button variant="ghost" size="xs" asChild>
                    <Link href={`/admin/cinemas/${cinema.id}`}>
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </Link>
                  </Button>
                  <Button variant="outline" size="xs" asChild>
                    <Link href={`/admin/cinemas/${cinema.id}/edit`}>
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Link>
                  </Button>
                  {onToggleStatus && cinema.status !== 'ARCHIVED' ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => onToggleStatus(cinema)}
                    >
                      {cinema.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                    </Button>
                  ) : null}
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
