'use client';

import type {
  BranchStatusValue,
  EmployeeStatusValue,
  RoleCode,
  UserStatusValue,
} from '@scenovix/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function BranchStatusBadge({ status }: { status: BranchStatusValue }) {
  switch (status) {
    case 'ACTIVE':
      return (
        <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">Active</Badge>
      );
    case 'INACTIVE':
      return <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-300">Inactive</Badge>;
    case 'MAINTENANCE':
      return <Badge className="border-sky-500/30 bg-sky-500/15 text-sky-300">Maintenance</Badge>;
    case 'ARCHIVED':
      return <Badge className="border-zinc-500/30 bg-zinc-500/15 text-zinc-300">Archived</Badge>;
  }
}

export function UserStatusBadge({ status }: { status: UserStatusValue | EmployeeStatusValue }) {
  switch (status) {
    case 'ACTIVE':
      return (
        <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">Active</Badge>
      );
    case 'PENDING_VERIFICATION':
      return (
        <Badge className="border-sky-500/30 bg-sky-500/15 text-sky-300">Invited / Pending</Badge>
      );
    case 'SUSPENDED':
      return (
        <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-300">Suspended</Badge>
      );
    case 'INACTIVE':
      return <Badge className="border-rose-500/30 bg-rose-500/15 text-rose-300">Inactive</Badge>;
  }
}

export function RoleBadge({ role }: { role: RoleCode | string }) {
  const label = role.replaceAll('_', ' ');
  return (
    <Badge variant="outline" className="border-border/80 bg-secondary/50 font-mono text-[11px]">
      {label}
    </Badge>
  );
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function EmptyStateCard({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="border-border/70 bg-card/50 flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center">
      {icon ? <div className="text-muted-foreground mb-3">{icon}</div> : null}
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-muted-foreground mt-1 max-w-md text-xs leading-relaxed">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function PaginationControls({
  page,
  totalPages,
  totalItems,
  limit,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  limit: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalItems === 0) {
    return null;
  }

  const start = (page - 1) * limit + 1;
  const end = Math.min(page * limit, totalItems);

  return (
    <div className="border-border/60 flex flex-col items-center justify-between gap-3 border-t pt-4 sm:flex-row">
      <p className="text-muted-foreground text-xs">
        Showing <span className="text-foreground font-medium">{start}</span> to{' '}
        <span className="text-foreground font-medium">{end}</span> of{' '}
        <span className="text-foreground font-medium">{totalItems}</span> results
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          Previous
        </Button>
        <span className="text-muted-foreground px-2 text-xs">
          Page {page} of {Math.max(1, totalPages)}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
