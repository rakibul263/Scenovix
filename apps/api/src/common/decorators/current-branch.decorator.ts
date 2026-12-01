import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { RequestWithAuth } from '../interfaces/request-context.interface';

export const CurrentBranch = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest<RequestWithAuth>();
    return request.branchId;
  },
);
