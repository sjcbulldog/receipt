import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiKeyGuard } from '../api-key.guard';
import { OllamaService } from '../receipt/ollama.service';
import { apiResponse } from '../common/api-response';

@Controller('status')
@UseGuards(ApiKeyGuard)
export class StatusController {
  constructor(private readonly ollamaService: OllamaService) {}

  /** GET /status — server and model status overview */
  @Get()
  async getStatus(): Promise<object> {
    const [ollamaOnline, installedModels] = await Promise.all([
      this.ollamaService.isOllamaOnline(),
      this.ollamaService.getAvailableModels(),
    ]);

    return apiResponse('/status', {
      ollama: ollamaOnline ? 'online' : 'offline',
      ocrModel: this.ollamaService.ocrModel,
      extractionModel: this.ollamaService.extractionModel,
      installedModels,
    });
  }
}
