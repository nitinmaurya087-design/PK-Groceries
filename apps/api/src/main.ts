import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './api-exception.filter';
import { isAllowedHost, securityConfig } from './security-config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true, rawBody: true });
  app.setGlobalPrefix('api');
  const express = app.getHttpAdapter().getInstance();
  express.set(
    'trust proxy',
    securityConfig.trustedProxyCidrs.length ? securityConfig.trustedProxyCidrs : false,
  );
  app.use(helmet());
  app.use(
    (
      request: { headers: { host?: string }; secure: boolean },
      response: { status(code: number): { json(body: unknown): unknown } },
      next: () => void,
    ) => {
      if (!isAllowedHost(request.headers.host, securityConfig)) {
        response.status(400).json({ code: 'INVALID_HOST', message: 'This host is not accepted.' });
        return;
      }
      if (securityConfig.requireHttps && !request.secure) {
        response.status(400).json({ code: 'HTTPS_REQUIRED', message: 'Use HTTPS for this API.' });
        return;
      }
      next();
    },
  );
  app.enableCors({
    origin: securityConfig.corsOrigins,
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidUnknownValues: true }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();
  await app.listen(Number(process.env.API_PORT ?? 4000), '0.0.0.0');
}
void bootstrap();
