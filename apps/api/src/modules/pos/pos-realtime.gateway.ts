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
import { wsSubscribeBranchSchema } from '@scenovix/shared';
import type { Server, Socket } from 'socket.io';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { REALTIME_NAMESPACES, WORKSPACE_WS_CORS } from '../realtime/realtime.constants';
import { RealtimeAuthenticationService } from '../realtime/realtime-authentication.service';
import { RealtimeAuthorizationService } from '../realtime/realtime-authorization.service';
import { RealtimeConnectionRegistry } from '../realtime/realtime-connection-registry.service';
import { RealtimeRedisService } from '../realtime/realtime-redis.service';
import { buildBranchPosRoom, PosRealtimeService } from './pos-realtime.service';

interface PosSocketData {
  user?: AuthenticatedUserContext;
}

@WebSocketGateway({
  namespace: REALTIME_NAMESPACES.LEGACY_POS,
  cors: WORKSPACE_WS_CORS,
})
export class PosRealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(PosRealtimeGateway.name);

  constructor(
    private readonly authService: RealtimeAuthenticationService,
    private readonly authorizationService: RealtimeAuthorizationService,
    private readonly connectionRegistry: RealtimeConnectionRegistry,
    private readonly redisService: RealtimeRedisService,
    private readonly posRealtimeService: PosRealtimeService,
  ) {}

  afterInit(server: Server): void {
    this.posRealtimeService.attachServer(server);
    void this.redisService.attachAdapterToServer(server);
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const auth = await this.authService.authenticateClient(client);
      if (
        !auth.user.roles.some((r) =>
          [
            'SUPER_ADMIN',
            'BRANCH_MANAGER',
            'BRANCH_SUPERVISOR',
            'CASHIER',
            'TICKET_OPERATOR',
          ].includes(r),
        )
      ) {
        client.emit('auth.error', { message: 'Unauthorized for POS realtime stream.' });
        client.disconnect(true);
        return;
      }

      (client.data as PosSocketData).user = auth.user;
      this.connectionRegistry.registerConnection({
        socket: client,
        namespace: REALTIME_NAMESPACES.LEGACY_POS,
        user: auth.user,
        assignedBranchIds: auth.assignedBranchIds,
      });
    } catch (error) {
      this.connectionRegistry.recordConnectionFailure();
      const msg = error instanceof Error ? error.message : 'Unauthorized POS WebSocket connection.';
      this.logger.warn(`Rejected unauthenticated POS WebSocket client: ${msg}`);
      client.emit('auth.error', { message: msg });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.connectionRegistry.unregisterConnection(client.id);
  }

  @SubscribeMessage('pos.branch.subscribe')
  async handleSubscribeBranch(@ConnectedSocket() client: Socket, @MessageBody() rawBody: unknown) {
    const user = (client.data as PosSocketData).user;
    if (!user) {
      return { ok: false, error: 'UNAUTHORIZED', message: 'Not authenticated.' };
    }

    const parsed = wsSubscribeBranchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return { ok: false, error: 'INVALID_BRANCH', message: 'Valid branchId is required.' };
    }

    const authz = await this.authorizationService.authorizeBranchRoom(user, parsed.data.branchId);
    if (!authz.allowed) {
      return {
        ok: false,
        error: authz.errorCode,
        message: authz.message,
      };
    }

    await client.join(authz.room);
    return { ok: true, room: authz.room };
  }

  @SubscribeMessage('pos.branch.unsubscribe')
  async handleUnsubscribeBranch(
    @ConnectedSocket() client: Socket,
    @MessageBody() rawBody: unknown,
  ) {
    const parsed = wsSubscribeBranchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return { ok: false, error: 'INVALID_BRANCH' };
    }
    const room = buildBranchPosRoom(parsed.data.branchId);
    await client.leave(room);
    return { ok: true, room };
  }
}
