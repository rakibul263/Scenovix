import { Injectable } from '@nestjs/common';
import type { CustomerTicketDetailDto } from '@scenovix/shared';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

function formatTimestampInZone(isoString: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoString));
  } catch {
    return new Date(isoString).toISOString();
  }
}

@Injectable()
export class TicketDocumentService {
  async buildTicketPdf(ticket: CustomerTicketDetailDto): Promise<Buffer> {
    const qrBuffer = ticket.qrPayload
      ? await QRCode.toBuffer(ticket.qrPayload, {
          type: 'png',
          errorCorrectionLevel: 'M',
          margin: 2,
          width: 240,
          color: {
            dark: '#09090B',
            light: '#FFFFFF',
          },
        })
      : null;

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A5',
        margin: 28,
        info: {
          Title: `Scenovix Ticket ${ticket.ticketNumber}`,
          Author: 'Scenovix Ticketing',
          Subject: `${ticket.movieTitle} — ${ticket.seatLabel}`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header bar
      doc.rect(28, 28, doc.page.width - 56, 54).fill('#09090B');
      doc
        .fillColor('#F59E0B')
        .font('Helvetica-Bold')
        .fontSize(16)
        .text('SCENOVIX', 42, 40, { continued: true })
        .fillColor('#FFFFFF')
        .font('Helvetica')
        .fontSize(10)
        .text('   DIGITAL ENTRY PASS');
      doc
        .fillColor('#D4D4D8')
        .fontSize(9)
        .text(`Ticket: ${ticket.ticketNumber}  •  Booking: ${ticket.bookingReference}`, 42, 61);

      // Status pill
      const statusY = 98;
      const isValidForEntry = ticket.status === 'ISSUED';
      doc
        .roundedRect(28, statusY, doc.page.width - 56, 26, 4)
        .fill(isValidForEntry ? '#ECFDF5' : '#FEF2F2');
      doc
        .fillColor(isValidForEntry ? '#065F46' : '#991B1B')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(
          isValidForEntry
            ? 'STATUS: ISSUED — PRESENT QR AT CINEMA ENTRY'
            : `STATUS: ${ticket.status} — NOT VALID FOR ENTRY`,
          38,
          statusY + 8,
        );

      // Event metadata
      let y = 140;
      doc
        .fillColor('#09090B')
        .font('Helvetica-Bold')
        .fontSize(15)
        .text(ticket.movieTitle, 28, y, { width: doc.page.width - 56 });
      y += 28;

      const rows: Array<[string, string]> = [
        ['Branch', `${ticket.branchName} (${ticket.cinemaName})`],
        ['Auditorium', ticket.screenName],
        [
          'Showtime',
          `${formatTimestampInZone(ticket.showtimeStart, ticket.branchTimezone)} (${ticket.branchTimezone})`,
        ],
        ['Seat', `${ticket.seatLabel} — ${ticket.seatCategory}`],
        [
          'Entry Doors Open',
          formatTimestampInZone(ticket.entryWindowOpenAt, ticket.branchTimezone),
        ],
      ];

      for (const [label, value] of rows) {
        doc.fillColor('#52525B').font('Helvetica').fontSize(9).text(label.toUpperCase(), 28, y);
        doc
          .fillColor('#18181B')
          .font('Helvetica-Bold')
          .fontSize(10)
          .text(value, 130, y, { width: doc.page.width - 158 });
        y += 20;
      }

      // QR box
      const qrBoxY = y + 12;
      const boxWidth = doc.page.width - 56;
      doc.roundedRect(28, qrBoxY, boxWidth, 178, 8).stroke('#E4E4E7');

      if (qrBuffer) {
        const qrSize = 136;
        const qrX = (doc.page.width - qrSize) / 2;
        doc.image(qrBuffer, qrX, qrBoxY + 12, { width: qrSize, height: qrSize });
        doc
          .fillColor('#3F3F46')
          .font('Helvetica')
          .fontSize(8.5)
          .text(`Single-use entry code: ${ticket.ticketNumber}`, 28, qrBoxY + 154, {
            width: boxWidth,
            align: 'center',
          });
      } else {
        doc
          .fillColor('#991B1B')
          .font('Helvetica-Bold')
          .fontSize(11)
          .text(`QR CREDENTIAL INACTIVE (${ticket.status})`, 28, qrBoxY + 76, {
            width: boxWidth,
            align: 'center',
          });
      }

      if (ticket.entryInstructions) {
        doc
          .fillColor('#52525B')
          .font('Helvetica')
          .fontSize(8.5)
          .text(`Entry Notice: ${ticket.entryInstructions}`, 28, qrBoxY + 190, {
            width: boxWidth,
          });
      }

      doc.end();
    });
  }
}
