import { Injectable } from '@nestjs/common';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

@Injectable()
export class CatalogueCacheService {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly defaultTtlMs = 30_000;
  private readonly maxEntries = 500;

  async getOrSet<T>(key: string, loader: () => Promise<T>, ttlMs = this.defaultTtlMs): Promise<T> {
    if (process.env.NODE_ENV === 'test' || ttlMs <= 0) {
      return loader();
    }

    const now = Date.now();
    const existing = this.store.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.value as T;
    }

    const active = this.inflight.get(key);
    if (active) {
      return active as Promise<T>;
    }

    const promise = loader()
      .then((value) => {
        if (this.store.size >= this.maxEntries) {
          const firstKey = this.store.keys().next().value;
          if (firstKey !== undefined) {
            this.store.delete(firstKey);
          }
        }
        this.store.set(key, {
          value,
          expiresAt: Date.now() + ttlMs,
        });
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    return promise;
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  invalidateAll(): void {
    this.store.clear();
  }
}
