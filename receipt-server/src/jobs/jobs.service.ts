import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { ParseJob, JobStatus } from './parse-job.entity';
import type { ReceiptJson } from '../receipt/receipt.types';

@Injectable()
export class JobsService {
  constructor(
    @InjectRepository(ParseJob)
    private readonly repo: Repository<ParseJob>,
  ) {}

  async createJob(apiKeyValue: string, fileId: string): Promise<ParseJob> {
    const job = this.repo.create({
      id: crypto.randomBytes(8).toString('hex'),
      apiKeyValue,
      fileId,
      status: 'running' as JobStatus,
      resultJson: null,
      errorsJson: null,
    });
    return this.repo.save(job);
  }

  async findById(jobId: string): Promise<ParseJob | null> {
    return this.repo.findOne({ where: { id: jobId } });
  }

  async findByApiKey(apiKeyValue: string): Promise<ParseJob[]> {
    return this.repo.find({
      where: { apiKeyValue },
      order: { createdAt: 'DESC' },
    });
  }

  async markComplete(jobId: string, result: ReceiptJson, ocrText: string): Promise<void> {
    await this.repo.update(jobId, {
      status: 'complete',
      resultJson: JSON.stringify(result),
      ocrText,
    });
  }

  async markError(jobId: string, errors: string[], ocrText?: string | null): Promise<void> {
    await this.repo.update(jobId, {
      status: 'error',
      errorsJson: JSON.stringify(errors),
      ...(ocrText != null ? { ocrText } : {}),
    });
  }
}
