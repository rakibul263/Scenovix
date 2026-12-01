import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req } from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../../common/interfaces/request-context.interface';
import { UpdateMovieBranchesDto } from './dto/movie-branches.dto';
import { MovieBranchesService } from './movie-branches.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/movies/:movieId/branches')
export class MovieBranchesController {
  constructor(private readonly movieBranchesService: MovieBranchesService) {}

  @Permissions(PermissionCode.MovieView)
  @Get()
  async getMovieBranches(@Param('movieId', new ParseUUIDPipe()) movieId: string) {
    const data = await this.movieBranchesService.getMovieBranchAssignments(movieId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.MovieUpdate)
  @Put()
  async updateMovieBranches(
    @Param('movieId', new ParseUUIDPipe()) movieId: string,
    @Body() dto: UpdateMovieBranchesDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.movieBranchesService.updateMovieBranchAssignments(
      movieId,
      dto,
      actor.id,
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    return {
      success: true,
      data,
    };
  }
}
