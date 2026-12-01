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
  CreateMovieDto,
  ListMoviesQueryDto,
  UpdateMovieDto,
  UpdateMovieStatusDto,
} from './dto/movies.dto';
import { MoviesService } from './movies.service';

@Roles(RoleCode.SuperAdmin)
@Controller('admin/movies')
export class MoviesController {
  constructor(private readonly moviesService: MoviesService) {}

  @Permissions(PermissionCode.MovieView)
  @Get()
  async listMovies(@Query() query: ListMoviesQueryDto) {
    const data = await this.moviesService.listMovies(query);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.MovieCreate)
  @Post()
  async createMovie(
    @Body() dto: CreateMovieDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.moviesService.createMovie(dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.MovieView)
  @Get(':movieId')
  async getMovie(@Param('movieId', new ParseUUIDPipe()) movieId: string) {
    const data = await this.moviesService.getMovieById(movieId);
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.MovieUpdate)
  @Patch(':movieId')
  async updateMovie(
    @Param('movieId', new ParseUUIDPipe()) movieId: string,
    @Body() dto: UpdateMovieDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.moviesService.updateMovie(movieId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }

  @Permissions(PermissionCode.MovieUpdate)
  @Patch(':movieId/status')
  async updateMovieStatus(
    @Param('movieId', new ParseUUIDPipe()) movieId: string,
    @Body() dto: UpdateMovieStatusDto,
    @CurrentUser() actor: AuthenticatedUserContext,
    @Req() req: RequestWithAuth,
  ) {
    const data = await this.moviesService.updateMovieStatus(movieId, dto, actor.id, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    return {
      success: true,
      data,
    };
  }
}
