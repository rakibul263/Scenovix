import { registerAs } from '@nestjs/config';
import { API_DEFAULT_PORT, API_DEFAULT_PREFIX, API_SERVICE_NAME } from '@scenovix/shared';

export interface AppConfiguration {
  serviceName: string;
  environment: string;
  port: number;
  apiPrefix: string;
  apiUrl: string;
  corsOrigins: string[];
}

export const appConfig = registerAs('app', (): AppConfiguration => {
  const rawCors = process.env.CORS_ORIGIN ?? 'http://localhost:3000';
  const corsOrigins = rawCors
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return {
    serviceName: API_SERVICE_NAME,
    environment: process.env.NODE_ENV ?? 'development',
    port: Number(process.env.API_PORT ?? API_DEFAULT_PORT),
    apiPrefix: (process.env.API_PREFIX ?? API_DEFAULT_PREFIX).replace(/^\/+|\/+$/g, ''),
    apiUrl: process.env.API_URL ?? `http://localhost:${API_DEFAULT_PORT}`,
    corsOrigins,
  };
});
