import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';

import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  MovieMediaInput,
  MovieMediaStorageProviderValue,
  UploadedMovieMediaDto,
} from '@scenovix/shared';

export interface UploadedImagePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const SAFE_STORAGE_KEY_REGEX = /^[0-9a-f]{8}-[0-9a-f-]{27}\.(jpg|png|webp|avif)$/i;
const SAFE_CLOUDINARY_KEY_REGEX = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/;

interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

const PRIVATE_IP_OR_HOST_PATTERNS = [
  /^localhost$/i,
  /\.local$/i,
  /\.internal$/i,
  /^127\./,
  /^0\.0\.0\.0$/,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^\[?(::1|::ffff:|fc|fd|fe80:|0:0:0:0)/i,
];

function detectImageType(
  buffer: Buffer,
): { ext: 'jpg' | 'png' | 'webp' | 'avif'; mime: string } | null {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  // AVIF: ....ftypavif or ftypavis
  if (
    buffer.subarray(4, 8).toString('ascii') === 'ftyp' &&
    ['avif', 'avis'].includes(buffer.subarray(8, 12).toString('ascii'))
  ) {
    return { ext: 'avif', mime: 'image/avif' };
  }

  return null;
}

@Injectable()
export class MovieMediaService {
  private readonly logger = new Logger(MovieMediaService.name);
  private readonly uploadRootDir = resolve(
    process.env.MEDIA_UPLOAD_DIR || resolve(tmpdir(), 'scenovix-media'),
  );

  constructor() {
    if (
      process.env.NODE_ENV === 'production' &&
      !this.getCloudinaryConfig() &&
      !process.env.MEDIA_UPLOAD_DIR?.trim()
    ) {
      this.logger.warn(
        'Neither Cloudinary nor MEDIA_UPLOAD_DIR is configured in production; managed image uploads default to ephemeral temp directory.',
      );
    }
  }

  private getCloudinaryConfig(): CloudinaryConfig | null {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? '';
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim() ?? '';
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() ?? '';
    const rawFolder = process.env.CLOUDINARY_UPLOAD_FOLDER?.trim() || 'scenovix/movies';
    const folder = rawFolder.replace(/^\/+|\/+$/g, '') || 'scenovix/movies';

    if (!cloudName || !apiKey || !apiSecret) {
      return null;
    }

    return { cloudName, apiKey, apiSecret, folder };
  }

  private async uploadToCloudinary(
    file: UploadedImagePayload,
    detected: { ext: 'jpg' | 'png' | 'webp' | 'avif'; mime: string },
    cfg: CloudinaryConfig,
  ): Promise<UploadedMovieMediaDto> {
    const timestamp = Math.floor(Date.now() / 1000);
    const assetUuid = randomUUID();
    const signaturePayload = `folder=${cfg.folder}&public_id=${assetUuid}&timestamp=${timestamp}${cfg.apiSecret}`;
    const signature = createHash('sha1').update(signaturePayload, 'utf8').digest('hex');

    const formData = new FormData();
    const blob = new Blob([new Uint8Array(file.buffer)], { type: detected.mime });
    formData.append('file', blob, `scenovix-${assetUuid}.${detected.ext}`);
    formData.append('api_key', cfg.apiKey);
    formData.append('timestamp', String(timestamp));
    formData.append('folder', cfg.folder);
    formData.append('public_id', assetUuid);
    formData.append('signature', signature);

    let payload: Record<string, unknown>;
    try {
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`,
        {
          method: 'POST',
          body: formData,
          signal: AbortSignal.timeout(20_000),
        },
      );
      payload = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        const errMsg =
          payload.error && typeof payload.error === 'object'
            ? (payload.error as { message?: string }).message
            : undefined;
        throw new Error(errMsg || `Cloudinary HTTP ${response.status}`);
      }
    } catch (error) {
      this.logger.warn(
        `Cloudinary upload failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      throw new BadGatewayException(
        'Failed to upload movie media to Cloudinary. Please try again.',
      );
    }

    const secureUrl = typeof payload.secure_url === 'string' ? payload.secure_url.trim() : '';
    const publicId =
      typeof payload.public_id === 'string' && payload.public_id.trim()
        ? payload.public_id.trim()
        : `${cfg.folder}/${assetUuid}`;
    if (!secureUrl.startsWith('https://')) {
      throw new BadGatewayException('Cloudinary returned an invalid image URL.');
    }

    return {
      storageProvider: 'CLOUDINARY',
      storageKey: publicId,
      url: secureUrl,
      mimeType: detected.mime,
      fileSizeBytes: typeof payload.bytes === 'number' ? payload.bytes : file.buffer.length,
    };
  }

  async storeUploadedImage(file: UploadedImagePayload | undefined): Promise<UploadedMovieMediaDto> {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException('Image file upload is required.');
    }

    if (file.size > MAX_UPLOAD_BYTES || file.buffer.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('Uploaded image exceeds the 5 MB limit.');
    }

    const detected = detectImageType(file.buffer);
    if (!detected) {
      throw new BadRequestException(
        'Unsupported or invalid image file. Allowed types: JPEG, PNG, WebP, AVIF.',
      );
    }

    const cloudinaryCfg = this.getCloudinaryConfig();
    if (cloudinaryCfg) {
      return this.uploadToCloudinary(file, detected, cloudinaryCfg);
    }

    await mkdir(this.uploadRootDir, { recursive: true });
    const storageKey = `${randomUUID()}.${detected.ext}`;
    const destination = resolve(this.uploadRootDir, storageKey);
    if (!destination.startsWith(`${this.uploadRootDir}${sep}`)) {
      throw new BadRequestException('Invalid storage destination.');
    }

    await writeFile(destination, file.buffer);

    return {
      storageProvider: 'LOCAL_MANAGED',
      storageKey,
      url: `/api/v1/public/media/${storageKey}`,
      mimeType: detected.mime,
      fileSizeBytes: file.buffer.length,
    };
  }

  async readManagedMedia(storageKey: string): Promise<{ buffer: Buffer; mimeType: string }> {
    if (!SAFE_STORAGE_KEY_REGEX.test(storageKey)) {
      throw new NotFoundException('Media asset not found.');
    }

    const targetPath = resolve(this.uploadRootDir, storageKey);
    if (!targetPath.startsWith(`${this.uploadRootDir}${sep}`) || !existsSync(targetPath)) {
      throw new NotFoundException('Media asset not found.');
    }

    const buffer = await readFile(targetPath);
    const detected = detectImageType(buffer);
    return {
      buffer,
      mimeType: detected?.mime ?? 'application/octet-stream',
    };
  }

  validateExternalUrl(rawUrl: string, kind: 'image' | 'trailer'): string {
    const trimmed = rawUrl.trim();
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new BadRequestException(`Invalid ${kind} URL provided.`);
    }

    if (parsed.protocol !== 'https:') {
      throw new BadRequestException(`External ${kind} URL must use HTTPS.`);
    }

    const hostname = parsed.hostname.toLowerCase();
    if (PRIVATE_IP_OR_HOST_PATTERNS.some((pattern) => pattern.test(hostname))) {
      throw new BadRequestException(`Disallowed internal host in ${kind} URL.`);
    }

    if (kind === 'trailer') {
      const pathLower = parsed.pathname.toLowerCase();
      const isVideoHost =
        hostname.includes('youtube.com') ||
        hostname.includes('youtu.be') ||
        hostname.includes('vimeo.com') ||
        pathLower.endsWith('.mp4') ||
        pathLower.endsWith('.webm') ||
        pathLower.endsWith('.m3u8');
      if (!isVideoHost && !hostname.includes('cdn.')) {
        // Still allow valid HTTPS trailer embeds/CDNs while rejecting malformed protocols/hosts
        if (!parsed.pathname || parsed.pathname === '/') {
          throw new BadRequestException('Trailer URL must reference a valid video or embed path.');
        }
      }
    }

    return parsed.toString();
  }

  normalizeMediaItems(
    items: Array<
      Omit<MovieMediaInput, 'storageProvider' | 'displayOrder' | 'isPrimary'> & {
        storageProvider?: MovieMediaStorageProviderValue;
        displayOrder?: number;
        isPrimary?: boolean;
      }
    >,
  ): Array<{
    mediaType: MovieMediaInput['mediaType'];
    url: string;
    storageProvider: MovieMediaStorageProviderValue;
    storageKey: string | null;
    mimeType: string | null;
    fileSizeBytes: number | null;
    altText: string | null;
    displayOrder: number;
    isPrimary: boolean;
  }> {
    return items.map((item, idx) => {
      const displayOrder = item.displayOrder ?? idx;
      const altText = item.altText?.trim() || null;

      if (item.storageProvider === 'LOCAL_MANAGED') {
        if (item.mediaType === 'TRAILER') {
          throw new BadRequestException('Trailers must reference a validated external HTTPS URL.');
        }

        const storageKey = item.storageKey?.trim() ?? '';
        if (!SAFE_STORAGE_KEY_REGEX.test(storageKey)) {
          throw new BadRequestException('Untrusted or invalid managed media storageKey.');
        }

        const expectedPath = `/api/v1/public/media/${storageKey}`;
        const normalizedUrl = item.url.trim();
        if (normalizedUrl !== expectedPath && !normalizedUrl.endsWith(expectedPath)) {
          throw new BadRequestException('Managed media URL does not match verified storage key.');
        }

        const targetPath = resolve(this.uploadRootDir, storageKey);
        if (!targetPath.startsWith(`${this.uploadRootDir}${sep}`) || !existsSync(targetPath)) {
          throw new BadRequestException('Referenced uploaded media asset does not exist.');
        }

        const ext = storageKey.split('.').pop()?.toLowerCase();
        const mimeType =
          ext === 'png'
            ? 'image/png'
            : ext === 'webp'
              ? 'image/webp'
              : ext === 'avif'
                ? 'image/avif'
                : 'image/jpeg';

        return {
          mediaType: item.mediaType,
          url: expectedPath,
          storageProvider: 'LOCAL_MANAGED',
          storageKey,
          mimeType,
          fileSizeBytes: null,
          altText,
          displayOrder,
          isPrimary: Boolean(item.isPrimary),
        };
      }

      if (item.storageProvider === 'CLOUDINARY') {
        if (item.mediaType === 'TRAILER') {
          throw new BadRequestException('Trailers must reference a validated external HTTPS URL.');
        }

        const storageKey = item.storageKey?.trim() ?? '';
        if (!SAFE_CLOUDINARY_KEY_REGEX.test(storageKey)) {
          throw new BadRequestException('Invalid Cloudinary media storage key.');
        }

        const safeUrl = this.validateExternalUrl(item.url, 'image');
        const parsed = new URL(safeUrl);
        if (parsed.hostname.toLowerCase() !== 'res.cloudinary.com') {
          throw new BadRequestException('Cloudinary media URL must use res.cloudinary.com.');
        }

        return {
          mediaType: item.mediaType,
          url: safeUrl,
          storageProvider: 'CLOUDINARY',
          storageKey,
          mimeType: null,
          fileSizeBytes: null,
          altText,
          displayOrder,
          isPrimary: Boolean(item.isPrimary),
        };
      }

      if (item.storageKey?.trim()) {
        throw new BadRequestException(
          'External media items must not supply arbitrary storage keys.',
        );
      }

      const safeUrl = this.validateExternalUrl(
        item.url,
        item.mediaType === 'TRAILER' ? 'trailer' : 'image',
      );

      return {
        mediaType: item.mediaType,
        url: safeUrl,
        storageProvider: 'EXTERNAL_URL',
        storageKey: null,
        mimeType: null,
        fileSizeBytes: null,
        altText,
        displayOrder,
        isPrimary: Boolean(item.isPrimary),
      };
    });
  }
}
