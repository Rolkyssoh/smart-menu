/**
 * Point d'entrée HTTP du serveur resto-qr.
 *
 * Compilé par `tsc` (`tsconfig.build.json`) : Nest a besoin des décorateurs et de
 * leurs métadonnées (`emitDecoratorMetadata`), que Node ne transforme pas à
 * l'exécution. `pnpm dev:api` recompile et redémarre le serveur ; `pnpm start:api`
 * lance la version compilée.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createApp, startServer } from './create-app.ts';

// `.env` du package (non commité) : DATABASE_URL, PORT… Une variable déjà définie
// dans l'environnement garde la priorité.
const envFile = join(process.cwd(), '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const PORT = Number(process.env.PORT ?? 4200);

async function bootstrap(): Promise<void> {
  const app = await createApp();
  await startServer(app, PORT);
  console.log(`resto-qr API — http://localhost:${PORT}/api (temps réel : ws://localhost:${PORT}/ws)`);
}

void bootstrap();
