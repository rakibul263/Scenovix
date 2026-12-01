import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';

import { RATE_LIMIT_KEY, type RateLimitOptions } from '../decorators/rate-limit.decorator';
import type { RequestWithAuth } from '../interfaces/request-context.interface';

interface RateBucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, RateBucket>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') {
      return true;
    }

    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) ?? { limit: 120, ttlSeconds: 60 };

    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithAuth>();
    const response = http.getResponse<Response>();

    const now = Date.now();
    const key = `${request.ip ?? 'unknown'}:${request.method}:${context.getClass().name}:${context.getHandler().name}`;

    const existing = this.buckets.get(key);
    let bucket: RateBucket;

    if (!existing || existing.resetAt <= now) {
      bucket = {
        count: 1,
        resetAt: now + options.ttlSeconds * 1000,
      };
      this.buckets.set(key, bucket);
    } else {
      existing.count += 1;
      bucket = existing;
    }

    // Periodically prune expired buckets to bound memory
    if (this.buckets.size > 5000) {
      for (const [bucketKey, entry] of this.buckets.entries()) {
        if (entry.resetAt <= now) {
          this.buckets.delete(bucketKey);
        }
      }
    }

    const remaining = Math.max(0, options.limit - bucket.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    response.setHeader('X-RateLimit-Limit', String(options.limit));
    response.setHeader('X-RateLimit-Remaining', String(remaining));

    if (bucket.count > options.limit) {
      response.setHeader('Retry-After', String(retryAfterSeconds));
      throw new HttpException(
        'Too many requests. Please wait before trying again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
