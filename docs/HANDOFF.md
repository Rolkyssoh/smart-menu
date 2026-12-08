# Handoff — état de la session

> Fichier **vivant** : réécrit à la fin de chaque session de travail (humain ou agent).
> Une nouvelle session le lit **avant** de toucher au code.
> Dernière mise à jour : **2026-12-08 10:40** par **agent DSH (session harnais)**.

## 1. État vérifié (la preuve, pas l'impression)

Commande : `pnpm check` (exécutée ici via `node scripts/check.mjs`) → **INCOMPLET** —
7 étapes vertes, le build est bloqué par l'environnement sandboxé (ce n'est pas une
erreur du code).

```
RÉSULTAT : INCOMPLETE  (28.7 s)
  ✓ environnement (Node, dépendances)              PASS
  ✓ typecheck (10 projets, tsc --noEmit)           PASS
  ✓ lint (eslint .)                                PASS
  ✓ test de comportement (mock ApiClient)          PASS   (24/24)
  ✓ règles métier partagées (packages/domain)      PASS   (20/20)
  ✓ tests unitaires client (TDD)                   PASS   (114/114)
  ✓ tests serveur (apps/api)                       PASS   (30/30)
  ⚠ build (vite build x3)                          BLOCKED
```

**188 tests verts.** Détail machine : `.check/last-run.json` (généré, non commité).

## 2. Ce qui est fini — avec sa preuve

| Fonctionnalité | Preuve exécutable | Statut |
|---|---|---|
| Harnais du dépôt (guide, handoff, vérification unique à 8 étapes) | `pnpm check` + `AGENTS.md` + ce fichier | vérifié |
| Règles métier du mock (20 cas) | `tests/smoke.test.ts` | vérifié |
| Socle TDD de l'app client (114 cas) | `pnpm test:client` | vérifié |
| **`@resto-qr/domain`** — règles pures partagées (prix/RG6, taxe, flux de statuts, validation 1re commande, addition par portée, validité de session, convives) | `tests/domain.test.ts` (20 cas) | **done** |
| **Mock branché sur le domaine** | `tests/smoke.test.ts` 20/20 inchangé | **done** |
| **Client branché sur le domaine** (`services/pricing.ts` = adaptateur) | 114 cas client + 7 cas de prix inchangés | **done** |
| **Mock aligné sur le serveur** : session expirée, table inconnue, plat indisponible, libération de la table à la clôture | +4 cas `tests/smoke.test.ts` (24/24) et +2 cas serveur (22/22) | **done** |
| **Couche HTTP Nest** (`apps/api/src/http`) : 22 routes du contrat (menu, disponibilité, tables, sessions, convives, clôture, addition, commandes, préparation, lignes indisponibles, paiement, alertes) + filtre d'erreurs `{ code, message }` + CORS dev | `tsc --noEmit` (10/10 projets) ; **non exécutable en sandbox** (décorateurs) | **done (typecheck)** |
| **Prisma + schéma PostgreSQL** : 18 tables, 13 enums, 24 clés étrangères, 17 index — miroir de `packages/types` ; client généré (v6.19.3) ; migration initiale `20261208090000_init` (304 lignes SQL) | `prisma validate` → valide ; `prisma generate` → client généré ; `migrate diff` → SQL produit | **done (schéma)** |
| **Port de persistance + `PrismaStore`** : le cœur ne connaît plus que l'interface `Store` (22 méthodes) ; `MemoryStore` (tests/dev) et `PrismaStore` (PostgreSQL) l'implémentent ; le provider choisit selon `DATABASE_URL` | 22 cas serveur **inchangés** (mêmes assertions) ; `tsc` valide `PrismaStore` contre le client Prisma généré | **done (typecheck)** |
| **Seeder PostgreSQL** : `prisma db seed` (config `apps/api/package.json`), transformation pure testable (`seed-data.ts`) + exécuteur (`seed.ts`, TRUNCATE puis insertion ordonnée) | `apps/api/tests/seed-data.test.ts` (8 cas) ; exécution réelle → `Can't reach database server at localhost:5432` (le seed est calculé, il ne manque que la base) | **done (hors base)** |
| **`apps/api` — cœur du serveur** : menu (tri, dispo, isolation multi-tenant), sessions (QR, convives, clôture), commandes (prix **recalculé serveur**, validation 1re commande, avancement, annulation, refus, lignes indisponibles), addition par portée, demande de paiement + alerte, alertes (création/traitement) | `apps/api/tests/api-core.test.ts` (20 cas) + `pnpm test:api` | **done** |

Le cœur serveur n'importe **rien** hors `@resto-qr/types` et `@resto-qr/domain` : aucun
calcul de prix n'y est réécrit, aucun framework n'est requis pour le tester.

## 3. Ce qui est cassé, incomplet ou bloqué

- **Build** : `BLOCKED` en sandbox (vite/esbuild ne peuvent pas créer leurs process
  enfants, EPERM). À exécuter sur une machine normale : `pnpm build`.
- **Couche HTTP non testée à l'exécution** : décorateurs + métadonnées incompatibles avec
  le type-stripping qui exécute les tests. Elle est typecheckée et volontairement mince,
  mais elle n'a **jamais tourné** : à valider sur une machine normale (`node dist/main.js`
  puis `curl`/front sur `/api/...`).
- **Pas de build du serveur** : les imports internes portent `.ts` (indispensable pour
  l'exécution directe du cœur par Node). Un `tsc` classique émettrait des spécificateurs
  `.ts` invalides → il faut un bundler (esbuild/tsup) ou séparer `core` (exécuté direct) et
  `http` (compilé) avec des imports `.js`.
- **10 routes du contrat non branchées** : devices (6 : POST /devices, GET /devices/:id,
  favoris GET/POST/DELETE, GET /devices/:id/orders), `users`, `stats`, `restaurants`,
  `subscriptions`. Aucun contrôleur ne les sert encore.
- **Base jamais démarrée** : aucun SQL n'a tourné (pas de Docker dans le sandbox). Le
  mapping schéma ↔ code est vérifié par `tsc`, la transformation du seed par 8 tests, mais
  **ni les requêtes, ni les transactions de `saveOrder`, ni l'insertion du seed** n'ont été
  exécutées contre PostgreSQL. `docker compose up -d` → `db:migrate` → `db:seed` restent à
  faire sur une machine normale.
- **Pas de temps réel** : pas de gateway WebSocket (les `RealtimeEvent` restent simulés).
- `pnpm typecheck` (via Nx) n'est pas fiable en sandbox : `pnpm check` exécute `tsc`
  directement, sans Nx.

## 4. Prochaine étape (une seule, la plus petite qui avance)

**Valider Prisma de bout en bout, sur une machine avec Docker** :
`docker compose up -d` → `db:migrate` → `db:seed`, puis ajouter
`apps/api/tests/integration/prisma.test.ts` qui rejoue les 30 cas serveur contre
`PrismaStore`. C'est la seule façon de vérifier les requêtes, les transactions de
`saveOrder` et l'insertion du seed.

**Ensuite** : débloquer le build/démarrage du serveur (aucune route HTTP n'a encore été
exécutée) puis brancher le front sur `createApiClient('http')`.

## 5. Fichiers / contrats touchés (session courante)

- `packages/domain/` — **nouveau paquet** sans dépendance : `src/index.ts` (règles pures).
- `tests/domain.test.ts` — **nouveau**, 20 cas.
- `apps/api/` — **nouvelle app** : `package.json` (deps `workspace:*` + `@nestjs/*`,
  `@prisma/client`, `reflect-metadata`, `rxjs` ; devDep `prisma` ; scripts `db:*`),
  `tsconfig.json` (`experimentalDecorators`, `types: ["node"]`),
  `project.json`, `src/core/` (`store` = port + `MemoryStore`, `catalogue`, `menu`,
  `sessions`, `ordering`, `errors`, `ids`, `index`), `src/prisma/store.ts` (`PrismaStore`),
  `src/http/` (`app.module`, `main`, 4 contrôleurs, `api-exception.filter`,
  `api-core.provider`), `src/seed.ts`, `prisma/` (`schema.prisma`, `seed-data.ts`,
  `seed.ts`,
  `migrations/20261208090000_init/migration.sql`, `migration_lock.toml`), `.env` (local,
  non commité), `.env.example`, `tests/` (`run.ts`, `fixtures.ts`, `api-core.test.ts`,
  `tsconfig.json`).
- `docker-compose.yml` — **nouveau** : PostgreSQL 16 + volume + healthcheck.
- `pnpm-workspace.yaml` — `prisma` / `@prisma/client` / `@prisma/engines` autorisés à
  exécuter leur postinstall (sinon les moteurs ne se téléchargent pas).
- `.gitignore` — `.env` / `.env.local` exclus.
- `packages/api-client/src/mock.ts` — délègue les règles au domaine ; gardes alignées sur
  le serveur (session expirée, table inconnue, plat indisponible, libération de table).
- `apps/client/src/services/session.ts` — `canUseSession` délègue au domaine.
- `packages/api-client/package.json`, `apps/client/package.json`, `apps/api/package.json`
  — dépendance `@resto-qr/domain: workspace:*`.
- `apps/client/src/services/pricing.ts` — réduit à un **adaptateur** du domaine.
- `tsconfig.base.json` — alias `@resto-qr/domain`.
- `scripts/check.mjs` — 10 projets typecheck + étapes `domain` et `api`.
- `package.json` (racine) — scripts par périmètre (`test:all`, `api:typecheck`,
  `api:typecheck:tests`) et **base de données** : `db:up`, `db:setup`, `db:migrate`,
  `db:seed`, `db:reset`, `db:studio`, `db:validate`, `db:generate`, `db:push`,
  `db:down`, `db:logs`.
- `apps/api/package.json` — `db:reset` ajouté (les autres `db:*` existaient déjà).
- `AGENTS.md`, `README.md` — carte du dépôt, règles, pièges (install sandboxée,
  type-stripping).
- `pnpm-lock.yaml` — **régénéré par pnpm** (importers `packages/domain`, `apps/api`),
  jamais édité à la main.

## 6. Décisions et pièges rencontrés

- **`pnpm install` ne doit jamais tourner confiné dans le sandbox DSH** : la phase de link
  boucle (1 468 s de CPU, 0 fichier créé) et peut vider `node_modules`. Réparation hors
  confinement : `pnpm install --offline --frozen-lockfile` (~26 s depuis le store local).
  `--lockfile-only --offline --no-frozen-lockfile` fonctionne confiné (1-4 s) et suffit
  pour resynchroniser le lockfile quand seuls des paquets workspace changent.
- **Node exécute le TypeScript en strip-only** : pas de paramètres-propriétés
  (`constructor(readonly status: number)` → `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`), pas
  d'enum/namespace/décorateurs, et **les imports internes doivent porter `.ts`**.
  C'est ce qui a coûté 3 itérations sur `apps/api` — c'est maintenant écrit dans AGENTS.md.
- Le cœur serveur est **volontairement sans dépendance** : c'est la seule façon de le
  tester in-process ici, et cela force la séparation règles (domaine) / orchestration
  (core) / transport (Nest, à venir).
- Le prix d'une ligne est **recalculé côté serveur** à partir du menu : le payload client
  ne fixe jamais un montant.
- La validité de session (`sessionState` / `canUseSession`) vit **dans le domaine** : le
  mock, le serveur et `apps/client/src/services/session.ts` partagent la même règle. La
  clôture l'emporte sur l'expiration (message plus utile), une date invalide vaut
  « expirée » (dégradation sûre).
- **Port `Store` (22 méthodes)** : le cœur ne manipule plus l'état, il appelle des
  méthodes explicites (`findOrder`, `saveOrder`, `nextOrderNumber`, `listOrdersBySession`…).
  C'est ce qui rend la même logique exécutable sur tableaux **et** sur SQL sans dupliquer
  une seule règle. Ajouter une méthode au port = l'implémenter deux fois.
- **`saveOrder` persiste l'effet d'une mutation mémoire** : mise à jour des scalaires,
  suppression des lignes retirées, `update` des lignes conservées (**leur `id` est exposé au
  client** pour « ligne indisponible »), remplacement de l'historique (aucun `id` d'historique
  n'est exposé au contrat, donc c'est sans risque).
- **`nextOrderNumber`** = `max(number) + 1` par restaurant ; la contrainte
  `@@unique([restaurantId, number])` protège des créations concurrentes — il faudra un
  `retry` dans le provider, non implémenté à ce stade.
- `Session.tableNumber` n'existe **pas** en base : il est relu depuis la table liée
  (`include: { table: { select: { number: true } } }`).
- **Scripts racine vérifiés à l'exécution** : `db:validate` (schéma valide),
  `api:typecheck` (exit 0), `test:api` (30/30), `test:all` (188 tests). Non vérifiables
  dans le sandbox : tout ce qui passe par Docker (`db:up`, `db:down`, `db:logs`,
  `db:setup`) et `db:generate` (moteur Prisma → `spawn EPERM`).
- Dans le sandbox, les scripts qui appellent `pnpm` en interne échouent avec
  « Accès refusé » sur le verrou du store global : utiliser `pnpm` **11.28.5** (celui du
  projet) ou un shim local. Sur une machine normale, aucun problème.
- **`seed-data.ts` est pur, `seed.ts` exécute** : la transformation (menu → lignes +
  table de jointure) est testable sans base (8 cas), l'exécuteur ne contient que le
  TRUNCATE et les `createMany`. Le seeder **vide la base** : outil de développement
  uniquement, jamais sur des données réelles.
- ⚠️ **`ignoreDeprecations` est à proscrire ici** : TypeScript installé est **5.9.3**, et
  la valeur `"6.0"` ajoutée dans trois tsconfig a cassé la vérification (`TS5103,
  Invalid value for '--ignoreDeprecations'`). Ne pas « corriger » un warning tsc en
  touchant ce champ.
- Nest installé hors confinement : 10,1 s (87 paquets) — `@nestjs/common`, `core`,
  `platform-express` 11, `reflect-metadata`, `rxjs`. Le sandbox bloque la phase de link
  (EPERM sur `node_modules/@resto-qr`) : il faut la lancer hors confinement, après avoir
  supprimé le dossier de liens s'il est verrouillé.
- La couche `http/` est **la seule partie du dépôt non couverte par un test** : elle est
  sans logique (3 lignes par route) et typecheckée. Tout ce qui décide est dans `core/`,
  testé (22 cas).
- `apps/api` a besoin de `types: ["node"]` (pour `process.env.PORT`) et de
  `experimentalDecorators: true` (Nest) — mais **pas** de `emitDecoratorMetadata` tant que
  le serveur n'est pas compilé.
- Divergence de contrat à trancher : `GET /api/sessions/:id` et `GET /api/orders/:id`
  renvoient **404** alors que `HttpApiClient` les type `Session | undefined` /
  `Order | undefined` (le mock renvoie `undefined`). Soit le client traite 404 comme
  `undefined`, soit le serveur répond `200 null`.
- Le jeu de démo du serveur (`src/seed.ts`) est **partagé** par le serveur HTTP et les
  tests du cœur : impossible qu'ils divergent sur les prix ou les plats. Ce fichier
  disparaîtra au profit du seeder Prisma.
- **Prisma 6.19.3 installé** (3 min 30, téléchargement des moteurs) : `prisma validate`
  passe, le client est généré, et la migration initiale a été produite **sans base** avec
  `prisma migrate diff --from-empty --to-schema-datamodel … --script` (304 lignes de SQL,
  18 tables, 13 enums, 24 FK, 17 index).
- **Mapping schéma ↔ contrat** : `LocalizedText` → colonne `Json` (ajouter une langue ne
  demande pas de migration) ; montants → `Decimal(10,2)` convertis en `number` par le
  repository (le contrat expose des nombres MAD) ; libellés de commande (`dishName`,
  `OrderLineIngredient.name`, `tableNumber`) **dénormalisés** (une commande passée ne doit
  pas changer si le menu évolue) ; `Dish.ingredients[]` → table de jointure ordonnée
  `dish_ingredients` ; `RestaurantSettings` aplati en deux colonnes.
- `pnpm install` doit autoriser les postinstall de Prisma (`allowBuilds` /
  `onlyBuiltDependencies`) : sans ça, les moteurs ne se téléchargent pas et `generate`
  échoue. `prisma generate` / `migrate diff` lancent le moteur de schéma → `spawn EPERM`
  en sandbox, à lancer hors confinement.
- Erreurs serveur : `ApiError(status, message, code)` ; les messages reprennent ceux du
  mock pour que le client voie le même comportement des deux côtés.
- Une seule implémentation des prix/taxes existe désormais : `packages/domain/src/index.ts`
  (vérifié : plus aucun calcul dans `apps/client/src` ni dans `apps/api/src`).
- Node ≥ 22.6 obligatoire (type stripping) ; Node 24.21.0, TypeScript 5.9.3.

---

## Checklist « état propre » (avant de rendre la main)

- [ ] **Build** : `pnpm check` exécuté ; si `BLOQUÉ`, c'est dit explicitement (pas de faux vert).
      → ici : bloqué par le sandbox, à refaire sur machine normale.
- [x] **Tests** : 172 cas exécutables (20 façade + 18 domaine + 114 client + 20 serveur).
- [x] **Progression** : ce fichier est à jour, section 4 remplie.
- [x] **Artefacts** : pas de `dist/`, pas de `.check/` commité (gitignore), pas de fichier temporaire.
- [x] **Démarrage** : les commandes de `AGENTS.md` sont exactes pour une machine normale.

Règle : si une case ne peut pas être cochée, elle va en section 3 — et on ne dit pas
« terminé ».
