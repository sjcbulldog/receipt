import { Body, Controller, Delete, Get, Post, Req, UseGuards } from '@nestjs/common';
import { IsUUID } from 'class-validator';
import type { Request } from 'express';
import { ApiKeyGuard } from '../api-key.guard';
import { ExtractService } from './extract.service';
import { apiResponse } from '../common/api-response';

class ExtractDto {
  @IsUUID()
  fileId: string;
}

@Controller()
@UseGuards(ApiKeyGuard)
export class ExtractController {
  constructor(private readonly extractService: ExtractService) {}

  @Post('extract')
  async extract(@Body() dto: ExtractDto): Promise<object> {
    const { id, ocrMethod } = await this.extractService.extract(dto.fileId);
    return apiResponse('/extract', { id, fileId: dto.fileId, ocrMethod });
  }

  @Get('extractions')
  async listExtractions(@Req() req: Request): Promise<object> {
    const apiKey = (req.headers['x-api-key'] ?? req.query['api_key']) as string;
    const extractions = await this.extractService.listExtractions(apiKey);
    return apiResponse('/extractions', { extractions });
  }

  @Delete('extractions')
  async deleteExtractions(@Req() req: Request): Promise<object> {
    const apiKey = (req.headers['x-api-key'] ?? req.query['api_key']) as string;
    const deleted = await this.extractService.deleteAllExtractions(apiKey);
    return apiResponse('/extractions', { deleted });
  }
}
