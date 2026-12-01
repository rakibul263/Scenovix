import { randomUUID } from 'node:crypto';

import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';

import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { AppLoggerService } from './common/logger/app-logger.service';
import { requestContextStorage } from './common/request-context.storage';
import type { AppConfiguration } from './config/app.config';

const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;

async function bootstrap(): Promise<void> {
  const logger = new AppLoggerService();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger,
    bufferLogs: true,
  });

  app.set('trust proxy', 1);

  app.use((req: Request, res: Response, next: NextFunction) => {
    const rawHeaderId = req.get('x-request-id')?.trim();
    const requestId =
      rawHeaderId && SAFE_REQUEST_ID_PATTERN.test(rawHeaderId) ? rawHeaderId : randomUUID();
    res.setHeader('X-Request-Id', requestId);
    requestContextStorage.run({ requestId }, () => next());
  });

  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { extended: true, limit: '1mb' });

  const configService = app.get(ConfigService);
  const config = configService.getOrThrow<AppConfiguration>('app');

  app.use(helmet());
  app.use(cookieParser());

  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'Idempotency-Key',
      'X-Request-Id',
    ],
  });

  app.setGlobalPrefix(config.apiPrefix);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  const server = await app.listen(config.port);
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  logger.log(
    `${config.serviceName} listening on ${config.apiUrl}/${config.apiPrefix} (${config.environment})`,
    'Bootstrap',
  );
}

void bootstrap();
