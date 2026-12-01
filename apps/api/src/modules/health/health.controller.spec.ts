import { ServiceUnavailableException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';

import { DatabaseService } from '../../database/database.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let healthController: HealthController;
  let dbOnline = true;

  beforeEach(async () => {
    dbOnline = true;
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: DatabaseService,
          useValue: {
            checkHealth: async () => {
              if (!dbOnline) {
                throw new Error('DB offline');
              }
              return true;
            },
          },
        },
      ],
    }).compile();

    healthController = moduleRef.get<HealthController>(HealthController);
  });

  it('should return a healthy status payload', () => {
    const result = healthController.getHealth();

    expect(result.success).toBe(true);
    expect(result.service).toBe('scenovix-api');
    expect(result.status).toBe('healthy');
    expect(typeof result.timestamp).toBe('string');
  });

  it('should return ready when database health probe succeeds and 503 when unavailable', async () => {
    const ready = await healthController.getReadiness();
    expect(ready.status).toBe('ready');
    expect(ready.checks.database).toBe('up');

    dbOnline = false;
    await expect(healthController.getReadiness()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
