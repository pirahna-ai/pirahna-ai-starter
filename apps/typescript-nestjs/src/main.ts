import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const port = process.env.PORT ? Number(process.env.PORT) : 8081;
  await app.listen(port);
  console.log(`work-management (typescript-nestjs) listening on :${port}`);
}

void bootstrap();
