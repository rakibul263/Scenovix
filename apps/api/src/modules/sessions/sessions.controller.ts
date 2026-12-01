import { Controller, Delete, Get, Param, ParseUUIDPipe, Req } from '@nestjs/common';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../common/interfaces/request-context.interface';
import { SessionsService } from './sessions.service';

@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  @Get()
  async getMySessions(@CurrentUser() user: AuthenticatedUserContext) {
    const sessions = await this.sessionsService.listUserSessions(user.id, user.sessionId);
    return {
      success: true,
      data: sessions,
    };
  }

  @Delete(':sessionId')
  async revokeMySession(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @CurrentUser() user: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    await this.sessionsService.revokeSession(
      sessionId,
      user.id,
      'USER_REVOKED_SESSION',
      req.ip,
      req.get('user-agent'),
    );
    return {
      success: true,
      message: 'Session revoked.',
    };
  }
}
