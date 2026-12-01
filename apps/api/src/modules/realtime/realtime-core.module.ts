import { Global, Module } from '@nestjs/common';

import { EventOutboxProcessor } from './event-outbox.processor';
import { RealtimeConnectionRegistry } from './realtime-connection-registry.service';
import { RealtimeEventPublisher } from './realtime-event-publisher.service';
import { RealtimeObservabilityService } from './realtime-observability.service';
import { RealtimePresenceService } from './realtime-presence.service';
import { RealtimeRedisService } from './realtime-redis.service';

@Global()
@Module({
  providers: [
    RealtimeRedisService,
    RealtimeConnectionRegistry,
    RealtimePresenceService,
    RealtimeEventPublisher,
    EventOutboxProcessor,
    RealtimeObservabilityService,
  ],
  exports: [
    RealtimeRedisService,
    RealtimeConnectionRegistry,
    RealtimePresenceService,
    RealtimeEventPublisher,
    EventOutboxProcessor,
    RealtimeObservabilityService,
  ],
})
export class RealtimeCoreModule {}
