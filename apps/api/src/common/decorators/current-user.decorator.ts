import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../interfaces/request-context.interface';

export const CurrentUser = createParamDecorator(
  (
    data: keyof AuthenticatedUserContext | undefined,
    ctx: ExecutionContext,
  ):
    | AuthenticatedUserContext
    | AuthenticatedUserContext[keyof AuthenticatedUserContext]
    | undefined => {
    const request = ctx.switchToHttp().getRequest<RequestWithAuth>();
    const user = request.user;
    if (!user) {
      return undefined;
    }

    return data ? user[data] : user;
  },
);
