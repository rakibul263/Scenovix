import { createHash } from 'node:crypto';

import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq, inventoryIdempotencyKeys, lte } from '@scenovix/database';
import { InventoryErrorCode } from '@scenovix/shared';

import type { DbTransaction } from './inventory-initialization.service';

export function computeCanonicalRequestHash(payload: unknown): string {
  const canonicalJson = JSON.stringify(payload, (_key, value) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.keys(value as Record<string, unknown>)
        .sort()
        .reduce<Record<string, unknown>>((acc, k) => {
          acc[k] = (value as Record<string, unknown>)[k];
          return acc;
        }, {});
    }
    return value;
  });

  return createHash('sha256')
    .update(canonicalJson ?? '')
    .digest('hex');
}

@Injectable()
export class InventoryIdempotencyService {
  async runWithinTransaction<TResult>(
    tx: DbTransaction,
    params: {
      actorUserId: string;
      operation: string;
      idempotencyKey?: string;
      payload: unknown;
      dbNow: Date;
      ttlSeconds?: number;
      execute: () => Promise<{ statusCode: number; result: TResult }>;
    },
  ): Promise<{ replayed: boolean; statusCode: number; result: TResult }> {
    const key = params.idempotencyKey?.trim();
    if (!key) {
      const executed = await params.execute();
      return { replayed: false, statusCode: executed.statusCode, result: executed.result };
    }

    const requestHash = computeCanonicalRequestHash(params.payload);

    // Purge stale expired record for the same (actor, operation, key) before checking active records.
    await tx
      .delete(inventoryIdempotencyKeys)
      .where(
        and(
          eq(inventoryIdempotencyKeys.actorUserId, params.actorUserId),
          eq(inventoryIdempotencyKeys.operation, params.operation),
          eq(inventoryIdempotencyKeys.idempotencyKey, key),
          lte(inventoryIdempotencyKeys.expiresAt, params.dbNow),
        ),
      );

    const [existing] = await tx
      .select()
      .from(inventoryIdempotencyKeys)
      .where(
        and(
          eq(inventoryIdempotencyKeys.actorUserId, params.actorUserId),
          eq(inventoryIdempotencyKeys.operation, params.operation),
          eq(inventoryIdempotencyKeys.idempotencyKey, key),
        ),
      )
      .for('update')
      .limit(1);

    if (existing) {
      if (existing.requestHash !== requestHash) {
        throw new ConflictException({
          error: InventoryErrorCode.IdempotencyConflict,
          message:
            'This Idempotency-Key was already used with a different request payload or target.',
        });
      }

      return {
        replayed: true,
        statusCode: existing.responseStatus,
        result: existing.responseBody as TResult,
      };
    }

    const executed = await params.execute();
    const ttlMs = (params.ttlSeconds ?? 86_400) * 1000;

    await tx.insert(inventoryIdempotencyKeys).values({
      actorUserId: params.actorUserId,
      operation: params.operation,
      idempotencyKey: key,
      requestHash,
      responseStatus: executed.statusCode,
      responseBody: executed.result,
      expiresAt: new Date(params.dbNow.getTime() + ttlMs),
    });

    return {
      replayed: false,
      statusCode: executed.statusCode,
      result: executed.result,
    };
  }
}
