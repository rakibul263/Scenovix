import { Injectable } from '@nestjs/common';
import { type AdminShowtimeSummaryDto, PermissionCode, RoleCode } from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../../common/interfaces/request-context.interface';
import { ShowtimeCalendarQueryDto } from '../showtimes/dto/showtimes.dto';
import { ShowtimesService } from '../showtimes/showtimes.service';

@Injectable()
export class ShowtimeCalendarService {
  constructor(private readonly showtimesService: ShowtimesService) {}

  async getCalendar(
    query: ShowtimeCalendarQueryDto,
    actor: AuthenticatedUserContext,
  ): Promise<{
    view: 'day' | 'week' | 'month';
    rangeStart: string;
    rangeEnd: string;
    items: AdminShowtimeSummaryDto[];
  }> {
    const view = query.view ?? 'week';
    const { fromIso, toIso } = this.computeRange(view, query.date, query.from, query.to);

    const response = await this.showtimesService.listShowtimes(
      {
        page: 1,
        limit: 100,
        branchId: query.branchId,
        cinemaId: query.cinemaId,
        screenId: query.screenId,
        movieId: query.movieId,
        status: query.status,
        from: fromIso,
        to: toIso,
        sortOrder: 'asc',
      },
      actor,
    );

    return {
      view,
      rangeStart: fromIso,
      rangeEnd: toIso,
      items: response.items,
    };
  }

  private computeRange(
    view: 'day' | 'week' | 'month',
    anchorDate?: string,
    explicitFrom?: string,
    explicitTo?: string,
  ): { fromIso: string; toIso: string } {
    if (explicitFrom && explicitTo) {
      return { fromIso: explicitFrom, toIso: explicitTo };
    }

    const base = anchorDate ? new Date(`${anchorDate}T00:00:00.000Z`) : new Date();
    const start = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()));

    if (view === 'day') {
      const end = new Date(start.getTime() + 24 * 60 * 60_000 - 1);
      // Buffer +-14 hours around UTC day boundary so cross-timezone branch days stay covered cleanly.
      return {
        fromIso: new Date(start.getTime() - 14 * 60 * 60_000).toISOString(),
        toIso: new Date(end.getTime() + 14 * 60 * 60_000).toISOString(),
      };
    }

    if (view === 'month') {
      const monthStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
      const monthEnd = new Date(
        Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0, 23, 59, 59, 999),
      );
      return {
        fromIso: new Date(monthStart.getTime() - 14 * 60 * 60_000).toISOString(),
        toIso: new Date(monthEnd.getTime() + 14 * 60 * 60_000).toISOString(),
      };
    }

    const dayOfWeek = start.getUTCDay();
    const weekStart = new Date(start.getTime() - dayOfWeek * 24 * 60 * 60_000);
    const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60_000 - 1);
    return {
      fromIso: new Date(weekStart.getTime() - 14 * 60 * 60_000).toISOString(),
      toIso: new Date(weekEnd.getTime() + 14 * 60 * 60_000).toISOString(),
    };
  }
}

export const SHOWTIME_CALENDAR_META = {
  roles: [RoleCode.SuperAdmin, RoleCode.BranchManager],
  permission: PermissionCode.CinemaView,
};
