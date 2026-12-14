#!/usr/bin/env node
/**
 * scripts/check.mjs — pipeline de vérification unique de resto-qr.
 *
 * Un seul point d'entrée pour répondre à « est-ce que ça marche ? » :
 *   1. env        — Node + dépendances installées
 *   2. typecheck  — tsc --noEmit sur les 11 projets (sans passer par Nx)
 *   3. lint       — ESLint (config partagée)
 *   4. test       — test de comportement du mock (node:test, in-process)
 *   5. domain     — règles métier partagées, packages/domain (node:test, in-process)
 *   6. validation — schémas Zod des formulaires (node:test, in-process)
 *   7. admin      — tests unitaires de l'app admin (node:test, in-process)
 *   8. restaurant — tests unitaires du terminal restaurant (node:test, in-process)
 *   9. unit       — tests unitaires de l'app client (node:test, in-process)
 *  10. api        — cœur du serveur, apps/api (node:test, in-process)
 *  11. api-build  — compilation du serveur Nest (tsc → dist/api)
 *  12. build      — vite build des 3 apps (sauté si l'environnement bloque les process enfants)
 *
 * Codes de sortie :
 *   0 = tout est vert → on peut dire « terminé »
 *   1 = au moins un échec → ne pas dire « terminé », corriger
 *   2 = vérification incomplète (étape sautée ou bloquée) → ne pas dire « terminé »
 *
 * Options : --only=typecheck,lint   --skip=build
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const NODE = process.execPath;
const NODE_VERSION = process.versions.node;
const NODE_MAJOR = Number(NODE_VERSION.split('.')[0]);
const NODE_MIN_STRIP = 22.6;

const argv = process.argv.slice(2);
const readList = (flag) => {
  const raw = argv.find((a) => a.startsWith(`${flag}=`));
  return raw ? raw.slice(flag.length + 1).split(',').filter(Boolean) : null;
};
const only = readList('--only');
const skip = new Set(readList('--skip') ?? []);
const selected = (id) => (!only || only.includes(id)) && !skip.has(id);

const PROJECTS = [
  'packages/types',
  'packages/domain',
  'packages/validation',
  'packages/config',
  'packages/i18n',
  'packages/ui',
  'packages/api-client',
  'apps/client',
  'apps/restaurant',
  'apps/admin',
  'apps/api',
];
const APPS = ['apps/client', 'apps/restaurant', 'apps/admin'];

const results = [];
const t0 = Date.now();

function record(id, label, status, detail, startedAt) {
  results.push({ id, label, status, detail, ms: Date.now() - startedAt });
}

function run({ id, label }, fn) {
  if (!selected(id)) {
    record(id, label, 'SKIP', 'désactivé par --only/--skip', Date.now());
    console.log(`\n— ${label} : ignoré (option CLI)`);
    return;
  }
  const startedAt = Date.now();
  console.log(`\n— ${label}`);
  let status = 'PASS';
  let detail = '';
  try {
    const out = fn();
    if (out) ({ status, detail } = out);
  } catch (err) {
    status = 'FAIL';
    detail = err instanceof Error ? err.message : String(err);
    console.error(`  ✗ ${detail}`);
  }
  record(id, label, status, detail, startedAt);
  const icon = { PASS: '✓', FAIL: '✗', SKIP: '–', BLOCKED: '⚠' }[status];
  console.log(`  ${icon} ${status}${detail ? ` — ${detail}` : ''}`);
}

const nodeBin = (rel) => join(ROOT, 'node_modules', rel);
const spawn = (cmd, args, cwd = ROOT) =>
  spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, CI: '1', FORCE_COLOR: '0' },
  });

// Le sandbox DSH interdit les pipes des process enfants (EPERM) : on le détecte
// une fois pour ne pas faire semblant de tester le build.
const pipesBlocked = (() => {
  const probe = spawnSync(NODE, ['-e', ''], { stdio: 'pipe' });
  return probe.error?.code === 'EPERM';
})();

// 1. env -------------------------------------------------------------------
run({ id: 'env', label: 'environnement (Node, dépendances)' }, () => {
  if (NODE_MAJOR < 22) {
    return {
      status: 'FAIL',
      detail: `Node ${NODE_VERSION} trop ancien : il faut ≥ ${NODE_MIN_STRIP} (les tests importent du TypeScript sans build). Mettre à jour Node.`,
    };
  }
  const missing = [
    ['typescript/bin/tsc', 'typescript'],
    ['eslint/bin/eslint.js', 'eslint'],
    ['vite/bin/vite.js', 'vite'],
    ['react', 'react'],
    ['msw', 'msw'],
    ['zod', 'zod'],
  ].filter(([rel]) => !existsSync(nodeBin(rel)));
  if (missing.length > 0) {
    return {
      status: 'FAIL',
      detail: `node_modules incomplet (${missing.map((m) => m[1]).join(', ')} manquant) → lancer : pnpm install`,
    };
  }
  return { status: 'PASS', detail: `Node ${NODE_VERSION}` };
});

// 2. typecheck -------------------------------------------------------------
run({ id: 'typecheck', label: 'typecheck (11 projets, tsc --noEmit)' }, () => {
  const tsc = nodeBin('typescript/bin/tsc');
  const failed = [];
  for (const project of PROJECTS) {
    process.stdout.write(`  ${project} … `);
    // `-p` est résolu depuis le cwd : chemin absolu pour ne pas dépendre du cwd.
    const r = spawn(NODE, [tsc, '--noEmit', '-p', join(ROOT, project)], join(ROOT, project));
    if (r.status !== 0) failed.push(project);
  }
  if (failed.length > 0) {
    return {
      status: 'FAIL',
      detail: `${failed.length}/${PROJECTS.length} projet(s) en erreur : ${failed.join(', ')} → lire les erreurs ci-dessus (fichier:ligne)`,
    };
  }
  return { status: 'PASS', detail: `${PROJECTS.length}/${PROJECTS.length} projets` };
});

// 3. lint ------------------------------------------------------------------
run({ id: 'lint', label: 'lint (eslint .)' }, () => {
  const r = spawn(NODE, [nodeBin('eslint/bin/eslint.js'), '.']);
  if (r.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'ESLint a signalé des erreurs → corriger (ou `pnpm lint --fix` pour le format)',
    };
  }
  return { status: 'PASS', detail: '0 erreur' };
});

// 4. test de comportement --------------------------------------------------
run({ id: 'test', label: 'test de comportement (mock ApiClient)' }, () => {
  const testFile = join(ROOT, 'tests', 'smoke.test.ts');
  if (!existsSync(testFile)) {
    return { status: 'FAIL', detail: 'tests/smoke.test.ts manquant : aucune preuve de comportement' };
  }
  const args = [];
  if (NODE_MAJOR === 22) args.push('--experimental-strip-types');
  args.push(testFile);
  const r = spawn(NODE, args);
  if (r.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'un comportement attendu est cassé → voir les assertions ci-dessus (fichier:ligne)',
    };
  }
  return { status: 'PASS', detail: 'règles métier du mock vérifiées' };
});

// 5. règles métier partagées (domain) --------------------------------------
run({ id: 'domain', label: 'règles métier partagées (packages/domain)' }, () => {
  const testFile = join(ROOT, 'tests', 'domain.test.ts');
  if (!existsSync(testFile)) {
    return {
      status: 'FAIL',
      detail: 'tests/domain.test.ts manquant : aucune preuve des règles partagées',
    };
  }
  const args = [];
  if (NODE_MAJOR === 22) args.push('--experimental-strip-types');
  args.push(testFile);
  const r = spawn(NODE, args);
  if (r.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'une règle partagée est cassée → voir les assertions ci-dessus (fichier:ligne)',
    };
  }
  return { status: 'PASS', detail: 'prix (RG6), statuts et addition vérifiés' };
});

// Validation des formulaires (Zod) ----------------------------------------
run({ id: 'validation', label: 'validation Zod des formulaires' }, () => {
  const testFile = join(ROOT, 'packages', 'validation', 'tests', 'forms.test.ts');
  const args = [];
  if (NODE_MAJOR === 22) args.push('--experimental-strip-types');
  args.push(testFile);
  const r = spawn(NODE, args);
  if (r.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'un schéma de formulaire Zod est invalide → voir les assertions ci-dessus',
    };
  }
  return { status: 'PASS', detail: 'connexion, restaurant, gérant et personnel vérifiés' };
});

// Tests unitaires de l'app admin ------------------------------------------
run({ id: 'admin', label: 'tests unitaires admin' }, () => {
  const testsDir = join(ROOT, 'apps', 'admin', 'tests');
  const runner = join(testsDir, 'run.ts');
  if (!existsSync(runner)) {
    return { status: 'FAIL', detail: 'apps/admin/tests/run.ts manquant' };
  }
  const tsc = nodeBin('typescript/bin/tsc');
  const tc = spawn(NODE, [tsc, '--noEmit', '-p', testsDir]);
  if (tc.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'typecheck des tests admin en échec → voir les erreurs ci-dessus',
    };
  }
  const args = [];
  if (NODE_MAJOR === 22) args.push('--experimental-strip-types');
  args.push(runner);
  const r = spawn(NODE, args);
  if (r.status !== 0) {
    return { status: 'FAIL', detail: 'un test admin en échec → voir les assertions ci-dessus' };
  }
  return { status: 'PASS', detail: 'champ logo (nom de fichier, lecture seule)' };
});

// Tests unitaires du terminal restaurant ------------------------------------
run({ id: 'restaurant', label: 'tests unitaires restaurant' }, () => {
  const testsDir = join(ROOT, 'apps', 'restaurant', 'tests');
  const runner = join(testsDir, 'run.ts');
  if (!existsSync(runner)) {
    return { status: 'FAIL', detail: 'apps/restaurant/tests/run.ts manquant' };
  }
  const tsc = nodeBin('typescript/bin/tsc');
  const tc = spawn(NODE, [tsc, '--noEmit', '-p', testsDir]);
  if (tc.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'typecheck des tests restaurant en échec → voir les erreurs ci-dessus',
    };
  }
  const args = [];
  if (NODE_MAJOR === 22) args.push('--experimental-strip-types');
  args.push(runner);
  const r = spawn(NODE, args);
  if (r.status !== 0) {
    return { status: 'FAIL', detail: 'un test restaurant en échec → voir les assertions ci-dessus' };
  }
  return { status: 'PASS', detail: 'sélection des ingrédients du formulaire de plat' };
});

// 6. tests unitaires de l'app client (TDD) ---------------------------------
run({ id: 'unit', label: 'tests unitaires client (TDD)' }, () => {
  const testsDir = join(ROOT, 'apps', 'client', 'tests');
  const runner = join(testsDir, 'run.ts');
  if (!existsSync(runner)) {
    return { status: 'FAIL', detail: 'apps/client/tests/run.ts manquant' };
  }
  const tsc = nodeBin('typescript/bin/tsc');
  const tc = spawn(NODE, [tsc, '--noEmit', '-p', testsDir]);
  if (tc.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'typecheck des tests client en échec → voir les erreurs ci-dessus',
    };
  }
  const args = [];
  if (NODE_MAJOR === 22) args.push('--experimental-strip-types');
  args.push(runner);
  const r = spawn(NODE, args);
  if (r.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'test unitaire en échec → voir les assertions ci-dessus',
    };
  }
  return { status: 'PASS', detail: 'backlog + tests unitaires client' };
});

// 7. build du serveur Nest (AVANT les tests HTTP : ils chargent dist/api) ---
run({ id: 'api-build', label: 'build API Nest (tsc → dist/api)' }, () => {
  const tsc = nodeBin('typescript/bin/tsc');
  const apiDir = join(ROOT, 'apps', 'api');
  const r = spawn(NODE, [tsc, '-p', join(apiDir, 'tsconfig.build.json')], apiDir);
  if (r.status !== 0) {
    return {
      status: 'FAIL',
      detail: "compilation de l'API en échec → voir les erreurs ci-dessus (décorateurs, imports .ts)",
    };
  }
  return { status: 'PASS', detail: 'dist/api' };
});

// 8. tests du serveur (TDD + test de fumée HTTP) ---------------------------
run({ id: 'api', label: 'tests serveur (apps/api)' }, () => {
  const testsDir = join(ROOT, 'apps', 'api', 'tests');
  const runner = join(testsDir, 'run.ts');
  if (!existsSync(runner)) {
    return { status: 'FAIL', detail: 'apps/api/tests/run.ts manquant' };
  }
  const tsc = nodeBin('typescript/bin/tsc');
  const tc = spawn(NODE, [tsc, '--noEmit', '-p', testsDir]);
  if (tc.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'typecheck des tests serveur en échec → voir les erreurs ci-dessus',
    };
  }
  const args = [];
  if (NODE_MAJOR === 22) args.push('--experimental-strip-types');
  args.push(runner);
  const r = spawn(NODE, args);
  if (r.status !== 0) {
    return {
      status: 'FAIL',
      detail: 'un comportement serveur attendu est cassé → voir les assertions ci-dessus',
    };
  }
  return { status: 'PASS', detail: 'cœur, auth, devices, seed et fumée HTTP' };
});

// 9. build -----------------------------------------------------------------
run({ id: 'build', label: 'build (vite build x3)' }, () => {
  if (pipesBlocked) {
    return {
      status: 'BLOCKED',
      detail:
        "environnement sandboxé : vite/esbuild ne peut pas créer ses process enfants (EPERM) → lancer `pnpm build` sur une machine normale avant de déclarer terminé",
    };
  }
  const vite = nodeBin('vite/bin/vite.js');
  const failed = [];
  for (const app of APPS) {
    process.stdout.write(`  ${app} … `);
    const r = spawn(NODE, [vite, 'build'], join(ROOT, app));
    if (r.status !== 0) failed.push(app);
  }
  if (failed.length > 0) {
    return { status: 'FAIL', detail: `build cassé : ${failed.join(', ')}` };
  }
  return { status: 'PASS', detail: `${APPS.length}/${APPS.length} apps` };
});

// Rapport ------------------------------------------------------------------
const failed = results.filter((r) => r.status === 'FAIL');
const incomplete = results.filter((r) => r.status === 'SKIP' || r.status === 'BLOCKED');
const exitCode = failed.length > 0 ? 1 : incomplete.length > 0 ? 2 : 0;

const report = {
  at: new Date().toISOString(),
  node: NODE_VERSION,
  exitCode,
  verdict: exitCode === 0 ? 'green' : exitCode === 1 ? 'red' : 'incomplete',
  results,
};
mkdirSync(join(ROOT, '.check'), { recursive: true });
writeFileSync(join(ROOT, '.check', 'last-run.json'), `${JSON.stringify(report, null, 2)}\n`);

console.log(`\n${'='.repeat(64)}`);
console.log(`RÉSULTAT : ${report.verdict.toUpperCase()}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
for (const r of results) {
  const icon = { PASS: '✓', FAIL: '✗', SKIP: '–', BLOCKED: '⚠' }[r.status];
  console.log(`  ${icon} ${r.label.padEnd(46)} ${r.status}`);
}
console.log(`${'='.repeat(64)}`);

if (exitCode === 0) {
  console.log('Verdict : vérifié de bout en bout. Tu peux dire « terminé » et remplir docs/HANDOFF.md.');
} else if (exitCode === 1) {
  console.log('Verdict : NE PAS dire « terminé ». Corriger les ✗ ci-dessus puis relancer `pnpm check`.');
} else {
  console.log('Verdict : vérification INCOMPLÈTE. Ne pas dire « terminé » : signaler l’étape bloquée.');
}
process.exit(exitCode);
