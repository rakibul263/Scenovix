import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { PermissionCode, RoleCode } from '@scenovix/shared';

import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import type {
  AuthenticatedUserContext,
  RequestWithAuth,
} from '../../../common/interfaces/request-context.interface';
import {
  CreateGenreDto,
  ListGenresQueryDto,
  UpdateGenreDto,
  UpdateGenreStatusDto,
} from './dto/genres.dto';
import { GenresService } from './genres.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/genres')
export class GenresController {
  constructor(private readonly genresService: GenresService) {}

  @Permissions(PermissionCode.MovieView)
  @Get()
  async listGenres(@Query() query: ListGenresQueryDto) {
    const data = await this.genresService.listGenres(query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.MovieCreate)
  @Post()
  async createGenre(
    @Body() dto: CreateGenreDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.genresService.createGenre(dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.MovieUpdate)
  @Patch(':genreId')
  async updateGenre(
    @Param('genreId', new ParseUUIDPipe()) genreId: string,
    @Body() dto: UpdateGenreDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.genresService.updateGenre(genreId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.MovieUpdate)
  @Patch(':genreId/status')
  async updateGenreStatus(
    @Param('genreId', new ParseUUIDPipe()) genreId: string,
    @Body() dto: UpdateGenreStatusDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.genresService.updateGenreStatus(genreId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
