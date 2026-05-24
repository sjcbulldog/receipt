import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const ollamaDebug = process.env.OLLAMA_DEBUG === 'true';
  const app = await NestFactory.create(AppModule, {
    logger: ollamaDebug
      ? ['log', 'warn', 'error', 'debug', 'verbose']
      : ['log', 'warn', 'error'],
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));

  // Disable Node.js HTTP server timeouts so long-running Ollama requests
  // (OCR, extraction) are never dropped by the server side.
  const httpServer = app.getHttpServer();
  httpServer.setTimeout(0);       // socket inactivity timeout
  httpServer.requestTimeout = 0;  // per-request timeout (Node ≥ 14.11)
  httpServer.headersTimeout = 0;  // headers-receive timeout

  await app.listen(process.env.PORT ?? 3010);
}
bootstrap();
