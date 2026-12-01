'use client';

import type { LayoutValidationIssueDto, LayoutValidationResultDto } from '@scenovix/shared';
import { AlertCircle, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function LayoutValidationPanel({
  validation,
  onServerValidate,
  isValidating,
  onSelectIssueTarget,
}: {
  validation: LayoutValidationResultDto;
  onServerValidate?: () => void;
  isValidating?: boolean;
  onSelectIssueTarget?: (issue: LayoutValidationIssueDto) => void;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm">
            {validation.valid ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <AlertCircle className="text-destructive h-4 w-4" />
            )}
            Layout Validation
          </CardTitle>
          <CardDescription className="text-xs">
            {validation.valid
              ? `Ready to publish (${validation.capacitySummary.totalSellableSeats} sellable seats)`
              : `${validation.errors.length} blocking error(s) detected`}
          </CardDescription>
        </div>
        {onServerValidate ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={isValidating}
            onClick={onServerValidate}
          >
            <RefreshCw className={`h-3 w-3 ${isValidating ? 'animate-spin' : ''}`} />
            Verify
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-2.5 text-xs">
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline" className="font-mono">
            Sellable: {validation.capacitySummary.totalSellableSeats}
          </Badge>
          <Badge variant="outline" className="font-mono">
            Physical: {validation.capacitySummary.totalPhysicalSeats}
          </Badge>
          <Badge variant="outline" className="font-mono">
            Aisles: {validation.capacitySummary.aisleAndElementCount}
          </Badge>
        </div>

        {validation.errors.length === 0 && validation.warnings.length === 0 ? (
          <p className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2.5 text-emerald-300">
            All coordinates, section/row/seat hierarchies, unique labels, and category mappings
            passed validation.
          </p>
        ) : null}

        {validation.errors.map((err, idx) => (
          <button
            key={`${err.code}-${idx}`}
            type="button"
            onClick={() => onSelectIssueTarget?.(err)}
            className="border-destructive/40 bg-destructive/10 hover:bg-destructive/15 flex w-full items-start gap-2 rounded-lg border p-2.5 text-left transition-colors"
          >
            <AlertCircle className="text-destructive mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div>
              <p className="font-mono text-[11px] font-semibold">{err.code}</p>
              <p className="text-muted-foreground">{err.message}</p>
            </div>
          </button>
        ))}

        {validation.warnings.map((warn, idx) => (
          <button
            key={`${warn.code}-${idx}`}
            type="button"
            onClick={() => onSelectIssueTarget?.(warn)}
            className="flex w-full items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-left transition-colors hover:bg-amber-500/15"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <div>
              <p className="font-mono text-[11px] font-semibold text-amber-300">{warn.code}</p>
              <p className="text-muted-foreground">{warn.message}</p>
            </div>
          </button>
        ))}
      </CardContent>
    </Card>
  );
}
