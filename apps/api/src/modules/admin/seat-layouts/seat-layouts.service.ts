import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  branches,
  cinemas,
  desc,
  eq,
  layoutElements,
  layoutPublicationHistory,
  screenLayoutVersions,
  screens,
  seatCategories,
  seatingSections,
  seatRows,
  seats,
  sql,
  userProfiles,
  users,
} from '@scenovix/database';
import type {
  LayoutElementOrientationValue,
  LayoutElementTypeValue,
  LayoutNonSeatElementDto,
  LayoutPublicationHistoryItemDto,
  LayoutRowDto,
  LayoutSeatDto,
  LayoutSectionDto,
  LayoutValidationResultDto,
  LayoutVersionStatusValue,
  RowAlignmentValue,
  ScreenLayoutDataDto,
  ScreenLayoutVersionSummaryDto,
  ScreenLayoutWorkspaceDto,
  ScreenMinimalContextDto,
  ScreenOrientationValue,
  ScreenTypeValue,
  SeatCategoryDto,
  SeatStatusValue,
  SectionTypeValue,
} from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import { LayoutValidationService } from '../layout-validation/layout-validation.service';
import { PublishLayoutDto, SaveLayoutDraftDto } from './dto/seat-layouts.dto';

function toCategoryDto(row: typeof seatCategories.$inferSelect): SeatCategoryDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    categoryType: row.categoryType,
    description: row.description,
    colorHex: row.colorHex,
    basePriceMultiplier: row.basePriceMultiplier,
    isAccessibleDefault: row.isAccessibleDefault,
    isSellable: row.isSellable,
    isActive: row.isActive,
    displayOrder: row.displayOrder,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toVersionSummary(
  row: typeof screenLayoutVersions.$inferSelect,
): ScreenLayoutVersionSummaryDto {
  return {
    id: row.id,
    screenId: row.screenId,
    versionNumber: row.versionNumber,
    name: row.name,
    status: row.status as LayoutVersionStatusValue,
    isCurrentPublished: row.isCurrentPublished,
    sourceVersionId: row.sourceVersionId,
    lockVersion: row.lockVersion,
    totalCapacity: row.totalCapacity,
    notes: row.notes,
    createdBy: row.createdBy,
    publishedBy: row.publishedBy,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class SeatLayoutsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly validationService: LayoutValidationService,
    private readonly auditService: AuditService,
  ) {}

  private async getScreenContextOrThrow(screenId: string): Promise<ScreenMinimalContextDto> {
    const db = this.databaseService.getClient();
    const [row] = await db
      .select({
        id: screens.id,
        name: screens.name,
        code: screens.code,
        screenNumber: screens.screenNumber,
        screenType: screens.screenType,
        customTypeLabel: screens.customTypeLabel,
        orientation: screens.orientation,
        screenWidth: screens.screenWidth,
        screenHeight: screens.screenHeight,
        branchId: screens.branchId,
        branchName: branches.name,
        branchCode: branches.code,
        cinemaId: screens.cinemaId,
        cinemaName: cinemas.name,
        cinemaCode: cinemas.code,
      })
      .from(screens)
      .innerJoin(branches, eq(branches.id, screens.branchId))
      .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
      .where(eq(screens.id, screenId))
      .limit(1);

    if (!row) {
      throw new NotFoundException('Screen was not found.');
    }

    return {
      id: row.id,
      name: row.name,
      code: row.code,
      screenNumber: row.screenNumber,
      screenType: row.screenType as ScreenTypeValue,
      customTypeLabel: row.customTypeLabel,
      orientation: row.orientation as ScreenOrientationValue,
      screenWidth: Number(row.screenWidth),
      screenHeight: Number(row.screenHeight),
      branchId: row.branchId,
      branchName: row.branchName,
      branchCode: row.branchCode,
      cinemaId: row.cinemaId,
      cinemaName: row.cinemaName,
      cinemaCode: row.cinemaCode,
    };
  }

  private async hydrateLayoutVersion(
    screen: ScreenMinimalContextDto,
    versionRow: typeof screenLayoutVersions.$inferSelect,
    categories: SeatCategoryDto[],
    executor?: Pick<ReturnType<DatabaseService['getClient']>, 'select'>,
  ): Promise<ScreenLayoutDataDto> {
    const db = executor ?? this.databaseService.getClient();

    const [sectionRows, rowRows, seatItemRows, elementRows] = await Promise.all([
      db
        .select()
        .from(seatingSections)
        .where(eq(seatingSections.layoutVersionId, versionRow.id))
        .orderBy(asc(seatingSections.displayOrder)),
      db
        .select()
        .from(seatRows)
        .where(eq(seatRows.layoutVersionId, versionRow.id))
        .orderBy(asc(seatRows.rowOrder)),
      db
        .select()
        .from(seats)
        .where(eq(seats.layoutVersionId, versionRow.id))
        .orderBy(asc(seats.seatNumber)),
      db
        .select()
        .from(layoutElements)
        .where(eq(layoutElements.layoutVersionId, versionRow.id))
        .orderBy(asc(layoutElements.createdAt)),
    ]);

    const seatsByRow = new Map<string, LayoutSeatDto[]>();
    for (const s of seatItemRows) {
      const list = seatsByRow.get(s.rowId) ?? [];
      list.push({
        id: s.id,
        stableSeatKey: s.stableSeatKey,
        sectionId: s.sectionId,
        rowId: s.rowId,
        seatNumber: s.seatNumber,
        seatLabel: s.seatLabel,
        categoryId: s.categoryId,
        xPosition: Number(s.xPosition),
        yPosition: Number(s.yPosition),
        zPosition: Number(s.zPosition),
        rotation: Number(s.rotation),
        isAccessible: s.isAccessible,
        isSellable: s.isSellable,
        accessibilityType: s.accessibilityType,
        companionSeatLabel: s.companionSeatLabel,
        accessibilityNotes: s.accessibilityNotes,
        status: s.status as SeatStatusValue,
      });
      seatsByRow.set(s.rowId, list);
    }

    const rowsBySection = new Map<string, LayoutRowDto[]>();
    for (const r of rowRows) {
      const list = rowsBySection.get(r.sectionId) ?? [];
      list.push({
        id: r.id,
        sectionId: r.sectionId,
        rowLabel: r.rowLabel,
        rowOrder: r.rowOrder,
        xPosition: Number(r.xPosition),
        yPosition: Number(r.yPosition),
        elevationZ: Number(r.elevationZ),
        seatSpacing: Number(r.seatSpacing),
        rowSpacing: Number(r.rowSpacing),
        rowCurve: Number(r.rowCurve),
        alignment: r.alignment as RowAlignmentValue,
        seats: seatsByRow.get(r.id) ?? [],
      });
      rowsBySection.set(r.sectionId, list);
    }

    const sections: LayoutSectionDto[] = sectionRows.map((sec) => ({
      id: sec.id,
      name: sec.name,
      sectionCode: sec.sectionCode,
      sectionType: sec.sectionType as SectionTypeValue,
      customTypeLabel: sec.customTypeLabel,
      displayOrder: sec.displayOrder,
      xPosition: Number(sec.xPosition),
      yPosition: Number(sec.yPosition),
      width: Number(sec.width),
      height: Number(sec.height),
      horizontalSpacing: Number(sec.horizontalSpacing),
      verticalSpacing: Number(sec.verticalSpacing),
      metadata: (sec.metadata as Record<string, unknown> | null) ?? null,
      rows: rowsBySection.get(sec.id) ?? [],
    }));

    const elements: LayoutNonSeatElementDto[] = elementRows.map((el) => ({
      id: el.id,
      elementType: el.elementType as LayoutElementTypeValue,
      label: el.label,
      orientation: el.orientation as LayoutElementOrientationValue,
      xPosition: Number(el.xPosition),
      yPosition: Number(el.yPosition),
      width: Number(el.width),
      height: Number(el.height),
      rotation: Number(el.rotation),
      metadata: (el.metadata as Record<string, unknown> | null) ?? null,
    }));

    const validation = this.validationService.validateLayout({
      sections,
      elements,
      categories,
    });

    return {
      screen,
      version: toVersionSummary(versionRow),
      stageWidth: Number(versionRow.stageWidth),
      stageDepth: Number(versionRow.stageDepth),
      coordinateUnit: versionRow.coordinateUnit,
      sections,
      elements,
      categories,
      capacitySummary: validation.capacitySummary,
    };
  }

  async getLayoutWorkspace(screenId: string): Promise<ScreenLayoutWorkspaceDto> {
    const db = this.databaseService.getClient();
    const screen = await this.getScreenContextOrThrow(screenId);

    const [versionRows, categoryRows, historyRows] = await Promise.all([
      db
        .select()
        .from(screenLayoutVersions)
        .where(eq(screenLayoutVersions.screenId, screenId))
        .orderBy(desc(screenLayoutVersions.versionNumber)),
      db
        .select()
        .from(seatCategories)
        .orderBy(asc(seatCategories.displayOrder), asc(seatCategories.name)),
      db
        .select({
          id: layoutPublicationHistory.id,
          screenId: layoutPublicationHistory.screenId,
          layoutVersionId: layoutPublicationHistory.layoutVersionId,
          previousVersionId: layoutPublicationHistory.previousVersionId,
          publishedBy: layoutPublicationHistory.publishedBy,
          totalCapacity: layoutPublicationHistory.totalCapacity,
          categoryBreakdown: layoutPublicationHistory.categoryBreakdown,
          notes: layoutPublicationHistory.notes,
          publishedAt: layoutPublicationHistory.publishedAt,
          versionNumber: screenLayoutVersions.versionNumber,
          versionName: screenLayoutVersions.name,
          firstName: userProfiles.firstName,
          lastName: userProfiles.lastName,
          displayName: userProfiles.displayName,
          email: users.email,
        })
        .from(layoutPublicationHistory)
        .innerJoin(
          screenLayoutVersions,
          eq(screenLayoutVersions.id, layoutPublicationHistory.layoutVersionId),
        )
        .leftJoin(users, eq(users.id, layoutPublicationHistory.publishedBy))
        .leftJoin(userProfiles, eq(userProfiles.userId, layoutPublicationHistory.publishedBy))
        .where(eq(layoutPublicationHistory.screenId, screenId))
        .orderBy(desc(layoutPublicationHistory.publishedAt)),
    ]);

    const categories = categoryRows.map(toCategoryDto);
    const draftRow = versionRows.find((v) => v.status === 'DRAFT') ?? null;
    const publishedRow =
      versionRows.find((v) => v.isCurrentPublished) ??
      versionRows.find((v) => v.status === 'PUBLISHED') ??
      null;

    const [draftVersion, currentPublishedVersion] = await Promise.all([
      draftRow ? this.hydrateLayoutVersion(screen, draftRow, categories) : Promise.resolve(null),
      publishedRow
        ? this.hydrateLayoutVersion(screen, publishedRow, categories)
        : Promise.resolve(null),
    ]);

    const defaultEmptyEditor: ScreenLayoutDataDto = {
      screen,
      version: {
        id: '00000000-0000-4000-8000-000000000000',
        screenId: screen.id,
        versionNumber: 1,
        name: `${screen.name} Layout v1`,
        status: 'DRAFT',
        isCurrentPublished: false,
        sourceVersionId: null,
        lockVersion: 1,
        totalCapacity: 0,
        notes: null,
        createdBy: null,
        publishedBy: null,
        publishedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      stageWidth: 120,
      stageDepth: 100,
      coordinateUnit: 'NORMALIZED',
      sections: [],
      elements: [],
      categories,
      capacitySummary: {
        totalSellableSeats: 0,
        totalPhysicalSeats: 0,
        activeSeats: 0,
        blockedSeats: 0,
        accessibleSeats: 0,
        nonSellableSeats: 0,
        aisleAndElementCount: 0,
        byCategory: [],
      },
    };

    const activeEditorVersion = draftVersion ?? currentPublishedVersion ?? defaultEmptyEditor;

    const validation = this.validationService.validateLayout({
      sections: activeEditorVersion.sections,
      elements: activeEditorVersion.elements,
      categories,
    });

    const publicationHistory: LayoutPublicationHistoryItemDto[] = historyRows.map((h) => ({
      id: h.id,
      screenId: h.screenId,
      layoutVersionId: h.layoutVersionId,
      versionNumber: h.versionNumber,
      versionName: h.versionName,
      previousVersionId: h.previousVersionId,
      publishedBy: h.publishedBy,
      publishedByName: h.publishedBy
        ? h.displayName || `${h.firstName ?? ''} ${h.lastName ?? ''}`.trim() || h.email
        : null,
      totalCapacity: h.totalCapacity,
      categoryBreakdown: h.categoryBreakdown,
      notes: h.notes,
      publishedAt: h.publishedAt.toISOString(),
    }));

    return {
      screen,
      draftVersion,
      currentPublishedVersion,
      activeEditorVersion,
      versions: versionRows.map(toVersionSummary),
      publicationHistory,
      categories,
      validation,
    };
  }

  async saveDraft(
    screenId: string,
    dto: SaveLayoutDraftDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<ScreenLayoutWorkspaceDto> {
    const db = this.databaseService.getClient();
    const screen = await this.getScreenContextOrThrow(screenId);

    const categoryRows = await db
      .select()
      .from(seatCategories)
      .orderBy(asc(seatCategories.displayOrder), asc(seatCategories.name));
    const categories = categoryRows.map(toCategoryDto);
    const validCatIds = new Set(categories.map((c) => c.id));

    for (const section of dto.sections) {
      for (const row of section.rows) {
        for (const seat of row.seats) {
          if (!validCatIds.has(seat.categoryId)) {
            throw new BadRequestException(
              `Seat "${seat.seatLabel}" references unknown category ID "${seat.categoryId}".`,
            );
          }
        }
      }
    }

    const stageWidth = dto.stageWidth ?? 120;
    const stageDepth = dto.stageDepth ?? 100;

    const savedDraftId = await db.transaction(async (tx) => {
      // Lock the parent screen row to serialize concurrent draft saves/publishes
      await tx.execute(sql`SELECT id FROM screens WHERE id = ${screenId} FOR UPDATE`);

      const existingVersions = await tx
        .select()
        .from(screenLayoutVersions)
        .where(eq(screenLayoutVersions.screenId, screenId))
        .orderBy(desc(screenLayoutVersions.versionNumber));

      const existingDraft = existingVersions.find((v) => v.status === 'DRAFT') ?? null;
      const latestPublished =
        existingVersions.find((v) => v.isCurrentPublished) ??
        existingVersions.find((v) => v.status === 'PUBLISHED') ??
        null;

      if (existingDraft) {
        if (
          dto.expectedLockVersion !== undefined &&
          existingDraft.lockVersion !== dto.expectedLockVersion
        ) {
          throw new ConflictException(
            'This layout draft was modified or published by another session. Reload the workspace before saving.',
          );
        }
      } else if (
        latestPublished &&
        dto.expectedLockVersion !== undefined &&
        dto.expectedLockVersion !== latestPublished.lockVersion
      ) {
        throw new ConflictException(
          'A newer layout draft or published version already exists. Reload before editing.',
        );
      }

      // Always remap internal DB row IDs on fork (when creating a new draft from published)
      // or cleanly assign new UUIDs while keeping stableSeatKey immutable across versions.
      const remapIds = !existingDraft;
      const normalizedSections: LayoutSectionDto[] = dto.sections.map((sec) => {
        const newSectionId = remapIds ? randomUUID() : sec.id;
        return {
          id: newSectionId,
          name: sec.name.trim(),
          sectionCode: sec.sectionCode.trim().toUpperCase(),
          sectionType: sec.sectionType ?? 'CUSTOM',
          customTypeLabel: sec.customTypeLabel?.trim() || null,
          displayOrder: sec.displayOrder,
          xPosition: sec.xPosition,
          yPosition: sec.yPosition,
          width: sec.width,
          height: sec.height,
          horizontalSpacing: sec.horizontalSpacing ?? 0,
          verticalSpacing: sec.verticalSpacing ?? 0,
          metadata: sec.metadata ?? null,
          rows: sec.rows.map((row) => {
            const newRowId = remapIds ? randomUUID() : row.id;
            return {
              id: newRowId,
              sectionId: newSectionId,
              rowLabel: row.rowLabel.trim().toUpperCase(),
              rowOrder: row.rowOrder,
              xPosition: row.xPosition,
              yPosition: row.yPosition,
              elevationZ: row.elevationZ ?? 0,
              seatSpacing: row.seatSpacing ?? 2.6,
              rowSpacing: row.rowSpacing ?? 3.2,
              rowCurve: row.rowCurve ?? 0,
              alignment: row.alignment ?? 'CENTER',
              seats: row.seats.map((seat) => ({
                id: remapIds ? randomUUID() : seat.id,
                stableSeatKey: seat.stableSeatKey ?? seat.id,
                sectionId: newSectionId,
                rowId: newRowId,
                seatNumber: seat.seatNumber,
                seatLabel: seat.seatLabel.trim().toUpperCase(),
                categoryId: seat.categoryId,
                xPosition: seat.xPosition,
                yPosition: seat.yPosition,
                zPosition: seat.zPosition ?? 0,
                rotation: seat.rotation ?? 0,
                isAccessible: seat.isAccessible ?? false,
                isSellable: seat.isSellable ?? true,
                accessibilityType: seat.accessibilityType?.trim() || null,
                companionSeatLabel: seat.companionSeatLabel?.trim() || null,
                accessibilityNotes: seat.accessibilityNotes?.trim() || null,
                status: seat.status ?? 'ACTIVE',
              })),
            };
          }),
        };
      });

      const normalizedElements: LayoutNonSeatElementDto[] = (dto.elements ?? []).map((el) => ({
        id: remapIds ? randomUUID() : el.id,
        elementType: el.elementType,
        label: el.label.trim(),
        orientation: el.orientation ?? 'NONE',
        xPosition: el.xPosition,
        yPosition: el.yPosition,
        width: el.width,
        height: el.height,
        rotation: el.rotation ?? 0,
        metadata: el.metadata ?? null,
      }));

      // Enforce structural integrity (unique IDs, unique labels/codes, positive dimensions) before DB insert
      const structuralValidation = this.validationService.validateLayout({
        sections: normalizedSections,
        elements: normalizedElements,
        categories,
      });

      const structuralFatalCodes = new Set([
        'DUPLICATE_SECTION_ID',
        'DUPLICATE_SECTION_CODE',
        'DUPLICATE_SECTION_ORDER',
        'EMPTY_SECTION_CODE',
        'INVALID_SECTION_BOUNDS',
        'DUPLICATE_ROW_ID',
        'DUPLICATE_ROW_LABEL',
        'DUPLICATE_ROW_ORDER',
        'EMPTY_ROW_LABEL',
        'DUPLICATE_SEAT_ID',
        'DUPLICATE_SEAT_NUMBER',
        'DUPLICATE_SEAT_LABEL',
        'EMPTY_SEAT_LABEL',
        'INVALID_SEAT_COORDINATES',
        'INVALID_SEAT_ROTATION',
        'INVALID_SEAT_CATEGORY',
        'DUPLICATE_ELEMENT_ID',
        'INVALID_ELEMENT_BOUNDS',
      ]);

      const blockingDraftErrors = structuralValidation.errors.filter((e) =>
        structuralFatalCodes.has(e.code),
      );
      if (blockingDraftErrors.length > 0) {
        throw new BadRequestException({
          message: blockingDraftErrors[0]!.message,
          errors: blockingDraftErrors,
        });
      }

      let targetDraftId: string;

      if (existingDraft) {
        targetDraftId = existingDraft.id;
        await tx.delete(layoutElements).where(eq(layoutElements.layoutVersionId, targetDraftId));
        await tx.delete(seatingSections).where(eq(seatingSections.layoutVersionId, targetDraftId));

        await tx
          .update(screenLayoutVersions)
          .set({
            name: dto.versionName?.trim() || existingDraft.name,
            notes: dto.notes !== undefined ? dto.notes : existingDraft.notes,
            totalCapacity: structuralValidation.capacitySummary.totalSellableSeats,
            stageWidth: stageWidth.toFixed(3),
            stageDepth: stageDepth.toFixed(3),
            lockVersion: existingDraft.lockVersion + 1,
          })
          .where(eq(screenLayoutVersions.id, targetDraftId));
      } else {
        const nextVersionNumber =
          existingVersions.length > 0
            ? Math.max(...existingVersions.map((v) => v.versionNumber)) + 1
            : 1;

        const [createdDraft] = await tx
          .insert(screenLayoutVersions)
          .values({
            screenId,
            versionNumber: nextVersionNumber,
            name: dto.versionName?.trim() || `${screen.name} Layout v${nextVersionNumber}`,
            status: 'DRAFT',
            isCurrentPublished: false,
            sourceVersionId: latestPublished?.id ?? null,
            lockVersion: 1,
            totalCapacity: structuralValidation.capacitySummary.totalSellableSeats,
            coordinateUnit: 'NORMALIZED',
            stageWidth: stageWidth.toFixed(3),
            stageDepth: stageDepth.toFixed(3),
            layoutConfig: {
              coordinateSystem: 'NORMALIZED_TOP_LEFT',
              viewerEyeHeight: 1.15,
              rowTierRise: 0.35,
              screenElevationZ: 2.0,
            },
            notes: dto.notes ?? null,
            createdBy: actorUserId,
          })
          .returning({ id: screenLayoutVersions.id });

        targetDraftId = createdDraft!.id;
      }

      if (normalizedSections.length > 0) {
        await tx.insert(seatingSections).values(
          normalizedSections.map((sec) => ({
            id: sec.id,
            layoutVersionId: targetDraftId,
            name: sec.name,
            sectionCode: sec.sectionCode,
            sectionType: sec.sectionType,
            customTypeLabel: sec.customTypeLabel,
            displayOrder: sec.displayOrder,
            xPosition: sec.xPosition.toFixed(4),
            yPosition: sec.yPosition.toFixed(4),
            width: sec.width.toFixed(4),
            height: sec.height.toFixed(4),
            horizontalSpacing: sec.horizontalSpacing.toFixed(4),
            verticalSpacing: sec.verticalSpacing.toFixed(4),
            metadata: sec.metadata,
          })),
        );

        const flatRows = normalizedSections.flatMap((sec) => sec.rows);
        if (flatRows.length > 0) {
          await tx.insert(seatRows).values(
            flatRows.map((row) => ({
              id: row.id,
              layoutVersionId: targetDraftId,
              sectionId: row.sectionId,
              rowLabel: row.rowLabel,
              rowOrder: row.rowOrder,
              xPosition: row.xPosition.toFixed(4),
              yPosition: row.yPosition.toFixed(4),
              elevationZ: row.elevationZ.toFixed(4),
              seatSpacing: row.seatSpacing.toFixed(4),
              rowSpacing: row.rowSpacing.toFixed(4),
              rowCurve: row.rowCurve.toFixed(4),
              alignment: row.alignment,
            })),
          );

          const flatSeats = flatRows.flatMap((row) => row.seats);
          if (flatSeats.length > 0) {
            await tx.insert(seats).values(
              flatSeats.map((seat) => ({
                id: seat.id,
                layoutVersionId: targetDraftId,
                sectionId: seat.sectionId,
                rowId: seat.rowId,
                seatNumber: seat.seatNumber,
                seatLabel: seat.seatLabel,
                stableSeatKey: seat.stableSeatKey,
                categoryId: seat.categoryId,
                xPosition: seat.xPosition.toFixed(4),
                yPosition: seat.yPosition.toFixed(4),
                zPosition: seat.zPosition.toFixed(4),
                rotation: seat.rotation.toFixed(3),
                isAccessible: seat.isAccessible,
                isSellable: seat.isSellable,
                accessibilityType: seat.accessibilityType,
                companionSeatLabel: seat.companionSeatLabel,
                accessibilityNotes: seat.accessibilityNotes,
                status: seat.status,
              })),
            );
          }
        }
      }

      if (normalizedElements.length > 0) {
        await tx.insert(layoutElements).values(
          normalizedElements.map((el) => ({
            id: el.id,
            layoutVersionId: targetDraftId,
            elementType: el.elementType,
            label: el.label,
            orientation: el.orientation,
            xPosition: el.xPosition.toFixed(4),
            yPosition: el.yPosition.toFixed(4),
            width: el.width.toFixed(4),
            height: el.height.toFixed(4),
            rotation: el.rotation.toFixed(3),
            metadata: el.metadata,
          })),
        );
      }

      return targetDraftId;
    });

    await this.auditService.record({
      actorUserId,
      branchId: screen.branchId,
      action: 'ADMIN_LAYOUT_DRAFT_SAVED',
      resourceType: 'screen_layout_version',
      resourceId: savedDraftId,
      afterState: {
        screenId,
        sectionsCount: dto.sections.length,
        elementsCount: dto.elements?.length ?? 0,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getLayoutWorkspace(screenId);
  }

  async validateLayout(screenId: string, versionId?: string): Promise<LayoutValidationResultDto> {
    const screen = await this.getScreenContextOrThrow(screenId);
    const db = this.databaseService.getClient();

    const [categoriesRows, versions] = await Promise.all([
      db
        .select()
        .from(seatCategories)
        .orderBy(asc(seatCategories.displayOrder), asc(seatCategories.name)),
      db
        .select()
        .from(screenLayoutVersions)
        .where(eq(screenLayoutVersions.screenId, screenId))
        .orderBy(desc(screenLayoutVersions.versionNumber)),
    ]);

    const categories = categoriesRows.map(toCategoryDto);
    const targetVersion = versionId
      ? versions.find((v) => v.id === versionId)
      : (versions.find((v) => v.status === 'DRAFT') ??
        versions.find((v) => v.isCurrentPublished) ??
        versions[0]);

    if (!targetVersion) {
      return this.validationService.validateLayout({
        sections: [],
        elements: [],
        categories,
      });
    }

    const hydrated = await this.hydrateLayoutVersion(screen, targetVersion, categories);
    return this.validationService.validateLayout({
      sections: hydrated.sections,
      elements: hydrated.elements,
      categories,
    });
  }

  async publishLayout(
    screenId: string,
    dto: PublishLayoutDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<ScreenLayoutWorkspaceDto> {
    const db = this.databaseService.getClient();
    const screen = await this.getScreenContextOrThrow(screenId);

    const categoryRows = await db
      .select()
      .from(seatCategories)
      .orderBy(asc(seatCategories.displayOrder), asc(seatCategories.name));
    const categories = categoryRows.map(toCategoryDto);

    const publishedResult = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM screens WHERE id = ${screenId} FOR UPDATE`);

      const versionRows = await tx
        .select()
        .from(screenLayoutVersions)
        .where(eq(screenLayoutVersions.screenId, screenId))
        .orderBy(desc(screenLayoutVersions.versionNumber));

      const draftRow = versionRows.find((v) => v.status === 'DRAFT') ?? null;
      if (!draftRow) {
        throw new ConflictException(
          'No draft layout is currently pending publication for this screen.',
        );
      }

      if (
        dto.expectedLockVersion !== undefined &&
        draftRow.lockVersion !== dto.expectedLockVersion
      ) {
        throw new ConflictException(
          'Concurrent layout update detected. Reload the draft before publishing.',
        );
      }

      const hydrated = await this.hydrateLayoutVersion(screen, draftRow, categories, tx);
      const validation = this.validationService.validateLayout({
        sections: hydrated.sections,
        elements: hydrated.elements,
        categories,
      });

      if (!validation.valid) {
        throw new BadRequestException({
          message: validation.errors[0]?.message ?? 'Layout validation failed before publishing.',
          errors: validation.errors,
        });
      }

      const previousPublished =
        versionRows.find((v) => v.isCurrentPublished) ??
        versionRows.find((v) => v.status === 'PUBLISHED') ??
        null;

      if (previousPublished) {
        await tx
          .update(screenLayoutVersions)
          .set({ isCurrentPublished: false })
          .where(
            and(
              eq(screenLayoutVersions.screenId, screenId),
              eq(screenLayoutVersions.isCurrentPublished, true),
            ),
          );
      }

      const publishedAt = new Date();
      await tx
        .update(screenLayoutVersions)
        .set({
          name: dto.versionName?.trim() || draftRow.name,
          notes: dto.notes !== undefined ? dto.notes : draftRow.notes,
          status: 'PUBLISHED',
          isCurrentPublished: true,
          totalCapacity: validation.capacitySummary.totalSellableSeats,
          publishedBy: actorUserId,
          publishedAt,
          lockVersion: draftRow.lockVersion + 1,
        })
        .where(eq(screenLayoutVersions.id, draftRow.id));

      await tx.insert(layoutPublicationHistory).values({
        screenId,
        layoutVersionId: draftRow.id,
        previousVersionId: previousPublished?.id ?? null,
        publishedBy: actorUserId,
        totalCapacity: validation.capacitySummary.totalSellableSeats,
        categoryBreakdown: validation.capacitySummary.byCategory.map((c) => ({
          categoryId: c.categoryId,
          code: c.code,
          name: c.name,
          count: c.sellableCount,
        })),
        notes: dto.notes ?? null,
        publishedAt,
      });

      return {
        versionId: draftRow.id,
        versionNumber: draftRow.versionNumber,
        totalCapacity: validation.capacitySummary.totalSellableSeats,
      };
    });

    await this.auditService.record({
      actorUserId,
      branchId: screen.branchId,
      action: 'ADMIN_LAYOUT_PUBLISHED',
      resourceType: 'screen_layout_version',
      resourceId: publishedResult.versionId,
      afterState: {
        screenId,
        versionNumber: publishedResult.versionNumber,
        totalCapacity: publishedResult.totalCapacity,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getLayoutWorkspace(screenId);
  }

  async listVersions(screenId: string): Promise<ScreenLayoutVersionSummaryDto[]> {
    await this.getScreenContextOrThrow(screenId);
    const db = this.databaseService.getClient();
    const rows = await db
      .select()
      .from(screenLayoutVersions)
      .where(eq(screenLayoutVersions.screenId, screenId))
      .orderBy(desc(screenLayoutVersions.versionNumber));
    return rows.map(toVersionSummary);
  }

  async getVersionSnapshot(screenId: string, versionId: string): Promise<ScreenLayoutDataDto> {
    const screen = await this.getScreenContextOrThrow(screenId);
    const db = this.databaseService.getClient();

    const [versionRow] = await db
      .select()
      .from(screenLayoutVersions)
      .where(
        and(eq(screenLayoutVersions.id, versionId), eq(screenLayoutVersions.screenId, screenId)),
      )
      .limit(1);

    if (!versionRow) {
      throw new NotFoundException('Layout version was not found for this screen.');
    }

    const categoriesRows = await db
      .select()
      .from(seatCategories)
      .orderBy(asc(seatCategories.displayOrder), asc(seatCategories.name));

    return this.hydrateLayoutVersion(screen, versionRow, categoriesRows.map(toCategoryDto));
  }
}
