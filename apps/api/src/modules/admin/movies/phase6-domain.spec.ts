import { BadRequestException } from '@nestjs/common';
import { branchLocalToUtcDate, isValidIanaTimeZone, utcToBranchLocalParts } from '@scenovix/shared';

import { MovieMediaService } from '../movie-media/movie-media.service';

describe('Phase 6 Timezone Utilities & MovieMediaService', () => {
  describe('timezone conversion utilities', () => {
    it('converts branch-local EST and EDT wall-clock times across DST accurately', () => {
      // Winter (EST = UTC-5)
      const winterUtc = branchLocalToUtcDate('2026-01-15', '18:30', 'America/New_York');
      expect(winterUtc.toISOString()).toBe('2026-01-15T23:30:00.000Z');
      expect(utcToBranchLocalParts(winterUtc, 'America/New_York')).toMatchObject({
        localDate: '2026-01-15',
        localTime: '18:30',
      });

      // Summer (EDT = UTC-4)
      const summerUtc = branchLocalToUtcDate('2026-07-15', '18:30', 'America/New_York');
      expect(summerUtc.toISOString()).toBe('2026-07-15T22:30:00.000Z');
      expect(utcToBranchLocalParts(summerUtc, 'America/New_York')).toMatchObject({
        localDate: '2026-07-15',
        localTime: '18:30',
      });

      // Asia/Dhaka (UTC+6, no DST)
      const dhakaUtc = branchLocalToUtcDate('2026-11-30', '20:15', 'Asia/Dhaka');
      expect(dhakaUtc.toISOString()).toBe('2026-11-30T14:15:00.000Z');
    });

    it('rejects invalid IANA timezones', () => {
      expect(isValidIanaTimeZone('Mars/Olympus')).toBe(false);
      expect(() => branchLocalToUtcDate('2026-11-30', '18:00', 'Invalid/Zone')).toThrow();
    });
  });

  describe('MovieMediaService validation & managed uploads', () => {
    const mediaService = new MovieMediaService();

    it('stores valid PNG binary image uploads using safe generated storage keys', async () => {
      const minimalPng = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
        0x52,
      ]);

      const uploaded = await mediaService.storeUploadedImage({
        originalname: '../../evil-path.png',
        mimetype: 'image/png',
        size: minimalPng.length,
        buffer: minimalPng,
      });

      expect(uploaded.storageProvider).toBe('LOCAL_MANAGED');
      expect(uploaded.mimeType).toBe('image/png');
      expect(uploaded.storageKey).toMatch(/^[0-9a-f-]+\.png$/i);
      expect(uploaded.url).toBe(`/api/v1/public/media/${uploaded.storageKey}`);

      const normalized = mediaService.normalizeMediaItems([
        {
          mediaType: 'POSTER',
          url: uploaded.url,
          storageProvider: 'LOCAL_MANAGED',
          storageKey: uploaded.storageKey,
          displayOrder: 0,
          isPrimary: true,
        },
      ]);
      expect(normalized[0]?.storageKey).toBe(uploaded.storageKey);
    });

    it('rejects spoofed non-image files, SSRF URLs, and arbitrary storage keys', async () => {
      await expect(
        mediaService.storeUploadedImage({
          originalname: 'fake.png',
          mimetype: 'image/png',
          size: 20,
          buffer: Buffer.from('<script>alert(1)</script>'),
        }),
      ).rejects.toThrow(BadRequestException);

      expect(() =>
        mediaService.validateExternalUrl('http://127.0.0.1:4000/internal', 'image'),
      ).toThrow(BadRequestException);

      expect(() =>
        mediaService.validateExternalUrl('https://169.254.169.254/latest/meta-data', 'image'),
      ).toThrow(BadRequestException);

      expect(() =>
        mediaService.normalizeMediaItems([
          {
            mediaType: 'POSTER',
            url: 'https://cdn.scenovix.test/poster.jpg',
            storageProvider: 'EXTERNAL_URL',
            storageKey: '../../etc/passwd',
            displayOrder: 0,
            isPrimary: true,
          },
        ]),
      ).toThrow(BadRequestException);
    });
  });
});
