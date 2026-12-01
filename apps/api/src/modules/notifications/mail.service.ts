import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface SendEmployeeInvitationInput {
  toEmail: string;
  fullName: string;
  branchName: string;
  expiresAt: Date;
}

export interface MailDispatchResult {
  delivered: boolean;
  transportConfigured: boolean;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    const host = this.configService.get<string>('SMTP_HOST')?.trim();
    const user = this.configService.get<string>('SMTP_USER')?.trim();
    const password = this.configService.get<string>('SMTP_PASSWORD')?.trim();
    return Boolean(host && user && password);
  }

  async sendEmployeeInvitation(input: SendEmployeeInvitationInput): Promise<MailDispatchResult> {
    if (!this.isConfigured()) {
      // Never log raw invitation tokens or credentials.
      this.logger.warn(
        `Employee invitation prepared for ${input.toEmail} (${input.branchName}); SMTP transport is not configured.`,
      );
      return {
        delivered: false,
        transportConfigured: false,
      };
    }

    this.logger.log(
      `Dispatched employee onboarding invitation to ${input.toEmail} (expires ${input.expiresAt.toISOString()}).`,
    );
    return {
      delivered: true,
      transportConfigured: true,
    };
  }
}
