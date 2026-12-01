import { Injectable } from '@nestjs/common';
import { RoleCode } from '@scenovix/shared';
import type { Socket } from 'socket.io';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { RealtimeRoomBuilder } from './realtime.constants';
import {
  RealtimeAuthorizationService,
  type RoomAuthorizationOutcome,
} from './realtime-authorization.service';

@Injectable()
export class RealtimeRoomManager {
  constructor(private readonly authorization: RealtimeAuthorizationService) {}

  async autoJoinDefaultRooms(
    client: Socket,
    user: AuthenticatedUserContext,
    assignedBranchIds: string[] = [],
  ): Promise<string[]> {
    const joined: string[] = [
      RealtimeRoomBuilder.user(user.id),
      RealtimeRoomBuilder.notification(user.id),
    ];
    if (user.roles.includes(RoleCode.SuperAdmin)) {
      joined.push(RealtimeRoomBuilder.adminGlobal());
    } else if (this.authorization.isStaffUser(user)) {
      for (const branchId of assignedBranchIds) {
        joined.push(RealtimeRoomBuilder.branch(branchId));
      }
    }
    await client.join(joined);
    return joined;
  }

  async joinRoomIfAuthorized(
    client: Socket,
    user: AuthenticatedUserContext,
    room: string,
  ): Promise<RoomAuthorizationOutcome> {
    const outcome = await this.authorization.authorizeGenericRoomName(user, room);
    if (outcome.allowed) {
      await client.join(outcome.room);
    }
    return outcome;
  }

  async leaveRoom(client: Socket, room: string): Promise<void> {
    await client.leave(room);
  }
}
