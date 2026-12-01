import { Injectable } from '@nestjs/common';
import {
  type AnalyticsExportFormat,
  type AnalyticsReportDataset,
  buildCsvDocument,
} from '@scenovix/shared';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { AuditService } from '../audit/audit.service';
import { type AnalyticsExecutionContext, AnalyticsService } from './analytics.service';

export interface ExportedReportFile {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}

interface TabularDataset {
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

@Injectable()
export class AnalyticsExportService {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly auditService: AuditService,
  ) {}

  private async buildTabularDataset(
    dataset: AnalyticsReportDataset,
    ctx: AnalyticsExecutionContext,
  ): Promise<TabularDataset> {
    const window = this.analyticsService.resolveWindow(ctx);
    const scopeLabel =
      ctx.scope === 'BRANCH' && ctx.branchName ? `Branch: ${ctx.branchName}` : 'Company-Wide';
    const subtitle = `${scopeLabel} · Period: ${window.fromDate} to ${window.toDate} (${window.timezone})`;

    switch (dataset) {
      case 'revenue': {
        const data = await this.analyticsService.getRevenueAnalytics(ctx);
        return {
          title: 'Scenovix Revenue Analytics Report',
          subtitle,
          headers: [
            'Bucket Date',
            'Currency',
            'Gross Revenue',
            'Refunds',
            'Net Revenue',
            'Online Revenue',
            'POS Revenue',
            'Bookings',
            'Tickets Sold',
          ],
          rows: data.trend.map((t) => [
            t.bucketDate,
            t.currency,
            t.grossRevenue,
            t.refundsAmount,
            t.netRevenue,
            t.onlineRevenue,
            t.posRevenue,
            t.bookingsCount,
            t.ticketsSold,
          ]),
        };
      }
      case 'branches': {
        const items = await this.analyticsService.getBranchComparisons(ctx);
        return {
          title: 'Scenovix Branch Performance Comparison',
          subtitle,
          headers: [
            'Branch Code',
            'Branch Name',
            'City',
            'Currency',
            'Gross Revenue',
            'Refunds',
            'Net Revenue',
            'Bookings',
            'Tickets Sold',
            'Occupancy %',
            'Check-In %',
          ],
          rows: items.map((b) => [
            b.branchCode,
            b.branchName,
            b.city,
            b.currency,
            b.grossRevenue,
            b.refundsAmount,
            b.netRevenue,
            b.settledBookings,
            b.ticketsSold,
            b.occupancyRatePct,
            b.checkInRatePct,
          ]),
        };
      }
      case 'movies': {
        const items = await this.analyticsService.getMoviePerformance(ctx);
        return {
          title: 'Scenovix Movie Performance Report',
          subtitle,
          headers: [
            'Movie Title',
            'Currency',
            'Showtimes',
            'Bookings',
            'Tickets Sold',
            'Gross Revenue',
            'Refunds',
            'Net Revenue',
            'Occupancy %',
            'Check-In %',
          ],
          rows: items.map((m) => [
            m.title,
            m.currency,
            m.showtimesCount,
            m.settledBookings,
            m.ticketsSold,
            m.grossRevenue,
            m.refundsAmount,
            m.netRevenue,
            m.occupancyRatePct,
            m.checkInRatePct,
          ]),
        };
      }
      case 'showtimes': {
        const items = await this.analyticsService.getShowtimeOccupancy(ctx);
        return {
          title: 'Scenovix Showtime & Seat Occupancy Report',
          subtitle,
          headers: [
            'Local Date',
            'Local Time',
            'Branch',
            'Screen',
            'Movie',
            'Layout v#',
            'Capacity',
            'Sold',
            'Held',
            'Blocked',
            'Occupancy %',
            'Currency',
            'Gross Revenue',
          ],
          rows: items.map((s) => [
            s.localDate,
            s.localStartTime,
            s.branchName,
            s.screenName,
            s.movieTitle,
            s.layoutVersionNumber,
            s.sellableCapacity,
            s.soldSeats,
            s.heldSeats,
            s.blockedSeats,
            s.occupancyRatePct,
            s.currency,
            s.grossRevenue,
          ]),
        };
      }
      case 'bookings': {
        const funnel = await this.analyticsService.getBookingFunnelAnalytics(ctx);
        return {
          title: 'Scenovix Booking Funnel & Channel Conversion Report',
          subtitle,
          headers: ['Stage / Channel', 'Count', 'Rate % / Notes'],
          rows: [
            ['Initiated Bookings', funnel.initiatedCount, '100.00%'],
            [
              'Confirmed Bookings',
              funnel.confirmedCount,
              `${funnel.conversionRatePct}% conversion`,
            ],
            ['Pending Bookings', funnel.pendingCount, 'Awaiting payment'],
            ['Expired Bookings', funnel.expiredCount, `${funnel.expirationRatePct}% expired`],
            [
              'Cancelled Bookings',
              funnel.cancelledCount,
              `${funnel.cancellationRatePct}% cancelled`,
            ],
            ['Failed Bookings', funnel.failedCount, 'Failed checkout'],
            ['Refunded Bookings', funnel.refundedCount, 'Full refund'],
            ['Partially Refunded Bookings', funnel.partiallyRefundedCount, 'Partial refund'],
            ['Seat Holds Consumed', funnel.consumedHoldsCount, 'Converted to bookings'],
            ['Seat Holds Expired', funnel.expiredHoldsCount, 'Timed out'],
            ...funnel.byChannel.map((ch) => [
              `Channel: ${ch.channel}`,
              ch.confirmedCount,
              `${ch.conversionRatePct}% (${ch.initiatedCount} initiated)`,
            ]),
          ],
        };
      }
      case 'payments': {
        const items = await this.analyticsService.getPaymentAnalytics(ctx);
        return {
          title: 'Scenovix Payment Methods & Gateway Telemetry',
          subtitle,
          headers: [
            'Payment Method',
            'Provider',
            'Currency',
            'Attempts',
            'Succeeded',
            'Failed/Cancelled',
            'Pending',
            'Success Rate %',
            'Gross Paid',
          ],
          rows: items.map((p) => [
            p.paymentMethod,
            p.provider,
            p.currency,
            p.attemptCount,
            p.succeededCount,
            p.failedCount,
            p.pendingCount,
            p.successRatePct,
            p.grossPaidAmount,
          ]),
        };
      }
      case 'refunds': {
        const data = await this.analyticsService.getRefundAnalytics(ctx);
        return {
          title: 'Scenovix Refunds & Adjustments Report',
          subtitle,
          headers: [
            'Refund ID',
            'Booking Reference',
            'Branch',
            'Currency',
            'Amount',
            'Status',
            'Reason',
            'Processed At',
          ],
          rows: data.recentRefunds.map((r) => [
            r.refundId,
            r.bookingReference,
            r.branchName,
            r.currency,
            r.amount,
            r.status,
            r.reason,
            r.processedAt ?? r.createdAt,
          ]),
        };
      }
      case 'cashiers': {
        const items = await this.analyticsService.getCashierPerformance(ctx);
        return {
          title: 'Scenovix Cashier Performance & Variance Report',
          subtitle,
          headers: [
            'Employee',
            'Branch',
            'Currency',
            'Shifts',
            'Transactions',
            'Cash Sales',
            'Card Sales',
            'Gross Sales',
            'Cash Refunds',
            'Expected Cash',
            'Actual Cash',
            'Variance',
            'Pending Approvals',
          ],
          rows: items.map((c) => [
            c.employeeName,
            c.branchName,
            c.currency,
            c.shiftsCount,
            c.transactionsCount,
            c.cashSalesTotal,
            c.cardSalesTotal,
            c.grossSalesTotal,
            c.cashRefundsTotal,
            c.expectedCashTotal,
            c.actualCashTotal,
            c.varianceTotal,
            c.pendingApprovalsCount,
          ]),
        };
      }
      case 'checkins': {
        const data = await this.analyticsService.getCheckInAnalytics(ctx);
        return {
          title: 'Scenovix Entry Check-In & Scan Report',
          subtitle,
          headers: [
            'Branch',
            'Eligible Tickets',
            'Checked In',
            'Check-In %',
            'Scan Attempts',
            'Rejected Scans',
          ],
          rows: data.byBranch.map((b) => [
            b.branchName,
            b.eligibleCount,
            b.checkedInCount,
            b.checkInRatePct,
            b.scanAttemptsTotal,
            b.rejectedScanCount,
          ]),
        };
      }
      case 'overview':
      default: {
        const overview = await this.analyticsService.getOverviewAnalytics(ctx);
        return {
          title: 'Scenovix Executive Analytics Summary',
          subtitle,
          headers: [
            'Currency',
            'Gross Revenue',
            'Discounts',
            'Service Fees',
            'Tax',
            'Settled Refunds',
            'Net Revenue',
            'Online Revenue',
            'POS Revenue',
            'Settled Bookings',
            'Tickets Sold',
            'AOV',
            'Net Growth %',
          ],
          rows: overview.totalsByCurrency.map((t) => [
            t.currency,
            t.grossRevenue,
            t.discountTotal,
            t.serviceFeeTotal,
            t.taxTotal,
            t.settledRefundsAmount,
            t.netRevenue,
            t.onlineRevenue,
            t.posRevenue,
            t.settledBookings,
            t.ticketsSold,
            t.averageOrderValue,
            t.netRevenueGrowthPct ?? 'N/A',
          ]),
        };
      }
    }
  }

  private async renderXlsx(table: TabularDataset): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Scenovix Analytics';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Report', {
      views: [{ state: 'frozen', ySplit: 3 }],
    });

    sheet.addRow([table.title]);
    sheet.addRow([table.subtitle]);
    sheet.getRow(1).font = { bold: true, size: 13 };
    sheet.getRow(2).font = { italic: true, size: 10, color: { argb: 'FF6B7280' } };

    const headerRow = sheet.addRow(table.headers);
    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE5E7EB' },
      };
    });

    for (const row of table.rows) {
      sheet.addRow(row);
    }

    sheet.columns.forEach((col, index) => {
      const headerLen = table.headers[index]?.length ?? 12;
      col.width = Math.min(36, Math.max(14, headerLen + 4));
    });

    const raw = await workbook.xlsx.writeBuffer();
    return Buffer.from(raw);
  }

  private renderPdf(table: TabularDataset): Promise<Buffer> {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 32,
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(15).fillColor('#111827').text(table.title);
      doc.moveDown(0.25);
      doc.fontSize(9).fillColor('#4B5563').text(table.subtitle);
      doc.moveDown(0.75);

      const maxCols = Math.min(table.headers.length, 9);
      const colWidth = Math.floor((doc.page.width - 64) / Math.max(1, maxCols));
      const drawRow = (cells: Array<string | number>, isHeader = false) => {
        const y = doc.y;
        doc.fontSize(isHeader ? 8 : 7.5).fillColor(isHeader ? '#111827' : '#374151');
        for (let i = 0; i < maxCols; i += 1) {
          const val = String(cells[i] ?? '').slice(0, 26);
          doc.text(val, 32 + i * colWidth, y, {
            width: colWidth - 4,
            continued: false,
            lineBreak: false,
          });
        }
        doc.y = y + 14;
      };

      drawRow(table.headers, true);
      doc
        .moveTo(32, doc.y)
        .lineTo(doc.page.width - 32, doc.y)
        .strokeColor('#D1D5DB')
        .stroke();
      doc.moveDown(0.35);

      if (table.rows.length === 0) {
        doc
          .fontSize(9)
          .fillColor('#6B7280')
          .text('No matching authoritative records for selected range.');
      } else {
        for (const row of table.rows.slice(0, 120)) {
          if (doc.y > doc.page.height - 48) {
            doc.addPage();
            drawRow(table.headers, true);
            doc.moveDown(0.35);
          }
          drawRow(row, false);
        }
      }

      doc.moveDown(1);
      doc
        .fontSize(7.5)
        .fillColor('#6B7280')
        .text(`Generated by Scenovix Analytics at ${new Date().toISOString()}`);

      doc.end();
    });
  }

  async exportReport(params: {
    actor: AuthenticatedUserContext;
    dataset: AnalyticsReportDataset;
    format: AnalyticsExportFormat;
    ctx: AnalyticsExecutionContext;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<ExportedReportFile> {
    const table = await this.buildTabularDataset(params.dataset, params.ctx);
    const window = this.analyticsService.resolveWindow(params.ctx);
    const prefix =
      params.ctx.scope === 'BRANCH' && params.ctx.branchId
        ? `scenovix-${params.dataset}-branch`
        : `scenovix-${params.dataset}-global`;
    const baseName = `${prefix}-${window.fromDate}-to-${window.toDate}`;

    let buffer: Buffer;
    let mimeType: string;
    if (params.format === 'xlsx') {
      buffer = await this.renderXlsx(table);
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    } else if (params.format === 'pdf') {
      buffer = await this.renderPdf(table);
      mimeType = 'application/pdf';
    } else {
      const csv = buildCsvDocument(table.headers, table.rows);
      buffer = Buffer.from(csv, 'utf8');
      mimeType = 'text/csv; charset=utf-8';
    }

    await this.auditService.record({
      actorUserId: params.actor.id,
      branchId: params.ctx.branchId ?? undefined,
      action: 'ANALYTICS_REPORT_EXPORTED',
      resourceType: 'analytics_report',
      resourceId: params.dataset,
      afterState: {
        scope: params.ctx.scope,
        dataset: params.dataset,
        format: params.format,
        fromDate: window.fromDate,
        toDate: window.toDate,
        rowCount: table.rows.length,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });

    return {
      filename: `${baseName}.${params.format}`,
      mimeType,
      buffer,
    };
  }
}
