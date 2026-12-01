import {
  Controller,
  Get,
  Param,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PermissionCode, RoleCode } from '@scenovix/shared';
import type { Response } from 'express';

import { Permissions } from '../../../common/decorators/permissions.decorator';
import { Public } from '../../../common/decorators/public.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { MovieMediaService, type UploadedImagePayload } from './movie-media.service';

@Controller()
export class MovieMediaController {
  constructor(private readonly movieMediaService: MovieMediaService) {}

  @Roles(RoleCode.SuperAdmin)
  @Permissions(PermissionCode.MovieCreate)
  @Post('admin/movies/media/upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: 5 * 1024 * 1024,
      },
    }),
  )
  async uploadMovieMedia(@UploadedFile() file: UploadedImagePayload | undefined) {
    const data = await this.movieMediaService.storeUploadedImage(file);
    return {
      success: true,
      data,
    };
  }

  @Public()
  @Get('public/media/:storageKey')
  async serveManagedMedia(
    @Param('storageKey') storageKey: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const asset = await this.movieMediaService.readManagedMedia(storageKey);
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return new StreamableFile(asset.buffer);
  }
}
