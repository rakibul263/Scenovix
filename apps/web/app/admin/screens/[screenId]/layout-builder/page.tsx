'use client';

import type {
  LayoutNonSeatElementDto,
  LayoutRowDto,
  LayoutSeatDto,
  LayoutValidationIssueDto,
  ScreenLayoutWorkspaceDto,
} from '@scenovix/shared';
import {
  Accessibility,
  ArrowLeft,
  Columns3,
  DoorOpen,
  Eye,
  LayoutGrid,
  Loader2,
  Plus,
  Redo2,
  Rocket,
  Rows3,
  Save,
  Sparkles,
  SquareDashed,
  Undo2,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import {
  computeClientValidationAndCapacity,
  createStarterTemplateState,
  formatSeatLabel,
  generateUuid,
  type LayoutEditorState,
  layoutRowSeats,
  type LayoutSelection,
  nextAlphaRowLabel,
} from '@/components/admin/layout/layout-helpers';
import { LayoutPropertiesPanel } from '@/components/admin/layout/layout-properties-panel';
import { LayoutValidationPanel } from '@/components/admin/layout/layout-validation-panel';
import { LayoutVersionHistory } from '@/components/admin/layout/layout-version-history';
import { SeatLayoutCanvas } from '@/components/admin/layout/seat-layout-canvas';
import { EmptyStateCard } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import {
  usePublishScreenLayout,
  useSaveScreenLayoutDraft,
  useScreenLayoutWorkspace,
  useValidateScreenLayout,
} from '@/hooks/use-cinema-layouts';
import { ApiClientError } from '@/lib/api-client';

function buildInitialEditorState(workspace: ScreenLayoutWorkspaceDto): LayoutEditorState {
  const source = workspace.activeEditorVersion;
  return {
    versionName: source.version.name,
    notes: source.version.notes ?? '',
    stageWidth: source.stageWidth,
    stageDepth: source.stageDepth,
    sections: structuredClone(source.sections),
    elements: structuredClone(source.elements),
  };
}

function LayoutBuilderEditor({ workspace }: { workspace: ScreenLayoutWorkspaceDto }) {
  const { toast } = useToast();
  const screenId = workspace.screen.id;
  const saveDraftMutation = useSaveScreenLayoutDraft(screenId);
  const validateMutation = useValidateScreenLayout(screenId);
  const publishMutation = usePublishScreenLayout(screenId);

  const [editorState, setEditorState] = useState<LayoutEditorState>(() =>
    buildInitialEditorState(workspace),
  );
  const [undoStack, setUndoStack] = useState<LayoutEditorState[]>([]);
  const [redoStack, setRedoStack] = useState<LayoutEditorState[]>([]);
  const [dirty, setDirty] = useState(false);
  const [selection, setSelection] = useState<LayoutSelection>(null);
  const [serverErrors, setServerErrors] = useState<LayoutValidationIssueDto[] | null>(null);

  const defaultCategoryId =
    workspace.categories.find((c) => c.code === 'STANDARD' && c.isActive)?.id ??
    workspace.categories.find((c) => c.isActive)?.id ??
    '';

  const commitState = (updater: (prev: LayoutEditorState) => LayoutEditorState) => {
    setEditorState((prev) => {
      const next = updater(prev);
      setUndoStack((hist) => [...hist.slice(-24), prev]);
      setRedoStack([]);
      setDirty(true);
      setServerErrors(null);
      return next;
    });
  };

  const handleUndo = () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setRedoStack((r) => [...r, editorState]);
    setUndoStack((u) => u.slice(0, -1));
    setEditorState(last);
    setDirty(true);
  };

  const handleRedo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setUndoStack((u) => [...u, editorState]);
    setRedoStack((r) => r.slice(0, -1));
    setEditorState(next);
    setDirty(true);
  };

  const liveValidation = useMemo(() => {
    const client = computeClientValidationAndCapacity(
      editorState.sections,
      editorState.elements,
      workspace.categories,
    );
    if (serverErrors && serverErrors.length > 0) {
      return {
        ...client,
        valid: false,
        errors: serverErrors,
      };
    }
    return client;
  }, [editorState.elements, editorState.sections, serverErrors, workspace.categories]);

  const handleAddSection = () => {
    const nextOrder =
      editorState.sections.length > 0
        ? Math.max(...editorState.sections.map((s) => s.displayOrder)) + 1
        : 0;
    const count = editorState.sections.length + 1;
    const code = `S${count}`;
    const xPos = Math.min(editorState.stageWidth - 28, 6 + (editorState.sections.length % 3) * 38);
    const yPos = 14 + Math.floor(editorState.sections.length / 3) * 42;
    const newSectionId = generateUuid();

    commitState((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          id: newSectionId,
          name: `Section ${count}`,
          sectionCode: code,
          sectionType: 'CUSTOM',
          customTypeLabel: null,
          displayOrder: nextOrder,
          xPosition: Math.max(2, xPos),
          yPosition: yPos,
          width: 32,
          height: 36,
          horizontalSpacing: 2.5,
          verticalSpacing: 3.5,
          metadata: null,
          rows: [],
        },
      ],
    }));
    setSelection({ type: 'section', id: newSectionId });
  };

  const handleAddRow = (targetSectionId?: string) => {
    const sectionId =
      targetSectionId ??
      (selection?.type === 'section'
        ? selection.id
        : selection?.type === 'row' || selection?.type === 'seat'
          ? selection.sectionId
          : editorState.sections[0]?.id);

    if (!sectionId) {
      toast({
        title: 'Add a section first',
        description: 'Every row must belong to a seating section.',
        variant: 'error',
      });
      return;
    }
    if (!defaultCategoryId) {
      toast({
        title: 'No active seat category',
        description: 'Create at least one active seat category before adding seats.',
        variant: 'error',
      });
      return;
    }

    const rowId = generateUuid();
    commitState((prev) => ({
      ...prev,
      sections: prev.sections.map((sec) => {
        if (sec.id !== sectionId) return sec;
        const rowLabel = nextAlphaRowLabel(sec.rows.map((r) => r.rowLabel));
        const nextRowOrder =
          sec.rows.length > 0 ? Math.max(...sec.rows.map((r) => r.rowOrder)) + 1 : 0;
        const yPosition =
          sec.rows.length > 0
            ? Number((sec.rows[sec.rows.length - 1]!.yPosition + 5.5).toFixed(2))
            : sec.yPosition + 4;
        const useSectionPrefix = prev.sections.length > 1;
        const rowBase: LayoutRowDto = {
          id: rowId,
          sectionId: sec.id,
          rowLabel,
          rowOrder: nextRowOrder,
          xPosition: sec.xPosition + 3,
          yPosition,
          elevationZ: nextRowOrder * 0.35,
          seatSpacing: 3.0,
          rowSpacing: 5.5,
          rowCurve: 0,
          alignment: 'CENTER',
          seats: [],
        };
        rowBase.seats = layoutRowSeats({
          row: rowBase,
          section: sec,
          seatCount: 6,
          defaultCategoryId,
          existingSeats: [],
          useSectionPrefix,
        });
        return {
          ...sec,
          rows: [...sec.rows, rowBase],
        };
      }),
    }));
    setSelection({ type: 'row', sectionId, id: rowId });
  };

  const handleAddSeatToRow = (sectionId: string, rowId: string) => {
    if (!defaultCategoryId) return;
    const seatId = generateUuid();
    commitState((prev) => {
      const useSectionPrefix = prev.sections.length > 1;
      return {
        ...prev,
        sections: prev.sections.map((sec) => {
          if (sec.id !== sectionId) return sec;
          return {
            ...sec,
            rows: sec.rows.map((row) => {
              if (row.id !== rowId) return row;
              const nextNum =
                row.seats.length > 0 ? Math.max(...row.seats.map((s) => s.seatNumber)) + 1 : 1;
              const lastSeat = row.seats[row.seats.length - 1];
              const nextX = lastSeat
                ? Number((lastSeat.xPosition + row.seatSpacing).toFixed(2))
                : row.xPosition + 2;
              const label = formatSeatLabel(
                sec.sectionCode,
                row.rowLabel,
                nextNum,
                useSectionPrefix,
              );
              const newSeat: LayoutSeatDto = {
                id: seatId,
                stableSeatKey: null,
                sectionId: sec.id,
                rowId: row.id,
                seatNumber: nextNum,
                seatLabel: label,
                categoryId: lastSeat?.categoryId ?? defaultCategoryId,
                xPosition: nextX,
                yPosition: lastSeat?.yPosition ?? row.yPosition,
                zPosition: row.elevationZ,
                rotation: 0,
                isAccessible: false,
                isSellable: true,
                accessibilityType: null,
                companionSeatLabel: null,
                accessibilityNotes: null,
                status: 'ACTIVE',
              };
              return {
                ...row,
                seats: [...row.seats, newSeat],
              };
            }),
          };
        }),
      };
    });
    setSelection({ type: 'seat', sectionId, rowId, id: seatId });
  };

  const handleAddElement = (
    elementType: LayoutNonSeatElementDto['elementType'],
    label: string,
    orientation: LayoutNonSeatElementDto['orientation'],
  ) => {
    const id = generateUuid();
    const isVertical = orientation === 'VERTICAL';
    commitState((prev) => ({
      ...prev,
      elements: [
        ...prev.elements,
        {
          id,
          elementType,
          label,
          orientation,
          xPosition: Math.max(4, prev.stageWidth / 2 - (isVertical ? 2 : 12)),
          yPosition: 14,
          width: isVertical ? 4 : 24,
          height: isVertical ? 48 : 4,
          rotation: 0,
          metadata: null,
        },
      ],
    }));
    setSelection({ type: 'element', id });
  };

  const handleLoadStarter = () => {
    if (!defaultCategoryId) {
      toast({
        title: 'Seat category required',
        description: 'Create an active seat category first.',
        variant: 'error',
      });
      return;
    }
    const preset = createStarterTemplateState(defaultCategoryId);
    commitState(() => preset);
    setSelection(null);
  };

  const handleSaveDraft = async (): Promise<ScreenLayoutWorkspaceDto | null> => {
    try {
      const updated = await saveDraftMutation.mutateAsync({
        versionName: editorState.versionName.trim() || `${workspace.screen.name} Draft`,
        notes: editorState.notes.trim() || null,
        expectedLockVersion: workspace.draftVersion
          ? workspace.draftVersion.version.lockVersion
          : workspace.currentPublishedVersion?.version.lockVersion,
        stageWidth: editorState.stageWidth,
        stageDepth: editorState.stageDepth,
        sections: editorState.sections,
        elements: editorState.elements,
      });
      setEditorState(buildInitialEditorState(updated));
      setDirty(false);
      setServerErrors(null);
      toast({
        title: 'Draft saved',
        description: `Saved v${updated.activeEditorVersion.version.versionNumber} draft cleanly.`,
        variant: 'success',
      });
      return updated;
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Unable to save layout draft.';
      toast({ title: 'Save failed', description: msg, variant: 'error' });
      return null;
    }
  };

  const handleServerValidate = async () => {
    let targetWorkspace = workspace;
    if (dirty || !workspace.draftVersion) {
      const saved = await handleSaveDraft();
      if (!saved) return;
      targetWorkspace = saved;
    }

    try {
      const res = await validateMutation.mutateAsync(
        targetWorkspace.activeEditorVersion.version.id,
      );
      setServerErrors(res.valid ? null : res.errors);
      toast({
        title: res.valid ? 'Validation passed' : 'Validation found errors',
        description: res.valid
          ? `${res.capacitySummary.totalSellableSeats} active sellable seats validated.`
          : `${res.errors.length} error(s) must be resolved before publishing.`,
        variant: res.valid ? 'success' : 'error',
      });
    } catch (error) {
      toast({
        title: 'Validation check failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to validate draft.',
        variant: 'error',
      });
    }
  };

  const handlePublish = async () => {
    let lockVersion = workspace.draftVersion?.version.lockVersion;
    if (dirty || !workspace.draftVersion) {
      const saved = await handleSaveDraft();
      if (!saved) return;
      lockVersion = saved.draftVersion?.version.lockVersion;
    }

    try {
      const published = await publishMutation.mutateAsync({
        expectedLockVersion: lockVersion,
        versionName: editorState.versionName.trim() || undefined,
        notes: editorState.notes.trim() || undefined,
      });
      setEditorState(buildInitialEditorState(published));
      setDirty(false);
      setServerErrors(null);
      toast({
        title: 'Layout version published',
        description: `Version v${published.currentPublishedVersion?.version.versionNumber} is now the active immutable layout.`,
        variant: 'success',
      });
    } catch (error) {
      if (error instanceof ApiClientError) {
        toast({ title: 'Publish blocked', description: error.message, variant: 'error' });
      }
    }
  };

  return (
    <AdminShell
      title={`Layout Builder · ${workspace.screen.name}`}
      subtitle={`${workspace.screen.cinemaName} (${workspace.screen.branchName}) · ${
        workspace.draftVersion
          ? `Editing Draft v${workspace.draftVersion.version.versionNumber}`
          : workspace.currentPublishedVersion
            ? `Based on Published v${workspace.currentPublishedVersion.version.versionNumber} (Next save creates Draft)`
            : 'New Layout Draft'
      }`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/admin/screens/${screenId}`}>
              <ArrowLeft className="h-4 w-4" />
              Screen
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Undo"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
          >
            <Undo2 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Redo"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
          >
            <Redo2 className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href={`/admin/screens/${screenId}/layout-preview`}>
              <Eye className="h-4 w-4" />
              Preview
            </Link>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={saveDraftMutation.isPending}
            onClick={() => void handleSaveDraft()}
          >
            <Save className="h-4 w-4" />
            {saveDraftMutation.isPending ? 'Saving...' : 'Save Draft'}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={publishMutation.isPending || saveDraftMutation.isPending}
            onClick={() => void handlePublish()}
          >
            <Rocket className="h-4 w-4" />
            {publishMutation.isPending ? 'Publishing...' : 'Publish Layout'}
          </Button>
        </div>
      }
    >
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Left Sidebar: Layout Elements */}
        <aside className="space-y-4 xl:col-span-2">
          <div className="border-border bg-card space-y-2 rounded-xl border p-3.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold tracking-wide uppercase">Layout Elements</p>
              {dirty ? (
                <Badge className="border-amber-500/30 bg-amber-500/15 text-[10px] text-amber-300">
                  Unsaved
                </Badge>
              ) : null}
            </div>

            <div className="grid gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-start"
                onClick={handleAddSection}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Add Section
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-start"
                onClick={() => handleAddRow()}
              >
                <Rows3 className="h-3.5 w-3.5" />
                Add Row
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-start"
                onClick={() => {
                  const targetRow =
                    selection?.type === 'row'
                      ? { sectionId: selection.sectionId, rowId: selection.id }
                      : selection?.type === 'seat'
                        ? { sectionId: selection.sectionId, rowId: selection.rowId }
                        : editorState.sections[0]?.rows[0]
                          ? {
                              sectionId: editorState.sections[0].id,
                              rowId: editorState.sections[0].rows[0].id,
                            }
                          : null;
                  if (!targetRow) {
                    toast({
                      title: 'Select or create a row first',
                      description: 'Add a section and row before adding individual seats.',
                      variant: 'error',
                    });
                    return;
                  }
                  handleAddSeatToRow(targetRow.sectionId, targetRow.rowId);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Seat
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-start"
                onClick={() => handleAddElement('AISLE', 'Aisle', 'VERTICAL')}
              >
                <Columns3 className="h-3.5 w-3.5" />
                Add Aisle
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-start"
                onClick={() => handleAddElement('WALKWAY', 'Cross Walkway', 'HORIZONTAL')}
              >
                <SquareDashed className="h-3.5 w-3.5" />
                Add Walkway
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-start"
                onClick={() => handleAddElement('ACCESSIBLE_SPACE', 'Wheelchair Bay', 'NONE')}
              >
                <Accessibility className="h-3.5 w-3.5" />
                Accessible Space
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-start"
                onClick={() => handleAddElement('EXIT', 'Emergency Exit', 'NONE')}
              >
                <DoorOpen className="h-3.5 w-3.5" />
                Add Exit
              </Button>
            </div>

            <div className="border-border/70 border-t pt-3">
              <Button
                type="button"
                variant="secondary"
                size="xs"
                className="w-full"
                onClick={handleLoadStarter}
              >
                <Sparkles className="h-3.5 w-3.5" />
                3-Section Starter
              </Button>
            </div>
          </div>
        </aside>

        {/* Center Canvas */}
        <section className="xl:col-span-7">
          <SeatLayoutCanvas
            screenLabel={`${workspace.screen.name} (${workspace.screen.screenType})`}
            stageWidth={editorState.stageWidth}
            stageDepth={editorState.stageDepth}
            sections={editorState.sections}
            elements={editorState.elements}
            categories={workspace.categories}
            selection={selection}
            onSelect={setSelection}
          />
        </section>

        {/* Right Sidebar: Properties, Validation, History */}
        <aside className="space-y-4 xl:col-span-3">
          <LayoutPropertiesPanel
            editorState={editorState}
            categories={workspace.categories}
            selection={selection}
            onUpdateStage={(patch) => commitState((prev) => ({ ...prev, ...patch }))}
            onUpdateSection={(sectionId, patch) =>
              commitState((prev) => ({
                ...prev,
                sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)),
              }))
            }
            onDeleteSection={(sectionId) => {
              commitState((prev) => ({
                ...prev,
                sections: prev.sections
                  .filter((s) => s.id !== sectionId)
                  .map((s, idx) => ({ ...s, displayOrder: idx })),
              }));
              setSelection(null);
            }}
            onReorderSection={(sectionId, direction) =>
              commitState((prev) => {
                const idx = prev.sections.findIndex((s) => s.id === sectionId);
                if (idx < 0) return prev;
                const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
                if (swapIdx < 0 || swapIdx >= prev.sections.length) return prev;
                const copy = [...prev.sections];
                const temp = copy[idx]!;
                copy[idx] = copy[swapIdx]!;
                copy[swapIdx] = temp;
                return {
                  ...prev,
                  sections: copy.map((s, order) => ({ ...s, displayOrder: order })),
                };
              })
            }
            onAddRowToSection={(sectionId) => handleAddRow(sectionId)}
            onUpdateRow={(sectionId, rowId, patch, newSeatCount, bulkCategoryId) =>
              commitState((prev) => {
                const useSectionPrefix = prev.sections.length > 1;
                return {
                  ...prev,
                  sections: prev.sections.map((sec) => {
                    if (sec.id !== sectionId) return sec;
                    return {
                      ...sec,
                      rows: sec.rows.map((row) => {
                        if (row.id !== rowId) return row;
                        const merged: LayoutRowDto = { ...row, ...patch };
                        let nextSeats = merged.seats;

                        if (bulkCategoryId) {
                          nextSeats = nextSeats.map((s) => ({
                            ...s,
                            categoryId: bulkCategoryId,
                          }));
                        }

                        if (
                          newSeatCount !== undefined ||
                          patch.alignment !== undefined ||
                          patch.seatSpacing !== undefined ||
                          patch.rowCurve !== undefined ||
                          patch.yPosition !== undefined
                        ) {
                          const targetCount = newSeatCount ?? nextSeats.length;
                          nextSeats = layoutRowSeats({
                            row: merged,
                            section: sec,
                            seatCount: targetCount,
                            defaultCategoryId,
                            existingSeats: nextSeats,
                            useSectionPrefix,
                          });
                        }

                        if (patch.rowLabel !== undefined) {
                          nextSeats = nextSeats.map((s) => ({
                            ...s,
                            seatLabel: formatSeatLabel(
                              sec.sectionCode,
                              patch.rowLabel!,
                              s.seatNumber,
                              useSectionPrefix,
                            ),
                          }));
                        }

                        return {
                          ...merged,
                          seats: nextSeats,
                        };
                      }),
                    };
                  }),
                };
              })
            }
            onDeleteRow={(sectionId, rowId) => {
              commitState((prev) => ({
                ...prev,
                sections: prev.sections.map((sec) =>
                  sec.id !== sectionId
                    ? sec
                    : {
                        ...sec,
                        rows: sec.rows
                          .filter((r) => r.id !== rowId)
                          .map((r, order) => ({ ...r, rowOrder: order })),
                      },
                ),
              }));
              setSelection({ type: 'section', id: sectionId });
            }}
            onReorderRow={(sectionId, rowId, direction) =>
              commitState((prev) => ({
                ...prev,
                sections: prev.sections.map((sec) => {
                  if (sec.id !== sectionId) return sec;
                  const idx = sec.rows.findIndex((r) => r.id === rowId);
                  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
                  if (idx < 0 || swapIdx < 0 || swapIdx >= sec.rows.length) return sec;
                  const copy = [...sec.rows];
                  const temp = copy[idx]!;
                  copy[idx] = copy[swapIdx]!;
                  copy[swapIdx] = temp;
                  return {
                    ...sec,
                    rows: copy.map((r, order) => ({ ...r, rowOrder: order })),
                  };
                }),
              }))
            }
            onUpdateSeat={(sectionId, rowId, seatId, patch) =>
              commitState((prev) => ({
                ...prev,
                sections: prev.sections.map((sec) =>
                  sec.id !== sectionId
                    ? sec
                    : {
                        ...sec,
                        rows: sec.rows.map((row) =>
                          row.id !== rowId
                            ? row
                            : {
                                ...row,
                                seats: row.seats.map((seat) =>
                                  seat.id === seatId ? { ...seat, ...patch } : seat,
                                ),
                              },
                        ),
                      },
                ),
              }))
            }
            onAddSeatToRow={handleAddSeatToRow}
            onDeleteSeat={(sectionId, rowId, seatId) => {
              commitState((prev) => ({
                ...prev,
                sections: prev.sections.map((sec) =>
                  sec.id !== sectionId
                    ? sec
                    : {
                        ...sec,
                        rows: sec.rows.map((row) =>
                          row.id !== rowId
                            ? row
                            : {
                                ...row,
                                seats: row.seats.filter((s) => s.id !== seatId),
                              },
                        ),
                      },
                ),
              }));
              setSelection({ type: 'row', sectionId, id: rowId });
            }}
            onUpdateElement={(elementId, patch) =>
              commitState((prev) => ({
                ...prev,
                elements: prev.elements.map((el) =>
                  el.id === elementId ? { ...el, ...patch } : el,
                ),
              }))
            }
            onDeleteElement={(elementId) => {
              commitState((prev) => ({
                ...prev,
                elements: prev.elements.filter((el) => el.id !== elementId),
              }));
              setSelection(null);
            }}
          />

          <LayoutValidationPanel
            validation={liveValidation}
            isValidating={validateMutation.isPending}
            onServerValidate={() => void handleServerValidate()}
            onSelectIssueTarget={(issue) => {
              if (!issue.targetId || !issue.targetType || issue.targetType === 'layout') return;
              if (issue.targetType === 'section') {
                setSelection({ type: 'section', id: issue.targetId });
              } else if (issue.targetType === 'element') {
                setSelection({ type: 'element', id: issue.targetId });
              } else if (issue.targetType === 'row') {
                for (const s of editorState.sections) {
                  if (s.rows.some((r) => r.id === issue.targetId)) {
                    setSelection({ type: 'row', sectionId: s.id, id: issue.targetId });
                    break;
                  }
                }
              } else if (issue.targetType === 'seat') {
                for (const s of editorState.sections) {
                  for (const r of s.rows) {
                    if (r.seats.some((st) => st.id === issue.targetId)) {
                      setSelection({
                        type: 'seat',
                        sectionId: s.id,
                        rowId: r.id,
                        id: issue.targetId,
                      });
                      return;
                    }
                  }
                }
              }
            }}
          />

          <LayoutVersionHistory
            screenId={screenId}
            versions={workspace.versions}
            activeVersionId={workspace.activeEditorVersion.version.id}
          />
        </aside>
      </div>
    </AdminShell>
  );
}

export default function AdminLayoutBuilderPage() {
  const params = useParams<{ screenId: string }>();
  const screenId = params?.screenId ?? '';
  const workspaceQuery = useScreenLayoutWorkspace(screenId);

  if (workspaceQuery.isLoading) {
    return (
      <AdminShell title="Dynamic Seat Layout Builder" subtitle="Loading layout workspace...">
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-24 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading layout sections, rows, seats, and version history...</span>
        </div>
      </AdminShell>
    );
  }

  if (workspaceQuery.isError || !workspaceQuery.data) {
    return (
      <AdminShell title="Dynamic Seat Layout Builder">
        <EmptyStateCard
          title="Unable to load screen layout workspace"
          description={workspaceQuery.error?.message || 'Screen layout could not be retrieved.'}
        />
      </AdminShell>
    );
  }

  const ws = workspaceQuery.data;
  const resetKey = `${ws.activeEditorVersion.version.id}-${ws.activeEditorVersion.version.lockVersion}`;

  return <LayoutBuilderEditor key={resetKey} workspace={ws} />;
}
