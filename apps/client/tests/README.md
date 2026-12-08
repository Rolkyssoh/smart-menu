# Tests unitaires — app client (TDD)

Ce dossier porte le **développement piloté par les tests** de l'app client.
La liste des fonctionnalités à implémenter est `../feature_list.json` : **une
fonctionnalité = un fichier de test**, écrit **avant** le code de production.

## Boucle TDD

1. **Choisir** une feature `pending` dans `feature_list.json` (idéalement sans
   dépendance API bloquante, ou dont la partie client est isolable).
2. **Écrire le test** `tests/<feature-id>.test.ts` et le faire échouer (rouge).
3. **Implémenter** le code de production dans `src/` (logique pure de préférence :
   `src/services/`, `src/stores/`, `src/dto/`).
4. **Faire passer** le test (vert), sans casser les précédents.
5. **Mettre à jour** la feature dans `feature_list.json` :
   `status` → `in_progress` puis `done`, `evidence` = ce qui est prouvé,
   `testedAt` = date ISO (obligatoire quand `done`).
6. **Vérifier** : `pnpm check` (le runner unitaire est une étape du check).

## Contraintes

- **Pas de DOM / pas de rendu React** ici : `node:test` tourne en Node pur.
  On teste la **logique pure** (`.ts`). Les composants `.tsx` (JSX) ne sont pas
  importables par Node sans transform : garder la logique hors des composants.
- **`node:test` + `node:assert/strict` uniquement** (intégrés à Node). Pas de
  Vitest/Jest : ils ajouteraient une dépendance et lanceraient Vite/esbuild
  (bloqués en sandbox).
- **Un fichier par feature**, nommé exactement `<feature-id>.test.ts`.
- Pas de dépendance à l'ordre d'exécution ; le mock amorce des données de démo,
  donc tester des **invariants**, pas des compteurs figés.

## Commandes

```bash
pnpm test:client          # tous les tests unitaires client (in-process)
pnpm check                # typecheck + lint + smoke test + unitaires client + build
```

### Tester un seul fichier (ou un sous-ensemble)

Le runner accepte un ou plusieurs **motifs** sur le nom de fichier :

```bash
pnpm test:client -- menu                 # → client-menu-browsing.test.ts
pnpm test:client -- cart order           # tous les fichiers contenant « cart » OU « order »
node apps/client/tests/run.ts menu       # équivalent, sans pnpm
```

### Tester un fichier directement

```bash
node apps/client/tests/client-menu-browsing.test.ts
```

### Tester un seul cas (sur une machine normale)

```bash
node --test --test-name-pattern="recherche" apps/client/tests/client-menu-browsing.test.ts
```

> Dans le sandbox DSH, `node --test` ne peut pas lancer ses process enfants (EPERM) :
> utiliser le runner (`pnpm test:client`) qui exécute tout **in-process**.

## Exemple minimal

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
// import { maFonction } from '../src/services/....ts';

test('<feature-id> : décrit le comportement attendu', () => {
  assert.equal(maFonction('entrée'), 'résultat attendu');
});
```
