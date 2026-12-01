import { Injectable, Logger } from '@nestjs/common';
import { and, branchEmployees, eq } from '@scenovix/database';
import type { Socket } from 'socket.io';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { JwtTokenService } from '../auth/jwt-token.service';
import { SessionsService } from '../sessions/sessions.service';
import { UsersService } from '../users/users.service';
import { RealtimeConnectionRegistry } from './realtime-connection-registry.service';

export interface SocketAuthResult {
  user: AuthenticatedUserContext;
  assignedBranchIds: string[];
}

@Injectable()
export class RealtimeAuthenticationService {
  private readonly logger = new Logger(RealtimeAuthenticationService.name);

  constructor(
    private readonly jwtTokenService: JwtTokenService,
    private readonly sessionsService: SessionsService,
    private readonly usersService: UsersService,
    private readonly databaseService: DatabaseService,
    private readonly connectionRegistry: RealtimeConnectionRegistry,
  ) {}

  /**
   * Extracts bearer credentials ONLY from handshake.auth or Authorization header.
   * Explicitly forbids query-string tokens to prevent credential leakage in access logs.
   */
  extractHandshakeToken(client: Socket): string | null {
    if (client.handshake.query?.token !== undefined) {
      throw new Error('Access tokens in query strings are forbidden.');
    }

    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim().length > 0) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }

    const headerAuth = client.handshake.headers?.authorization;
    if (typeof headerAuth === 'string' && headerAuth.toLowerCase().startsWith('bearer ')) {
      return headerAuth.slice(7).trim();
    }

    return null;
  }

  async authenticateClient(client: Socket): Promise<SocketAuthResult> {
    const token = this.extractHandshakeToken(client);
    if (!token) {
      throw new Error('Authentication token is required.');
    }

    const payload = await this.jwtTokenService.verifyAccessToken(token);
    const activeSession = await this.sessionsService.getActiveSession(
      payload.sessionId,
      payload.sub,
    );
    if (!activeSession) {
      throw new Error('Session is expired or revoked.');
    }

    const user = await this.usersService.findAuthContextById(
      payload.sub,
      payload.sessionId,
      activeSession.portal,
    );

    if (!user || user.status !== 'ACTIVE' || user.tokenVersion !== payload.tokenVersion) {
      throw new Error('Account inactive or token invalidated.');
    }

    const db = this.databaseService.getClient();
    const activeAssignments = await db
      .select({ branchId: branchEmployees.branchId })
      .from(branchEmployees)
      .where(
        and(eq(branchEmployees.userId, user.id), eq(branchEmployees.employeeStatus, 'ACTIVE')),
      );

    return {
      user,
      assignedBranchIds: activeAssignments.map((a) => a.branchId),
    };
  }

  /**
   * Revalidates live sockets against active session and account status, disconnecting
   * any socket whose session was revoked or user deactivated out-of-band.
   */
  async revalidateLiveConnections(): Promise<number> {
    const activeConnections = this.connectionRegistry.getAllActiveConnections();
    let evicted = 0;

    for (const conn of activeConnections) {
      try {
        const session = await this.sessionsService.getActiveSession(conn.sessionId, conn.userId);
        if (!session) {
          evicted += this.connectionRegistry.disconnectSession(
            conn.sessionId,
            'Session expired or revoked.',
          );
          continue;
        }

        const user = await this.usersService.findAuthContextById(
          conn.userId,
          conn.sessionId,
          session.portal,
        );
        if (!user || user.status !== 'ACTIVE') {
          evicted += this.connectionRegistry.disconnectUser(
            conn.userId,
            'User account deactivated.',
          );
        }
      } catch (err) {
        this.logger.warn(
          `Socket revalidation check skipped due to transient error: ${
            err instanceof Error ? err.message : 'unknown'
          }`,
        );
      }
    }

    return evicted;
  }
}
