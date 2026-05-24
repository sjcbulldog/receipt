import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { KeysService } from './keys/keys.service';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly keysService: KeysService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const apiKey = (request.headers['x-api-key'] ??
      request.query['api_key']) as string | undefined;

    if (!apiKey) {
      throw new UnauthorizedException('Missing API key');
    }
    if (!(await this.keysService.isValid(apiKey))) {
      throw new UnauthorizedException('Invalid API key');
    }
    // Attach for downstream controllers (e.g. job ownership)
    (request as unknown as Record<string, unknown>)['apiKeyValue'] = apiKey;
    return true;
  }
}
