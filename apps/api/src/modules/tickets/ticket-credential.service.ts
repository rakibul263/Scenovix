import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { PaymentConfiguration } from '../../config/payment.config';

const TOKEN_BYTES = 32;
const URL_TOKEN_PATTERN = /^[A-Za-z0-9_-]{24,128}$/;

@Injectable()
export class TicketCredentialService {
  private readonly hmacSecret: Buffer;
  private readonly encryptionKey: Buffer;

  constructor(private readonly configService: ConfigService) {
    const isProduction = this.configService.get<string>('NODE_ENV') === 'production';
    const rawHmac = this.configService.get<string>('TICKET_QR_HMAC_SECRET')?.trim();
    const rawEnc = this.configService.get<string>('TICKET_QR_ENCRYPTION_SECRET')?.trim();

    if (isProduction && (!rawHmac || rawHmac.length < 32 || !rawEnc || rawEnc.length < 32)) {
      throw new Error(
        'TICKET_QR_HMAC_SECRET and TICKET_QR_ENCRYPTION_SECRET (minimum 32 chars each) must be explicitly configured in production.',
      );
    }

    const baseSecret =
      this.configService.get<string>('JWT_ACCESS_SECRET')?.trim() ||
      'scenovix-dev-only-qr-fallback-key-minimum-32';

    this.hmacSecret = createHash('sha256')
      .update(rawHmac || `scenovix-ticket-hmac:${baseSecret}`)
      .digest();
    this.encryptionKey = createHash('sha256')
      .update(rawEnc || `scenovix-ticket-enc:${baseSecret}`)
      .digest();
  }

  generateIssuedCredential(): {
    rawToken: string;
    tokenHash: string;
    encryptedCredential: string;
  } {
    const rawToken = randomBytes(TOKEN_BYTES).toString('base64url');
    const tokenHash = this.hashRawToken(rawToken);
    const encryptedCredential = this.encryptToken(rawToken);
    return { rawToken, tokenHash, encryptedCredential };
  }

  hashRawToken(rawToken: string): string {
    return createHmac('sha256', this.hmacSecret).update(rawToken).digest('hex');
  }

  timingSafeCompareHashes(aHex: string, bHex: string): boolean {
    if (aHex.length !== bHex.length) {
      return false;
    }
    try {
      const a = Buffer.from(aHex, 'hex');
      const b = Buffer.from(bHex, 'hex');
      if (a.length === 0 || a.length !== b.length) {
        return false;
      }
      return timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }

  extractRawToken(qrTokenOrUrl: string): string | null {
    const trimmed = qrTokenOrUrl.trim();
    if (!trimmed) {
      return null;
    }

    if (URL_TOKEN_PATTERN.test(trimmed)) {
      return trimmed;
    }

    try {
      const url = new URL(trimmed);
      const match = /\/ticket\/verify\/([A-Za-z0-9_-]{24,128})\/?$/.exec(url.pathname);
      if (match?.[1] && URL_TOKEN_PATTERN.test(match[1])) {
        return match[1];
      }
    } catch {
      const pathMatch = /\/ticket\/verify\/([A-Za-z0-9_-]{24,128})/.exec(trimmed);
      if (pathMatch?.[1] && URL_TOKEN_PATTERN.test(pathMatch[1])) {
        return pathMatch[1];
      }
    }

    return null;
  }

  buildQrVerificationUrl(rawToken: string): string {
    const payCfg = this.configService.get<PaymentConfiguration>('payment');
    const baseUrl =
      payCfg?.frontendAppUrl?.replace(/\/+$/, '') ||
      this.configService.get<string>('NEXT_PUBLIC_APP_URL')?.replace(/\/+$/, '') ||
      'http://localhost:3000';
    return `${baseUrl}/ticket/verify/${rawToken}`;
  }

  decryptToken(encryptedCredential: string | null | undefined): string | null {
    if (!encryptedCredential) {
      return null;
    }
    const parts = encryptedCredential.split(':');
    if (parts.length !== 3) {
      return null;
    }
    try {
      const iv = Buffer.from(parts[0]!, 'base64url');
      const authTag = Buffer.from(parts[1]!, 'base64url');
      const ciphertext = Buffer.from(parts[2]!, 'base64url');
      const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
      decipher.setAuthTag(authTag);
      const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
      return URL_TOKEN_PATTERN.test(plain) ? plain : null;
    } catch {
      return null;
    }
  }

  buildQrPayloadFromStoredCiphertext(
    encryptedCredential: string | null | undefined,
    credentialRevokedAt: Date | null | undefined,
  ): string | null {
    if (credentialRevokedAt) {
      return null;
    }
    const rawToken = this.decryptToken(encryptedCredential);
    return rawToken ? this.buildQrVerificationUrl(rawToken) : null;
  }

  private encryptToken(rawToken: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    const encrypted = Buffer.concat([cipher.update(rawToken, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
  }
}
