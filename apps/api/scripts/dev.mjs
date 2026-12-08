#!/usr/bin/env node
/**
 * `pnpm dev:api` — recompilation TypeScript continue + redémarrage du serveur Nest.
 *
 * `tsc` reste le compilateur : Nest a besoin des métadonnées de décorateurs
 * (`emitDecoratorMetadata`), qu'esbuild ne produit pas. Deux process suffisent,
 * sans dépendance supplémentaire : `tsc --watch` et `node --watch` sur le JS émis.
 */
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NODE = process.execPath;
const TSC = resolve(API_DIR, '../../node_modules/typescript/bin/tsc');
const ENTRY = resolve(API_DIR, '../../dist/api/apps/api/src/http/main.js');

const children = [];

const start = (args) => {
  const child = spawn(NODE, args, { cwd: API_DIR, stdio: 'inherit' });
  children.push(child);
  return child;
};

const shutdown = (code) => {
  for (const child of children) child.kill('SIGTERM');
  process.exit(code);
};

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

// 1. Compilation initiale : ne pas démarrer le serveur sur un `dist/` incomplet.
const initial = start([TSC, '-p', 'tsconfig.build.json']);
initial.on('exit', (code) => {
  if (code !== 0) {
    console.error('Compilation échouée : serveur non démarré.');
    shutdown(code ?? 1);
    return;
  }
  // 2. Recompilation à chaque sauvegarde, le serveur redémarre sur le JS émis.
  start([TSC, '-p', 'tsconfig.build.json', '--watch', '--preserveWatchOutput']);
  start(['--watch', ENTRY]);
});
