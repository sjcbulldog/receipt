import { Body, Controller, Post } from '@nestjs/common';
import { KeysService } from './keys.service';
import { CreateApiKeyDto } from './create-api-key.dto';

@Controller('genkey')
export class KeysController {
  constructor(private readonly keysService: KeysService) {}

  @Post()
  async generate(@Body() dto: CreateApiKeyDto): Promise<object> {
    const key = await this.keysService.generateKey(dto);
    return { apiKey: key };
  }
}

