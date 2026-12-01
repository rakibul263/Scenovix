'use client';

import {
  LAYOUT_ELEMENT_ORIENTATION_VALUES,
  LAYOUT_ELEMENT_TYPE_VALUES,
  type LayoutNonSeatElementDto,
  type LayoutRowDto,
  type LayoutSeatDto,
  type LayoutSectionDto,
  ROW_ALIGNMENT_VALUES,
  type RowAlignmentValue,
  SEAT_STATUS_VALUES,
  type SeatCategoryDto,
  type SeatStatusValue,
  SECTION_TYPE_VALUES,
  type SectionTypeValue,
} from '@scenovix/shared';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

import type { LayoutEditorState, LayoutSelection } from './layout-helpers';

interface LayoutPropertiesPanelProps {
  editorState: LayoutEditorState;
  categories: SeatCategoryDto[];
  selection: LayoutSelection;
  onUpdateStage: (
    patch: Partial<Pick<LayoutEditorState, 'versionName' | 'notes' | 'stageWidth' | 'stageDepth'>>,
  ) => void;
  onUpdateSection: (sectionId: string, patch: Partial<LayoutSectionDto>) => void;
  onDeleteSection: (sectionId: string) => void;
  onReorderSection: (sectionId: string, direction: 'up' | 'down') => void;
  onAddRowToSection: (sectionId: string) => void;
  onUpdateRow: (
    sectionId: string,
    rowId: string,
    patch: Partial<LayoutRowDto>,
    newSeatCount?: number,
    bulkCategoryId?: string,
  ) => void;
  onDeleteRow: (sectionId: string, rowId: string) => void;
  onReorderRow: (sectionId: string, rowId: string, direction: 'up' | 'down') => void;
  onUpdateSeat: (
    sectionId: string,
    rowId: string,
    seatId: string,
    patch: Partial<LayoutSeatDto>,
  ) => void;
  onAddSeatToRow: (sectionId: string, rowId: string) => void;
  onDeleteSeat: (sectionId: string, rowId: string, seatId: string) => void;
  onUpdateElement: (elementId: string, patch: Partial<LayoutNonSeatElementDto>) => void;
  onDeleteElement: (elementId: string) => void;
}

export function LayoutPropertiesPanel({
  editorState,
  categories,
  selection,
  onUpdateStage,
  onUpdateSection,
  onDeleteSection,
  onReorderSection,
  onAddRowToSection,
  onUpdateRow,
  onDeleteRow,
  onReorderRow,
  onUpdateSeat,
  onAddSeatToRow,
  onDeleteSeat,
  onUpdateElement,
  onDeleteElement,
}: LayoutPropertiesPanelProps) {
  const activeCategories = categories.filter((c) => c.isActive);

  if (!selection) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Layout Canvas Properties</CardTitle>
          <CardDescription>
            Click any section, row label, seat, or aisle on the canvas to edit its properties.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="space-y-1">
            <Label htmlFor="prop-ver-name">Draft Version Name</Label>
            <Input
              id="prop-ver-name"
              value={editorState.versionName}
              onChange={(e) => onUpdateStage({ versionName: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="prop-stage-w">Stage Width</Label>
              <Input
                id="prop-stage-w"
                type="number"
                min={40}
                max={2000}
                value={editorState.stageWidth}
                onChange={(e) => onUpdateStage({ stageWidth: Number(e.target.value) || 120 })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="prop-stage-h">Stage Depth</Label>
              <Input
                id="prop-stage-h"
                type="number"
                min={40}
                max={2000}
                value={editorState.stageDepth}
                onChange={(e) => onUpdateStage({ stageDepth: Number(e.target.value) || 100 })}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="prop-notes">Version Notes</Label>
            <Input
              id="prop-notes"
              value={editorState.notes}
              onChange={(e) => onUpdateStage({ notes: e.target.value })}
              placeholder="Summary of seating adjustments..."
            />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (selection.type === 'section') {
    const section = editorState.sections.find((s) => s.id === selection.id);
    if (!section) return null;

    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Section: {section.name}</CardTitle>
          <CardDescription className="font-mono text-xs">
            Code {section.sectionCode} · Order {section.displayOrder}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="space-y-1">
            <Label htmlFor="sec-name">Section Name</Label>
            <Input
              id="sec-name"
              value={section.name}
              onChange={(e) => onUpdateSection(section.id, { name: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="sec-code">Section Code</Label>
              <Input
                id="sec-code"
                className="font-mono uppercase"
                value={section.sectionCode}
                onChange={(e) => onUpdateSection(section.id, { sectionCode: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sec-type">Section Type</Label>
              <Select
                id="sec-type"
                value={section.sectionType}
                onChange={(e) =>
                  onUpdateSection(section.id, {
                    sectionType: e.target.value as SectionTypeValue,
                  })
                }
              >
                {SECTION_TYPE_VALUES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {section.sectionType === 'CUSTOM' ? (
            <div className="space-y-1">
              <Label htmlFor="sec-custom-label">Custom Type Label</Label>
              <Input
                id="sec-custom-label"
                value={section.customTypeLabel ?? ''}
                onChange={(e) =>
                  onUpdateSection(section.id, { customTypeLabel: e.target.value || null })
                }
                placeholder="VIP Balcony / Mezzanine"
              />
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="sec-x">X Position</Label>
              <Input
                id="sec-x"
                type="number"
                step="0.5"
                min={0}
                value={section.xPosition}
                onChange={(e) =>
                  onUpdateSection(section.id, { xPosition: Math.max(0, Number(e.target.value)) })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sec-y">Y Position</Label>
              <Input
                id="sec-y"
                type="number"
                step="0.5"
                min={0}
                value={section.yPosition}
                onChange={(e) =>
                  onUpdateSection(section.id, { yPosition: Math.max(0, Number(e.target.value)) })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sec-w">Width</Label>
              <Input
                id="sec-w"
                type="number"
                step="1"
                min={5}
                value={section.width}
                onChange={(e) =>
                  onUpdateSection(section.id, { width: Math.max(5, Number(e.target.value)) })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sec-h">Height</Label>
              <Input
                id="sec-h"
                type="number"
                step="1"
                min={5}
                value={section.height}
                onChange={(e) =>
                  onUpdateSection(section.id, { height: Math.max(5, Number(e.target.value)) })
                }
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button
              type="button"
              size="xs"
              className="flex-1"
              onClick={() => onAddRowToSection(section.id)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              aria-label="Move section earlier"
              onClick={() => onReorderSection(section.id, 'up')}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              aria-label="Move section later"
              onClick={() => onReorderSection(section.id, 'down')}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="icon-xs"
              aria-label="Delete section"
              onClick={() => onDeleteSection(section.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (selection.type === 'row') {
    const section = editorState.sections.find((s) => s.id === selection.sectionId);
    const row = section?.rows.find((r) => r.id === selection.id);
    if (!section || !row) return null;

    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            Row {row.rowLabel} ({section.sectionCode})
          </CardTitle>
          <CardDescription>{row.seats.length} configured seats in this row</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="row-label">Row Label</Label>
              <Input
                id="row-label"
                className="font-mono uppercase"
                value={row.rowLabel}
                onChange={(e) => onUpdateRow(section.id, row.id, { rowLabel: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="row-seat-count">Seat Count</Label>
              <Input
                id="row-seat-count"
                type="number"
                min={0}
                max={100}
                value={row.seats.length}
                onChange={(e) =>
                  onUpdateRow(section.id, row.id, {}, Math.max(0, Number(e.target.value)))
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="row-align">Alignment</Label>
              <Select
                id="row-align"
                value={row.alignment}
                onChange={(e) =>
                  onUpdateRow(section.id, row.id, {
                    alignment: e.target.value as RowAlignmentValue,
                  })
                }
              >
                {ROW_ALIGNMENT_VALUES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="row-spacing">Seat Spacing</Label>
              <Input
                id="row-spacing"
                type="number"
                step="0.2"
                min={1.4}
                max={20}
                value={row.seatSpacing}
                onChange={(e) =>
                  onUpdateRow(section.id, row.id, {
                    seatSpacing: Math.max(1.4, Number(e.target.value) || 2.6),
                  })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="row-y">Row Y Position</Label>
              <Input
                id="row-y"
                type="number"
                step="0.5"
                min={1}
                value={row.yPosition}
                onChange={(e) =>
                  onUpdateRow(section.id, row.id, {
                    yPosition: Math.max(1, Number(e.target.value)),
                  })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="row-curve">Row Curve</Label>
              <Input
                id="row-curve"
                type="number"
                step="0.5"
                min={-15}
                max={15}
                value={row.rowCurve}
                onChange={(e) =>
                  onUpdateRow(section.id, row.id, { rowCurve: Number(e.target.value) || 0 })
                }
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="row-bulk-cat">Assign Category to Entire Row</Label>
            <Select
              id="row-bulk-cat"
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  onUpdateRow(section.id, row.id, {}, undefined, e.target.value);
                }
              }}
            >
              <option value="">Apply category to all seats in row...</option>
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button
              type="button"
              size="xs"
              className="flex-1"
              onClick={() => onAddSeatToRow(section.id, row.id)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Seat
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              aria-label="Move row up"
              onClick={() => onReorderRow(section.id, row.id, 'up')}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              aria-label="Move row down"
              onClick={() => onReorderRow(section.id, row.id, 'down')}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="icon-xs"
              aria-label="Delete row"
              onClick={() => onDeleteRow(section.id, row.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (selection.type === 'seat') {
    const section = editorState.sections.find((s) => s.id === selection.sectionId);
    const row = section?.rows.find((r) => r.id === selection.rowId);
    const seat = row?.seats.find((item) => item.id === selection.id);
    if (!section || !row || !seat) return null;

    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Seat {seat.seatLabel}</CardTitle>
          <CardDescription>
            {section.name} · Row {row.rowLabel}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="seat-label">Seat Label</Label>
              <Input
                id="seat-label"
                className="font-mono uppercase"
                value={seat.seatLabel}
                onChange={(e) =>
                  onUpdateSeat(section.id, row.id, seat.id, { seatLabel: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="seat-number">Seat #</Label>
              <Input
                id="seat-number"
                type="number"
                min={1}
                value={seat.seatNumber}
                onChange={(e) =>
                  onUpdateSeat(section.id, row.id, seat.id, {
                    seatNumber: Math.max(1, Number(e.target.value) || 1),
                  })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="seat-category">Category</Label>
              <Select
                id="seat-category"
                value={seat.categoryId}
                onChange={(e) => {
                  const chosen = activeCategories.find((c) => c.id === e.target.value);
                  onUpdateSeat(section.id, row.id, seat.id, {
                    categoryId: e.target.value,
                    isAccessible: chosen?.isAccessibleDefault ?? seat.isAccessible,
                    isSellable: chosen?.isSellable ?? seat.isSellable,
                  });
                }}
              >
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="seat-status">Seat Status</Label>
              <Select
                id="seat-status"
                value={seat.status}
                onChange={(e) =>
                  onUpdateSeat(section.id, row.id, seat.id, {
                    status: e.target.value as SeatStatusValue,
                  })
                }
              >
                {SEAT_STATUS_VALUES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <Label htmlFor="seat-x">X Coord</Label>
              <Input
                id="seat-x"
                type="number"
                step="0.2"
                min={0}
                value={seat.xPosition}
                onChange={(e) =>
                  onUpdateSeat(section.id, row.id, seat.id, {
                    xPosition: Math.max(0, Number(e.target.value)),
                  })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="seat-y">Y Coord</Label>
              <Input
                id="seat-y"
                type="number"
                step="0.2"
                min={0}
                value={seat.yPosition}
                onChange={(e) =>
                  onUpdateSeat(section.id, row.id, seat.id, {
                    yPosition: Math.max(0, Number(e.target.value)),
                  })
                }
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="seat-rot">Rotate°</Label>
              <Input
                id="seat-rot"
                type="number"
                step="5"
                min={-180}
                max={180}
                value={seat.rotation}
                onChange={(e) =>
                  onUpdateSeat(section.id, row.id, seat.id, {
                    rotation: Number(e.target.value) || 0,
                  })
                }
              />
            </div>
          </div>

          <div className="space-y-2 rounded-lg border p-2.5">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={seat.isAccessible}
                onChange={(e) =>
                  onUpdateSeat(section.id, row.id, seat.id, { isAccessible: e.target.checked })
                }
                className="accent-primary h-4 w-4"
              />
              <span>Accessible / Wheelchair Seating</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={seat.isSellable}
                onChange={(e) =>
                  onUpdateSeat(section.id, row.id, seat.id, { isSellable: e.target.checked })
                }
                className="accent-primary h-4 w-4"
              />
              <span>Count as Sellable Seat</span>
            </label>

            {seat.isAccessible ? (
              <div className="grid gap-2 pt-1">
                <Input
                  placeholder="Accessibility Type (e.g. WHEELCHAIR_SPACE)"
                  value={seat.accessibilityType ?? ''}
                  onChange={(e) =>
                    onUpdateSeat(section.id, row.id, seat.id, {
                      accessibilityType: e.target.value || null,
                    })
                  }
                />
                <Input
                  placeholder="Companion Seat Label (e.g. C-A4)"
                  value={seat.companionSeatLabel ?? ''}
                  onChange={(e) =>
                    onUpdateSeat(section.id, row.id, seat.id, {
                      companionSeatLabel: e.target.value || null,
                    })
                  }
                />
              </div>
            ) : null}
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="flex-1"
              onClick={() => onAddSeatToRow(section.id, row.id)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Seat in Row
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="xs"
              onClick={() => onDeleteSeat(section.id, row.id, seat.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const element = editorState.elements.find((e) => e.id === selection.id);
  if (!element) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">
          {element.elementType}: {element.label}
        </CardTitle>
        <CardDescription>
          Non-seat architectural/aisle zone (excluded from capacity)
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="space-y-1">
          <Label htmlFor="el-label">Element Label</Label>
          <Input
            id="el-label"
            value={element.label}
            onChange={(e) => onUpdateElement(element.id, { label: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="el-type">Element Type</Label>
            <Select
              id="el-type"
              value={element.elementType}
              onChange={(e) =>
                onUpdateElement(element.id, {
                  elementType: e.target.value as LayoutNonSeatElementDto['elementType'],
                })
              }
            >
              {LAYOUT_ELEMENT_TYPE_VALUES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="el-ori">Orientation</Label>
            <Select
              id="el-ori"
              value={element.orientation}
              onChange={(e) =>
                onUpdateElement(element.id, {
                  orientation: e.target.value as LayoutNonSeatElementDto['orientation'],
                })
              }
            >
              {LAYOUT_ELEMENT_ORIENTATION_VALUES.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <Label htmlFor="el-x">X Coord</Label>
            <Input
              id="el-x"
              type="number"
              step="0.5"
              min={0}
              value={element.xPosition}
              onChange={(e) =>
                onUpdateElement(element.id, { xPosition: Math.max(0, Number(e.target.value)) })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="el-y">Y Coord</Label>
            <Input
              id="el-y"
              type="number"
              step="0.5"
              min={0}
              value={element.yPosition}
              onChange={(e) =>
                onUpdateElement(element.id, { yPosition: Math.max(0, Number(e.target.value)) })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="el-w">Width</Label>
            <Input
              id="el-w"
              type="number"
              step="0.5"
              min={1}
              value={element.width}
              onChange={(e) =>
                onUpdateElement(element.id, { width: Math.max(1, Number(e.target.value)) })
              }
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="el-h">Height</Label>
            <Input
              id="el-h"
              type="number"
              step="0.5"
              min={1}
              value={element.height}
              onChange={(e) =>
                onUpdateElement(element.id, { height: Math.max(1, Number(e.target.value)) })
              }
            />
          </div>
        </div>

        <Button
          type="button"
          variant="destructive"
          size="xs"
          className="w-full"
          onClick={() => onDeleteElement(element.id)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Remove Element
        </Button>
      </CardContent>
    </Card>
  );
}
