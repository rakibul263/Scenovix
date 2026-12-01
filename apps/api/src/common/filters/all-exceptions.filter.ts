import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiErrorResponse } from '@scenovix/shared';
import type { Request, Response } from 'express';

import { getCurrentRequestId } from '../request-context.storage';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const statusCode =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const { error, message } = this.extractErrorDetails(exception, statusCode);
    const requestId = getCurrentRequestId();

    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const stack = exception instanceof Error ? exception.stack : undefined;
      this.logger.error(
        `${requestId ? `[req=${requestId}] ` : ''}${request.method} ${request.url} -> ${statusCode}`,
        stack,
      );
    }

    const payload: ApiErrorResponse = {
      success: false,
      statusCode,
      error,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    };

    response.status(statusCode).json(payload);
  }

  private extractErrorDetails(
    exception: unknown,
    statusCode: number,
  ): { error: string; message: string | string[] } {
    if (exception instanceof HttpException) {
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        return {
          error: HttpStatus[statusCode] ?? 'HttpException',
          message: exceptionResponse,
        };
      }

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const body = exceptionResponse as Record<string, unknown>;
        const rawMessage = body.message;
        const message =
          typeof rawMessage === 'string' || Array.isArray(rawMessage)
            ? (rawMessage as string | string[])
            : exception.message;
        const error = typeof body.error === 'string' ? body.error : exception.name;
        return { error, message };
      }
    }

    return {
      error: 'Internal Server Error',
      message: 'An unexpected internal error occurred.',
    };
  }
}
