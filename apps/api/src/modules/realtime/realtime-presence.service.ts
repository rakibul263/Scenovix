import { Injectable } from '@nestjs/common';
import type { RealtimePresenceSummaryDto } from '@scenovix/shared';

import { RealtimeConnectionRegistry } from './realtime-connection-registry.service';

const HEARTBEAT_TTL_MS = 90_000;

@Injectable()
export class RealtimePresenceService {
  constructor(private readonly registry: RealtimeConnectionRegistry) {}

  /**
   * Computes approximate deduplicated presence from live sockets whose heartbeats
   * are still within the operational freshness TTL.
   */
  getApproximatePresence(now = new Date()): RealtimePresenceSummaryDto {
    const cutoff = now.getTime() - HEARTBEAT_TTL_MS;
    const all = this.registry
      .getAllActiveConnections()
      .filter((conn) => conn.lastHeartbeatAt.getTime() >= cutoff);

    const uniqueUsers = new Set<string>();
    const customerUsers = new Set<string>();
    const employeeUsers = new Set<string>();
    const adminUsers = new Set<string>();
    const branchStaffUsers = new Map<string, Set<string>>();
    let activeScannerSockets = 0;

    for (const conn of all) {
      uniqueUsers.add(conn.userId);
      if (conn.surface === 'admin') {
        adminUsers.add(conn.userId);
      } else if (conn.surface === 'pos' || conn.surface === 'scanner') {
        employeeUsers.add(conn.userId);
        if (conn.surface === 'scanner') {
          activeScannerSockets += 1;
        }
        for (const branchId of conn.assignedBranchIds) {
          let set = branchStaffUsers.get(branchId);
          if (!set) {
            set = new Set<string>();
            branchStaffUsers.set(branchId, set);
          }
          set.add(conn.userId);
        }
      } else {
        customerUsers.add(conn.userId);
      }
    }

    const branchStaffCounts: Record<string, number> = {};
    for (const [branchId, set] of branchStaffUsers.entries()) {
      branchStaffCounts[branchId] = set.size;
    }

    return {
      totalActiveSockets: all.length,
      uniqueUsersOnline: uniqueUsers.size,
      customerUsersOnline: customerUsers.size,
      employeeUsersOnline: employeeUsers.size,
      adminUsersOnline: adminUsers.size,
      activeScannerSockets,
      branchStaffCounts,
      updatedAt: now.toISOString(),
    };
  }
}
