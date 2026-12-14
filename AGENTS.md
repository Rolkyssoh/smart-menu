# resto-qr — guide agent

Application de commande par QR code pour restaurants (cahier des charges v1.1).
Monorepo **Nx + pnpm**, React 19 + TypeScript + Vite. Les 3 apps frontend passent par
l'API HTTP ; le mock in-memory (et MSW) reste disponible pour les tests unitaires et les
démos sans serveur. Les **règles métier partagées** vivent dans `packages/domain`; les
schémas Zod des formulaires dans `packages/validation`. Le **serveur** (`apps/api`)
implémente le cœur métier par-dessus ces règles et expose une couche HTTP Nest
(compilée et exécutable).

## Carte du dépôt

| Chemin | Rôle |
|---|---|
| `apps/client` | PWA mobile : scan QR → menu → plat → panier → commande → « Je paie » |
| `apps/restaurant` | terminal serveur/cuisine + back-office gérant (routage par rôle) |
| `apps/admin` | super admin plateforme : restaurants, abonnements |
| `apps/api/src/core` | **cœur du serveur** (menu, sessions, commandes, addition, alertes, auth, stats) — testé in-process |
| `apps/api/src/http` | **couche HTTP Nest** (auth, RBAC, CRUD restaurants/comptes + routes métier) — compilée par `tsc`, lancée par `pnpm dev:api` |
| `apps/api/src/http/realtime.ts` | **canal temps réel** : WebSocket brut sur `/ws` (`?token=` personnel, `?session=` client QR), filtrage dans `realtime-access.ts` |
| `apps/api/src/http/logo-storage.ts` | stockage des images (logo, photo de plat) : fichier content-addressed + URL courte `/api/uploads/{logos,dishes}/…` |
| `apps/api/prisma/schema.prisma` | **schéma Prisma** (19 tables, 13 enums) — miroir de `packages/types` |
| `apps/api/src/prisma/store.ts` | implémentation **Prisma** du port `Store` — utilisée par l'API PostgreSQL |
| `docker-compose.yml` | PostgreSQL local (dev) — `docker compose up -d` |
| `apps/api/tests/` | preuve de comportement du serveur (runner in-process, comme le client) |
| `packages/domain/src/index.ts` | **règles métier pures** (prix/RG6, flux de statuts, validation, addition) — une seule implémentation |
| `packages/validation/src/index.ts` | schémas Zod partagés pour les formulaires admin et restaurant |
| `packages/api-client/src/index.ts` | façade `ApiClient` / `RealtimeClient` |
| `packages/api-client/src/mock.ts` | **données de démo** + implémentation de la façade (règles déléguées à `packages/domain`) |
| `packages/api-client/src/msw.ts` | mêmes règles exposées en HTTP (`startMockWorker`) |
| `packages/api-client/src/http.ts` | implémentation HTTP/WS réelle (admin et restaurant utilisent HTTP) |
| `packages/ui` | design system (tokens CSS + composants) |
| `packages/i18n` | FR / EN / AR / ES + RTL (arabe) |
| `packages/config` | constantes (ports, ids de démo) + preset ESLint |
| `design/` | maquette de référence (image) |
| `tests/smoke.test.ts` | preuve de comportement de la façade mock |
| `tests/domain.test.ts` | preuve des règles métier partagées (`packages/domain`) |

## Commandes

Depuis la racine. Node **≥ 22.6** requis (exécution directe du TypeScript pour les tests).

```bash
pnpm install            # après toute modification d'un package.json
pnpm check              # LA commande de vérification — voir ci-dessous
pnpm dev:client         # http://localhost:5173
pnpm dev:restaurant     # http://localhost:5174
pnpm dev:admin          # http://localhost:5175
pnpm dev:api            # serveur Nest compilé + watch (PORT de apps/api/.env, 4200 par défaut)
pnpm start:api          # serveur Nest compilé, sans watch (après pnpm build)
pnpm build              # vite build x3 + build de l'API (via Nx)
pnpm lint               # ESLint seul
pnpm typecheck          # tsc via Nx (peut échouer en sandbox : préférer pnpm check)
pnpm build              # vite build x3 (peut échouer en sandbox : voir pièges)
pnpm graph              # graphe Nx

# Tests par périmètre (tous : pnpm test:all)
pnpm test               # façade mock (tests/smoke.test.ts)
pnpm test:domain        # règles métier partagées (packages/domain)
pnpm test:validation   # schémas Zod des formulaires
pnpm test:admin         # app admin (champ logo, compression d'image)
pnpm test:restaurant    # terminal restaurant (sélection d'ingrédients du formulaire de plat)
pnpm test:api           # cœur du serveur (apps/api/tests)
pnpm test:client        # app client
pnpm api:typecheck      # tsc sur apps/api seulement

# Base de données (PostgreSQL via docker compose)
pnpm db:up              # démarre PostgreSQL
pnpm db:setup           # db:up + migrations + seed (installation d'un poste)
pnpm db:migrate         # applique les migrations
pnpm db:seed            # jeu de démonstration (VIDE la base)
pnpm db:reset           # drop + migrations + seed
pnpm db:studio          # explorateur de données
pnpm db:validate        # valide prisma/schema.prisma (aucune base requise)
pnpm db:generate        # régénère le client Prisma
pnpm db:push            # prototype : pousse le schéma sans migration
pnpm db:down            # arrête PostgreSQL
pnpm db:logs            # logs du conteneur
```

## Définition de « terminé » (non négociable)

Une tâche n'est **pas** terminée parce que le code est écrit ou que ça compile.

1. `pnpm check` sort en **0** (typecheck 11/11 + lint + tests de comportement + domain
   + validation + admin + restaurant + client + tests serveur + build API + build Vite).
2. Le comportement livré est couvert — `tests/smoke.test.ts` pour la façade,
   `tests/domain.test.ts` pour une règle métier partagée, `apps/api/tests/` pour le
   serveur — sinon tu ajoutes le cas.
3. Tu peux citer la **sortie** dans le handoff, pas ton impression.

Codes de sortie de `pnpm check` :

- `0` → vert, tu peux annoncer « terminé » ;
- `1` → rouge, ne pas annoncer « terminé » ; corriger et relancer ;
- `2` → vérification **incomplète** (étape bloquée/sautée) ; le dire explicitement.

## Règles du dépôt

- `packages/types` est le contrat : changer un statut ou un DTO exige un test qui prouve
  le nouveau comportement, et la mise à jour des apps concernées.
- Les apps passent **toujours** par `createApiClient()` / `createRealtimeClient()` ;
  jamais d'appel réseau direct dans une page.
- **Les règles métier s'écrivent dans `packages/domain`, une seule fois.** La façade mock
  et MSW les consomment ; ne jamais recopier un calcul de prix, de statut ou d'addition.
- Le cœur du serveur ne connaît que le **port `Store`** (`apps/api/src/core/store.ts`).
  Ajouter une méthode au port oblige à l'implémenter dans **les deux** : `MemoryStore`
  (tests/dev) et `PrismaStore` (PostgreSQL). Aucun `PrismaClient` ne doit apparaître
  dans `core/`.
- Aucune dépendance dans `packages/domain` : ni framework, ni stockage, ni horloge.
  Les types viennent de `@resto-qr/types` en **import de type** uniquement.
- **Ne pas éditer `pnpm-lock.yaml` à la main.** Toute modification de `package.json`
  impose `pnpm install` (le re-install implicite est désactivé, voir « Pièges connus »).
- Une seule fonctionnalité à la fois ; pas de refactor tant que `pnpm check` n'est pas vert.
- Pas de nouvelle dépendance sans nécessité démontrée (le mock doit rester autonome).
- Aucune valeur métier inventée : statuts, rôles, modes de paiement et règles viennent de
  `packages/types` et du cahier des charges.

## Conventions

- TypeScript `strict`, `noUnusedLocals` / `noUnusedParameters` : nettoie tes imports.
- Prettier (`.prettierrc.json`) + ESLint racine (`packages/config/eslint.config.js`).
- Textes UI : `LocalizedText { fr; en?; ar?; es? }`, `fr` obligatoire, autres optionnels.
- Prix : nombres (MAD), jamais de chaînes formatées.
- UI mobile-first, français par défaut ; l'arabe active le RTL.

## Pièges connus

- `verifyDepsBeforeRun` est **désactivé** (`pnpm-workspace.yaml`) pour éviter un
  re-install lent avant chaque script. Conséquence : après toute modification de
  `package.json`, lancer `pnpm install` **manuellement**, sinon les dépendances
  installées peuvent être périmées.
- **`pnpm install` dans le sandbox DSH : ne jamais le lancer confiné.** La phase de link
  (hard links) boucle indéfiniment — 1 468 s de CPU pour zéro fichier créé — et peut
  **vider** `node_modules`. Le store local suffit : hors confinement,
  `pnpm install --offline --frozen-lockfile` restaure tout en ~26 s.
- `node --test` échoue en sandbox DSH (process enfants via pipes) : `pnpm check` exécute
  les tests en in-process, ne pas remplacer par `node --test`.
- **Type-stripping (Node strip-only) : pas de syntaxe TypeScript qui génère du code.**
  Interdits dans le code exécuté par les tests : paramètres-propriétés
  (`constructor(readonly x: number)`), `enum`, `namespace`, décorateurs. Aussi :
  les imports internes d'un module exécuté par Node doivent porter l'extension `.ts`.
- **4 catégories de base dans tout menu** (`BASE_CATEGORIES` dans `@resto-qr/domain` :
  Entrées 1, Plats 2, Boissons 3, Desserts 4) : créées à l'ouverture d'un restaurant
  (`AuthCore.createRestaurant` → `seedBaseCategories`), et c'est le menu de démo. Le gérant
  peut ensuite les renommer/supprimer/ajouter. Le client affiche les catégories du menu
  comme filtres sous la recherche ; l'icône d'une catégorie de base est retrouvée par id
  **ou** par libellé FR (`categoryIconKey`), car les restaurants créés depuis l'admin ont
  des ids `category_…` générés.
- **Menu : CRUD partagé, règles côté serveur.** Les payloads (`CategoryWritePayload`,
  `DishWritePayload`, `IngredientWritePayload`) sont dans `@resto-qr/types`, les validations
  et messages dans `apps/api/src/core/menu.ts`, et le mock (`packages/api-client/src/mock.ts`)
  rejoue **les mêmes** validations/messages. Suppressions protégées : catégorie non vide
  (409), plat présent dans une commande (409) ; supprimer un ingrédient le retire des plats.
  Les routes sont `manager` uniquement (`POST/PATCH/DELETE categories|dishes|ingredients`,
  `GET ingredients`, DELETE en 204). Allergènes : liste canonique `ALLERGENS`/`isAllergen`
  dans `@resto-qr/domain`. `MemoryStore` gère un menu **par restaurant**.
- **URL publique d'un restaurant = `/r/<slug>`** (`@resto-qr/config` : `buildQrUrl`,
  `restaurantAccessUrl`, `parseQrTarget`) ; l'ancien format `?resto=<id>` reste relu.
  Côté client PWA, **toutes** les pages sont sous `/r/<slug>/…` (`App.tsx` : routes
  imbriquées, `RestaurantScope` + `Outlet`) ; `/` est un écran neutre (aucun restaurant
  par défaut) et un QR historique `?resto=` y est redirigé vers `/r/<ref>`. `AppProvider`
  reçoit `restaurantRef`/`tableId` de la route et est remonté par `key={slug}` (session,
  panier, commande, profil repartent de zéro). Construire tout lien client avec
  `restaurantPath(ref, '/cart', tableId)` (`apps/client/src/services/paths.ts`) ; pas de
  constante globale `RESTAURANT_ID` ni de repli `demoRestaurantId`. L'en-tête client
  affiche `restaurantProfile.name` (pas de marque de démo en dur).
  Côté serveur, `requireRestaurant` accepte **id ou slug** et les cas d'usage publics
  (profil, menu, session, alerte) enregistrent l'id **réel** ; les routes du personnel
  restent en id. QR : `GET /api/restaurants/:ref/qr.svg[?table=<tableId>&base=<url>]` (SVG).
  La base encodée est **l'adresse courante** : lien et QR utilisent `currentClientBase()`
  (`VITE_CLIENT_URL` → en dev `http://<hôte de la page>:5173/` → origine courante en prod),
  et l'écran la transmet par `?base=` (`restaurantQrPath`) ; le serveur refuse une base
  non http(s) (`400 qr_base_invalid`) et retombe sur `CLIENT_URL`/domaine de production
  sans `?base=`. Un QR scanné depuis un téléphone exige d'ouvrir l'admin/le terminal par
  l'IP du réseau local (pas `localhost`).
- **Temps réel = WebSocket brut, pas socket.io.** Événements : `order_created`,
  `order_updated`, `alert_created`, `menu_updated { restaurantId }` (signal « recharge le
  menu », sans diff). Deux credentials : `/ws?token=<jeton>` (personnel, vérifié par
  `AuthCore`) et `/ws?session=<id>` (client QR **anonyme** — sa session de table fait office
  de credential). Tout passe en query : un WebSocket n'accepte pas d'en-tête `Authorization`.
  Le **jeton du personnel** est lu dans `sessionStorage` (là où `HttpApiClient.login`
  l'écrit) — jamais `localStorage` ; `realtimeUrlFor` (`packages/api-client/src/realtime-url.ts`)
  construit l'URL (fonction pure testée). Un client créé **avec** un provider de session
  (`createRealtimeClient('http', getRealtimeSession)`) est un invité : il n'envoie jamais
  le jeton du personnel, même sur une origine partagée ; sans provider (terminal, admin),
  c'est le jeton `?token=` qui part. Filtrage (`realtime-access.ts`, règle pure testée) :
  le personnel reçoit tout son
  restaurant ; l'invité reçoit les commandes de **sa** session, le `menu_updated` de **son**
  restaurant, et jamais les alertes. Consommateurs : client `Menu.tsx` + `Dish.tsx`,
  terminal `MenuAdmin.tsx` + `Manage.tsx`, plus `Orders.tsx`/`Alerts.tsx`/`Order.tsx` pour
  les commandes. Les apps Vite qui consomment le canal proxifient `/ws` avec `ws: true`.
- **Toute action destructive passe par un pop-up de confirmation.** Composant partagé
  `ConfirmDialog` + hook `useConfirm()` dans `@resto-qr/ui` (`src/confirm.tsx`) :
  `confirm({ title, message?, confirmLabel, cancelLabel, onConfirm })`, puis `{dialog}`
  une fois dans le JSX de l'écran. **Jamais de `window.confirm`.** Couverts : suppression
  catégorie/plat/ingrédient (terminal), refus d'une commande, archivage d'un restaurant et
  désactivation d'un compte (admin), vidage du panier, retrait d'une ligne (quantité 1 ou
  ligne indisponible), retrait d'un convive et annulation d'une commande (client). Les
  bascules réversibles (favori, disponibilité d'un plat, langue) ne demandent pas de
  confirmation. Le dialogue a `role="alertdialog"`, focus initial sur « Annuler », Échap
  et clic sur le fond ferment.
- **Le client PWA garde sa session de table et sa commande en cours**
  (`localStorage`, clés par restaurant ; `apps/client/src/services/session-continuity.ts`).
  Au montage, `startSession` reprend la session stockée si `canReuseSession` (même
  restaurant, même table, ni clôturée ni expirée) — sinon en crée une nouvelle — et restaure
  la commande en cours de cette session. C'est ce qui permet au canal temps réel (credential
  = session) de continuer à recevoir les changements de statut et au point rouge
  « Commandes » de fonctionner après un rechargement ou dans un autre onglet. Ne pas
  « simplifier » en recréant une session à chaque chargement : cela coupe le temps réel des
  commandes en cours.
- **Points rouges des barres basses = activité non vue.** `services/nav-unread.ts` de
  chaque app mappe événement → onglet et chemin → onglet : terminal `orders` ←
  `order_created`/`order_updated`, `alerts` ← `alert_created`, `menu` ← `menu_updated` ;
  client `orders` ← événement de **la commande en cours** uniquement, `menu` ←
  `menu_updated`. Côté client, seul l'écran de **suivi** (`/order/…`) est « déjà à jour » :
  la liste « Commandes » (`/orders`) reçoit le point (elle se rafraîchit aussi en direct) et
  l'ouvrir le consomme, comme le suivi. Si la commande en cours est inconnue, une commande
  de la session reçue en temps réel est adoptée. Côté terminal, des alertes **non traitées**
  allument « Alertes » dès la connexion (`hasPendingAlerts`) et à chaque changement
  d'onglet. L'état vit dans `useNavUnread` (terminal) et dans `AppProvider` (`unreadTabs`,
  client — il doit survivre entre les pages) ; un point n'est jamais posé sur l'onglet actif
  et s'efface à son ouverture. `BottomNav` affiche le point (`data-unread-dot`) + `aria-label`
  « … — Nouvelle activité ». Le badge compteur du panier client est distinct et conservé.
  Tout nouvel événement temps réel doit être mappé ici (ou explicitement ignoré).
- **Textes du suivi client = fonction du statut.** `orderTitleKey` (« Commande reçue ! »
  jusqu'à `served`, puis « Terminé ! ») et `orderFeedback` (`apps/client/src/services/order.ts`) :
  message sous le titre selon le statut — reçue : validation en attente / validée / en
  attente de préparation ; en préparation : « Commande validée » ; prête : « Vous serez
  bientôt servis » ; servie : « Bon appétit ! » en gras + `text-terracotta` (couleur du
  cœur favori plein) ; refusée/annulée :
  message d'échec. Ne pas se fier à `validation === 'pending'` au-delà de `received` :
  `updateOrderStatus` ne marque pas `validation` comme approuvée quand la préparation
  démarre. Le rendu de `Order.tsx` applique le ton (`waiting`/`success`/`ready`/`error` en
  bandeau, `served` en grand texte).
- **Alertes : la cuisine en lecture seule.** `GET /api/restaurants/:id/alerts` est ouvert à
  `manager`, `server` et `kitchen` ; `POST /api/alerts/:id/handle` reste réservé à
  `manager`/`server` (la cuisine reçoit 403). Dans `pages/Alerts.tsx`, `role === 'kitchen'`
  → aucune action (pastille « En attente » non cliquable), et la garde `handle` refuse aussi
  côté UI. Le point « Alertes » reste visible pour la cuisine (elle consulte en direct).
- **Plat indisponible : aucune action de commande.** Règle unique `dishInteraction`
  (`apps/client/src/services/dish.ts`) : `available: false` → ni ouvert depuis la liste
  (liens neutralisés : `aria-disabled`, `tabIndex=-1`, `pointer-events-none`, `preventDefault`),
  ni commandé (`+` et « Ajouter au panier » désactivés, garde dans `quickAdd`/`add`), ni
  personnalisable (fiche : `<fieldset disabled>` autour de la personnalisation, de la
  quantité et de la note ; photo grisée, bandeau « Indisponible »). La fiche reste
  accessible par URL directe ; favori et retour restent actifs. La disponibilité bascule
  en direct via `menu_updated`.
- **Image d'un plat : la photo du gérant d'abord.** Règle unique `dishImageSource`
  (`apps/client/src/services/dish-image.ts`) : `dish.photoUrl` (photo uploadée ou URL) →
  vignette de démo connue (`thumbPhotos`/`detailPhotos`) → dégradé + pictogramme. Utilisée
  par le panier et la fiche plat ; le menu passe par `DishVisual`, même priorité. Ne pas
  refaire de cas spécial qui masque `photoUrl` (le panier le faisait).
- **Images (logo, photo de plat) : recompressées, puis stockées en fichier — jamais en
  base.** La compression est partagée dans `@resto-qr/ui` (`src/image.ts` :
  `compressImageFile` 512 px WebP q=0.85, SVG intact, `fitWithin`, `formatBytes`) ; le
  formulaire envoie une data URL, le contrôleur (admin pour le logo, `MenuController` pour
  la photo de plat) la convertit en fichier content-addressed
  (`apps/api/src/http/logo-storage.ts`) et n'enregistre qu'une URL courte
  `/api/uploads/logos/…` ou `/api/uploads/dishes/…`, servie en statique par l'API (donc
  derrière le proxy `/api`). Garde-fous serveur : `413 logo_too_large` / `photo_too_large`
  au-delà de `LOGO_DATA_URL_MAX_LENGTH` (200 000 car. ≈ 150 Ko), `400 logo_invalid` /
  `photo_invalid` pour un type non supporté. `UPLOADS_DIR` surcharge le répertoire.
  Le mock garde la data URL (même validation) : seules les apps HTTP stockent en fichier.
  ⚠️ Dans le formulaire de plat, le formulaire d'ingrédient (`IngredientForm` partagé)
  est rendu en `<div>` (pas de `<form>` imbriqué) et Entrée y soumet l'ingrédient, pas le
  plat.
- **Prisma** : ses moteurs se téléchargent au `postinstall`, donc `prisma` et
  `@prisma/engines` doivent rester dans `allowBuilds` / `onlyBuiltDependencies`
  (`pnpm-workspace.yaml`). `prisma generate` et `prisma migrate diff` lancent un process
  enfant (moteur de schéma) : ils échouent en sandbox (`spawn EPERM`) — les lancer hors
  confinement ou sur une machine normale. `prisma validate` fonctionne partout.
- `DATABASE_URL` vit dans `apps/api/.env` (non commité, cf. `.env.example`) ; `PORT` y est
  aussi lu (défaut 4200). Le serveur charge ce fichier au démarrage, une variable déjà
  définie dans l'environnement garde la priorité.
- `USE_MEMORY_STORE=1` force le store de démonstration (aucune base). C'est ce que fait le
  test de fumée HTTP. Ne pas utiliser `DATABASE_URL=` vide : Prisma Client recharge
  `apps/api/.env` au chargement et réinjecte la variable.
- `apps/api/tests/http.test.ts` démarre l'application Nest **compilée** (`dist/api`) :
  `pnpm check` construit l'API **avant** les tests serveur. Un `pnpm test:api` isolé
  suppose donc que le build existe (`pnpm --filter @resto-qr/api run build`).
- **L'API se compile avec `tsc`**, pas avec un bundler : Nest a besoin des métadonnées de
  décorateurs (`emitDecoratorMetadata`), qu'esbuild ne produit pas. `pnpm --filter
  @resto-qr/api run build` écrit dans `dist/api/` (racine, gitignoré) ; l'entrée est
  `dist/api/apps/api/src/http/main.js` (la racine de compilation est le dépôt, car les
  alias `@resto-qr/*` pointent vers les sources des packages).
- L'API compilée importe `@resto-qr/domain` depuis sa **source TypeScript** : il faut
  Node ≥ 22.18 (type stripping activé par défaut) pour la lancer sans flag.
- Si `node_modules` est incomplet (install interrompu), les commandes `dev:*` échouent avec
  `Cannot find package 'esbuild'` : relancer `pnpm install` sur une machine normale.
  L'étape `env` de `pnpm check` détecte les paquets critiques manquants.
- Le build Vite peut être impossible en sandbox (esbuild/vite lancent des process enfants) :
  `pnpm check` le marque `BLOQUÉ` et sort en 2 — ce n'est **pas** un vert.
- `node_modules` est en liens durs depuis le store pnpm du workspace : ne pas déplacer le
  projet ni copier `node_modules` ailleurs.
- Le mock amorce des commandes/alertes de démo au chargement ; les tests ne doivent pas
  dépendre de leur nombre, seulement de leurs invariants.

## Fin de session

Remplir `docs/HANDOFF.md` : état vérifié (sortie de `pnpm check`), ce qui est cassé,
**une** prochaine étape. Ne jamais rendre la main sur un état non décrit.
