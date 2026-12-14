/**
 * Runner des tests unitaires du terminal restaurant (TDD).
 *
 * Même principe que `apps/admin/tests/run.ts`, `apps/client/tests/run.ts` et
 * `apps/api/tests/run.ts` : un seul process, `node:test`, aucun process enfant.
 */
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { argv } from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const filters = argv.slice(2).filter((arg) => !arg.startsWith('-'));

const files = readdirSync(here)
  .filter((name) => name.endsWith('.test.ts'))
  .filter((name) => filters.length === 0 || filters.some((filter) => name.includes(filter)))
  .sort();

if (files.length === 0) {
  throw new Error(
    filters.length > 0
      ? `Aucun test ne correspond à « ${filters.join(', ')} » dans ${here}`
      : `Aucun test unitaire trouvé dans ${here} (attendu : <sujet>.test.ts)`
  );
}

for (const file of files) {
  await import(pathToFileURL(join(here, file)).href);
}
