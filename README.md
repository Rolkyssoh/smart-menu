# resto-qr

Monorepo **Nx + pnpm** pour l'application de commande par QR code pour restaurants
(cahier des charges v1.1). 3 apps frontend + 1 app serveur + 6 packages partagés, en
React + TypeScript + Vite.

## Structure

```
apps/
  client/        # PWA mobile-first : scan QR → menu → plat → panier → commande → « Je paie »
  restaurant/    # terminal serveur/cuisine + back-office gérant (routing par rôle)
  admin/         # super admin plateforme : restaurants + abonnements
  api/           # serveur : cœur métier testé (src/core) + couche HTTP Nest (src/http) + schéma Prisma
packages/
  types/         # contrat partagé (statuts, rôles, DTOs) — source de vérité
  domain/        # règles métier pures (prix/RG6, statuts, validation, addition) — une seule implémentation
  api-client/    # façade ApiClient typée : mock in-memory + MSW + HTTP + WebSocket
  ui/            # design system (tokens CSS + composants)
  i18n/          # traductions FR/EN/AR/ES + RTL (arabe)
  config/        # presets ESLint + constantes partagées
```

## Commandes

```bash
pnpm install
pnpm dev:client       # http://localhost:5173
pnpm dev:restaurant   # http://localhost:5174
pnpm dev:admin        # http://localhost:5175
pnpm dev:api          # serveur Nest compilé + watch — http://localhost:4200/api
pnpm start:api        # serveur Nest compilé, sans watch
pnpm build            # build des 3 apps + de l'API (via Nx)
pnpm typecheck        # tsc --noEmit sur tous les projets
pnpm lint             # ESLint (flat config partagée)
pnpm test:domain      # règles métier partagées seules
pnpm graph            # graphe de dépendances Nx
```

## Base de données

```bash
pnpm db:up            # démarre PostgreSQL 16 (docker-compose.yml)
cp apps/api/.env.example apps/api/.env
pnpm db:setup         # db:up + migrations + seed
pnpm db:studio        # explorateur de données
```

Autres commandes : `db:migrate` (migrations), `db:seed` (jeu de démonstration, **vide la
base**), `db:reset` (repart de zéro), `db:validate` (valide le schéma, sans base),
`db:generate` (régénère le client Prisma), `db:down`, `db:logs`.

Le schéma (`apps/api/prisma/schema.prisma`) est le miroir relationnel de
`packages/types` : 18 tables, 13 enums. Le serveur choisit son store selon
`DATABASE_URL` : PostgreSQL (`PrismaStore`) si défini, mémoire (`MemoryStore`) sinon.

## Contrat d'API (mockable puis branchable)

La façade unique `ApiClient` / `RealtimeClient` (`@resto-qr/api-client`) permet
de changer d'implémentation **sans toucher aux apps** :

```ts
createApiClient('mock')   // mock in-memory typé (défaut, aucune config)
createApiClient('http')   // HTTP réel vers /api/... (fetch)
startMockWorker()         // MSW : interception réseau des fetch('/api/...')
createRealtimeClient('http') // WebSocket réel
```

Le mock in-memory et les handlers MSW partagent les **mêmes règles métier**
(statuts, prix, disponibilité, alertes) : elles sont implémentées une seule fois
dans `@resto-qr/domain`, que le futur serveur (`apps/api`) importera à l'identique.

## Choix techniques

- **pnpm 11** : `nodeLinker: hoisted` et `onlyBuiltDependencies` dans
  `pnpm-workspace.yaml` (plus `.npmrc`).
- **Packages consommés en source** via les alias `@resto-qr/*` (tsconfig paths +
  `vite-tsconfig-paths`) ; les apps déclarent aussi les dépendances `workspace:*`
  pour le graphe Nx.
- **Règles métier partagées** : `@resto-qr/domain` n'a **aucune dépendance** (pas de
  framework, pas de stockage, pas d'horloge) — il est exécutable tel quel par les
  tests in-process et par un serveur.
- **PWA** : `vite-plugin-pwa` sur l'app client (manifest + cache des images du menu).
- **i18n** : `react-i18next`, détection RTL pour l'arabe.

## Vérification

`pnpm check` est **le** point d'entrée (Node ≥ 22.6) :

1. `env` — Node + dépendances installées ;
2. `typecheck` — `tsc --noEmit` sur les 10 projets ;
3. `lint` — `eslint .` ;
4. `test` — `tests/smoke.test.ts`, comportement de la façade mock (statuts, prix, RG6,
   disponibilité, temps réel) ;
5. `domain` — `tests/domain.test.ts`, les règles métier partagées (prix, flux de
   statuts, validation de la 1re commande, addition par portée) ;
6. `unit` — tests unitaires de l'app client ;
7. `api` — `apps/api/tests/`, le cœur du serveur (menu, sessions, commandes, addition,
   alertes) exécuté in-process sans HTTP ;
8. `build` — `vite build` des 3 apps.

Sortie **0** = vérifié de bout en bout ; **1** = échec ; **2** = vérification incomplète
(étape bloquée/sautée, par ex. build impossible en sandbox). Le détail est écrit dans
`.check/last-run.json`.

`pnpm test`, `pnpm test:domain` et `pnpm lint` restent disponibles séparément. En
environnement sandboxé, `vite build` et `nx graph` peuvent échouer (process enfants via
pipes) : c'est pour cela que `pnpm check` distingue « bloqué » de « vert ». Sur une machine
classique, tout passe.

`pnpm build` (Nx) suppose des dépendances installées et un lockfile à jour.
