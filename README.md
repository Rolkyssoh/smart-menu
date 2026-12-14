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
`packages/types` : 19 tables, 13 enums. Le serveur choisit son store selon
`DATABASE_URL` : PostgreSQL (`PrismaStore`) si défini, mémoire (`MemoryStore`) sinon.
Pour démarrer **sans base** sur les données de démonstration :
`USE_MEMORY_STORE=1 pnpm dev:api`.

## Comptes et authentification

Copier `apps/api/.env.example` vers `apps/api/.env`, puis remplacer
`PLATFORM_ADMIN_EMAIL` et `PLATFORM_ADMIN_PASSWORD` par les identifiants initiaux
du super-admin avant de démarrer l'API. Le mot de passe doit faire au moins
12 caractères. Au démarrage, l'API crée ce compte uniquement s'il n'existe pas ;
modifier ensuite les variables d'environnement ne réinitialise pas un mot de passe
déjà enregistré. En production, fournir ces variables au gestionnaire de secrets,
jamais au dépôt.

Le super-admin se connecte sur l'app Administration et crée les restaurants avec
leur premier compte gérant. Un gérant se connecte sur le terminal restaurant et
peut créer des comptes serveur et cuisine. La connexion utilise l'adresse e-mail
et le mot de passe définis lors de la création du compte ; aucun service d'e-mail
n'est configuré. Les mots de passe sont stockés sous forme de hash scrypt. Les
sessions sont révocables et expirent après 12 heures.

L'archivage désactive la connexion de tous les comptes du restaurant et conserve
les restaurants, commandes et sessions. Une restauration ne réactive pas les
anciennes sessions : les utilisateurs doivent se reconnecter. Les parcours client
par QR code restent anonymes. En développement, les apps admin et restaurant
proxifient `/api` vers le serveur sur le port 4200.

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
dans `@resto-qr/domain`, également utilisé par le cœur serveur (`apps/api`).

Le **temps réel** passe par un WebSocket brut sur `/ws` : le serveur pousse
`order_created`, `order_updated`, `alert_created` et `menu_updated`. Deux credentials —
`?token=<jeton>` pour le personnel (filtré par restaurant) et `?session=<id>` pour le client
QR anonyme (commandes de sa session + menu de son restaurant, jamais les alertes). Le
terminal restaurant et la page de suivi de commande s'y abonnent
(`createRealtimeClient('http')`) et se rafraîchissent en direct, avec reconnexion
automatique côté client. Une modification du menu (catégorie, plat, disponibilité,
ingrédient) est donc visible **immédiatement** chez tous les clients et terminaux du
restaurant, sans rechargement de page.

Les **barres de navigation basses** (client et terminal) affichent un **point rouge** sur
l'onglet concerné quand un événement arrive alors que l'utilisateur n'est pas sur l'écran
correspondant : nouvelle commande ou statut modifié → « Commandes », alerte client →
« Alertes », menu modifié → « Menu » ; côté client, seule la commande **en cours** du
client déclenche le point sur « Commandes ». Le point disparaît dès qu'on ouvre l'onglet.

Le terminal s'authentifie sur le canal par le **jeton de session** (stocké en
`sessionStorage`), le client QR par sa **session de table**. Le client conserve cette
session et sa commande en cours dans le stockage local : un rechargement ou un autre onglet
reste donc le même convive, reçoit toujours les changements de statut de sa commande et
garde le point rouge « Commandes ».

Côté terminal, le point « Alertes » est visible **dès la connexion** s'il reste des alertes
non traitées, et la **cuisine** voit les alertes en temps réel en **lecture seule** (elle ne
peut pas les confirmer : le bouton est remplacé par une pastille « En attente » et l'API
refuse le traitement). Côté client, seul l'écran de **suivi** de la commande est considéré
comme déjà à jour : un changement de statut pendant qu'on consulte la liste « Commandes » y
allume le point.

Sur l'écran de **suivi** d'une commande, les textes suivent le statut en direct : titre
« Commande reçue ! » puis « Terminé ! » à la remise ; message « En attente de validation par
le personnel » → « Commande validée » → « Vous serez bientôt servis » → « Bon appétit ! »
(en gras, couleur terracotta du cœur favori plein), et un message dédié si la commande est refusée ou annulée.

Chaque restaurant a une **URL publique unique** : `https://app.resto-qr.ma/r/<slug>`
(`?table=<id>` pour un QR de table). Le slug est unique et validé ; l'API résout id ou
slug. L'admin et le terminal affichent le lien et téléchargent l'image QR (SVG) servie par
`GET /api/restaurants/:ref/qr.svg?base=<adresse courante>` : le QR encode **toujours**
l'adresse depuis laquelle vous travaillez (localhost, IP du réseau local ou domaine
déployé) — `VITE_CLIENT_URL` permet de forcer une base.

Côté client, **une adresse n'affiche qu'un seul restaurant** : toutes les pages de la PWA
vivent sous `/r/<slug>` (menu, fiche plat, panier, commandes, suivi, paiement…) et la
table du QR (`?table=<id>`) est conservée dans les liens. La racine `/` est un écran
neutre « Scannez le QR code » — il n'y a plus de restaurant « par défaut » en local ; un
QR historique `?resto=<id>` est redirigé vers `/r/<ref>`. Changer de restaurant (autre
slug) repart d'une session, d'un panier et d'une commande vierges.

Toute **action destructive** (suppression d'un élément de menu, archivage, désactivation
d'un compte, annulation d'une commande, vidage du panier…) demande une confirmation dans
une boîte de dialogue (`ConfirmDialog` / `useConfirm` de `@resto-qr/ui`).

Le **gérant du restaurant** gère son menu depuis le terminal, onglet « Menu » : CRUD des
catégories, des plats (prix, catégorie, ingrédients, photo) et des ingrédients
(prix du supplément, retrait possible, allergène). Depuis le formulaire d'un plat, un
bouton « Ajouter un ingrédient » ouvre le **même** formulaire d'ingrédient ; l'ingrédient
créé est immédiatement sélectionné. La photo du plat se choisit, s'aperçoit et se
recompresse comme le logo (512 px WebP), puis est stockée en fichier côté serveur
(`/api/uploads/dishes/…`). Les règles sont côté serveur (`apps/api/src/core/menu.ts`) et
rejouées à l'identique par le mock.

Tout menu neuf démarre avec les **4 catégories de base** — Entrées, Plats, Boissons,
Desserts (`BASE_CATEGORIES` dans `@resto-qr/domain`) : ce sont elles que le client affiche
comme filtres sous la barre de recherche, à côté de « All ». Le gérant peut les renommer
ou en ajouter d'autres.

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
