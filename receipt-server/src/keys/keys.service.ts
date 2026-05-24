import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { ApiKey } from './api-key.entity';
import { CreateApiKeyDto } from './create-api-key.dto';

@Injectable()
export class KeysService {
  private readonly logger = new Logger(KeysService.name);

  constructor(
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
  ) {}

  async generateKey(dto: CreateApiKeyDto): Promise<string> {
    const key = crypto.randomBytes(32).toString('hex');
    await this.apiKeyRepo.save(
      this.apiKeyRepo.create({ key, ...dto }),
    );
    this.logger.log(`Generated API key for ${dto.firstName} ${dto.lastName}`);
    return key;
  }

  async isValid(key: string): Promise<boolean> {
    const found = await this.apiKeyRepo.findOne({ where: { key } });
    return found !== null;
  }
}

