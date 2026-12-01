import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'scenovix:rate_limit';

export interface RateLimitOptions {
  limit: number;
  ttlSeconds: number;
}

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);
