import { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { useLocalRequestGuard } from './common/local-request';

// Load Jira credentials etc. from .env (Node >= 20.12 built-in, no dotenv needed)
if (existsSync('.env')) process.loadEnvFile('.env');

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Host and Origin checks for every route: a web page cannot reach the API through the browser.
  useLocalRequestGuard(app);
  // Takeout's Meet history can be a few hundred KB (Express's default limit is 100 KB).
  app.useBodyParser('json', { limit: '12mb' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strips unknown fields
      forbidNonWhitelisted: true,
      transform: true, // transforms payloads into DTO classes
    }),
  );
  // An uncommon default port: 3000 and friends are usually taken by other projects.
  const port = process.env.PORT ?? 47821;
  await app.listen(port, '127.0.0.1', () => {
    console.log(`Server is running on http://127.0.0.1:${port}`);
  });
}
bootstrap().catch((err) => {
  console.error('Error during application bootstrap:', err);
});
