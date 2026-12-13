/**
 * Construction de l'application Nest, partagée par le point d'entrée (`main.ts`) et
 * par les tests HTTP (`apps/api/tests/http.test.ts`).
 *
 * Extraite de `main.ts` pour que les tests puissent démarrer **le vrai serveur** en
 * process (mêmes parseurs, mêmes CORS, même module) au lieu de réécrire une
 * configuration approximative.
 *
 * ⚠️ Ce fichier utilise des décorateurs via `AppModule` : il doit être **compilé**
 * (`tsc -p tsconfig.build.json`) avant d'être importé par les tests, qui chargent
 * la version de `dist/api`.
 */
import 'reflect-metadata';
import type { Server } from 'node:http';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AuthCore } from '../core/auth.ts';
import type { EventBus } from '../core/events.ts';
import type { Store } from '../core/store.ts';
import { AppModule } from './app.module.ts';
import { API_EVENTS, API_STORE, AUTH_CORE } from './api-core.provider.ts';
import { uploadsDirectory } from './logo-storage.ts';
import { attachRealtime } from './realtime.ts';

/**
 * Un logo choisi sur le disque est envoyé en data URL : 512 Kio binaires ≈ 700 Ko de
 * JSON. Le parseur par défaut de Nest plafonne à 100 Ko, d'où une limite explicite.
 */
export const JSON_BODY_LIMIT = '2mb';

/** Origines autorisées en développement (les 3 apps Vite). */
export const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
];

export interface CreateAppOptions {
  /** `false` dans les tests pour ne pas noyer la sortie sous les logs Nest. */
  logger?: boolean;
  /** Force le store mémoire (données de démo), sans base de données. */
  memoryStore?: boolean;
}

/** Construit l'application Nest sans l'écouter. */
export async function createApp(options: CreateAppOptions = {}): Promise<NestExpressApplication> {
  // Drapeau lu par le provider : prioritaire sur `DATABASE_URL` (cf. api-core.provider).
  if (options.memoryStore) process.env.USE_MEMORY_STORE = '1';

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
    // `logger: true` n'est pas une option Nest valide : absence = logs par défaut.
    ...(options.logger === false ? { logger: false as const } : {}),
  });

  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  app.useBodyParser('urlencoded', { extended: true, limit: JSON_BODY_LIMIT });
  app.enableCors({ origin: DEV_ORIGINS });

  // Logos : fichiers servis par l'API (donc derrière le proxy `/api` des apps).
  // La base ne contient plus que leur URL courte (`/api/uploads/logos/…`).
  app.useStaticAssets(uploadsDirectory(), { prefix: '/api/uploads/' });

  return app;
}

/**
 * Démarre l'écoute HTTP puis attache le canal temps réel (`/ws`).
 *
 * Le canal est branché **après** `listen()` : il lui faut le serveur HTTP réel.
 * Renvoie la fonction d'arrêt (tests, arrêt propre).
 */
export async function startServer(
  app: NestExpressApplication,
  port: number
): Promise<() => void> {
  await app.listen(port);

  return attachRealtime(app.getHttpServer() as Server, {
    bus: app.get<EventBus>(API_EVENTS),
    auth: app.get<AuthCore>(AUTH_CORE),
    store: app.get<Store>(API_STORE),
  });
}
