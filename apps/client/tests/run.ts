/**
 * Runner des tests unitaires de l'app client (TDD).
 *
 * Exécute en UN SEUL process les `*.test.ts` de ce dossier via `node:test`.
 * Pas de process enfants (donc compatible sandbox DSH), pas de nouvelle dépendance.
 *
 * Usage :
 *   pnpm test:client                      # tous les tests
 *   pnpm test:client -- menu              # fichiers dont le nom contient « menu »
 *   pnpm test:client -- menu order        # plusieurs motifs (OU)
 *   node apps/client/tests/run.ts menu    # équivalent direct
 */
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/** Motifs CLI : `run.ts menu` ne joue que les fichiers dont le nom les contient. */
const filters = argv.slice(2).filter((arg) => !arg.startsWith('-'));

const files = readdirSync(here)
  .filter((name) => name.endsWith('.test.ts'))
  .filter((name) => filters.length === 0 || filters.some((filter) => name.includes(filter)))
  .sort();

if (files.length === 0) {
  throw new Error(
    filters.length > 0
      ? `Aucun test ne correspond à « ${filters.join(', ')} » dans ${here}`
      : `Aucun test unitaire trouvé dans ${here} (attendu : <feature-id>.test.ts)`
  );
}

for (const file of files) {
  // node:test enregistre et exécute les tests à l'import (in-process).
  await import(pathToFileURL(join(here, file)).href);
}
