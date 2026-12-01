import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { API_SERVICE_NAME, type HealthCheckResponse } from '@scenovix/shared';

import { Public } from '../../common/decorators/public.decorator';
import { DatabaseService } from '../../database/database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Public()
  @Get()
  getHealth(): HealthCheckResponse {
    return {
      success: true,
      service: API_SERVICE_NAME,
      status: 'healthy',
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get('ready')
  async getReadiness() {
    try {
      await this.databaseService.checkHealth();
      return {
        success: true,
        service: API_SERVICE_NAME,
        status: 'ready',
        checks: { database: 'up' },
        timestamp: new Date().toISOString(),
      };
    } catch {
      throw new ServiceUnavailableException({
        success: false,
        service: API_SERVICE_NAME,
        status: 'degraded',
        checks: { database: 'down' },
        timestamp: new Date().toISOString(),
      });
    }
  }
}
