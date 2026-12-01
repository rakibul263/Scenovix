import type { RealtimeSeatUpdatePayloadDto, ShowtimeSeatMapResponseDto } from '@scenovix/shared';

export function applyRealtimePatchToSeatMap(
  current: ShowtimeSeatMapResponseDto,
  payload: RealtimeSeatUpdatePayloadDto,
): ShowtimeSeatMapResponseDto {
  const updatesBySeatId = new Map(payload.seats.map((s) => [s.seatId, s]));

  let availableSeats = 0;
  let heldSeats = 0;
  let soldSeats = 0;
  let blockedSeats = 0;
  let unavailableSeats = 0;
  let totalSeats = 0;

  const sections = current.sections.map((sec) => ({
    ...sec,
    rows: sec.rows.map((row) => ({
      ...row,
      seats: row.seats.map((seat) => {
        const patch = updatesBySeatId.get(seat.seatId);
        const nextSeat =
          patch && patch.seatVersion >= seat.version
            ? {
                ...seat,
                state: patch.state,
                holdExpiresAt: patch.expiresAt,
                version: patch.seatVersion,
              }
            : seat;

        totalSeats += 1;
        switch (nextSeat.state) {
          case 'SOLD':
            soldSeats += 1;
            break;
          case 'HELD':
            heldSeats += 1;
            break;
          case 'BLOCKED':
            blockedSeats += 1;
            break;
          case 'UNAVAILABLE':
            unavailableSeats += 1;
            break;
          default:
            availableSeats += 1;
            break;
        }
        return nextSeat;
      }),
    })),
  }));

  return {
    ...current,
    showtime: {
      ...current.showtime,
      inventoryVersion: Math.max(current.showtime.inventoryVersion, payload.eventVersion),
      serverNow: payload.occurredAt ?? current.showtime.serverNow,
    },
    summary: {
      totalSeats,
      availableSeats,
      heldSeats,
      soldSeats,
      blockedSeats,
      unavailableSeats,
    },
    sections,
  };
}
