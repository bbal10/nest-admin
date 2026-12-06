import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AdminRegistryService } from '@nestadmin/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const registry = app.get(AdminRegistryService);
  console.log(
    '[Playground] Discovered resources:',
    registry.getAll().map((r) => `${r.slug} (${r.listDisplay.join(', ')})`),
  );
  await app.listen(3000);
}

bootstrap();
