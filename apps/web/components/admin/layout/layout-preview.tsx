'use client';

import type { ScreenLayoutDataDto } from '@scenovix/shared';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import type { LayoutSelection } from './layout-helpers';
import { SeatLayoutCanvas } from './seat-layout-canvas';

export function LayoutPreview({ layout }: { layout: ScreenLayoutDataDto }) {
  const [selection, setSelection] = useState<LayoutSelection>(null);

  let selectedSeat: {
    seat: (typeof layout.sections)[number]['rows'][number]['seats'][number];
    section: (typeof layout.sections)[number];
    row: (typeof layout.sections)[number]['rows'][number];
  } | null = null;
  if (selection?.type === 'seat') {
    for (const sec of layout.sections) {
      for (const row of sec.rows) {
        const found = row.seats.find((s) => s.id === selection.id);
        if (found) {
          selectedSeat = { seat: found, section: sec, row };
          break;
        }
      }
      if (selectedSeat) break;
    }
  }

  const categoryMap = new Map(layout.categories.map((c) => [c.id, c]));

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      <div className="lg:col-span-3">
        <SeatLayoutCanvas
          screenLabel={`${layout.screen.name} (${layout.screen.screenType})`}
          stageWidth={layout.stageWidth}
          stageDepth={layout.stageDepth}
          sections={layout.sections}
          elements={layout.elements}
          categories={layout.categories}
          selection={selection}
          readOnly={true}
          onSelect={(sel) => {
            if (sel?.type === 'seat' || sel === null) {
              setSelection(sel);
            }
          }}
        />
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Layout Snapshot v{layout.version.versionNumber}
            </CardTitle>
            <CardDescription className="text-xs">
              {layout.version.isCurrentPublished
                ? 'Active Published Layout (Customer-facing format)'
                : `${layout.version.status} Snapshot`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sellable Capacity</span>
              <span className="font-mono font-bold">
                {layout.capacitySummary.totalSellableSeats}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sections</span>
              <span className="font-mono">{layout.sections.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Aisles &amp; Zones</span>
              <span className="font-mono">{layout.elements.length}</span>
            </div>

            <div className="border-border/70 space-y-1.5 border-t pt-3">
              {layout.capacitySummary.byCategory.map((cat) => (
                <div key={cat.categoryId} className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: cat.colorHex ?? '#64748b' }}
                    />
                    {cat.name}
                  </span>
                  <span className="font-mono font-semibold">{cat.sellableCount}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Seat Inspector</CardTitle>
            <CardDescription className="text-xs">
              Click any seat in the preview to verify coordinates, category, and accessibility.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs">
            {!selectedSeat ? (
              <p className="text-muted-foreground">No seat selected.</p>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold">{selectedSeat.seat.seatLabel}</span>
                  <Badge variant="outline">
                    {categoryMap.get(selectedSeat.seat.categoryId)?.name ?? 'Unknown'}
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  Section: {selectedSeat.section.name} · Row {selectedSeat.row.rowLabel}
                </p>
                <p className="font-mono">
                  Coords: ({selectedSeat.seat.xPosition}, {selectedSeat.seat.yPosition})
                </p>
                <p>Status: {selectedSeat.seat.status}</p>
                <p>Sellable: {selectedSeat.seat.isSellable ? 'Yes' : 'No (Excluded)'}</p>
                {selectedSeat.seat.isAccessible ? (
                  <p className="text-emerald-400">
                    Accessible Seat
                    {selectedSeat.seat.accessibilityType
                      ? ` · ${selectedSeat.seat.accessibilityType}`
                      : ''}
                    {selectedSeat.seat.companionSeatLabel
                      ? ` · Companion: ${selectedSeat.seat.companionSeatLabel}`
                      : ''}
                  </p>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
