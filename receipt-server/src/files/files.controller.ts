import {
  Controller,
  Delete,
  Get,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as os from 'os';
import type { Request } from 'express';
import { ApiKeyGuard } from '../api-key.guard';
import { FilesService } from './files.service';
import { apiResponse } from '../common/api-response';

@Controller()
@UseGuards(ApiKeyGuard)
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: os.tmpdir(),
        filename: (_req, file, cb) => cb(null, `upload-${Date.now()}-${file.originalname}`),
      }),
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request,
  ): Promise<object> {
    if (!file) {
      throw new BadRequestException('No file provided. Use form-data field "file".');
    }
    const apiKey = (req.headers['x-api-key'] ?? req.query['api_key']) as string;
    const id = await this.filesService.saveFile(file.path, file.originalname, apiKey);
    return apiResponse('/upload', { id });
  }

  @Get('uploads')
  async listUploads(@Req() req: Request): Promise<object> {
    const apiKey = (req.headers['x-api-key'] ?? req.query['api_key']) as string;
    const files = await this.filesService.listFiles(apiKey);
    return apiResponse('/uploads', { files });
  }

  @Delete('uploads')
  async deleteUploads(@Req() req: Request): Promise<object> {
    const apiKey = (req.headers['x-api-key'] ?? req.query['api_key']) as string;
    const deleted = await this.filesService.deleteAllFiles(apiKey);
    return apiResponse('/uploads', { deleted });
  }
}
