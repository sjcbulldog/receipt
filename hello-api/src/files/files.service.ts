import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { FileRecord } from './file-record.entity';
import { ApiKey } from '../keys/api-key.entity';

@Injectable()
export class FilesService implements OnModuleInit {
  private readonly logger = new Logger(FilesService.name);
  readonly storageDir: string;

  constructor(
    @InjectRepository(FileRecord)
    private readonly fileRepo: Repository<FileRecord>,
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
  ) {
    this.storageDir =
      process.env.STORAGE_DIR ?? path.join(process.cwd(), 'storage');
  }

  onModuleInit() {
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
      this.logger.log(`Created storage directory: ${this.storageDir}`);
    } else {
      this.logger.log(`Storage directory: ${this.storageDir}`);
    }
  }

  async saveFile(
    tempPath: string,
    originalName: string,
    apiKeyStr: string,
  ): Promise<string> {
    const id = crypto.randomUUID();
    const ext = path.extname(originalName);
    const storagePath = path.join(this.storageDir, id + ext);

    fs.renameSync(tempPath, storagePath);

    const apiKey = await this.apiKeyRepo.findOne({ where: { key: apiKeyStr } });
    await this.fileRepo.save(
      this.fileRepo.create({ id, originalName, storagePath, apiKey: apiKey ?? undefined }),
    );

    this.logger.log(`Stored file ${originalName} as ${id}${ext}`);
    return id;
  }

  /**
   * Registers an already-placed file in storage as a new FileRecord.
   * Used when a rendered image has been written directly to the storage directory.
   */
  async saveRenderedFile(
    storagePath: string,
    originalName: string,
    apiKeyId: number | null,
  ): Promise<string> {
    const id = crypto.randomUUID();
    await this.fileRepo.save(
      this.fileRepo.create({ id, originalName, storagePath, apiKeyId: apiKeyId ?? undefined } as any),
    );
    this.logger.log(`Registered rendered file ${originalName} as ${id}`);
    return id;
  }

  async listFiles(apiKeyStr: string): Promise<{ id: string; originalName: string; renderedImageId: string | null; createdAt: Date }[]> {
    const apiKey = await this.apiKeyRepo.findOne({ where: { key: apiKeyStr } });
    if (!apiKey) return [];
    const files = await this.fileRepo.find({
      where: { apiKeyId: apiKey.id },
      order: { createdAt: 'DESC' },
    });
    return files.map(f => ({ id: f.id, originalName: f.originalName, renderedImageId: f.renderedImageId ?? null, createdAt: f.createdAt }));
  }

  async deleteAllFiles(apiKeyStr: string): Promise<number> {
    const apiKey = await this.apiKeyRepo.findOne({ where: { key: apiKeyStr } });
    if (!apiKey) return 0;
    const files = await this.fileRepo.find({ where: { apiKeyId: apiKey.id } });
    for (const file of files) {
      if (fs.existsSync(file.storagePath)) {
        fs.unlinkSync(file.storagePath);
      }
    }
    if (files.length > 0) {
      await this.fileRepo.delete(files.map(f => f.id));
    }
    this.logger.log(`Deleted ${files.length} file(s) for API key ${apiKey.id}`);
    return files.length;
  }
}
