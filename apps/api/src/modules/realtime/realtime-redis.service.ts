import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { Namespace, Server } from 'socket.io';

export interface RedisHealthStatus {
  configured: boolean;
  status: 'NOT_CONFIGURED' | 'CONNECTED' | 'DEGRADED';
  mode: 'single-instance' | 'redis-pubsub';
  errorMessage: string | null;
}

@Injectable()
export class RealtimeRedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RealtimeRedisService.name);
  private pubClient: Redis | null = null;
  private subClient: Redis | null = null;
  private adapterAttached = false;
  private lastError: string | null = null;
  private readonly redisUrl: string | null;

  constructor(private readonly configService: ConfigService) {
    const raw = this.configService.get<string>('REDIS_URL')?.trim();
    this.redisUrl = raw && raw.length > 0 ? raw : null;
  }

  isConfigured(): boolean {
    return Boolean(this.redisUrl);
  }

  async attachAdapterToServer(serverOrNamespace: Server | Namespace): Promise<void> {
    if (!this.redisUrl || this.adapterAttached) {
      return;
    }

    const parentServer =
      'server' in serverOrNamespace ? serverOrNamespace.server : serverOrNamespace;

    if (!parentServer || typeof parentServer.adapter !== 'function') {
      return;
    }

    try {
      if (!this.pubClient || !this.subClient) {
        this.pubClient = new Redis(this.redisUrl, {
          lazyConnect: true,
          maxRetriesPerRequest: 2,
          retryStrategy: (times) => Math.min(times * 500, 5000),
        });
        this.subClient = this.pubClient.duplicate();

        this.pubClient.on('error', (err) => {
          this.lastError = err.message;
          this.logger.warn(`Redis pub client error (continuing cleanly): ${err.message}`);
        });
        this.subClient.on('error', (err) => {
          this.lastError = err.message;
          this.logger.warn(`Redis sub client error (continuing cleanly): ${err.message}`);
        });
        this.pubClient.on('ready', () => {
          this.lastError = null;
        });

        await Promise.all([this.pubClient.connect(), this.subClient.connect()]);
      }

      parentServer.adapter(createAdapter(this.pubClient, this.subClient));
      this.adapterAttached = true;
      this.lastError = null;
      this.logger.log('Socket.IO Redis adapter attached for multi-instance fanout.');
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : 'Failed to connect Redis adapter';
      this.logger.warn(
        `Redis unavailable; falling back to single-instance Socket.IO rooms (${this.lastError}).`,
      );
      await this.closeClients();
    }
  }

  getHealthStatus(): RedisHealthStatus {
    if (!this.redisUrl) {
      return {
        configured: false,
        status: 'NOT_CONFIGURED',
        mode: 'single-instance',
        errorMessage: null,
      };
    }

    const ready =
      this.adapterAttached &&
      this.pubClient?.status === 'ready' &&
      this.subClient?.status === 'ready';

    return {
      configured: true,
      status: ready ? 'CONNECTED' : 'DEGRADED',
      mode: ready ? 'redis-pubsub' : 'single-instance',
      errorMessage: ready ? null : (this.lastError ?? 'Redis connection not ready'),
    };
  }

  async onModuleDestroy(): Promise<void> {
    await this.closeClients();
  }

  private async closeClients(): Promise<void> {
    this.adapterAttached = false;
    const pub = this.pubClient;
    const sub = this.subClient;
    this.pubClient = null;
    this.subClient = null;
    await Promise.allSettled([
      pub ? pub.quit().catch(() => pub.disconnect()) : Promise.resolve(),
      sub ? sub.quit().catch(() => sub.disconnect()) : Promise.resolve(),
    ]);
  }
}
