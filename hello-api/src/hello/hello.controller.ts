import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiKeyGuard } from '../api-key.guard';

@Controller('hello')
@UseGuards(ApiKeyGuard)
export class HelloController {
  @Get()
  hello(): object {
    return { world: 'hello' };
  }
}
