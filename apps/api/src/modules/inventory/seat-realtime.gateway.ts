import { Logger } from '@nestjs/common';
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
import { wsShowtimeRoomSchema } from '@scenovix/shared';
import type { Server, Socket } from 'socket.io';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import {
  REALTIME_NAMESPACES,
  RealtimeRoomBuilder,
  WORKSPACE_WS_CORS,
} from '../realtime/realtime.constants';
import { RealtimeAuthenticationService } from '../realtime/realtime-authentication.service';
import { RealtimeAuthorizationService } from '../realtime/realtime-authorization.service';
import { RealtimeConnectionRegistry } from '../realtime/realtime-connection-registry.service';
import { RealtimeRedisService } from '../realtime/realtime-redis.service';
import { SeatAvailabilityService } from './seat-availability.service';
import { SeatRealtimeService } from './seat-realtime.service';

interface SocketAuthData {
  user?: AuthenticatedUserContext;
}

@WebSocketGateway({
  namespace: REALTIME_NAMESPACES.LEGACY_SEATS,
  cors: WORKSPACE_WS_CORS,
})
export class SeatRealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(SeatRealtimeGateway.name);

  constructor(
    private readonly authService: RealtimeAuthenticationService,
    private readonly authorizationService: RealtimeAuthorizationService,
    private readonly connectionRegistry: RealtimeConnectionRegistry,
    private readonly redisService: RealtimeRedisService,
    private readonly seatAvailabilityService: SeatAvailabilityService,
    private readonly seatRealtimeService: SeatRealtimeService,
  ) {}

  afterInit(server: Server): void {
    this.seatRealtimeService.registerServer(server);
    void this.redisService.attachAdapterToServer(server);
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const auth = await this.authService.authenticateClient(client);
      (client.data as SocketAuthData).user = auth.user;
      this.connectionRegistry.registerConnection({
        socket: client,
        namespace: REALTIME_NAMESPACES.LEGACY_SEATS,
        user: auth.user,
        assignedBranchIds: auth.assignedBranchIds,
      });
    } catch (error) {
      this.connectionRegistry.recordConnectionFailure();
      const message = error instanceof Error ? error.message : 'Unauthorized WebSocket connection.';
      this.logger.warn(`Rejected unauthenticated WebSocket client: ${message}`);
      client.emit('auth.error', { message });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.connectionRegistry.unregisterConnection(client.id);
  }

  @SubscribeMessage('showtime.subscribe')
  async handleShowtimeSubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() rawBody: unknown,
  ) {
    const user = (client.data as SocketAuthData).user;
    if (!user) {
      return { ok: false, error: 'UNAUTHORIZED', message: 'Not authenticated.' };
    }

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
      return {
        ok: false,
        error: authz.errorCode,
        message: authz.message,
      };
    }

    await client.join(authz.room);

    const snapshot = authz.isStaffOrAdmin
      ? await this.seatAvailabilityService.getOperationalShowtimeSeatMap(parsed.data.showtimeId)
      : await this.seatAvailabilityService.getPublicShowtimeSeatMap(parsed.data.showtimeId);

    client.emit('seat.inventory.snapshot', snapshot);

    return {
      ok: true,
      room: authz.room,
      inventoryVersion: snapshot.showtime.inventoryVersion,
    };
  }

  @SubscribeMessage('showtime.unsubscribe')
  async handleShowtimeUnsubscribe(
    @ConnectedSocket() client: Socket,
    @MessageBody() rawBody: unknown,
  ) {
    const parsed = wsShowtimeRoomSchema.safeParse(rawBody);
    if (!parsed.success) {
      return { ok: false, error: 'INVALID_SEAT_SELECTION' };
    }
    const room = RealtimeRoomBuilder.showtime(parsed.data.showtimeId);
    await client.leave(room);
    return { ok: true, room };
  }
}
