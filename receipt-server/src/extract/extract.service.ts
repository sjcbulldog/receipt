import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import Tesseract from 'tesseract.js';
import { Extraction } from './extraction.entity';
import { FileRecord } from '../files/file-record.entity';
import { FilesService } from '../files/files.service';
import { OllamaService } from '../receipt/ollama.service';
import { preprocessImageForOcr, cleanupTempImage } from '../common/preprocess-image';

const execFileAsync = promisify(execFile);

const IMAGE_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.bmp', '.tiff', '.tif', '.gif', '.webp',
]);

@Injectable()
export class ExtractService implements OnModuleInit {
  private readonly logger = new Logger(ExtractService.name);
  readonly extractedDir: string;

  constructor(
    @InjectRepository(Extraction)
    private readonly extractionRepo: Repository<Extraction>,
    @InjectRepository(FileRecord)
    private readonly fileRepo: Repository<FileRecord>,
    private readonly filesService: FilesService,
    private readonly ollamaService: OllamaService,
  ) {
    this.extractedDir =
      process.env.EXTRACTED_DIR ?? path.join(process.cwd(), 'extracted');
  }

  onModuleInit() {
    if (!fs.existsSync(this.extractedDir)) {
      fs.mkdirSync(this.extractedDir, { recursive: true });
      this.logger.log(`Created extracted directory: ${this.extractedDir}`);
    } else {
      this.logger.log(`Extracted directory: ${this.extractedDir}`);
    }
  }

  async extract(fileId: string): Promise<{ id: string; ocrMethod: string }> {
    const file = await this.fileRepo.findOne({ where: { id: fileId } });
    if (!file) {
      throw new NotFoundException(`File not found: ${fileId}`);
    }

    if (!fs.existsSync(file.storagePath)) {
      throw new NotFoundException(`File data not found on disk: ${file.storagePath}`);
    }

    const ext = path.extname(file.originalName).toLowerCase();
    let imagePath: string;

    if (ext === '.pdf') {
      imagePath = await this.resolveImagePathForPdf(file);
    } else if (IMAGE_EXTENSIONS.has(ext)) {
      imagePath = file.storagePath;
    } else {
      throw new BadRequestException(
        `File "${file.originalName}" is not a supported format. ` +
        `Supported: .pdf, ${[...IMAGE_EXTENSIONS].join(', ')}`,
      );
    }

    // Prefer Ollama vision OCR; fall back to Tesseract
    // Ollama preprocessing is handled inside OllamaService.extractTextFromImage.
    // For Tesseract we preprocess here before handing off.
    let text: string;
    let ocrMethod: string;
    if (this.ollamaService.visionModel) {
      this.logger.log(`Running vision OCR on ${file.originalName} using ${this.ollamaService.visionModel}...`);
      text = await this.ollamaService.extractTextFromImage(imagePath);
      ocrMethod = `ollama-vision:${this.ollamaService.visionModel}`;
    } else {
      this.logger.log(`Running Tesseract OCR on ${file.originalName} (no vision model available)...`);
      const preprocessedPath = await preprocessImageForOcr(imagePath);
      try {
        const result = await Tesseract.recognize(preprocessedPath, 'eng', {
          logger: () => { /* suppress progress logs */ },
        });
        text = result.data.text;
      } finally {
        cleanupTempImage(preprocessedPath);
      }
      ocrMethod = 'tesseract';
    }

    return this.saveExtractedText(fileId, file, text, ocrMethod);
  }

  /**
   * Writes OCR text to a .txt file in the extracted directory and creates an
   * Extraction record.  Called both by the explicit extract command and by the
   * parse-receipt pipeline so all OCR output is stored consistently.
   */
  async saveExtractedText(
    fileId: string,
    file: FileRecord,
    text: string,
    ocrMethod: string,
  ): Promise<{ id: string; ocrMethod: string }> {
    const id = crypto.randomUUID();
    const extractedPath = path.join(this.extractedDir, `${id}.txt`);
    fs.writeFileSync(extractedPath, text, 'utf8');

    await this.extractionRepo.save(
      this.extractionRepo.create({ id, file, fileId, extractedPath, ocrMethod }),
    );

    this.logger.log(`Extracted text saved as ${id}.txt (${text.length} chars) via ${ocrMethod}`);
    return { id, ocrMethod };
  }

  private async resolveImagePathForPdf(file: FileRecord): Promise<string> {
    if (file.renderedImageId) {
      const rendered = await this.fileRepo.findOne({ where: { id: file.renderedImageId } });
      if (rendered && fs.existsSync(rendered.storagePath)) {
        this.logger.log(`Using cached render ${file.renderedImageId} for ${file.originalName}`);
        return rendered.storagePath;
      }
    }

    const renderedName = file.originalName.replace(/\.pdf$/i, '.png');
    const renderedPath = path.join(this.filesService.storageDir, `${crypto.randomUUID()}.png`);

    this.logger.log(`Rendering PDF "${file.originalName}" to image...`);
    await this.renderPdfToImage(file.storagePath, renderedPath);
    this.logger.log(`PDF rendered to ${renderedPath}`);

    const renderedId = await this.filesService.saveRenderedFile(
      renderedPath,
      renderedName,
      file.apiKeyId,
    );

    await this.fileRepo.update(file.id, { renderedImageId: renderedId });
    this.logger.log(`Linked render ${renderedId} to PDF file ${file.id}`);

    return renderedPath;
  }

  private async renderPdfToImage(pdfPath: string, outputPngPath: string): Promise<void> {
    const magick = process.env.PDF_RENDERER ?? 'magick';
    const toSlash = (p: string) => p.replace(/\\/g, '/');
    const inputArg = toSlash(pdfPath);
    const outputArg = toSlash(outputPngPath);
    this.logger.log(`PDF render cmd: ${magick} -density 300 "${inputArg}" -quality 95 -append "${outputArg}"`);
    try {
      await execFileAsync(magick, ['-density', '300', inputArg, '-quality', '95', '-append', outputArg]);
    } catch (err) {
      throw new BadRequestException(
        `PDF rendering failed: ${(err as Error).message}. ` +
        `Ensure ImageMagick is installed and PDF_RENDERER is set correctly in .env`,
      );
    }
  }

  async listExtractions(apiKeyStr: string): Promise<{ id: string; fileId: string | null; ocrMethod: string; createdAt: Date }[]> {
    const extractions = await this.extractionRepo
      .createQueryBuilder('e')
      .innerJoin('e.file', 'f')
      .innerJoin('f.apiKey', 'k')
      .where('k.key = :key', { key: apiKeyStr })
      .orderBy('e.createdAt', 'DESC')
      .getMany();
    return extractions.map(e => ({ id: e.id, fileId: e.fileId, ocrMethod: e.ocrMethod, createdAt: e.createdAt }));
  }

  async deleteAllExtractions(apiKeyStr: string): Promise<number> {
    const extractions = await this.extractionRepo
      .createQueryBuilder('e')
      .innerJoin('e.file', 'f')
      .innerJoin('f.apiKey', 'k')
      .where('k.key = :key', { key: apiKeyStr })
      .getMany();
    for (const e of extractions) {
      if (fs.existsSync(e.extractedPath)) {
        fs.unlinkSync(e.extractedPath);
      }
    }
    if (extractions.length > 0) {
      await this.extractionRepo.delete(extractions.map(e => e.id));
    }
    this.logger.log(`Deleted ${extractions.length} extraction(s) for API key`);
    return extractions.length;
  }
}
