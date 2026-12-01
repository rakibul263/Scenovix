import { ConsoleLogger, Injectable } from '@nestjs/common';

import { getCurrentRequestId } from '../request-context.storage';

const ANSI_ESCAPE_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

@Injectable()
export class AppLoggerService extends ConsoleLogger {
  constructor() {
    super('ScenovixAPI', { timestamp: true });
  }

  protected override formatMessage(
    logLevel: 'log' | 'error' | 'warn' | 'debug' | 'verbose' | 'fatal',
    message: unknown,
    pidMessage: string,
    formattedLogLevel: string,
    contextMessage: string,
    timestampDiff: string,
  ): string {
    if (process.env.NODE_ENV === 'production') {
      const requestId = getCurrentRequestId();
      const cleanContext = contextMessage
        .replace(ANSI_ESCAPE_PATTERN, '')
        .replace(/^\[|\]\s*$/g, '')
        .trim();
      const formattedMessage =
        message instanceof Error
          ? `${message.name}: ${message.message}`
          : typeof message === 'string'
            ? message
            : JSON.stringify(message);
      const entry = {
        timestamp: new Date().toISOString(),
        level: logLevel,
        ...(requestId ? { requestId } : {}),
        context: cleanContext || 'Application',
        message: formattedMessage,
      };
      return `${JSON.stringify(entry)}\n`;
    }

    return super.formatMessage(
      logLevel,
      message,
      pidMessage,
      formattedLogLevel,
      contextMessage,
      timestampDiff,
    );
  }
}
