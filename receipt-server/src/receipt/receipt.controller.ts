import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Logger,
  NotFoundException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsUUID } from 'class-validator';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type { Request } from 'express';
import { ApiKeyGuard } from '../api-key.guard';
import { OllamaService } from './ollama.service';
import { FileRecord } from '../files/file-record.entity';
import { FilesService } from '../files/files.service';
import { RulesService } from '../rules/rules.service';
import { JobsService } from '../jobs/jobs.service';
import { ExtractService } from '../extract/extract.service';
import { apiResponse } from '../common/api-response';

const execFileAsync = promisify(execFile);
const toSlash = (p: string) => p.replace(/\\/g, '/');

class ParseReceiptDto {
  @IsUUID()
  fileId: string;
}

@Controller()
@UseGuards(ApiKeyGuard)
export class ReceiptController {
  private readonly logger = new Logger(ReceiptController.name);

  constructor(
    private readonly ollamaService: OllamaService,
    private readonly filesService: FilesService,
    private readonly rulesService: RulesService,
    private readonly jobsService: JobsService,
    private readonly extractService: ExtractService,
    @InjectRepository(FileRecord)
    private readonly fileRepo: Repository<FileRecord>,
  ) {}

  /** POST /parse-receipt  { fileId }  — creates a background job and returns immediately */
  @Post('parse-receipt')
  async parseReceipt(@Body() dto: ParseReceiptDto, @Req() req: Request): Promise<object> {
    const file = await this.fileRepo.findOne({ where: { id: dto.fileId } });
    if (!file) {
      throw new NotFoundException(`File not found: ${dto.fileId}`);
    }
    if (!fs.existsSync(file.storagePath)) {
      throw new NotFoundException(`File data not found on disk: ${file.storagePath}`);
    }
    if (!this.ollamaService.ocrModel) {
      throw new BadRequestException(
        'No OCR model set. Install one with: ollama pull llama3.2-vision',
      );
    }

    const apiKeyValue = req['apiKeyValue'] as string;
    const job = await this.jobsService.createJob(apiKeyValue, dto.fileId);

    // Fire-and-forget — run in background without awaiting
    this.runParseJob(job.id, file, dto.fileId).catch(() => { /* already handled inside */ });

    return apiResponse('/parse-receipt', { jobId: job.id });
  }

  /** Background worker: runs OCR + extraction and updates the job record */
  private async runParseJob(jobId: string, file: FileRecord, fileId: string): Promise<void> {
    let ocrText: string | null = null;
    try {
      const imagePath = await this.resolveImagePath(file);

      const [ocrRules, extractionRules] = await Promise.all([
        this.rulesService.getRuleTexts('ocr'),
        this.rulesService.getRuleTexts('extraction'),
      ]);

      // Stage 1: image → raw text
      ocrText = await this.ollamaService.extractTextFromImage(imagePath, ocrRules);
      if (!ocrText) {
        throw new Error(
          `OCR model "${this.ollamaService.ocrModel}" returned empty text. ` +
          `Ensure it is a vision-capable model (e.g. llama3.2-vision, glm-ocr).`,
        );
      }

      // Persist the raw OCR text to the extracted directory
      await this.extractService.saveExtractedText(
        fileId,
        file,
        ocrText,
        `ollama-vision:${this.ollamaService.ocrModel}`,
      );

      // Stage 2: raw text → structured JSON
      const receipt = await this.ollamaService.extractReceiptFromText(ocrText, extractionRules);
      await this.jobsService.markComplete(jobId, receipt, ocrText);
      this.logger.log(`Job ${jobId} complete for file ${fileId}`);
    } catch (err) {
      const msg = (err as Error).message ?? String(err);
      await this.jobsService.markError(jobId, [msg], ocrText);
      this.logger.error(`Job ${jobId} failed: ${msg}`);
    }
  }

  /** GET /parse-receipt/model — inspect which models are active */
  @Get('parse-receipt/model')
  getModel(): object {
    return apiResponse('/parse-receipt/model', {
      ocrModel: this.ollamaService.ocrModel ?? null,
      extractionModel: this.ollamaService.extractionModel ?? null,
    });
  }

  /**
   * Returns the image path to use.  If the file is a PDF, renders it to PNG first
   * (using cached renderedImageId if available).
   */
  private async resolveImagePath(file: FileRecord): Promise<string> {
    const ext = path.extname(file.originalName).toLowerCase();
    if (ext !== '.pdf') {
      return file.storagePath;
    }

    // Check cache
    if (file.renderedImageId) {
      const rendered = await this.fileRepo.findOne({ where: { id: file.renderedImageId } });
      if (rendered && fs.existsSync(rendered.storagePath)) {
        return rendered.storagePath;
      }
    }

    // Render PDF -> PNG (all pages, stitched vertically)
    const renderedPath = path.join(this.filesService.storageDir, `${crypto.randomUUID()}.png`);
    const magick = process.env.PDF_RENDERER ?? 'magick';
    // -density must precede the input so Ghostscript reads at the right DPI.
    // Omitting the [0] page selector renders all pages; -append stitches them
    // top-to-bottom into a single image.
    const inputArg = toSlash(file.storagePath);
    const outputArg = toSlash(renderedPath);

    try {
      await execFileAsync(magick, ['-density', '300', inputArg, '-quality', '95', '-append', outputArg]);
    } catch (err) {
      throw new BadRequestException(
        `PDF rendering failed: ${(err as Error).message}. ` +
        `Ensure ImageMagick is installed and PDF_RENDERER is set in .env`,
      );
    }

    const renderedName = file.originalName.replace(/\.pdf$/i, '.png');
    const renderedId = await this.filesService.saveRenderedFile(renderedPath, renderedName, file.apiKeyId);
    await this.fileRepo.update(file.id, { renderedImageId: renderedId });

    return renderedPath;
  }
}

