import { Injectable } from '@nestjs/common';
import { bookings, eq, showtimes } from '@scenovix/database';
import { EMPLOYEE_ROLE_CODES, PermissionCode, RoleCode } from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { BranchAccessService } from '../branch-access/branch-access.service';
import { RealtimeRoomBuilder } from './realtime.constants';

export interface RoomAuthorizationOutcome {
  allowed: boolean;
  room: string;
  errorCode?: string;
  message?: string;
}

@Injectable()
export class RealtimeAuthorizationService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly branchAccessService: BranchAccessService,
  ) {}

  isStaffUser(user: AuthenticatedUserContext): boolean {
    return (
      !user.roles.includes(RoleCode.SuperAdmin) &&
      user.roles.some((r) => EMPLOYEE_ROLE_CODES.includes(r))
    );
  }

  async authorizeUserPrivateRoom(
    user: AuthenticatedUserContext,
    targetUserId: string,
    kind: 'user' | 'notification' = 'user',
  ): Promise<RoomAuthorizationOutcome> {
    const room =
      kind === 'notification'
        ? RealtimeRoomBuilder.notification(targetUserId)
        : RealtimeRoomBuilder.user(targetUserId);

    if (user.id !== targetUserId) {
      return {
        allowed: false,
        room,
        errorCode: 'FORBIDDEN_USER_ROOM',
        message: 'Cannot subscribe to another user private room.',
      };
    }

    return { allowed: true, room };
  }

  async authorizeAdminGlobalRoom(
    user: AuthenticatedUserContext,
  ): Promise<RoomAuthorizationOutcome> {
    const room = RealtimeRoomBuilder.adminGlobal();
    if (!user.roles.includes(RoleCode.SuperAdmin)) {
      return {
        allowed: false,
        room,
        errorCode: 'FORBIDDEN_ADMIN_ROOM',
        message: 'Super Admin privileges required for global realtime stream.',
      };
    }
    return { allowed: true, room };
  }

  async authorizeBranchRoom(
    user: AuthenticatedUserContext,
    branchId: string,
  ): Promise<RoomAuthorizationOutcome> {
    const room = RealtimeRoomBuilder.branch(branchId);
    const isSuperAdmin = user.roles.includes(RoleCode.SuperAdmin);

    if (!isSuperAdmin && !this.isStaffUser(user)) {
      return {
        allowed: false,
        room,
        errorCode: 'FORBIDDEN_BRANCH_ROOM',
        message: 'Employee or Super Admin role required for branch operational streams.',
      };
    }

    const hasBranchAccess = await this.branchAccessService.verifyUserBranchAccess(
      user.id,
      branchId,
    );
    if (!hasBranchAccess) {
      return {
        allowed: false,
        room,
        errorCode: 'BRANCH_ACCESS_DENIED',
        message: 'Not authorized to subscribe to another branch stream.',
      };
    }

    return { allowed: true, room };
  }

  async authorizeBookingRoom(
    user: AuthenticatedUserContext,
    bookingId: string,
  ): Promise<RoomAuthorizationOutcome> {
    const room = RealtimeRoomBuilder.booking(bookingId);
    const db = this.databaseService.getClient();
    const [bookingRow] = await db
      .select({
        id: bookings.id,
        customerId: bookings.customerId,
        branchId: bookings.branchId,
      })
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!bookingRow) {
      return {
        allowed: false,
        room,
        errorCode: 'BOOKING_NOT_FOUND',
        message: 'Booking not found.',
      };
    }

    if (user.roles.includes(RoleCode.SuperAdmin) || bookingRow.customerId === user.id) {
      return { allowed: true, room };
    }

    if (this.isStaffUser(user) && user.permissions.includes(PermissionCode.BookingView)) {
      const hasAccess = await this.branchAccessService.verifyUserBranchAccess(
        user.id,
        bookingRow.branchId,
      );
      if (hasAccess) {
        return { allowed: true, room };
      }
    }

    return {
      allowed: false,
      room,
      errorCode: 'BOOKING_NOT_OWNED',
      message: 'Not authorized to subscribe to updates for this booking.',
    };
  }

  async authorizeShowtimeRoom(
    user: AuthenticatedUserContext,
    showtimeId: string,
  ): Promise<RoomAuthorizationOutcome & { isStaffOrAdmin?: boolean }> {
    const room = RealtimeRoomBuilder.showtime(showtimeId);
    const db = this.databaseService.getClient();
    const [showtimeRow] = await db
      .select({
        id: showtimes.id,
        branchId: showtimes.branchId,
        status: showtimes.status,
      })
      .from(showtimes)
      .where(eq(showtimes.id, showtimeId))
      .limit(1);

    if (!showtimeRow) {
      return {
        allowed: false,
        room,
        errorCode: 'SHOWTIME_NOT_AVAILABLE',
        message: 'Showtime not found.',
      };
    }

    const isSuperAdmin = user.roles.includes(RoleCode.SuperAdmin);
    const isStaff = this.isStaffUser(user);

    if (isStaff) {
      const hasAccess = await this.branchAccessService.verifyUserBranchAccess(
        user.id,
        showtimeRow.branchId,
      );
      if (!hasAccess) {
        return {
          allowed: false,
          room,
          errorCode: 'BRANCH_ACCESS_DENIED',
          message: 'Not authorized to subscribe to this branch showtime.',
        };
      }
    } else if (!isSuperAdmin && !['PUBLISHED', 'ACTIVE'].includes(showtimeRow.status)) {
      return {
        allowed: false,
        room,
        errorCode: 'SHOWTIME_NOT_AVAILABLE',
        message: 'This showtime room is not open for public subscription.',
      };
    }

    return {
      allowed: true,
      room,
      isStaffOrAdmin: isSuperAdmin || isStaff,
    };
  }

  async authorizeGenericRoomName(
    user: AuthenticatedUserContext,
    room: string,
  ): Promise<RoomAuthorizationOutcome> {
    const [prefix, targetId] = room.split(':');
    if (room === RealtimeRoomBuilder.adminGlobal()) {
      return this.authorizeAdminGlobalRoom(user);
    }
    if (!targetId) {
      return {
        allowed: false,
        room,
        errorCode: 'INVALID_ROOM',
        message: 'Malformed room identifier.',
      };
    }
    if (prefix === 'user') {
      return this.authorizeUserPrivateRoom(user, targetId, 'user');
    }
    if (prefix === 'notification') {
      return this.authorizeUserPrivateRoom(user, targetId, 'notification');
    }
    if (prefix === 'branch') {
      return this.authorizeBranchRoom(user, targetId);
    }
    if (prefix === 'booking') {
      return this.authorizeBookingRoom(user, targetId);
    }
    if (prefix === 'showtime') {
      return this.authorizeShowtimeRoom(user, targetId);
    }

    return {
      allowed: false,
      room,
      errorCode: 'INVALID_ROOM',
      message: 'Room prefix is not permitted.',
    };
  }
}
