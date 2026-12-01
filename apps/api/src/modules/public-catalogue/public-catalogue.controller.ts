import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';

import { Public } from '../../common/decorators/public.decorator';
import { ListPublicMoviesQueryDto, ListPublicShowtimesQueryDto } from './dto/public-catalogue.dto';
import { PublicCatalogueService } from './public-catalogue.service';

@Public()
@Controller('public')
export class PublicCatalogueController {
  constructor(private readonly publicCatalogueService: PublicCatalogueService) {}

  @Get('genres')
  async listPublicGenres() {
    const data = await this.publicCatalogueService.listPublicGenres();
    return {
      success: true,
      data,
    };
  }

  @Get('branches')
  async listPublicBranches() {
    const data = await this.publicCatalogueService.listPublicBranches();
    return {
      success: true,
      data,
    };
  }

  @Get('branches/:slug')
  async getBranchBySlug(@Param('slug') slug: string) {
    const data = await this.publicCatalogueService.getPublicBranchBySlug(slug);
    return {
      success: true,
      data,
    };
  }

  @Get('movies')
  async listMovies(@Query() query: ListPublicMoviesQueryDto) {
    const data = await this.publicCatalogueService.listPublicMovies(query);
    return {
      success: true,
      data,
    };
  }

  @Get('movies/now-showing')
  async listNowShowing(@Query() query: ListPublicMoviesQueryDto) {
    const data = await this.publicCatalogueService.listNowShowing(query);
    return {
      success: true,
      data,
    };
  }

  @Get('movies/coming-soon')
  async listComingSoon(@Query() query: ListPublicMoviesQueryDto) {
    const data = await this.publicCatalogueService.listComingSoon(query);
    return {
      success: true,
      data,
    };
  }

  @Get('movies/:slug')
  async getMovieBySlug(@Param('slug') slug: string) {
    const data = await this.publicCatalogueService.getPublicMovieBySlug(slug);
    return {
      success: true,
      data,
    };
  }

  @Get('showtimes')
  async listPublicShowtimes(@Query() query: ListPublicShowtimesQueryDto) {
    const data = await this.publicCatalogueService.listPublicShowtimes(query);
    return {
      success: true,
      data,
    };
  }

  @Get('showtimes/:showtimeId')
  async getPublicShowtimeDetail(@Param('showtimeId', new ParseUUIDPipe()) showtimeId: string) {
    const data = await this.publicCatalogueService.getPublicShowtimeDetail(showtimeId);
    return {
      success: true,
      data,
    };
  }
}
