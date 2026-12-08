/**
 * Point d'entrée HTTP du serveur resto-qr.
 *
 * ⚠️ Ce fichier (comme `src/http/*`) utilise des **décorateurs** : il doit être
 * **compilé** avant exécution (`tsc` avec `experimentalDecorators` +
 * `emitDecoratorMetadata`). Il n'est pas couvert par les tests in-process, qui
 * s'arrêtent volontairement au cœur (`src/core`) ; voir docs/HANDOFF.md.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.ts';

const PORT = Number(process.env.PORT ?? 3000);

/** Origines autorisées en développement (les 3 apps Vite). */
const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
];

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: DEV_ORIGINS });
  await app.listen(PORT);
  console.log(`resto-qr API — http://localhost:${PORT}/api`);
}

void bootstrap();
