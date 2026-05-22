import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HelloController } from './hello/hello.controller';
import { KeysController } from './keys/keys.controller';
import { KeysService } from './keys/keys.service';
import { ApiKeyGuard } from './api-key.guard';
import { ApiKey } from './keys/api-key.entity';
import { FileRecord } from './files/file-record.entity';
import { FilesController } from './files/files.controller';
import { FilesService } from './files/files.service';
import { Extraction } from './extract/extraction.entity';
import { ExtractController } from './extract/extract.controller';
import { ExtractService } from './extract/extract.service';
import { OllamaService } from './receipt/ollama.service';
import { ReceiptController } from './receipt/receipt.controller';
import { ModelsController } from './models/models.controller';
import { StatusController } from './status/status.controller';
import { RulesController } from './rules/rules.controller';
import { RulesService } from './rules/rules.service';
import { Rule } from './rules/rule.entity';
import { ParseJob } from './jobs/parse-job.entity';
import { JobsService } from './jobs/jobs.service';
import { JobsController } from './jobs/jobs.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ envFilePath: '.env' }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get<string>('DB_HOST', 'localhost'),
        port: config.get<number>('DB_PORT', 3306),
        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_DATABASE'),
        entities: [ApiKey, FileRecord, Extraction, Rule, ParseJob],
        synchronize: true,
      }),
    }),
    TypeOrmModule.forFeature([ApiKey, FileRecord, Extraction, Rule, ParseJob]),
  ],
  controllers: [HelloController, KeysController, FilesController, ExtractController, ReceiptController, ModelsController, StatusController, RulesController, JobsController],
  providers: [KeysService, ApiKeyGuard, FilesService, ExtractService, OllamaService, RulesService, JobsService],
})
export class AppModule {}
