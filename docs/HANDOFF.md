# Handoff — état de la session

> Fichier **vivant** : réécrit à la fin de chaque session de travail (humain ou agent).
> Une nouvelle session le lit **avant** de toucher au code.
> Dernière mise à jour : **2026-12-09 18:10** par **agent Copilot SDK**.

## 1. État vérifié (la preuve, pas l'impression)

`pnpm check` (pnpm 11.28.5, Node 22.21.1) → **GREEN, exit 0**.

```
RÉSULTAT : GREEN  (52.2 s)
  ✓ environnement (Node, dépendances)              PASS
  ✓ typecheck (11 projets, tsc --noEmit)           PASS (11/11)
  ✓ lint (eslint .)                                PASS (0 erreur)
  ✓ test de comportement (mock ApiClient)          PASS
  ✓ règles métier partagées (packages/domain)      PASS
  ✓ validation Zod des formulaires                 PASS
  ✓ tests unitaires admin                          PASS
  ✓ tests unitaires client (TDD)                   PASS
  ✓ tests serveur (apps/api)                       PASS
  ✓ build API Nest (tsc → dist/api)                PASS
  ✓ build (vite build x3)                          PASS (3/3 apps)
```

Les tests API passent également seuls : **45/45**. Détail machine du `pnpm check` :
`.check/last-run.json` (généré, non commité).

Serveur HTTP **exécuté** contre PostgreSQL (base `smart_menu`, migrée puis seedée) :

```
node ../../dist/api/apps/api/src/http/main.js     # lit apps/api/.env
GET  /api/restaurants/resto_1/menu        → 200 (menu Dar Zitoun)
POST /api/restaurants/resto_1/sessions    → 201 (session + convive, table 8)
GET  /api/restaurants/resto_1/alerts      → 200 []
```

Les 22 routes sont mappées au démarrage (`RouterExplorer`), et `pnpm dev:api`
(`tsc --watch` + `node --watch`) sert bien le menu sur le port `PORT` du `.env`.

La migration additive d'authentification/archivage a été appliquée sans reset ; les
deux migrations sont à jour. Test HTTP manuel sur un serveur mémoire au port 4201 :
connexion super-admin, création restaurant + gérant, création serveur, refus RBAC et
cross-tenant, archivage/restauration et révocation des sessions → **PASS**. Le serveur
de test a été arrêté après vérification.

## 2. Ce qui est fini — avec sa preuve

| Fonctionnalité | Preuve exécutable | Statut |
|---|---|---|
| Harnais du dépôt (guide, handoff, vérification unique à 11 étapes) | `pnpm check` + `AGENTS.md` + ce fichier | vérifié |
| Règles métier du mock (20 cas) | `tests/smoke.test.ts` | vérifié |
| Socle TDD de l'app client (114 cas) | `pnpm test:client` | vérifié |
| **`@resto-qr/domain`** — règles pures partagées (prix/RG6, taxe, flux de statuts, validation 1re commande, addition par portée, validité de session, convives) | `tests/domain.test.ts` (20 cas) | **done** |
| **Mock branché sur le domaine** | `tests/smoke.test.ts` 20/20 inchangé | **done** |
| **Client branché sur le domaine** (`services/pricing.ts` = adaptateur) | 114 cas client + 7 cas de prix inchangés | **done** |
| **Mock aligné sur le serveur** : session expirée, table inconnue, plat indisponible, libération de la table à la clôture | +4 cas `tests/smoke.test.ts` (24/24) et +2 cas serveur (22/22) | **done** |
| **Couche HTTP Nest** (`apps/api/src/http`) : 22 routes du contrat (menu, disponibilité, tables, sessions, convives, clôture, addition, commandes, préparation, lignes indisponibles, paiement, alertes) + filtre d'erreurs `{ code, message }` + CORS dev | `tsc` (typecheck + build) ; serveur compilé démarré et interrogé en HTTP (200/201/200) | **done (exécutée)** |
| **Démarrage de l'API** : `pnpm dev:api` (`tsc --watch` + `node --watch`), `pnpm start:api`, cible Nx `build`/`serve`, étape `api-build` de `pnpm check`, `.env` chargé (`DATABASE_URL`, `PORT`) | `pnpm check` étape « build API Nest » PASS ; `pnpm dev:api` a servi `/menu` ; `pnpm start:api` (entrée `dist/api/apps/api/src/http/main.js`) a servi l'API sur le port 4200 | **done** |
| **Authentification persistante et contrôle d'accès** : bootstrap super-admin par variables d'environnement, connexion e-mail/mot de passe, sessions révocables, rôles et isolation restaurant | `apps/api/tests/auth.test.ts` + test HTTP manuel : login, RBAC, cloisonnement tenant, archivage et révocation | **done** |
| **CRUD restaurants super-admin** : création avec premier gérant, édition, archivage et restauration ; gestion des comptes gérants et du personnel | `apps/api/tests/auth.test.ts` (inclus dans 45/45 tests API) + parcours HTTP manuel complet | **done** |
| **Connexion des interfaces admin et restaurant** : authentification réelle, gestion des restaurants/comptes via la façade API | typecheck, lint et build des 3 apps dans `pnpm check` ; appels HTTP du parcours admin/gérant vérifiés | **done** |
| **Autocomplétion d’adresse restaurant** : recherche Photon, timeout explicite avec relance, annulation silencieuse des saisies remplacées et rejet des réponses tardives | `pnpm check` GREEN (44 s) ; tests ciblés manuels : timeout, annulation, parsing ; timeout reproduit dans l’interface avec message dédié | **done** |
| **Validation des formulaires avec Zod** : schémas partagés pour connexion, création/modification de restaurants et comptes gérant/personnel ; messages FR/EN/AR/ES | `pnpm check` GREEN (52.2 s), typecheck 11/11 et tests Zod (connexion, slug, URL, délai, mots de passe et rôles) | **done** |
| **Logo du restaurant choisi sur le disque** : le champ logo accepte une URL ou un fichier image (PNG/JPEG/WebP/GIF/SVG, 512 Kio max) avec aperçu 80×80, nom du fichier affiché dans le champ (lecture seule), retrait de l’image et erreurs explicites | `pnpm check` GREEN (52.2 s) ; `apps/admin/tests/logo-field.test.ts` (4 cas : nom de fichier affiché, champ en lecture seule, libellé générique, URL éditable) ; tests Zod (data URL image acceptée, non-image et image trop lourde refusées) | **done** |
| **Appareils, favoris et historique par appareil** : `POST/GET /api/devices`, favoris (idempotents, supprimables) et `/api/devices/:id/orders`, sur le port `Store` (mémoire + Prisma) | `apps/api/tests/devices.test.ts` (5 cas) et parcours HTTP réel : appareil créé/reconnu, favori ajouté/supprimé, historique filtré par appareil, appareil inconnu → 404 | **done** |
| **Page menu robuste** : un restaurant inconnu (lien/QR erroné) ou une API coupée affiche un message d’erreur avec « Réessayer » au lieu d’un chargement sans fin ; la fiche plat ne laisse plus de promesse rejetée | module Vite servi vérifié (`menuError`, `loadMenu`) ; `pnpm check` GREEN | **done** |
| **URL d’accès au restaurant** : le gérant la voit dans l’onglet « Gestion » et l’admin la voit sur le bandeau de chaque restaurant (à la place du slug) ; la construction est centralisée dans `@resto-qr/config` | `client-qr-code-access.test.ts` (8 cas, dont l’URL sans table relue par le parseur client) ; `@resto-qr/config` sert `http://localhost:5173/?resto=<id>` en dev, `VITE_CLIENT_URL` sinon, domaine de production par défaut ; modules Vite servis vérifiés sur 5174/5175 | **done** |
| **Logo du restaurant diffusé partout** : le logo enregistré est exposé par un profil public (`GET /api/restaurants/:id`) et affiché dans le terminal restaurant, la PWA client et la liste admin, avec repli sur l’emblème par défaut | `GET /api/restaurants/:id` sur serveur relancé : restaurant créé avec logo → profil renvoyant le **même** logo, sans `settings` ni `address` ; suite API 45/45 (dont `api-core.test.ts`), `tests/smoke.test.ts` (25/25) et `apps/client/tests/client-restaurant-branding.test.ts` (4 cas) ; `RestaurantLogo` rendu `img` avec logo et repli sans logo (`react-dom/server`) | **done** |
| **Envoi du logo vers l’API** : le parseur JSON de Nest plafonnait à 100 Ko et transformait un logo en data URL en 500 ; limite portée à 2 Mo et erreurs de `body-parser` traduites (413 `payload_too_large`) | reproduction avant correctif (payload 273 Ko → **500**) ; après, sur serveur relancé depuis `dist` : `POST /api/admin/restaurants` avec data URL de 699 075 caractères → **201** (logo conservé), `PATCH` équivalent → **200**, corps de 3 Mo → **413 `payload_too_large`** ; `apps/api/tests/error-response.test.ts` (5 cas, suite API 45/45) ; serveur de dev 4200 rechargé vérifié | **done** |
| **Prisma + schéma PostgreSQL** : 19 tables, 13 enums — miroir de `packages/types` ; client généré (v6.19.3) ; migrations `20261208090000_init` et `20261209090000_auth_and_restaurant_archive` | `prisma migrate status` → les deux migrations à jour avec `prisma.config.ts` chargé | **done (migrations appliquées)** |
| **Port de persistance + `PrismaStore`** : le cœur ne connaît plus que l'interface `Store` (22 méthodes) ; `MemoryStore` (tests/dev) et `PrismaStore` (PostgreSQL) l'implémentent ; le provider choisit selon `DATABASE_URL` | 22 cas serveur **inchangés** ; `tsc` valide `PrismaStore` ; requêtes réelles via HTTP sur PostgreSQL (menu, session, alertes) | **done (requêtes exécutées)** |
| **Seeder PostgreSQL** : `prisma db seed` (config `apps/api/prisma.config.ts`), transformation pure testable (`seed-data.ts`) + exécuteur (`seed.ts`, TRUNCATE puis insertion ordonnée) | `apps/api/tests/seed-data.test.ts` (8 cas) ; `pnpm --filter @resto-qr/api run db:seed` → 1 restaurant, 3 utilisateurs, 2 tables, 2 catégories, 3 ingrédients, 3 plats | **done (exécuté)** |
| **`apps/api` — cœur du serveur** : menu (tri, dispo, isolation multi-tenant), sessions (QR, convives, clôture), commandes (prix **recalculé serveur**, validation 1re commande, avancement, annulation, refus, lignes indisponibles), addition par portée, demande de paiement + alerte, alertes (création/traitement) | `apps/api/tests/api-core.test.ts` (20 cas) + `pnpm test:api` | **done** |

Le cœur serveur n'importe **rien** hors `@resto-qr/types` et `@resto-qr/domain` : aucun
calcul de prix n'y est réécrit, aucun framework n'est requis pour le tester.

## 3. Ce qui est cassé, incomplet ou bloqué

- **Aucun test automatisé de la couche HTTP** : elle a été vérifiée manuellement en HTTP et
  compilée par `pnpm check`, mais rien ne la protège d'une régression (routes, filtre
  d'erreurs, CORS).
- Les routes devices (appareils et favoris) et subscriptions du contrat restent à
  implémenter ; les contrôleurs `users`, `stats` et `restaurants` sont maintenant présents.
- **Le parcours QR client tourne encore sur le mock** : un lien `?resto=<id>` vers un
  restaurant créé dans l’API affiche « Restaurant inconnu » (désormais avec un bouton
  « Réessayer », plus de spinner infini). Le correctif est d’une ligne — `createApiClient('http')`
  dans `apps/client/src/api.ts` — mais la modification a été **refusée par la revue de
  permissions** de l’environnement : à reprendre dans une session autorisée. Les routes
  appareils/favoris/historique qu’il faut alors au client sont déjà implémentées et testées.
- Les interfaces admin et restaurant utilisent les flux d'authentification réels.
- **Pas de temps réel** : pas de gateway WebSocket (les `RealtimeEvent` restent simulés).
- `pnpm typecheck` (via Nx) n'est pas fiable en sandbox : `pnpm check` exécute `tsc`
  directement, sans Nx.
- **Pas de route d’upload de fichier** : un logo choisi sur le disque est stocké en data URL
  dans `Restaurant.logoUrl` (limitée à 512 Kio côté formulaire, 2 Mo côté corps HTTP). Une
  vraie route d’upload (stockage objet + URL courte) reste à faire.
- **Photon n’a pas répondu depuis l’environnement de validation** : `curl` a expiré après
  15 s et le navigateur a expiré après 8 s. Le champ signale maintenant clairement le
  timeout et permet une relance ; les suggestions réelles restent dépendantes de la
  disponibilité réseau du service Photon.

## 4. Prochaine étape (une seule, la plus petite qui avance)

**Basculer le client sur l'API HTTP** — `apps/client/src/api.ts` : `createApiClient('http')`
au lieu de `'mock'`, puis supprimer le repli `brandingApi` / `services/branding.ts` devenu
redondant. C'est ce qui fait qu'un lien `?resto=<id>` ouvre réellement le restaurant créé
par l'admin (aujourd'hui : message « Restaurant inconnu » + « Réessayer », plus de spinner).
Les routes serveur nécessaires (menu, session, commandes, addition, alertes, **appareils,
favoris, historique**) sont toutes implémentées et testées (suite API 45/45).
⚠️ Cette modification a été **refusée par la revue de permissions** de l'environnement de
la session courante : à reprendre dans une session autorisée.

## 5. Fichiers / contrats touchés (session courante)

- `packages/domain/` — **nouveau paquet** sans dépendance : `src/index.ts` (règles pures).
- `tests/domain.test.ts` — **nouveau**, 20 cas.
- `apps/api/prisma/migrations/20261208090000_init/migration.sql` — BOM UTF-8 initial supprimé ;
  Prisma a confirmé le rejeu shadow puis l'application sur la base de développement.
- `apps/api/prisma.config.ts` — configuration Prisma CLI et commande seed ; charge
  `apps/api/.env` avec l'API native de Node, sans dépendance supplémentaire.
- `apps/api/tsconfig.build.json` — **nouveau** : émission JS (`emitDecoratorMetadata`,
  `rewriteRelativeImportExtensions`) vers `dist/api/`.
- `apps/api/scripts/dev.mjs` — **nouveau** : `tsc --watch` + `node --watch` pour `pnpm dev:api`.
- `apps/api/src/http/main.ts` — charge `apps/api/.env` (priorité à l'environnement) et
  documente le démarrage compilé.
- `apps/api/package.json` — scripts `build`, `start`, `dev`.
- `apps/api/project.json` — cibles Nx `build` et `serve`.
- `package.json` (racine) — `dev:api`, `start:api`.
- `scripts/check.mjs` — typecheck 11 projets et vérification en 11 étapes, dont validation Zod et tests admin.
- `apps/api/.env.example` — identifiants alignés sur `docker-compose.yml` + `PORT`.
- `apps/api/prisma/migrations/20261209090000_auth_and_restaurant_archive/` — migration
  additive appliquée pour les identifiants, sessions et archivage.
- `apps/api/src/core/auth.ts`, `apps/api/src/core/stats.ts` — authentification,
  permissions, CRUD d'identités et calcul des statistiques.
- `apps/api/src/http/auth.ts`, `auth.controller.ts`, `admin.controller.ts`,
  `users.controller.ts`, `stats.controller.ts` — endpoints et guards.
- `apps/api/tests/auth.test.ts`, `apps/api/tests/stats.test.ts` — tests des nouveaux
  comportements (suite API : 45/45).
- `apps/admin/src/` et `apps/restaurant/src/` — connexions et parcours de gestion
  authentifiés ; proxies Vite configurés.
- `apps/admin/src/components/AddressAutocomplete.tsx` et
  `apps/admin/src/services/geocoding.ts` — champ adresse avec suggestions Photon,
  sélection clavier/souris, chargement, erreurs de timeout distinctes, annulation des
  recherches obsolètes et attribution OpenStreetMap.
- `packages/i18n/src/index.ts` — message dédié au timeout de recherche d’adresse (FR/EN/AR/ES).
- `packages/validation/` — **nouveau paquet** Zod partagé : schémas de connexion, restaurant,
  gérant et personnel ; `tests/forms.test.ts` couvre les règles principales.
- `apps/admin/src/App.tsx`, `apps/admin/src/pages/Restaurants.tsx`,
  `apps/restaurant/src/App.tsx`, `apps/restaurant/src/pages/Manage.tsx` — validation Zod
  des cinq formulaires HTML des interfaces admin et restaurant.
- `apps/admin/src/components/LogoInput.tsx` — **nouveau** : sélection d’un fichier image,
  nom du fichier affiché (champ en lecture seule), aperçu du logo, retrait et messages
  d’erreur (type ou taille). Le fichier est lu en data URL et enregistré dans `logoUrl`
  faute de route d’upload côté API.
- `packages/config/src/index.ts` — **nouvelle source unique** de l’URL d’accès :
  `clientBaseUrl` (`VITE_CLIENT_URL` → dev `localhost:5173` → production), `parseQrTarget`,
  `buildQrUrl`, `restaurantAccessUrl`.
- `apps/client/src/services/qr.ts` — ré-exporte `@resto-qr/config` (plus de duplication).
- `apps/restaurant/src/pages/Manage.tsx` — section « Accès client » (lien + aide) dans l’onglet Gestion.
- `apps/admin/src/pages/Restaurants.tsx` — le bandeau du restaurant affiche l’URL d’accès cliquable
  à la place du slug ; `apps/admin/package.json` dépend désormais de `@resto-qr/config`.
- `packages/types/src/index.ts` — **nouveau type** `RestaurantProfile` (id, nom, slug, devise, logo).
- `packages/api-client/src/index.ts`, `http.ts`, `mock.ts`, `msw.ts` — méthode
  `getRestaurantProfile` (contrat + HTTP + mock + handler MSW).
- `apps/api/src/core/menu.ts`, `core/index.ts`, `http/menu.controller.ts` — profil public
  `GET /api/restaurants/:restaurantId` (réglages internes exclus).
- `packages/ui/src/components.tsx` — composant `RestaurantLogo` (logo enregistré, repli fourni par l’app).
- `apps/client/src/store.tsx`, `apps/client/src/components/Layout.tsx` — profil chargé au démarrage, logo dans l’en-tête.
- `apps/client/src/api.ts`, `apps/client/src/services/branding.ts`, `apps/client/vite.config.ts`
  — identité visuelle : l’API réelle est interrogée en premier (proxy `/api`), le mock sert
  de repli ; `firstAvailableProfile` est testé par `client-restaurant-branding.test.ts`.
- `apps/restaurant/src/store.tsx`, `apps/restaurant/src/components/Layout.tsx` — profil chargé après connexion, logo + nom dans l’en-tête.
- `apps/admin/src/pages/Restaurants.tsx` — vignette du logo dans la liste des restaurants.
- `apps/admin/src/components/logo-field.ts` — **nouveau** : règle d’affichage pure du champ
  logo (valeur affichée, lecture seule), sans JSX donc testable en process.
- `apps/admin/tests/` — **nouveau** : runner in-process + `logo-field.test.ts` (4 cas) et
  `tsconfig.json` ; exécuté par `pnpm test:admin` et par `pnpm check`.
- `apps/api/src/http/main.ts` — parseur JSON explicite à 2 Mo (`bodyParser: false` +
  `useBodyParser`) pour accepter un logo en data URL.
- `apps/api/src/http/error-response.ts` — **nouveau** : traduction pure exception → `{ status, code, message }`,
  y compris les erreurs `body-parser` (413 au lieu de 500).
- `apps/api/src/http/api-exception.filter.ts` — délègue à `toErrorResponse`.
- `apps/api/tests/error-response.test.ts` — **nouveau**, 5 cas (erreur métier, `HttpException`,
  corps trop volumineux, JSON malformé, erreur inattendue).
- `apps/admin/package.json`, `apps/restaurant/package.json`, `package.json`,
  `pnpm-lock.yaml`, `tsconfig.base.json` — dépendances, scripts, verrouillage et alias du
  paquet de validation.
- `packages/i18n/src/index.ts` — messages de validation Zod en FR/EN/AR/ES.
- `packages/api-client/`, `packages/types/src/index.ts`, `packages/i18n/src/index.ts` —
  contrats auth/CRUD, implémentation HTTP/mock et traductions.
- `.vscode/settings.json` — épingle le serveur de langage Prisma de l'extension à v6.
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
- `scripts/check.mjs` — 11 projets typecheck + étapes `domain`, `validation` et `api`.
- `package.json` (racine) — scripts par périmètre (`test:all`, `test:validation`, `api:typecheck`,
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
- Node ≥ 22.6 obligatoire (type stripping) ; vérifié ici avec Node 22.21.1 et TypeScript 5.9.3.
  L'API compilée a besoin de Node ≥ 22.18 (imports TS des packages workspace).
- **Démarrage de l'API** : `tsc` plutôt qu'esbuild, car Nest dépend de
  `emitDecoratorMetadata` (esbuild ne l'émet pas). Node ne peut pas exécuter les
  décorateurs legacy (`--experimental-transform-types` échoue sur `@Module`).
- **Identités et cycle de vie des restaurants** : le premier super-admin est provisionné
  avec `PLATFORM_ADMIN_EMAIL` et `PLATFORM_ADMIN_PASSWORD`; les mots de passe sont hashés,
  les jetons stockés sous forme de hash et les sessions expirent après 12 h. Le
  super-admin crée le restaurant avec son gérant, qui gère les comptes serveur/cuisine.
  Archiver conserve les données et révoque les sessions ; restaurer ne réactive pas les
  anciennes sessions. Les parcours client par QR restent anonymes.
- **Recherche d’adresse** : le formulaire admin interroge le service Photon (données
  OpenStreetMap) après trois caractères, avec debounce et annulation des requêtes
  précédentes. La requête de recherche saisie est envoyée au service Photon ; son
  attribution est affichée près du champ.
- `tsconfig.build.json` garde `rootDir: "../.."` + `outDir: "../../dist/api"` : les alias
  `@resto-qr/*` pointent vers les sources des packages, donc la racine de compilation est
  le dépôt ; l'entrée est `dist/api/apps/api/src/http/main.js`.
- `rewriteRelativeImportExtensions` (TS ≥ 5.7) réécrit les imports `.ts` en `.js` à
  l'émission : c'est ce qui permet de garder l'exécution directe du TypeScript par Node
  (tests) **et** un build Node classique.
- Le serveur charge `apps/api/.env` via `process.loadEnvFile` (API native) : une variable
  déjà définie dans l'environnement garde la priorité (`DATABASE_URL= … node …` bascule sur
  `MemoryStore`).

---

## Checklist « état propre » (avant de rendre la main)

- [x] **Build** : `pnpm check` → **GREEN, exit 0** (11 étapes, 52.2 s).
- [x] **Tests** : suite API 45/45 ; les suites façade, domaine, validation, admin et client passent aussi dans
  `pnpm check` ; les schémas Zod ont leurs tests dédiés.
- [x] **Progression** : ce fichier est à jour, section 4 remplie.
- [x] **Artefacts** : pas de `dist/`, pas de `.check/` commité (gitignore), pas de fichier temporaire.
- [x] **Démarrage** : `pnpm dev:api` et `pnpm start:api` vérifiés en HTTP sur PostgreSQL ;
  auth/CRUD/RBAC vérifiés manuellement en HTTP sur le store mémoire.

Règle : si une case ne peut pas être cochée, elle va en section 3 — et on ne dit pas
« terminé ».
