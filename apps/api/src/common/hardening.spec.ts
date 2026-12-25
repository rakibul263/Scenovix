import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { validateBackendEnv } from '../config/env.validation';
import { MovieMediaService } from '../modules/admin/movie-media/movie-media.service';
import { TicketCredentialService } from '../modules/tickets/ticket-credential.service';

describe('Phase 15 Production Configuration & Security Hardening', () => {
  it('enforces strict production requirements in validateBackendEnv', () => {
    expect(() =>
      validateBackendEnv({
        NODE_ENV: 'production',
        CORS_ORIGIN: 'https://scenovix.example.com',
        JWT_ACCESS_SECRET: 'a'.repeat(40),
        JWT_REFRESH_SECRET: 'b'.repeat(40),
        TICKET_QR_HMAC_SECRET: 'c'.repeat(40),
        TICKET_QR_ENCRYPTION_SECRET: 'd'.repeat(40),
        PAYMENT_PROVIDER: 'sandbox_test',
      }),
    ).toThrow(/DATABASE_URL|sandbox_test/);

    expect(() =>
      validateBackendEnv({
        NODE_ENV: 'production',
        CORS_ORIGIN: 'https://scenovix.example.com',
        DATABASE_URL: 'postgresql://user:pass@ep-demo.neon.tech/scenovix?sslmode=require',
        JWT_ACCESS_SECRET: 'a'.repeat(40),
        JWT_REFRESH_SECRET: 'b'.repeat(40),
        PAYMENT_PROVIDER: 'stripe',
      }),
    ).toThrow(/STRIPE_SECRET_KEY|TICKET_QR_HMAC_SECRET/);

    const validProd = validateBackendEnv({
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://scenovix.example.com',
      DATABASE_URL: 'postgresql://user:pass@ep-demo.neon.tech/scenovix?sslmode=require',
      JWT_ACCESS_SECRET: 'a'.repeat(40),
      JWT_REFRESH_SECRET: 'b'.repeat(40),
      TICKET_QR_HMAC_SECRET: 'c'.repeat(40),
      TICKET_QR_ENCRYPTION_SECRET: 'd'.repeat(40),
      PAYMENT_PROVIDER: 'stripe',
      STRIPE_SECRET_KEY: 'sk_live_demo_12345',
      STRIPE_WEBHOOK_SECRET: 'whsec_live_demo_secret',
    });
    expect(validProd.NODE_ENV).toBe('production');
  });

  it('requires dedicated TICKET_QR secrets in production and allows dev derivation in test mode', () => {
    expect(
      () =>
        new TicketCredentialService(
          new ConfigService({
            NODE_ENV: 'production',
            JWT_ACCESS_SECRET: 'a'.repeat(40),
          }),
        ),
    ).toThrow(/TICKET_QR_HMAC_SECRET/);

    const devCreds = new TicketCredentialService(
      new ConfigService({
        NODE_ENV: 'test',
        JWT_ACCESS_SECRET: 'a'.repeat(40),
      }),
    );
    const issued = devCreds.generateIssuedCredential();
    expect(devCreds.decryptToken(issued.encryptedCredential)).toBe(issued.rawToken);
  });

  it('rejects spoofed image uploads, path traversal keys, and internal/IPv6 SSRF media URLs', async () => {
    const media = new MovieMediaService();

    await expect(
      media.storeUploadedImage({
        originalname: 'xss.png',
        mimetype: 'image/png',
        size: 32,
        buffer: Buffer.from('<svg onload="alert(1)"></svg>'),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(media.readManagedMedia('../../etc/passwd')).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(() => media.validateExternalUrl('http://cdn.example.com/poster.jpg', 'image')).toThrow(
      BadRequestException,
    );
    expect(() => media.validateExternalUrl('https://127.0.0.1/poster.jpg', 'image')).toThrow(
      BadRequestException,
    );
    expect(() =>
      media.validateExternalUrl('https://[::ffff:127.0.0.1]/poster.jpg', 'image'),
    ).toThrow(BadRequestException);
    expect(() => media.validateExternalUrl('https://[fe80::1]/poster.jpg', 'image')).toThrow(
      BadRequestException,
    );

    const validCloudinary = media.normalizeMediaItems([
      {
        mediaType: 'BANNER',
        url: 'https://res.cloudinary.com/ldwnaslc/image/upload/v1700000000/scenovix/movies/banner-1.jpg',
        storageProvider: 'CLOUDINARY',
        storageKey: 'scenovix/movies/banner-1',
        isPrimary: true,
      },
    ]);
    expect(validCloudinary[0]?.storageProvider).toBe('CLOUDINARY');
    expect(validCloudinary[0]?.storageKey).toBe('scenovix/movies/banner-1');

    expect(() =>
      media.normalizeMediaItems([
        {
          mediaType: 'BANNER',
          url: 'https://evil.example.com/banner.jpg',
          storageProvider: 'CLOUDINARY',
          storageKey: 'scenovix/movies/banner-1',
        },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      media.normalizeMediaItems([
        {
          mediaType: 'BANNER',
          url: 'https://res.cloudinary.com/ldwnaslc/image/upload/banner.jpg',
          storageProvider: 'CLOUDINARY',
          storageKey: '../etc/passwd',
        },
      ]),
    ).toThrow(BadRequestException);
  });
});
