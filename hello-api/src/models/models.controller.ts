import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsString, MinLength } from 'class-validator';
import type { Request } from 'express';
import { ApiKeyGuard } from '../api-key.guard';
import { OllamaService } from '../receipt/ollama.service';
import { apiResponse } from '../common/api-response';

class ModelNameDto {
  @IsString()
  @MinLength(1)
  model: string;
}

class UseModelDto {
  /** 'ocr' — vision model for image → text. 'extraction' — text model for text → JSON. */
  @IsString()
  @IsIn(['ocr', 'extraction'])
  role: 'ocr' | 'extraction';

  @IsString()
  @MinLength(1)
  model: string;
}

@Controller('models')
@UseGuards(ApiKeyGuard)
export class ModelsController {
  constructor(private readonly ollamaService: OllamaService) {}

  /** GET /models — list available models and the active ones */
  @Get()
  async listModels(@Req() _req: Request): Promise<object> {
    const available = await this.ollamaService.getAvailableModels();
    return apiResponse('/models', {
      ocrModel: this.ollamaService.ocrModel,
      extractionModel: this.ollamaService.extractionModel,
      available,
    });
  }

  /** POST /models/install  { model } — pull a model into Ollama */
  @Post('install')
  async installModel(@Body() dto: ModelNameDto): Promise<object> {
    try {
      await this.ollamaService.pullModel(dto.model);
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
    return apiResponse('/models/install', { model: dto.model, status: 'installed' });
  }

  /** POST /models/use  { role, model } — set the OCR or extraction model */
  @Post('use')
  async useModel(@Body() dto: UseModelDto): Promise<object> {
    try {
      if (dto.role === 'ocr') {
        await this.ollamaService.setOcrModel(dto.model);
      } else {
        await this.ollamaService.setExtractionModel(dto.model);
      }
    } catch (err) {
      throw new BadRequestException((err as Error).message);
    }
    return apiResponse('/models/use', {
      role: dto.role,
      model: dto.role === 'ocr' ? this.ollamaService.ocrModel : this.ollamaService.extractionModel,
      status: 'active',
    });
  }
}
