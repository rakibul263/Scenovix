import { ConflictException } from '@nestjs/common';
import { adminSeatBlockSchema, createSeatHoldSchema, InventoryErrorCode } from '@scenovix/shared';

import { computeCanonicalRequestHash } from './inventory-idempotency.service';
import { SeatStateMachineService } from './seat-state-machine.service';

describe('Phase 7 Inventory Domain Logic', () => {
  describe('SeatStateMachineService', () => {
    const stateMachine = new SeatStateMachineService();

    it('normalizes legacy BOOKED status to SOLD and preserves canonical states', () => {
      expect(stateMachine.normalizeState('AVAILABLE')).toBe('AVAILABLE');
      expect(stateMachine.normalizeState('HELD')).toBe('HELD');
      expect(stateMachine.normalizeState('BOOKED')).toBe('SOLD');
      expect(stateMachine.normalizeState('SOLD')).toBe('SOLD');
      expect(stateMachine.normalizeState('BLOCKED')).toBe('BLOCKED');
      expect(stateMachine.normalizeState('UNAVAILABLE')).toBe('UNAVAILABLE');
    });

    it('allows valid inventory transitions and rejects terminal or illegal transitions', () => {
      expect(stateMachine.canTransition('AVAILABLE', 'HELD')).toBe(true);
      expect(stateMachine.canTransition('AVAILABLE', 'BLOCKED')).toBe(true);
      expect(stateMachine.canTransition('AVAILABLE', 'UNAVAILABLE')).toBe(true);
      expect(stateMachine.canTransition('HELD', 'AVAILABLE')).toBe(true);
      expect(stateMachine.canTransition('HELD', 'SOLD')).toBe(true);
      expect(stateMachine.canTransition('BLOCKED', 'AVAILABLE')).toBe(true);

      expect(stateMachine.canTransition('HELD', 'BLOCKED')).toBe(false);
      expect(stateMachine.canTransition('BLOCKED', 'HELD')).toBe(false);
      expect(stateMachine.canTransition('SOLD', 'AVAILABLE')).toBe(false);
      expect(stateMachine.canTransition('BOOKED', 'HELD')).toBe(false);
      expect(stateMachine.canTransition('UNAVAILABLE', 'HELD')).toBe(false);
    });

    it('throws ConflictException with stable InventoryErrorCode on forbidden transitions', () => {
      let soldError: unknown;
      try {
        stateMachine.assertCanTransition('SOLD', 'HELD', 'A1');
      } catch (err) {
        soldError = err;
      }
      expect(soldError).toBeInstanceOf(ConflictException);
      expect((soldError as ConflictException).getResponse()).toMatchObject({
        error: InventoryErrorCode.SeatAlreadySold,
      });

      let heldError: unknown;
      try {
        stateMachine.assertCanTransition('HELD', 'BLOCKED', 'A2');
      } catch (err) {
        heldError = err;
      }
      expect(heldError).toBeInstanceOf(ConflictException);
      expect((heldError as ConflictException).getResponse()).toMatchObject({
        error: InventoryErrorCode.SeatAlreadyHeld,
      });

      let blockedError: unknown;
      try {
        stateMachine.assertCanTransition('BLOCKED', 'HELD', 'A3');
      } catch (err) {
        blockedError = err;
      }
      expect(blockedError).toBeInstanceOf(ConflictException);
      expect((blockedError as ConflictException).getResponse()).toMatchObject({
        error: InventoryErrorCode.SeatBlocked,
      });
    });
  });

  describe('computeCanonicalRequestHash', () => {
    it('produces identical SHA-256 hashes regardless of object key order', () => {
      const h1 = computeCanonicalRequestHash({
        showtimeId: 'st-1',
        nested: { b: 2, a: 1 },
        seatIds: ['s1', 's2'],
      });
      const h2 = computeCanonicalRequestHash({
        seatIds: ['s1', 's2'],
        nested: { a: 1, b: 2 },
        showtimeId: 'st-1',
      });
      expect(h1).toBe(h2);
      expect(h1).toHaveLength(64);
    });

    it('produces distinct hashes when array ordering or values change', () => {
      const h1 = computeCanonicalRequestHash({ seatIds: ['s1', 's2'] });
      const h2 = computeCanonicalRequestHash({ seatIds: ['s2', 's3'] });
      expect(h1).not.toBe(h2);
    });
  });

  describe('Shared Inventory Validation Schemas', () => {
    it('validates hold seat arrays and admin block payloads', () => {
      const validHold = createSeatHoldSchema.safeParse({
        seatIds: ['550e8400-e29b-41d4-a716-446655440000'],
      });
      expect(validHold.success).toBe(true);

      const emptyHold = createSeatHoldSchema.safeParse({ seatIds: [] });
      expect(emptyHold.success).toBe(false);

      const validBlock = adminSeatBlockSchema.safeParse({
        seatIds: ['550e8400-e29b-41d4-a716-446655440000'],
        reason: 'Broken recliner mechanism',
        targetState: 'BLOCKED',
        overrideActiveHold: false,
      });
      expect(validBlock.success).toBe(true);
    });
  });
});
