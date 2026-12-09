/**
 * Point d'entrée HTTP du serveur resto-qr.
 *
 * Compilé par `tsc` (`tsconfig.build.json`) : Nest a besoin des décorateurs et de
 * leurs métadonnées (`emitDecoratorMetadata`), que Node ne transforme pas à
 * l'exécution. `pnpm dev:api` recompile et redémarre le serveur ; `pnpm start:api`
 * lance la version compilée.
 */
import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.ts';

// `.env` du package (non commité) : DATABASE_URL, PORT… Une variable déjà définie
// dans l'environnement garde la priorité.
const envFile = join(process.cwd(), '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const PORT = Number(process.env.PORT ?? 4200);

/**
 * Un logo choisi sur le disque est envoyé en data URL : 512 Kio binaires ≈ 700 Ko de
 * JSON. Le parseur par défaut de Nest plafonne à 100 Ko, d'où une limite explicite.
 */
const JSON_BODY_LIMIT = '2mb';

/** Origines autorisées en développement (les 3 apps Vite). */
const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
];

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  app.useBodyParser('urlencoded', { extended: true, limit: JSON_BODY_LIMIT });
  app.enableCors({ origin: DEV_ORIGINS });
  await app.listen(PORT);
  console.log(`resto-qr API — http://localhost:${PORT}/api`);
}

void bootstrap();
