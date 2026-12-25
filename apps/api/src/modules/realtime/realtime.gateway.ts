import { Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  wsGenericSubscribeRoomSchema,
  wsHeartbeatSchema,
  wsShowtimeRoomSchema,
  wsSubscribeAdminSchema,
  wsSubscribeBookingSchema,
  wsSubscribeBranchSchema,
} from '@scenovix/shared';
import type { Server, Socket } from 'socket.io';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { SeatAvailabilityService } from '../inventory/seat-availability.service';
import { REALTIME_NAMESPACES, RealtimeRoomBuilder, WORKSPACE_WS_CORS } from './realtime.constants';
import { RealtimeAuthenticationService } from './realtime-authentication.service';
import { RealtimeAuthorizationService } from './realtime-authorization.service';
import { RealtimeConnectionRegistry } from './realtime-connection-registry.service';
import { RealtimeEventPublisher } from './realtime-event-publisher.service';
import { RealtimeRedisService } from './realtime-redis.service';
import { RealtimeRoomManager } from './realtime-room-manager.service';

interface UnifiedSocketData {
  user?: AuthenticatedUserContext;
  msgWindowStart?: number;
  msgCount?: number;
}

const RATE_WINDOW_MS = 10_000;
const RATE_MAX_MESSAGES = 45;

@WebSocketGateway({
  namespace: REALTIME_NAMESPACES.UNIFIED,
  cors: WORKSPACE_WS_CORS,
})
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);
  private revalidationTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly authService: RealtimeAuthenticationService,
    private readonly authorizationService: RealtimeAuthorizationService,
    private readonly roomManager: RealtimeRoomManager,
    private readonly connectionRegistry: RealtimeConnectionRegistry,
    private readonly eventPublisher: RealtimeEventPublisher,
    private readonly redisService: RealtimeRedisService,
    private readonly seatAvailabilityService: SeatAvailabilityService,
  ) {}

  onModuleInit(): void {
    if (
      process.env.NODE_ENV === 'test' &&
      process.env.ENABLE_SOCKET_REVALIDATION_IN_TEST !== 'true'
    ) {
      return;
    }
    this.revalidationTimer = setInterval(() => {
      void this.authService.revalidateLiveConnections().catch((err) => {
        this.logger.warn(
          `Socket session revalidation failed: ${err instanceof Error ? err.message : 'unknown'}`,
        );
      });
    }, 60_000);
    this.revalidationTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.revalidationTimer) {
      clearInterval(this.revalidationTimer);
      this.revalidationTimer = null;
    }
    if (this.server && typeof this.server.close === 'function') {
      await Promise.race([
        new Promise<void>((resolve) => {
          this.server.close(() => resolve());
        }),
        new Promise<void>((resolve) => setTimeout(resolve, 2500)),
      ]);
    }
  }

  afterInit(server: Server): void {
    this.eventPublisher.registerServerTarget(server);
    void this.redisService.attachAdapterToServer(server);
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const auth = await this.authService.authenticateClient(client);
      (client.data as UnifiedSocketData).user = auth.user;

      this.connectionRegistry.registerConnection({
        socket: client,
        namespace: REALTIME_NAMESPACES.UNIFIED,
        user: auth.user,
        assignedBranchIds: auth.assignedBranchIds,
      });

      const joinedRooms = await this.roomManager.autoJoinDefaultRooms(
        client,
        auth.user,
        auth.assignedBranchIds,
      );
      client.emit('realtime.ready', {
        userId: auth.user.id,
        portal: auth.user.portal,
        rooms: joinedRooms,
        serverTime: new Date().toISOString(),
      });
    } catch (error) {
      this.connectionRegistry.recordConnectionFailure();
      const message = error instanceof Error ? error.message : 'Unauthorized WebSocket connection.';
      this.logger.warn(`Rejected unified WebSocket connection: ${message}`);
      client.emit('auth.error', { message });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.connectionRegistry.unregisterConnection(client.id);
  }

  private checkFloodLimit(client: Socket): boolean {
    const data = client.data as UnifiedSocketData;
    const now = Date.now();
    if (!data.msgWindowStart || now - data.msgWindowStart > RATE_WINDOW_MS) {
      data.msgWindowStart = now;
      data.msgCount = 1;
      return true;
    }
    data.msgCount = (data.msgCount ?? 0) + 1;
    return data.msgCount <= RATE_MAX_MESSAGES;
  }

  private getAuthenticatedUser(client: Socket): AuthenticatedUserContext | null {
    return (client.data as UnifiedSocketData).user ?? null;
  }

  @SubscribeMessage('realtime.heartbeat')
  handleHeartbeat(@ConnectedSocket() client: Socket, @MessageBody() rawBody: unknown) {
    const user = this.getAuthenticatedUser(client);
    if (!user) return { ok: false, error: 'UNAUTHORIZED' };
    if (!this.checkFloodLimit(client)) return { ok: false, error: 'RATE_LIMITED' };

    const parsed = wsHeartbeatSchema.safeParse(rawBody ?? {});
    if (!parsed.success) return { ok: false, error: 'INVALID_PAYLOAD' };

    this.connectionRegistry.touchHeartbeat(client.id, parsed.data.surface);
    return { ok: true, serverTime: new Date().toISOString() };
  }

  @SubscribeMessage('showtime.subscribe')
  async handleShowtimeSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() rawBody: unknown,
  ) {
    const user = this.getAuthenticatedUser(client);
    if (!user) return { ok: false, error: 'UNAUTHORIZED', message: 'Not authenticated.' };
    if (!this.checkFloodLimit(client)) return { ok: false, error: 'RATE_LIMITED' };

    const parsed = wsShowtimeRoomSchema.safeParse(rawBody);
    if (!parsed.success) {
      return {
        ok: false,
        error: 'INVALID_SEAT_SELECTION',
        message: 'Valid showtimeId is required.',
      };
    }

    const authz = await this.authorizationService.authorizeShowtimeRoom(
      user,
      parsed.data.showtimeId,
    );
    if (!authz.allowed) {
      return { ok: false, error: authz.errorCode, message: authz.message };
    }

    await client.join(authz.room);
    const snapshot = authz.isStaffOrAdmin
      ? await this.seatAvailabilityService.getOperationalShowtimeSeatMap(parsed.data.showtimeId)
      : await this.seatAvailabilityService.getPublicShowtimeSeatMap(parsed.data.showtimeId);

    client.emit('seat.inventory.snapshot', snapshot);
    return { ok: true, room: authz.room, inventoryVersion: snapshot.showtime.inventoryVersion };
  }

  @SubscribeMessage('showtime.unsubscribe')
  async handleShowtimeUnsubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() rawBody: unknown,
  ) {
    const parsed = wsShowtimeRoomSchema.safeParse(rawBody);
    if (!parsed.success) return { ok: false, error: 'INVALID_SEAT_SELECTION' };
    const room = RealtimeRoomBuilder.showtime(parsed.data.showtimeId);
    await client.leave(room);
    return { ok: true, room };
  }

  @SubscribeMessage('branch.subscribe')
  async handleBranchSubscribe(@ConnectedSocket() client: Socket, @MessageBody() rawBody: unknown) {
    const user = this.getAuthenticatedUser(client);
    if (!user) return { ok: false, error: 'UNAUTHORIZED', message: 'Not authenticated.' };
    if (!this.checkFloodLimit(client)) return { ok: false, error: 'RATE_LIMITED' };

    const parsed = wsSubscribeBranchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return { ok: false, error: 'INVALID_BRANCH', message: 'Valid branchId is required.' };
    }

    const authz = await this.authorizationService.authorizeBranchRoom(user, parsed.data.branchId);
    if (!authz.allowed) {
      return { ok: false, error: authz.errorCode, message: authz.message };
    }

    await client.join(authz.room);
    return { ok: true, room: authz.room };
  }

  @SubscribeMessage('branch.unsubscribe')
  async handleBranchUnsubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() rawBody: unknown,
  ) {
    const parsed = wsSubscribeBranchSchema.safeParse(rawBody);
    if (!parsed.success) return { ok: false, error: 'INVALID_BRANCH' };
    const room = RealtimeRoomBuilder.branch(parsed.data.branchId);
    await client.leave(room);
    return { ok: true, room };
  }

  @SubscribeMessage('booking.subscribe')
  async handleBookingSubscribe(@ConnectedSocket() client: Socket, @MessageBody() rawBody: unknown) {
    const user = this.getAuthenticatedUser(client);
    if (!user) return { ok: false, error: 'UNAUTHORIZED', message: 'Not authenticated.' };
    if (!this.checkFloodLimit(client)) return { ok: false, error: 'RATE_LIMITED' };

    const parsed = wsSubscribeBookingSchema.safeParse(rawBody);
    if (!parsed.success) {
      return { ok: false, error: 'INVALID_BOOKING', message: 'Valid bookingId is required.' };
    }

    const authz = await this.authorizationService.authorizeBookingRoom(user, parsed.data.bookingId);
    if (!authz.allowed) {
      return { ok: false, error: authz.errorCode, message: authz.message };
    }

    await client.join(authz.room);
    return { ok: true, room: authz.room };
  }

  @SubscribeMessage('booking.unsubscribe')
  async handleBookingUnsubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() rawBody: unknown,
  ) {
    const parsed = wsSubscribeBookingSchema.safeParse(rawBody);
    if (!parsed.success) return { ok: false, error: 'INVALID_BOOKING' };
    const room = RealtimeRoomBuilder.booking(parsed.data.bookingId);
    await client.leave(room);
    return { ok: true, room };
  }

  @SubscribeMessage('admin.subscribe')
  async handleAdminSubscribe(@ConnectedSocket() client: Socket, @MessageBody() rawBody: unknown) {
    const user = this.getAuthenticatedUser(client);
    if (!user) return { ok: false, error: 'UNAUTHORIZED', message: 'Not authenticated.' };
    if (!this.checkFloodLimit(client)) return { ok: false, error: 'RATE_LIMITED' };

    const parsed = wsSubscribeAdminSchema.safeParse(rawBody ?? {});
    if (!parsed.success) return { ok: false, error: 'INVALID_PAYLOAD' };

    const authz = await this.authorizationService.authorizeAdminGlobalRoom(user);
    if (!authz.allowed) {
      return { ok: false, error: authz.errorCode, message: authz.message };
    }

    await client.join(authz.room);
    return { ok: true, room: authz.room };
  }

  @SubscribeMessage('admin.unsubscribe')
  async handleAdminUnsubscribe(@ConnectedSocket() client: Socket) {
    const room = RealtimeRoomBuilder.adminGlobal();
    await client.leave(room);
    return { ok: true, room };
  }

  @SubscribeMessage('room.subscribe')
  async handleGenericRoomSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() rawBody: unknown,
  ) {
    const user = this.getAuthenticatedUser(client);
    if (!user) return { ok: false, error: 'UNAUTHORIZED', message: 'Not authenticated.' };
    if (!this.checkFloodLimit(client)) return { ok: false, error: 'RATE_LIMITED' };

    const parsed = wsGenericSubscribeRoomSchema.safeParse(rawBody);
    if (!parsed.success) {
      return { ok: false, error: 'INVALID_ROOM', message: 'Room name format is rejected.' };
    }

    const authz = await this.roomManager.joinRoomIfAuthorized(client, user, parsed.data.room);
    if (!authz.allowed) {
      return { ok: false, error: authz.errorCode, message: authz.message };
    }
    return { ok: true, room: authz.room };
  }

  @SubscribeMessage('room.unsubscribe')
  async handleGenericRoomUnsubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() rawBody: unknown,
  ) {
    const parsed = wsGenericSubscribeRoomSchema.safeParse(rawBody);
    if (!parsed.success) {
      return { ok: false, error: 'INVALID_ROOM', message: 'Room name format is rejected.' };
    }
    await this.roomManager.leaveRoom(client, parsed.data.room);
    return { ok: true, room: parsed.data.room };
  }

  @SubscribeMessage('realtime.subscribe')
  async handleBatchSubscribe(@ConnectedSocket() client: Socket, @MessageBody() rawBody: unknown) {
    const user = this.getAuthenticatedUser(client);
    if (!user) return { ok: false, error: 'UNAUTHORIZED', message: 'Not authenticated.' };
    if (!this.checkFloodLimit(client)) return { ok: false, error: 'RATE_LIMITED' };

    const roomsInput =
      rawBody &&
      typeof rawBody === 'object' &&
      Array.isArray((rawBody as { rooms?: unknown }).rooms)
        ? (rawBody as { rooms: unknown[] }).rooms.slice(0, 25)
        : [];
    if (roomsInput.length === 0) {
      return { ok: false, error: 'INVALID_ROOM', message: 'At least one room is required.' };
    }

    const joined: string[] = [];
    const rejected: Array<{ room: string; errorCode?: string; message?: string }> = [];

    for (const candidate of roomsInput) {
      const parsed = wsGenericSubscribeRoomSchema.safeParse({ room: candidate });
      if (!parsed.success) {
        rejected.push({
          room: String(candidate ?? ''),
          errorCode: 'INVALID_ROOM',
          message: 'Room name format is rejected.',
        });
        continue;
      }
      const authz = await this.roomManager.joinRoomIfAuthorized(client, user, parsed.data.room);
      if (authz.allowed) {
        joined.push(authz.room);
      } else {
        rejected.push({
          room: parsed.data.room,
          errorCode: authz.errorCode,
          message: authz.message,
        });
      }
    }

    return {
      ok: rejected.length === 0,
      joined,
      rejected,
    };
  }

  @SubscribeMessage('realtime.unsubscribe')
  async handleBatchUnsubscribe(@ConnectedSocket() client: Socket, @MessageBody() rawBody: unknown) {
    const roomsInput =
      rawBody &&
      typeof rawBody === 'object' &&
      Array.isArray((rawBody as { rooms?: unknown }).rooms)
        ? (rawBody as { rooms: unknown[] }).rooms.slice(0, 25)
        : [];
    const left: string[] = [];
    for (const candidate of roomsInput) {
      const parsed = wsGenericSubscribeRoomSchema.safeParse({ room: candidate });
      if (parsed.success) {
        await this.roomManager.leaveRoom(client, parsed.data.room);
        left.push(parsed.data.room);
      }
    }
    return { ok: true, left };
  }

  // Reject any attempt by clients to forge trusted server domain events directly via sockets.
  // Note: each event needs its own @SubscribeMessage handler — stacked decorators on one
  // method overwrite each other's metadata, so only the last event name would be registered.
  @SubscribeMessage('payment.confirmed')
  handleUntrustedPaymentConfirmed() {
    return this.rejectUntrustedClientMutation();
  }

  @SubscribeMessage('booking.confirmed')
  handleUntrustedBookingConfirmed() {
    return this.rejectUntrustedClientMutation();
  }

  @SubscribeMessage('seat.sold')
  handleUntrustedSeatSold() {
    return this.rejectUntrustedClientMutation();
  }

  @SubscribeMessage('ticket.checked_in')
  handleUntrustedTicketCheckedIn() {
    return this.rejectUntrustedClientMutation();
  }

  private rejectUntrustedClientMutation() {
    return {
      ok: false,
      error: 'UNTRUSTED_CLIENT_COMMAND',
      message:
        'Clients cannot mutate authoritative domain state or emit trusted events over Socket.IO.',
    };
  }
}
