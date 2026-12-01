export type RealtimeOutboxStatusValue =
  'PENDING' | 'PROCESSING' | 'DELIVERED' | 'FAILED' | 'DEAD_LETTER';

export type RealtimeAggregateType =
  | 'SHOWTIME'
  | 'BOOKING'
  | 'PAYMENT'
  | 'POS_SHIFT'
  | 'POS_SALE'
  | 'POS_RECEIPT'
  | 'TICKET'
  | 'BRANCH'
  | 'EMPLOYEE'
  | 'MOVIE'
  | 'NOTIFICATION'
  | 'SYSTEM';

export type ScenovixRealtimeEventType =
  // Seat Inventory
  | 'seat.hold.created'
  | 'seat.hold.expired'
  | 'seat.hold.released'
  | 'seat.held'
  | 'seat.released'
  | 'seat.sold'
  | 'seat.blocked'
  | 'seat.unblocked'
  | 'seat.inventory.updated'
  | 'seat.availability.updated'
  // Booking
  | 'booking.created'
  | 'booking.confirmed'
  | 'booking.cancelled'
  | 'booking.expired'
  | 'booking.refund.updated'
  // Payment
  | 'payment.pending'
  | 'payment.confirmed'
  | 'payment.failed'
  | 'payment.refund.updated'
  // POS
  | 'pos.sale.completed'
  | 'pos.sale.cancelled'
  | 'pos.sale.refunded'
  | 'pos.shift.opened'
  | 'pos.shift.closed'
  | 'pos.cash.reconciled'
  | 'pos.sale.created'
  | 'pos.shift.updated'
  | 'pos.receipt.printed'
  | 'pos.reconciliation.updated'
  // Ticket & Check-in
  | 'ticket.issued'
  | 'ticket.cancelled'
  | 'ticket.checked_in'
  | 'ticket.scan.rejected'
  // Administrative
  | 'branch.created'
  | 'branch.updated'
  | 'branch.status.changed'
  | 'employee.created'
  | 'employee.updated'
  | 'employee.deactivated'
  | 'showtime.created'
  | 'showtime.updated'
  | 'showtime.cancelled'
  | 'movie.published'
  | 'movie.unpublished'
  // Notifications & Connection
  | 'notification.created'
  | 'notification.read'
  | 'notification.all_read'
  | 'realtime.presence.updated'
  | 'session.revoked';

export interface RealtimeEventEnvelope<TPayload = Record<string, unknown>> {
  eventId: string;
  eventType: ScenovixRealtimeEventType | string;
  schemaVersion: number;
  timestamp: string;
  aggregateType: RealtimeAggregateType;
  aggregateId: string;
  branchId: string | null;
  showtimeId: string | null;
  sequence: number | null;
  correlationId: string | null;
  payload: TPayload;
}

export interface RealtimePresenceSummaryDto {
  totalActiveSockets: number;
  uniqueUsersOnline: number;
  customerUsersOnline: number;
  employeeUsersOnline: number;
  adminUsersOnline: number;
  activeScannerSockets: number;
  branchStaffCounts: Record<string, number>;
  updatedAt: string;
}

export interface RealtimeOutboxEventDto {
  id: string;
  eventType: string;
  schemaVersion: number;
  aggregateType: string;
  aggregateId: string;
  sequenceNumber: number | null;
  branchId: string | null;
  showtimeId: string | null;
  status: RealtimeOutboxStatusValue;
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  deliveredAt: string | null;
  failedAt: string | null;
  lastError: string | null;
  correlationId: string | null;
  createdAt: string;
}

export interface RealtimeObservabilitySnapshotDto {
  connections: {
    totalActive: number;
    customerSockets: number;
    employeeSockets: number;
    adminSockets: number;
    totalReconnections: number;
    connectionFailures: number;
  };
  presence: RealtimePresenceSummaryDto;
  outbox: {
    pendingCount: number;
    processingCount: number;
    deliveredCount: number;
    failedCount: number;
    deadLetterCount: number;
    oldestPendingAgeSeconds: number | null;
    workerRunning: boolean;
  };
  redis: {
    configured: boolean;
    status: 'NOT_CONFIGURED' | 'CONNECTED' | 'DEGRADED';
    mode: 'single-instance' | 'redis-pubsub';
    errorMessage: string | null;
  };
  notifications: {
    failedDeliveryCount: number;
    emailTransportConfigured: boolean;
  };
}
