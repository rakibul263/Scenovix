import { Injectable, Logger } from '@nestjs/common';
import { RoleCode } from '@scenovix/shared';
import type { Socket } from 'socket.io';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';

export interface TrackedSocketConnection {
  socketId: string;
  namespace: string;
  userId: string;
  sessionId: string;
  portal: string;
  roles: RoleCode[];
  assignedBranchIds: string[];
  surface: 'customer' | 'pos' | 'scanner' | 'admin';
  connectedAt: Date;
  lastHeartbeatAt: Date;
  socket: Socket;
}

@Injectable()
export class RealtimeConnectionRegistry {
  private readonly logger = new Logger(RealtimeConnectionRegistry.name);
  private readonly connections = new Map<string, TrackedSocketConnection>();
  private totalReconnections = 0;
  private connectionFailures = 0;

  registerConnection(params: {
    socket: Socket;
    namespace: string;
    user: AuthenticatedUserContext;
    assignedBranchIds?: string[];
  }): void {
    const now = new Date();
    const surface: TrackedSocketConnection['surface'] = params.user.roles.includes(
      RoleCode.SuperAdmin,
    )
      ? 'admin'
      : params.user.roles.includes(RoleCode.TicketOperator)
        ? 'scanner'
        : params.user.roles.some((r) =>
              [RoleCode.BranchManager, RoleCode.BranchSupervisor, RoleCode.Cashier].includes(r),
            )
          ? 'pos'
          : 'customer';

    const record: TrackedSocketConnection = {
      socketId: params.socket.id,
      namespace: params.namespace,
      userId: params.user.id,
      sessionId: params.user.sessionId,
      portal: params.user.portal,
      roles: params.user.roles,
      assignedBranchIds: params.assignedBranchIds ?? [],
      surface,
      connectedAt: now,
      lastHeartbeatAt: now,
      socket: params.socket,
    };

    if (params.socket.recovered || this.hasActiveUserSocket(params.user.id, params.socket.id)) {
      this.totalReconnections += 1;
    }

    this.connections.set(params.socket.id, record);
  }

  unregisterConnection(socketId: string): void {
    this.connections.delete(socketId);
  }

  touchHeartbeat(socketId: string, surface?: TrackedSocketConnection['surface']): void {
    const conn = this.connections.get(socketId);
    if (!conn) return;
    conn.lastHeartbeatAt = new Date();
    if (surface) {
      conn.surface = surface;
    }
  }

  recordConnectionFailure(): void {
    this.connectionFailures += 1;
  }

  disconnectSession(sessionId: string, reason = 'Session has been revoked.'): number {
    let disconnected = 0;
    for (const conn of this.connections.values()) {
      if (conn.sessionId === sessionId) {
        conn.socket.emit('session.revoked', { reason, sessionId });
        conn.socket.emit('auth.error', { message: reason });
        conn.socket.disconnect(true);
        this.connections.delete(conn.socketId);
        disconnected += 1;
      }
    }
    if (disconnected > 0) {
      this.logger.log(`Disconnected ${disconnected} socket(s) for revoked session ${sessionId}.`);
    }
    return disconnected;
  }

  disconnectUser(userId: string, reason = 'User access was revoked or deactivated.'): number {
    let disconnected = 0;
    for (const conn of this.connections.values()) {
      if (conn.userId === userId) {
        conn.socket.emit('session.revoked', { reason, userId });
        conn.socket.emit('auth.error', { message: reason });
        conn.socket.disconnect(true);
        this.connections.delete(conn.socketId);
        disconnected += 1;
      }
    }
    if (disconnected > 0) {
      this.logger.log(`Disconnected ${disconnected} socket(s) for user ${userId}.`);
    }
    return disconnected;
  }

  getAllActiveConnections(): TrackedSocketConnection[] {
    return Array.from(this.connections.values());
  }

  getConnectionStats() {
    let customerSockets = 0;
    let employeeSockets = 0;
    let adminSockets = 0;

    for (const conn of this.connections.values()) {
      if (conn.surface === 'admin') {
        adminSockets += 1;
      } else if (conn.surface === 'pos' || conn.surface === 'scanner') {
        employeeSockets += 1;
      } else {
        customerSockets += 1;
      }
    }

    return {
      totalActive: this.connections.size,
      customerSockets,
      employeeSockets,
      adminSockets,
      totalReconnections: this.totalReconnections,
      connectionFailures: this.connectionFailures,
    };
  }

  private hasActiveUserSocket(userId: string, excludeSocketId: string): boolean {
    for (const conn of this.connections.values()) {
      if (conn.userId === userId && conn.socketId !== excludeSocketId) {
        return true;
      }
    }
    return false;
  }
}
