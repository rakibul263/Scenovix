import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { PermissionCode, type RealtimeOutboxStatusValue, RoleCode } from '@scenovix/shared';

import { Permissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { EventOutboxProcessor } from './event-outbox.processor';
import { RealtimeObservabilityService } from './realtime-observability.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/realtime')
export class RealtimeAdminController {
  constructor(
    private readonly observability: RealtimeObservabilityService,
    private readonly outboxProcessor: EventOutboxProcessor,
  ) {}

  @Permissions(PermissionCode.SettingsView)
  @Get('health')
  async getRealtimeHealth() {
    const data = await this.observability.getSnapshot();
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SettingsView)
  @Get('outbox')
  async listOutboxEvents(
    @Query('status') status?: RealtimeOutboxStatusValue,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit ? Number(limit) : undefined;
    const data = await this.outboxProcessor.listOutboxEvents({
      status,
      limit: parsedLimit && Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.SettingsManage)
  @HttpCode(HttpStatus.OK)
  @Post('outbox/:eventId/retry')
  async retryOutboxEvent(@Param('eventId', ParseUUIDPipe) eventId: string) {
    const requeued = await this.outboxProcessor.requeueOutboxEvent(eventId);
    if (!requeued) {
      throw new NotFoundException('Outbox event not found.');
    }
    return {
      success: true,
      data: { requeued: true, eventId },
    };
  }
}
