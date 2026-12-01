import { ConfigService } from '@nestjs/config';
import { AuthPortal, RoleCode, wsGenericSubscribeRoomSchema } from '@scenovix/shared';
import type { Socket } from 'socket.io';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { RealtimeAuthenticationService } from './realtime-authentication.service';
import { RealtimeConnectionRegistry } from './realtime-connection-registry.service';
import { RealtimeEventPublisher } from './realtime-event-publisher.service';
import { RealtimePresenceService } from './realtime-presence.service';
import { RealtimeRedisService } from './realtime-redis.service';

describe('Phase 13 Unified Realtime Domain Logic', () => {
  describe('Handshake Token Extraction Security', () => {
    const authService = new RealtimeAuthenticationService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      new RealtimeConnectionRegistry(),
    );

    it('extracts token from handshake.auth.token and Authorization header', () => {
      const fromAuth = authService.extractHandshakeToken({
        handshake: { query: {}, auth: { token: 'Bearer abc.def.ghi' }, headers: {} },
      } as unknown as Socket);
      expect(fromAuth).toBe('abc.def.ghi');

      const fromHeader = authService.extractHandshakeToken({
        handshake: {
          query: {},
          auth: {},
          headers: { authorization: 'Bearer xyz.123.456' },
        },
      } as unknown as Socket);
      expect(fromHeader).toBe('xyz.123.456');

      const missing = authService.extractHandshakeToken({
        handshake: { query: {}, auth: {}, headers: {} },
      } as unknown as Socket);
      expect(missing).toBeNull();
    });

    it('strictly forbids access tokens passed via query strings', () => {
      expect(() =>
        authService.extractHandshakeToken({
          handshake: { query: { token: 'leaked-jwt' }, auth: {}, headers: {} },
        } as unknown as Socket),
      ).toThrow(/query strings are forbidden/i);
    });
  });

  describe('Redis Optional Fallback & Health Reporting', () => {
    it('reports NOT_CONFIGURED / single-instance cleanly when REDIS_URL is absent', () => {
      const redisService = new RealtimeRedisService(new ConfigService({}));
      expect(redisService.isConfigured()).toBe(false);
      expect(redisService.getHealthStatus()).toEqual({
        configured: false,
        status: 'NOT_CONFIGURED',
        mode: 'single-instance',
        errorMessage: null,
      });
    });

    it('reports DEGRADED and falls back gracefully when Redis URL cannot connect', () => {
      const redisService = new RealtimeRedisService(
        new ConfigService({ REDIS_URL: 'redis://127.0.0.1:63999' }),
      );
      expect(redisService.isConfigured()).toBe(true);
      const status = redisService.getHealthStatus();
      expect(status.configured).toBe(true);
      expect(status.status).toBe('DEGRADED');
      expect(status.mode).toBe('single-instance');
    });
  });

  describe('Connection Registry, Approximate Presence & Eviction', () => {
    it('tracks connections across portals, deduplicates unique users, and evicts revoked sessions/users', () => {
      const registry = new RealtimeConnectionRegistry();
      const presence = new RealtimePresenceService(registry);

      const disconnectCalls: Record<string, number> = {};
      const makeSocket = (id: string) =>
        ({
          id,
          recovered: false,
          emit: () => true,
          disconnect: () => {
            disconnectCalls[id] = (disconnectCalls[id] ?? 0) + 1;
          },
        }) as unknown as Socket;

      const customerSocketA = makeSocket('sock-cust-1');
      const customerSocketB = makeSocket('sock-cust-2');
      const scannerSocket = makeSocket('sock-scan-1');
      const adminSocket = makeSocket('sock-admin-1');

      const customerUser: AuthenticatedUserContext = {
        id: '11111111-1111-4111-8111-111111111111',
        sessionId: 'sess-cust-1',
        email: 'cust@scenovix.local',
        phone: null,
        displayName: 'Customer',
        firstName: 'Cust',
        lastName: 'User',
        status: 'ACTIVE',
        portal: AuthPortal.Customer,
        roles: [RoleCode.Customer],
        permissions: [],
        assignedBranches: [],
        tokenVersion: 1,
        emailVerifiedAt: null,
      };

      const operatorUser: AuthenticatedUserContext = {
        ...customerUser,
        id: '22222222-2222-4222-8222-222222222222',
        sessionId: 'sess-op-1',
        portal: AuthPortal.Employee,
        roles: [RoleCode.TicketOperator],
      };

      const adminUser: AuthenticatedUserContext = {
        ...customerUser,
        id: '33333333-3333-4333-8333-333333333333',
        sessionId: 'sess-admin-1',
        portal: AuthPortal.Admin,
        roles: [RoleCode.SuperAdmin],
      };

      const branchId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
      registry.registerConnection({
        socket: customerSocketA,
        namespace: '/realtime',
        user: customerUser,
      });
      registry.registerConnection({
        socket: customerSocketB,
        namespace: '/realtime',
        user: customerUser,
      });
      registry.registerConnection({
        socket: scannerSocket,
        namespace: '/realtime',
        user: operatorUser,
        assignedBranchIds: [branchId],
      });
      registry.registerConnection({
        socket: adminSocket,
        namespace: '/realtime',
        user: adminUser,
      });

      const stats = registry.getConnectionStats();
      expect(stats.totalActive).toBe(4);
      expect(stats.customerSockets).toBe(2);
      expect(stats.employeeSockets).toBe(1);
      expect(stats.adminSockets).toBe(1);
      expect(stats.totalReconnections).toBe(1);

      const summary = presence.getApproximatePresence();
      expect(summary.uniqueUsersOnline).toBe(3);
      expect(summary.customerUsersOnline).toBe(1);
      expect(summary.activeScannerSockets).toBe(1);
      expect(summary.branchStaffCounts[branchId]).toBe(1);

      expect(registry.disconnectSession('sess-cust-1', 'Logged out')).toBe(2);
      expect(disconnectCalls['sock-cust-1']).toBe(1);
      expect(disconnectCalls['sock-cust-2']).toBe(1);
      expect(registry.disconnectUser(operatorUser.id, 'Deactivated')).toBe(1);
      expect(registry.getConnectionStats().totalActive).toBe(1);
    });
  });

  describe('Room Validation & Versioned Event Envelope', () => {
    it('accepts canonical room names and rejects malformed or wildcard room patterns', () => {
      const uuid = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
      expect(wsGenericSubscribeRoomSchema.safeParse({ room: `user:${uuid}` }).success).toBe(true);
      expect(wsGenericSubscribeRoomSchema.safeParse({ room: `notification:${uuid}` }).success).toBe(
        true,
      );
      expect(wsGenericSubscribeRoomSchema.safeParse({ room: `branch:${uuid}` }).success).toBe(true);
      expect(wsGenericSubscribeRoomSchema.safeParse({ room: `showtime:${uuid}` }).success).toBe(
        true,
      );
      expect(wsGenericSubscribeRoomSchema.safeParse({ room: `booking:${uuid}` }).success).toBe(
        true,
      );
      expect(wsGenericSubscribeRoomSchema.safeParse({ room: 'admin:global' }).success).toBe(true);

      expect(wsGenericSubscribeRoomSchema.safeParse({ room: 'user:*' }).success).toBe(false);
      expect(wsGenericSubscribeRoomSchema.safeParse({ room: 'unknown:room' }).success).toBe(false);
    });

    it('constructs standard versioned RealtimeEventEnvelope structures', () => {
      const publisher = new RealtimeEventPublisher();
      const envelope = publisher.buildEnvelope({
        eventType: 'booking.confirmed',
        aggregateType: 'BOOKING',
        aggregateId: 'book-1',
        branchId: 'branch-1',
        showtimeId: 'show-1',
        sequence: 3,
        targetRooms: ['booking:book-1'],
        payload: { bookingId: 'book-1', status: 'CONFIRMED' },
      });

      expect(envelope.eventId).toMatch(/^[0-9a-f-]{36}$/i);
      expect(envelope.eventType).toBe('booking.confirmed');
      expect(envelope.schemaVersion).toBe(1);
      expect(envelope.aggregateType).toBe('BOOKING');
      expect(envelope.aggregateId).toBe('book-1');
      expect(envelope.sequence).toBe(3);
      expect(envelope.payload).toEqual({ bookingId: 'book-1', status: 'CONFIRMED' });
    });
  });
});
