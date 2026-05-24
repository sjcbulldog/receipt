import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiKeyGuard } from '../api-key.guard';
import { JobsService } from './jobs.service';
import { apiResponse } from '../common/api-response';
import { ParseJob } from './parse-job.entity';

function jobSummary(job: ParseJob) {
  return {
    jobId: job.id,
    fileId: job.fileId,
    status: job.status,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

@Controller('jobs')
@UseGuards(ApiKeyGuard)
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  /** GET /jobs — list all jobs for the authenticated API key */
  @Get()
  async listJobs(@Req() req: Request): Promise<object> {
    const apiKey = req['apiKeyValue'] as string;
    const jobs = await this.jobsService.findByApiKey(apiKey);
    return apiResponse('/jobs', { jobs: jobs.map(jobSummary) });
  }

  /** GET /jobs/:jobId — get status of a single job */
  @Get(':jobId')
  async getJobStatus(@Param('jobId') jobId: string, @Req() req: Request): Promise<object> {
    const job = await this.jobsService.findById(jobId);
    if (!job || job.apiKeyValue !== (req['apiKeyValue'] as string)) {
      throw new NotFoundException(`Job not found: ${jobId}`);
    }
    return apiResponse(`/jobs/${jobId}`, jobSummary(job));
  }

  /** GET /jobs/:jobId/ocr-text — return raw OCR text from stage 1 */
  @Get(':jobId/ocr-text')
  async getOcrText(@Param('jobId') jobId: string, @Req() req: Request): Promise<object> {
    const job = await this.jobsService.findById(jobId);
    if (!job || job.apiKeyValue !== (req['apiKeyValue'] as string)) {
      throw new NotFoundException(`Job not found: ${jobId}`);
    }
    if (job.status === 'running') {
      return apiResponse(`/jobs/${jobId}/ocr-text`, { status: 'running', ocrText: null });
    }
    return apiResponse(`/jobs/${jobId}/ocr-text`, { status: job.status, ocrText: job.ocrText ?? null });
  }

  /** GET /jobs/:jobId/result — get full result for a complete or errored job */
  @Get(':jobId/result')
  async getJobResult(@Param('jobId') jobId: string, @Req() req: Request): Promise<object> {
    const job = await this.jobsService.findById(jobId);
    if (!job || job.apiKeyValue !== (req['apiKeyValue'] as string)) {
      throw new NotFoundException(`Job not found: ${jobId}`);
    }

    if (job.status === 'running') {
      return apiResponse(`/jobs/${jobId}/result`, { status: 'running' });
    }

    if (job.status === 'complete') {
      const payload = job.resultJson ? JSON.parse(job.resultJson) : null;
      return apiResponse(`/jobs/${jobId}/result`, { status: 'complete', payload });
    }

    // error
    const errors: string[] = job.errorsJson ? JSON.parse(job.errorsJson) : [];
    return apiResponse(`/jobs/${jobId}/result`, { status: 'error', errors });
  }
}
