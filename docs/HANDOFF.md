# Handoff — état de la session

> Fichier **vivant** : réécrit à la fin de chaque session de travail (humain ou agent).
> Une nouvelle session le lit **avant** de toucher au code.
> Dernière mise à jour : **2026-12-14 16:45** par **agent DSH (session harnais)**.

## 1. État vérifié (la preuve, pas l'impression)

`pnpm check` (pnpm 11.28.5) → **GREEN, exit 0** sur une machine sans sandbox. Dans le
sandbox DSH : 11 étapes vertes sur 12, seul le build Vite est `BLOQUÉ` (esbuild ne peut
pas lancer de process enfant).

```
RÉSULTAT : INCOMPLETE  (≈55 s)
  ✓ environnement (Node, dépendances)              PASS
  ✓ typecheck (11 projets, tsc --noEmit)           PASS (11/11)
  ✓ lint (eslint .)                                PASS (0 erreur)
  ✓ test de comportement (mock ApiClient)          PASS   (39)
  ✓ règles métier partagées (packages/domain)      PASS   (21)
  ✓ validation Zod des formulaires                 PASS   (8)
  ✓ tests unitaires admin                          PASS   (9)
  ✓ tests unitaires restaurant                     PASS   (11)
  ✓ tests unitaires client (TDD)                   PASS   (175)
  ✓ build API Nest (tsc → dist/api)                PASS
  ✓ tests serveur (apps/api)                       PASS   (134)
  ⚠ build (vite build x3)                          BLOCKED
```

**397 tests.** L'ordre est volontaire : le build de l'API précède les tests serveur, car
le test de fumée HTTP démarre la **vraie** application depuis `dist/api` (décorateurs).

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
| **Textes du suivi de commande pilotés par le statut** — titre « Commande reçue ! » jusqu'à « servie » puis « Terminé ! » ; message sous le titre : reçue + validation en attente → « En attente de validation par le personnel », reçue sans validation → « En attente de préparation », en préparation → « Commande validée » (même si `validation` est restée `pending`), prête → « Vous serez bientôt servis », servie → « Bon appétit ! » en gras + couleur du cœur favori plein (`text-terracotta`), refusée/annulée → message d'échec ; sous-titre réduit à « Votre commande est enregistrée. » ; le tout bascule en direct via `order_updated` | `orderTitleKey` / `orderFeedback` (règles pures), `apps/client/tests/client-order-feedback.test.ts` (+6) — suite client **175/175** ; **rendu non exercé en navigateur** | **done** |
| **Point « Alertes » à la connexion + cuisine en lecture seule** — un utilisateur qui se connecte au terminal voit le point rouge « Alertes » s'il reste des alertes non traitées (revérifié à chaque changement d'onglet) ; la cuisine reçoit les alertes en temps réel mais **ne peut pas les traiter** : la liste lui est ouverte (`GET /alerts` manager/server/kitchen), le traitement reste manager/server (`403` pour la cuisine), l'UI n'affiche plus le bouton « Confirmer » mais une pastille « En attente » | `hasPendingAlerts` (règle pure, testée : `nav-unread.test.ts` +1) ; `http.test.ts` (+1 : cuisine lit 200 + `handle` 403 + serveur traite 201) — restaurant **11/11**, API **134/134** | **done** |
| **Point client « Commandes » : l'écran de suivi seul supprime le point** — la liste « Commandes » n'est plus considérée comme l'écran de suivi : un changement de statut pendant qu'on la consulte allume l'onglet (elle se rafraîchit aussi en direct) ; ouvrir la liste ou le suivi consomme le point ; si la commande en cours est inconnue du client, une commande de sa session reçue en temps réel est adoptée ; la liste « Commandes » ne mélange plus les restaurants et inclut la commande en cours | `client-nav-unread.test.ts` (+2 : `isClientOrderView` ≠ liste, `isClientOrdersList`) ; suite client **169/169** ; **non exercé en navigateur** | **done** |
| **Temps réel réparé (points rouges + suivi)** — le WebSocket du personnel lit le jeton dans `sessionStorage` (là où `login` l'écrit) et non plus `localStorage` : le terminal s'authentifie enfin (`?token=`) et reçoit commandes/alertes/menu ; le client QR n'envoie que `?session=` (jamais le jeton du personnel, même sur la même origine) ; le client **reprend sa session de table et sa commande en cours** après rechargement/autre onglet (même credential temps réel → les changements de statut arrivent, d'où le point rouge « Commandes ») | `client-realtime-credentials.test.ts` (+2 : **vrai** `WebSocketRealtimeClient` + faux `window`/`WebSocket` → `?token=` depuis `sessionStorage`, `?session=` sans jeton), `client-realtime-url.test.ts` (+4), `client-session-continuity.test.ts` (+7) ; **reproduction manuelle contre le serveur compilé** (script hors dépôt) : personnel `?token=…` → `order_created` reçu ; invité `?session=…` → `order_created` + `order_updated` reçus — total **387** | **done** |
| **Points rouges dans les barres basses** — terminal : commande créée/mise à jour → « Commandes », alerte client → « Alertes », menu modifié → « Menu » ; client : changement de statut de **la commande en cours** (hors suivi/liste) → « Commandes », `menu_updated` → « Menu ». Le point n'est pas posé sur l'onglet où l'on est, il s'efface quand on ouvre l'onglet ; la liste « Commandes » du client se rafraîchit en direct ; `aria-label` « … — Nouvelle activité » ; le compteur du panier est conservé | règles pures `tabForEvent`/`tabForPath` (terminal) et `clientTabForEvent`/`isClientOrderView`/`isClientMenuView` (client) ; `apps/restaurant/tests/nav-unread.test.ts` (+6), `apps/client/tests/client-nav-unread.test.ts` (+9) — restaurant **10/10**, client **154/154** ; **rendu non exercé en navigateur** | **done** |
| **Une adresse client = un seul restaurant** — toutes les pages du client vit sous `/r/<slug>/…` (menu, plat, panier, commandes, suivi, paiement, confirmation, plus) ; `/` est un écran neutre « Scannez le QR code » (aucun restaurant par défaut) ; l'ancien `?resto=<id>&table=<id>` est redirigé vers `/r/<ref>?table=<id>` ; la table du QR est reportée dans chaque lien ; le provider est remonté au changement de slug (aucune fuite de session/panier/commande) ; l'en-tête affiche le **nom réel** du restaurant (plus de marque de démo en dur) | `apps/client/tests/client-restaurant-scoped-urls.test.ts` (+7 : chemins par écran, deux restos → deux URLs, table reportée, lien admin = route client, redirection `?resto=`, QR canonique) — suite client **145/145** ; typecheck 11/11 + lint ; **routage non exercé en navigateur** | **done** |
| **Plat indisponible : plus aucune action possible** — liste : carte grisée + badge « Indisponible », clic sur la carte (photo et texte) neutralisé (liens `aria-disabled`, `tabIndex=-1`, `pointer-events-none`, `preventDefault`), « + » désactivé ; fiche (URL directe) : bandeau + photo grisée, « - », « + », « Ajouter au panier » désactivés, ingrédients/note bloqués via `<fieldset disabled>`, `add()` gardé ; bascule en direct par `menu_updated` | règle pure `dishInteraction` (3 capacités : ouvrable / commandable / personnalisable) ; `client-dish-details.test.ts` (+2) et `client-menu-browsing.test.ts` (+1 : un plat indisponible reste listé) — suite client **138/138** ; **rendu non exercé en navigateur** | **done** |
| **Photo d'un plat affichée aussi dans le panier** : la source d'image est décidée par une règle unique — photo du plat (`photoUrl`, y compris uploadée) > vignette de démo > dégradé ; le panier ne masque plus la photo (`photoUrl: undefined` supprimé), et la fiche plat fait de même | `apps/client/tests/client-dish-image.test.ts` (5 cas : photo prioritaire sur vignette, vignette de repli, dégradé, photo vide, cas du plat serveur `dish_tajine`) — suite client **135/135** | **done** |
| **Le QR suit l'adresse courante** : `currentClientBase()` (config) — `VITE_CLIENT_URL`, sinon en dev `http://<hôte courant>:5173/`, sinon l'origine courante ; lien affiché **et** QR utilisent cette base ; l'écran transmet `?base=` au serveur (`restaurantQrPath`), qui la valide (http/https) et l'encode | `qr.test.ts` (+4 : base locale, normalisation, base invalide 400 `qr_base_invalid`, deux bases → deux SVG) ; `http.test.ts` (+2 : `?base=` accepté et QR local ≠ QR prod, base invalide 400) ; client `client-qr-code-access.test.ts` (+3 : base sans navigateur, base explicite, lien ↔ base transmise au QR) — total **344** | **done** |
| **Pop-up de confirmation pour toutes les actions destructives** : `ConfirmDialog` + `useConfirm()` partagés dans `@resto-qr/ui` ; plus aucun `window.confirm` ; couvre les suppressions qui n'en avaient pas | Inventaire : client (vider le panier, retirer une ligne à quantité 1, retirer un convive, annuler une commande, retirer une ligne indisponible), terminal (supprimer catégorie/plat/ingrédient, refuser une commande), admin (archiver un restaurant, désactiver un compte) ; typecheck 11/11 + lint ; **rendu non exercé en navigateur** | **done** |
| **Temps réel du menu** : toute écriture (catégorie, plat, disponibilité, ingrédient) publie `menu_updated { restaurantId }` ; le client (menu + fiche plat) et le terminal (Menu + Gestion) rechargent en direct ; un invité le reçoit pour **son** restaurant, les autres restaurants rien | `events.test.ts` (+4 : catégorie, dispo/plats/ingrédients, slug → id réel, mutation refusée = silence), `realtime-access.test.ts` (invité : menu de son restaurant, pas d'un autre), `http.test.ts` (WS : client + personnel prévenus, autre restaurant isolé), client `isMenuUpdated` (+2) — total **335** | **done** |
| **Créer un ingrédient depuis le formulaire de plat** : bouton « Ajouter un ingrédient » dans le formulaire de plat, qui ouvre **le même** formulaire d'ingrédient (`IngredientForm` partagé), l'enregistre, se referme et **sélectionne** l'ingrédient créé | `apps/restaurant/tests/menu-form.test.ts` (4 cas : ajout, pas de doublon, ordre/source intacte, cocher/décocher) — suite restaurant **4/4** (nouvelle étape du `pnpm check`) ; **non exercé en navigateur** | **done** |
| **Photo de plat, même comportement que le logo** : champ image (choisir / retirer / aperçu / poids réel) qui recompresse dans le navigateur (512 px WebP via `@resto-qr/ui`, partagé avec le logo) ; le serveur stocke la data URL en fichier content-addressed et renvoie `/api/uploads/dishes/<hash>.<ext>` | `http.test.ts` (photo → URL courte servie + signature PNG, `photoUrl: null` efface, photo brute → 413 `photo_too_large`) ; `apps/admin/tests/image-resize.test.ts` importe désormais `@resto-qr/ui` ; suite API **120/120** | **done** |
| **4 catégories de base dans tout menu** (Entrées, Plats, Boissons, Desserts — `BASE_CATEGORIES` du domaine) : créées à l'ouverture d'un restaurant (`AuthCore.createRestaurant`), menu de démo aligné (thé à la menthe → Boissons), client : icône retrouvée par id **ou** par libellé FR (`categoryIconKey`) | `auth.test.ts` (création → 4 catégories, démo intacte), `api-core.test.ts` / `menu-admin.test.ts` / `seed-data.test.ts` mis à jour, `http.test.ts` (« restaurant neuf démarre avec les 4 catégories, menu vide »), `tests/domain.test.ts` (+1), `client-menu-browsing.test.ts` (+3) — suite API **119/119**, total **321** | **done** |
| **CRUD du menu côté serveur** (catégories, plats, ingrédients) : routes `manager` (`POST/PATCH/DELETE categories`, `POST/PATCH/DELETE dishes`, `GET/POST/PATCH/DELETE ingredients`), validations (nom FR obligatoire, prix ≥ 0 arrondi, position entière, allergènes, photoUrl, `ingredientIds`), catégorie non vide protégée (409), plat commandé protégé (409), isolation multi-tenant | `apps/api/tests/menu-admin.test.ts` (17 cas in-process) + `http.test.ts` (+4 : gérant crée ingrédient/catégorie/plat, serveur non gérant → 403, autre restaurant → 403, catégorie non vide 409 + ingrédient retiré du plat) — suite API **117/117** | **done** |
| **`MemoryStore` multi-restaurant** : menus et catalogues d'ingrédients indexés par restaurant (un restaurant créé depuis l'admin démarre avec un menu vide) | régression révélée par les tests HTTP (menu d'un 2e restaurant vide) ; suite API 117/117 | **done** |
| **api-client : les 10 méthodes de CRUD menu** (HTTP, mock, MSW), validations et messages alignés sur le serveur ; `deleteDish` mock refuse un plat commandé, favoris nettoyés seulement si suppression autorisée | `tests/smoke.test.ts` : **39 cas** (14 nouveaux) ; `tsc -p packages/api-client` OK | **done** |
| **Terminal restaurant — page « Menu » du gérant** : onglet de navigation bas, route `/menu` réservée au manager, sections Plats / Catégories / Ingrédients (créer, éditer, supprimer), formulaires validés par Zod, ingrédients en cases à cocher, `photoUrl`, message serveur affiché (catégorie non vide, plat commandé) | `packages/validation/tests/forms.test.ts` (**8 cas**, 3 nouveaux schémas) ; typecheck 11/11 ; **non exercé en navigateur** (build Vite bloqué par le sandbox) | **done (code)** |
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
| **Client sur l'API HTTP** : `apps/client/src/api.ts` → `createApiClient('http')` (le parcours de commande n'est plus simulé) ; le repli `brandingApi` / `firstAvailableProfile` est supprimé au profit du seul profil public | `apps/client/tests/client-restaurant-branding.test.ts` (3 cas) ; 118 cas client verts ; un lien `?resto=<id>` atteint désormais le restaurant créé par l'admin | **done** |
| **Test de fumée HTTP** : démarre `createApp()` (Nest **in-process**, port éphémère) et vérifie menu, profil public, 404 `{ code, message }`, parcours session → commande → addition, et guards 401 | `apps/api/tests/http.test.ts` ; suite API **69/69** dans `pnpm check` (étape build API avant tests) | **done** |
| **Temps réel — émission** : bus d'événements dans le cœur (`core/events.ts`), publication depuis la façade (commande créée, avancement, annulation, refus, ligne indisponible, paiement, alertes) | `apps/api/tests/events.test.ts` (8 cas : types d'événements, lectures silencieuses, copie figée, désabonnement) | **done** |
| **Temps réel — transport** : WebSocket brut `/ws?token=…` attaché au serveur HTTP, authentification par session, diffusion filtrée par restaurant, reconnexion client (2 s) | `apps/api/tests/realtime-access.test.ts` (5 cas de règle) + `http.test.ts` (3 cas de bout en bout : jeton exigé, commande poussée en direct, isolation entre restaurants) | **done** |
| **Terminal restaurant en temps réel** : `createRealtimeClient('http')` + proxy Vite `/ws` (`ws: true`) — commandes et alertes rafraîchies à la réception | typecheck/build des 3 apps dans `pnpm check` ; **non exercé en navigateur** (build Vite bloqué par le sandbox) | **done (code)** |
| **PWA client en temps réel** : la page de suivi s'abonne au canal avec sa **session de table** comme credential (`/ws?session=…`), rafraîchit la commande à chaque `order_updated`, et ne reçoit jamais les alertes du personnel | `apps/api/tests/realtime-access.test.ts` (7 cas, dont invité) + `http.test.ts` (invité : sa commande, pas celle d'une autre table, session inconnue → 4401) ; `apps/client/tests/client-realtime-order-tracking.test.ts` (3 cas) — suite API **80/80** | **done** |
| **Logo allégé au téléversement** : recompression navigateur (512 px de côté, WebP q=0.85, SVG intact), poids réel affiché dans le formulaire, fichier source accepté jusqu'à 10 Mo (au lieu de 512 Ko) | `apps/admin/tests/image-resize.test.ts` (5 cas : ratio, jamais d'agrandissement, formatage du poids, limites) | **done** |
| **Plafond serveur du logo** : data URL > 200 000 caractères → `413 logo_too_large` ; type non supporté → `400 logo_invalid` | `apps/api/tests/logo.test.ts` (4 cas) + `http.test.ts` (logo brut refusé, logo compressé accepté **et** exposé par le profil public) | **done** |
| **URL publique par restaurant = `/r/<slug>`** : `buildQrUrl`/`restaurantAccessUrl`/`parseQrTarget` basculent sur le **slug** (l'ancien `?resto=<id>` reste relu) ; le serveur résout **id ou slug** dans `requireRestaurant` et stocke toujours l'id réel (session, commande, alerte) ; le client lit l'URL complète et a une route `/r/:slug` | `apps/client/tests/client-qr-code-access.test.ts` (9 cas) + `http.test.ts` (profil/menu par slug renvoient l'id réel, session ouverte depuis le slug, slug inconnu → 404) | **done** |
| **Image QR imprimable** : `GET /api/restaurants/:ref/qr.svg[?table=<tableId>]` (SVG, correction d'erreur M), encodant exactement l'URL affichée ; téléchargeable depuis l'admin et « Gérer » (QR restaurant + QR par table) | `apps/api/tests/qr.test.ts` (3 cas : contenu encodé, base `CLIENT_URL`, rendu SVG) + `http.test.ts` (SVG servi, table inconnue → 400) ; `qrcode` ajouté à l'API | **done** |
| **Logo stocké en fichier (fin de la data URL en base)** : le contrôleur admin convertit l'image reçue en **fichier content-addressed** et n'enregistre qu'une URL courte `/api/uploads/logos/<hash>.<ext>`, servie en statique par l'API (donc derrière le proxy `/api`) | `apps/api/tests/logo-storage.test.ts` (5 cas : types, 400/413, nom content-addressed) + `http.test.ts` (création → URL courte → `GET` **200** avec signature PNG intacte) ; fichier réel observé sur disque (70 o) | **done** |

Le cœur serveur n'importe **rien** hors `@resto-qr/types` et `@resto-qr/domain` : aucun
calcul de prix n'y est réécrit, aucun framework n'est requis pour le tester.

## 3. Ce qui est cassé, incomplet ou bloqué

- **URLs client : anciens favoris/liens sans restaurant** — `/`, `/menu`, `/dish/:id`,
  `/cart`, `/orders`, `/order/:id`, `/more` **sans `/r/<slug>`** redirigent vers `/`
  (écran « Scannez le QR code ») : un ancien favori de navigateur ne s'ouvre plus
  directement, il faut passer par le QR ou le lien du restaurant (`/r/<slug>`).
  Les QR historiques `?resto=<id>` fonctionnent encore (redirigés vers `/r/<id>`,
  l'API accepte l'id) mais l'URL canonique reste `/r/<slug>`.
- **Routage client non exercé en navigateur** (build Vite bloqué) : le typage, le lint et
  la construction des URLs sont testés, mais la navigation réelle SPA (liens, redirection
  `?resto=`, remontée du provider, paramètre `?table=`) reste à vérifier à l'écran.
- **QR « local » sur un téléphone** : la base suit l'hôte de la page courante. Si
  l'admin/le terminal est ouvert via `http://localhost:5175`, le QR pointe vers
  `http://localhost:5173` — scannable seulement depuis la même machine. Pour un
  téléphone, ouvrir l'admin/le terminal par l'IP du réseau local
  (`http://192.168.x.x:5175`) : le QR utilise alors `http://192.168.x.x:5173`.
  `VITE_CLIENT_URL` reste l'override explicite.
- **Un QR déjà téléchargé/imprimé avant ce changement** garde l'ancienne adresse
  (`https://app.resto-qr.ma/r/…`) : il faut le régénérer.
- **Pop-up de confirmation non exercé en navigateur** (build Vite bloqué) : le composant
  `ConfirmDialog`/`useConfirm` est typé et linté, mais le rendu, le focus et les clics
  (Échap, fond, Annuler/Confirmer) restent à vérifier visuellement.
- **Temps réel du menu = signal de rechargement** : `menu_updated` ne porte que
  `restaurantId` (pas de diff) ; chaque écran rappelle `getMenu` / `listIngredients`. Le
  panier client garde son instantané (prix et ingrédients figés à l'ajout) ; le serveur
  recalcule et revalide à la commande.
- **Nouveaux parcours UI non exercés en navigateur** (build Vite bloqué) : formulaire
  d'ingrédient imbriqué dans le formulaire de plat, sélection après création, champ photo
  de plat (compression + aperçu). Typecheck, validation Zod et règles pures de sélection
  sont couverts ; pas le rendu ni les clics.
- **Photo de plat : le mock garde la data URL**, le serveur la convertit en
  `/api/uploads/dishes/…` (même validation `photoValue` dans le cœur) ; les apps utilisent
  HTTP. Fichiers de photos non purgés : même dette que les logos (content-addressed).
- **Restaurants déjà en base sans catégories de base** : la création provisionne désormais
  les 4 catégories, et `pnpm db:seed` recrée le menu de démo avec elles. Un restaurant créé
  **avant** ce changement (ou une base non re-seedée) garde son menu tel quel : relancer
  `pnpm db:seed` en dev, ou recréer/ajouter les catégories.
- **CRUD menu non exercé contre PostgreSQL** : `PrismaStore` implémente les nouvelles
  méthodes (typecheckées, `dist/api` construit) mais aucune base n'a été lancée ici ; à
  valider avec `docker compose up -d` + `pnpm db:migrate` (liens plat↔ingrédient
  resynchronisés en transaction).
- **Page « Menu » non testée en navigateur** (Vite bloqué par le sandbox) : le typecheck et
  la validation Zod sont couverts, pas le rendu ni les interactions.
- **Canal temps réel non testé au-delà de l'in-process** : les proxys Vite `ws: true`
  (`apps/client`, `apps/restaurant`) et la reconnexion navigateur n'ont pas été exercés
  (le build Vite est bloqué par le sandbox) ; à vérifier sur une machine normale.
- **Seuls deux écrans s'abonnent au temps réel** : la page de suivi de commande (client) et
  les listes commandes/alertes du terminal. La confirmation et l'historique restent chargés
  à la demande.
- **La PWA client dépend désormais de l'API** : plus de repli mock pour les commandes. API
  coupée = écran d'erreur avec « Réessayer » (comportement voulu), mais aucune mise en
  cache hors ligne des commandes ou du panier.
- Les interfaces admin et restaurant utilisent les flux d'authentification réels.
- `pnpm typecheck` (via Nx) n'est pas fiable en sandbox : `pnpm check` exécute `tsc`
  directement, sans Nx.
- **Fichiers de logos non purgés** : le stockage est content-addressed, donc remplacer un
  logo laisse l'ancien fichier sur disque (`UPLOADS_DIR`, par défaut `apps/api/uploads`).
  Une purge (à la mise à jour ou périodique) reste à faire, ainsi qu'un vrai stockage objet
  (S3/Supabase) pour un déploiement multi-instances.
- **Photon n’a pas répondu depuis l’environnement de validation** : `curl` a expiré après
  15 s et le navigateur a expiré après 8 s. Le champ signale maintenant clairement le
  timeout et permet une relance ; les suggestions réelles restent dépendantes de la
  disponibilité réseau du service Photon.

## 4. Prochaine étape (une seule, la plus petite qui avance)

**Purger les logos orphelins** (ou brancher un stockage objet S3/Supabase à la place du
disque local) : le stockage est content-addressed, donc chaque changement de logo laisse
l'ancien fichier. Une suppression à la mise à jour suffit en mono-instance ; le stockage
objet est la vraie réponse pour un déploiement multi-instances.

**Ensuite** : valider en navigateur le temps réel, l'upload de logo, un **QR scanné**
(ouvrir `/r/<slug>` depuis un téléphone) et le **CRUD du menu** (page « Menu » du terminal,
avec une vraie base PostgreSQL pour `PrismaStore`) sur une machine normale — et définir
`CLIENT_URL` dans `apps/api/.env` si le QR doit pointer vers `http://localhost:5173` en dev.

## 5. Fichiers / contrats touchés (session courante)

- `apps/client/src/services/order.ts` — `orderTitleKey(status)` et `orderFeedback(order)`
  (tons `waiting` / `success` / `ready` / `served` / `error`).
- `apps/client/src/pages/Order.tsx` — titre dynamique, message de suivi stylé (servie =
  gras + `text-terracotta`), anciens bandeaux de validation remplacés ; le sous-titre utilise
  le nouveau texte.
- `packages/i18n/src/index.ts` — `orderFinishedTitle`, `orderWaiting`,
  `orderAlmostServed`, `orderCancelled` ; `orderRegistered` raccourci (FR/EN/AR/ES).
- Tests : `apps/client/tests/client-order-feedback.test.ts` — **nouveau**, 6 cas.
- `apps/api/src/http/alerts.controller.ts` — `GET alerts` ouvert à `kitchen` ; `POST
  alerts/:id/handle` reste `manager`/`server`.
- `apps/restaurant/src/services/nav-unread.ts` — `hasPendingAlerts` ; `components/useNavUnread.ts`
  — alertes non traitées à la connexion / au changement d'onglet → point « Alertes » ;
  `pages/Alerts.tsx` — cuisine en lecture seule (pastille « En attente », pas de bouton,
  garde dans `handle`).
- `apps/client/src/services/nav-unread.ts` — `isClientOrderView` = suivi/paiement uniquement,
  + `isClientOrdersList` ; `store.tsx` — la liste « Commandes » reçoit le point, suivi et
  liste le consomment, adoption d'une commande de la session si la commande en cours est
  inconnue ; `pages/Orders.tsx` — historique filtré sur le restaurant + commande en cours
  toujours listée.
- `packages/i18n/src/index.ts` — `restaurant.pending` (FR/EN/AR/ES).
- Tests : `apps/restaurant/tests/nav-unread.test.ts` (+1), `apps/api/tests/http.test.ts`
  (+1), `apps/client/tests/client-nav-unread.test.ts` (+2).
- `packages/api-client/src/realtime-url.ts` — **nouveau** : `realtimeUrlFor` (URL `/ws` :
  `?session=` prioritaire, sinon `?token=`) ; `packages/api-client/src/http.ts` — jeton lu
  dans `sessionStorage` (`storedAccessToken`), `WebSocketRealtimeClient` distingue
  **invité** (un provider de session est fourni → jamais de jeton) et **personnel** ;
  `packages/api-client/tsconfig.json` + `tsconfig.base.json` —
  `allowImportingTsExtensions` (import `.ts` exécutable par Node/tests).
- `apps/client/src/services/session-continuity.ts` — **nouveau** : `canReuseSession`
  (même restaurant, même table, session utilisable) + mémorisation par restaurant de la
  session et de la commande en cours ; `apps/client/src/store.tsx` — `startSession`
  reprend la session stockée (`getSession` + profil) et restaure la commande en cours
  (`getOrder`) ; `placeOrder`/`trackOrder` mémorisent la commande de la session courante.
- Tests : `apps/client/tests/client-realtime-credentials.test.ts` (+2),
  `client-realtime-url.test.ts` (+4), `client-session-continuity.test.ts` (+7).
- `apps/restaurant/src/services/nav-unread.ts` — **nouveau** : `tabForEvent`, `tabForPath` ;
  `apps/restaurant/src/components/useNavUnread.ts` — **nouveau** : état « non vu »,
  abonnement temps réel, effacement à l'ouverture ; `apps/restaurant/src/components/Layout.tsx`
  — `BottomNav({ unread })` + point rouge (`data-unread-dot`) ; `apps/restaurant/src/App.tsx`
  — `Layout` utilise `useNavUnread()`.
- `apps/client/src/services/nav-unread.ts` — **nouveau** : `clientTabForEvent`,
  `isClientOrderView`, `isClientMenuView` ; `apps/client/src/store.tsx` — état `unreadTabs`
  (abonnement temps réel global + effacement à l'ouverture) ; `apps/client/src/components/Layout.tsx`
  — point rouge dans `BottomNav` ; `apps/client/src/pages/Orders.tsx` — liste « Commandes »
  rafraîchie sur `order_created`/`order_updated` (historique + commande en cours).
- `packages/i18n/src/index.ts` — `common.newActivity` (FR/EN/AR/ES).
- Tests : `apps/restaurant/tests/nav-unread.test.ts` (+6),
  `apps/client/tests/client-nav-unread.test.ts` (+9).
- `apps/client/src/services/paths.ts` — **nouveau** : `restaurantPath(ref, path, tableId)`
  (`/r/<slug>/…`, table reportée).
- `apps/client/src/App.tsx` — routes imbriquées sous `/r/:slug` (`RestaurantScope` +
  `Outlet`), `/` = `Entry` (écran neutre ou redirection `?resto=`), `*` → `/`.
- `apps/client/src/pages/Landing.tsx` — **nouveau** : écran neutre (réutilise
  `client.scanTitle` / `client.scanSubtitle`).
- `apps/client/src/api.ts` — plus de `RESTAURANT_ID`/`TABLE_ID` globaux ni de repli démo.
- `apps/client/src/store.tsx` — `AppProvider({ restaurantRef, tableId })`, contexte expose
  `restaurantRef`/`tableId` ; profil, session, alertes, `reorder` utilisent la ref de la route.
- `apps/client/src/components/Layout.tsx` — `BottomNav` en liens `/r/<slug>/…` ; `TopBar`
  affiche `restaurantProfile.name` (au lieu de « Le Palais Délices » / « Dar Zitoun » en dur).
- Pages client : `Menu.tsx`, `Dish.tsx`, `Cart.tsx`, `Orders.tsx`, `Order.tsx`,
  `Payment.tsx`, `Confirmation.tsx` — `getMenu(restaurantRef)` et navigations via
  `restaurantPath(...)`.
- Tests : `apps/client/tests/client-restaurant-scoped-urls.test.ts` — **nouveau**, 7 cas.
- `apps/client/src/services/dish.ts` — `dishInteraction(dish)` : `openable` / `orderable` /
  `customizable` (= `available`), règle unique de la disponibilité.
- `apps/client/src/pages/Menu.tsx` — carte indisponible : liens neutralisés, badge
  « Indisponible », image en niveaux de gris, `+` désactivé, `quickAdd` gardé.
- `apps/client/src/pages/Dish.tsx` — bandeau « Un plat n'est plus disponible », photo
  grisée, `<fieldset disabled>` sur la personnalisation/quantité/note, `-`, `+` et
  « Ajouter au panier » désactivés, `add()` gardé.
- Tests : `apps/client/tests/client-dish-details.test.ts` (+2),
  `apps/client/tests/client-menu-browsing.test.ts` (+1).
- `apps/client/src/services/dish-image.ts` — **nouveau** : `dishImageSource` (photo >
  vignette de démo > dégradé) ; `apps/client/tests/client-dish-image.test.ts` — **nouveau**,
  5 cas.
- `apps/client/src/pages/Cart.tsx` — le panier affiche la photo du plat (plus de
  `photoUrl: undefined`) ; `apps/client/src/pages/Dish.tsx` — même règle sur la fiche plat.
- `packages/config/src/index.ts` — `currentClientBase()` (base courante :
  `VITE_CLIENT_URL` → dev `http://<hôte>:5173/` → origine courante) ; `buildQrUrl` /
  `restaurantAccessUrl` par défaut sur cette base ; `restaurantQrPath()` (chemin
  `/api/restaurants/:ref/qr.svg?base=…&table=…`).
- `apps/api/src/http/qr.ts` — `resolveQrBase` (`?base=` validé http/https, sinon
  `CLIENT_URL` / domaine de production) ; `qrAccessUrl`/`renderQrSvg` prennent la base ;
  `apps/api/src/http/menu.controller.ts` — route `qr.svg?base=…`.
- `apps/admin/src/pages/Restaurants.tsx`, `apps/restaurant/src/pages/Manage.tsx` — QR
  (restaurant + table) via `restaurantQrPath`.
- Tests : `apps/api/tests/qr.test.ts` (+4), `http.test.ts` (+2),
  `apps/client/tests/client-qr-code-access.test.ts` (+3) ; `apps/client/src/services/qr.ts`
  ré-exporte `currentClientBase`/`restaurantQrPath`.
- `packages/ui/src/confirm.tsx` — **nouveau** : `ConfirmDialog` (`role="alertdialog"`,
  `aria-modal`, focus sur « Annuler », Échap/clic sur le fond) + `useConfirm()` ;
  exporté par `packages/ui/src/index.ts`.
- Écrans branchés : `apps/restaurant/src/pages/MenuAdmin.tsx` (3 suppressions),
  `Orders.tsx` (refuser une commande), `apps/admin/src/pages/Restaurants.tsx` (archiver,
  désactiver un compte), `apps/client/src/pages/Cart.tsx` (vider, retirer une ligne à
  quantité 1), `More.tsx` (retirer un convive), `Order.tsx` (annuler la commande, retirer
  une ligne indisponible). `window.confirm` supprimé partout.
- `packages/i18n/src/index.ts` — clés de confirmation (`client.*`, `admin.*`,
  `restaurant.menuDeleteMessage`, `restaurant.refuseOrder*`) en FR/EN/AR/ES.
- `packages/types/src/index.ts` — `RealtimeEvent` : + `menu_updated { restaurantId }`.
- `apps/api/src/core/index.ts` — la façade publie `menu_updated` après chaque écriture du
  menu (id réel résolu depuis le slug) ; `apps/api/src/http/realtime-access.ts` — l'invité
  porte `restaurantId` (reçoit le menu de son restaurant, jamais les alertes) ;
  `apps/api/src/http/realtime.ts` — la session fournit ce `restaurantId`.
- Consommateurs temps réel : `apps/client/src/pages/Menu.tsx` (rechargement silencieux,
  catégorie disparue → « All »), `Dish.tsx` (fiche rechargée ; plat retiré → message +
  retour), `apps/restaurant/src/pages/MenuAdmin.tsx` et `Manage.tsx` (rechargement) ;
  `apps/client/src/services/menu.ts` — `isMenuUpdated` ; `order-events.ts` — ignore
  `menu_updated`.
- Tests : `events.test.ts` (+4), `realtime-access.test.ts` (+2), `http.test.ts` (+1),
  `client-menu-browsing.test.ts` (+2).
- `packages/ui/src/image.ts` — **nouveau** : `compressImageFile`, `fitWithin`, `formatBytes`,
  `IMAGE_MAX_DIMENSION`, `IMAGE_QUALITY` (partagés logo ↔ photo de plat) ; l'ancien
  `apps/admin/src/services/image-resize.ts` est supprimé ; `LOGO_MAX_DIMENSION` /
  `LOGO_QUALITY` sortis de `@resto-qr/validation`.
- `apps/api/src/http/logo-storage.ts` — `ImageStorage` par dossier (`logos`, `dishes`),
  `createFileDishPhotoStorage`, `decodeDishPhotoDataUrl` (`photo_invalid` /
  `photo_too_large`).
- `apps/api/src/http/menu.controller.ts`, `api-core.provider.ts`, `app.module.ts` —
  `DISH_PHOTO_STORAGE` : data URL de photo → fichier + URL courte.
- `apps/restaurant/src/pages/MenuAdmin.tsx` — `IngredientForm` partagé (onglet + plat),
  bouton « Ajouter un ingrédient », sélection du créé, `DishPhotoInput`.
- `apps/restaurant/src/components/DishPhotoInput.tsx` — **nouveau** : photo de plat
  (choisir/retirer/aperçu/poids), compression via `@resto-qr/ui`.
- `apps/restaurant/src/services/menu-form.ts` — **nouveau** : `selectIngredient`,
  `toggleIngredient` (purs).
- `apps/restaurant/tests/` — **nouveau** : `run.ts`, `tsconfig.json`, `menu-form.test.ts` ;
  `scripts/check.mjs` — étape « tests unitaires restaurant » (12 étapes) ; `package.json` —
  `test:restaurant` (et dans `test:all`).
- `packages/i18n/src/index.ts` — clés `restaurant.menuPhoto*` (4 langues).
- `apps/api/tests/http.test.ts` — cas photo de plat ; `apps/admin/tests/image-resize.test.ts`
  — importe `@resto-qr/ui`.
- `packages/domain/src/index.ts` — `BASE_CATEGORIES` (Entrées 1, Plats 2, Boissons 3,
  Desserts 4, libellés FR/EN/AR/ES) ; `apps/api/src/core/menu.ts` — `seedBaseCategories` ;
  `apps/api/src/core/auth.ts` — appel à la création d'un restaurant ; `apps/api/src/seed.ts`
  — menu de démo aligné (thé à la menthe → Boissons) ; `packages/api-client/src/mock.ts` —
  ordre Boissons 3 / Desserts 4.
- `apps/client/src/services/menu.ts` — `categoryIconKey` (icône par id **ou** libellé FR) ;
  `apps/client/src/pages/Menu.tsx` — utilisation pour les filtres.
- Tests : `auth.test.ts` (+1), `api-core.test.ts`, `menu-admin.test.ts`,
  `seed-data.test.ts`, `http.test.ts` (+1 « restaurant neuf »), `tests/domain.test.ts` (+1),
  `client-menu-browsing.test.ts` (+3).
- `packages/types/src/index.ts` — payloads d'écriture du menu (`CategoryWritePayload`,
  `DishWritePayload`, `IngredientWritePayload` + `Update*`) ; `CreateDishPayload` (ancien,
  inutilisé) retiré.
- `packages/domain/src/index.ts` — `ALLERGENS` + `isAllergen` (liste canonique).
- `apps/api/src/core/store.ts` — port `Store` : 10 méthodes de CRUD menu + `MemoryStore`
  multi-restaurant (menus et catalogues par `restaurantId`).
- `apps/api/src/prisma/store.ts` — implémentation Prisma (liens `dish_ingredients`
  resynchronisés en transaction ; `updateDish`/`updateIngredient` par id).
- `apps/api/src/core/menu.ts` — 10 cas d'usage (validations, protections de suppression,
  résolution du slug) ; `apps/api/src/core/index.ts` — façade `ApiCore`.
- `apps/api/src/http/menu.controller.ts` — 10 routes `manager` (DELETE en 204).
- `apps/api/tests/menu-admin.test.ts` — **nouveau**, 17 cas ; `http.test.ts` — 4 cas CRUD.
- `packages/api-client/src/{http,mock,msw}.ts` — 10 méthodes + validations alignées ;
  `tests/smoke.test.ts` — 14 cas (39 au total).
- `apps/restaurant/src/pages/MenuAdmin.tsx` — **nouveau** (page gérant, 3 sections),
  `App.tsx` (route `/menu`), `components/Layout.tsx`/`Icons.tsx` (onglet + icône).
- `packages/validation/src/index.ts` — `categoryFormSchema`, `dishFormSchema`,
  `ingredientFormSchema`, `ALLERGEN_VALUES` ; tests `forms.test.ts` (8 cas).
- `packages/i18n/src/index.ts` — libellés « Menu » FR/EN/AR/ES.
- `apps/api/src/http/create-app.ts` — **nouveau** : construction de l'app Nest (parseurs
  JSON 2 Mo, CORS, option `memoryStore`), partagée par `main.ts` et les tests HTTP.
- `apps/api/tests/http.test.ts` — **nouveau** : 8 cas de fumée HTTP (Nest in-process
  depuis `dist/api`, port éphémère, aucun process enfant).
- `apps/api/src/http/api-core.provider.ts` — drapeau `USE_MEMORY_STORE=1`, prioritaire sur
  `DATABASE_URL` (que Prisma Client recharge depuis `.env`).
- `apps/api/src/http/main.ts` — réduit à : `.env` → `createApp()` → `listen`.
- `apps/client/src/api.ts` — `createApiClient('http')` ; suppression de `brandingApi`.
- `apps/client/src/services/branding.ts` — `loadRestaurantProfile` (profil ou `null`).
- `apps/client/src/store.tsx` — profil chargé via l'API, plus de liste de repli.
- `apps/client/tests/client-restaurant-branding.test.ts` — 3 cas (profil, échec → `null`,
  profil sans logo).
- `scripts/check.mjs` — étape « build API Nest » déplacée **avant** les tests serveur.
- `packages/types/src/index.ts` — **`RealtimeEvent`** déplacé dans le contrat partagé
  (le serveur l'émet sans dépendre de la façade client ; `@resto-qr/api-client` le
  ré-exporte).
- `apps/api/src/core/events.ts` — **nouveau** : bus (`createEventBus`) + port
  `EventPublisher` + `NO_EVENTS`.
- `apps/api/src/core/index.ts` — `createApiCore(store, events)` publie
  `order_created`, `order_updated`, `alert_created` (les cas d'usage restent purs).
- `apps/api/src/core/ordering.ts` — `requestPayment` renvoie `{ request, alert }` pour que
  la façade publie l'alerte.
- `apps/api/src/http/realtime-access.ts` — **nouveau** : règle pure « qui reçoit quoi »
  (isolation multi-tenant du canal temps réel).
- `apps/api/src/http/realtime.ts` — **nouveau** : serveur WebSocket brut `/ws`, jeton en
  query, diffusion filtrée.
- `apps/api/src/http/api-core.provider.ts`, `app.module.ts` — provider `API_EVENTS` injecté
  dans le cœur.
- `apps/api/src/http/create-app.ts` — **`startServer(app, port)`** : écoute puis attache le
  canal temps réel ; `main.ts` l'utilise.
- `apps/api/package.json` — dépendances `ws` (+ `@types/ws`).
- `packages/api-client/src/http.ts` — client WebSocket : URL **same-origin** `/ws`, jeton
  depuis le stockage de session, reconnexion automatique (2 s), arrêt au dernier
  désabonnement.
- `apps/restaurant/src/api.ts`, `apps/restaurant/vite.config.ts` — temps réel HTTP + proxy
  `/ws` avec `ws: true`.
- `apps/api/tests/events.test.ts`, `realtime-access.test.ts` — **nouveaux** ;
  `apps/api/tests/http.test.ts` — 3 cas de bout en bout ajoutés (jeton, événement en
  direct, isolation).
- `packages/config/src/index.ts` — `QrTarget.restaurant` (slug canonique ou id historique),
  `buildQrUrl` → `/r/<slug>?table=`, `parseQrTarget` relit `/r/<slug>` et `?resto=` (chemin
  seul, URL complète, paramètres seuls).
- `apps/api/src/core/menu.ts` — `requireRestaurant` résout **id puis slug** ; `getMenu` et
  `listTables` travaillent sur l'id résolu.
- `apps/api/src/core/sessions.ts`, `ordering.ts` — session et alerte enregistrent l'id
  réel même si le client a envoyé le slug.
- `apps/api/src/http/menu.controller.ts` — `GET /api/restaurants/:ref/qr.svg` (SVG).
- `apps/api/src/http/qr.ts` — **nouveau** : base `CLIENT_URL` (sinon prod), `qrAccessUrl`,
  `renderQrSvg` (`qrcode`).
- `apps/api/package.json` — dépendances `@resto-qr/config`, `qrcode` (+ `@types/qrcode`).
- `apps/client/src/api.ts`, `apps/client/src/App.tsx` — lecture de l'URL complète
  (`window.location.href`), route `/r/:slug`.
- `apps/admin/src/pages/Restaurants.tsx`, `apps/restaurant/src/pages/Manage.tsx` — URL en
  slug, QR restaurant (et QR par table côté terminal) ; le terminal charge le profil pour
  récupérer le slug.
- `packages/i18n/src/index.ts` — `admin.qrCode`, `restaurant.qrCode`,
  `restaurant.qrCodeDownload` (4 langues).
- `apps/api/src/seed.ts`, `packages/api-client/src/mock.ts` — hôtes `.local` des
  `qrCodeUrl` alignés sur `app.resto-qr.ma`.
- `apps/api/tests/qr.test.ts` — **nouveau**, 3 cas ; `http.test.ts` — 6 cas slug/QR.
- `apps/api/src/http/logo-storage.ts` — **nouveau** : décodage data URL (400/413), nom
  content-addressed, écriture disque, URL publique `/api/uploads/logos/…` ;
  `uploadsDirectory()` (`UPLOADS_DIR` surchargeable).
- `apps/api/src/http/admin.controller.ts` — convertit un logo data URL en fichier + URL
  courte avant `createRestaurant`/`updateRestaurant`.
- `apps/api/src/http/create-app.ts` — `useStaticAssets(uploadsDirectory(), { prefix:
  '/api/uploads/' })`.
- `apps/api/src/http/api-core.provider.ts`, `app.module.ts` — provider `LOGO_STORAGE`.
- `apps/api/src/core/logo.ts` — accepte aussi une **URL relative** (`/api/uploads/…`).
- `.gitignore` — `apps/api/uploads/` exclu.
- `apps/api/tests/logo-storage.test.ts` — **nouveau**, 5 cas ; `http.test.ts` — cas logo
  réécrit (fichier écrit puis servi, signature PNG vérifiée) + `UPLOADS_DIR` de test.
- `apps/admin/src/services/image-resize.ts` — **nouveau** : `fitWithin` (ratio, jamais
  d'agrandissement) + `compressImageFile` (canvas → WebP 512 px q=0.85, SVG intact) +
  `formatBytes`.
- `apps/admin/src/components/LogoInput.tsx` — recompresse avant `onChange`, affiche le
  poids réel et les dimensions obtenues ; source acceptée jusqu'à 10 Mo.
- `packages/validation/src/index.ts` — `LOGO_MAX_DIMENSION`, `LOGO_QUALITY`,
  `LOGO_FILE_MAX_BYTES` 10 Mo, `LOGO_DATA_URL_MAX_LENGTH` 200 000.
- `packages/i18n/src/index.ts` — textes du champ logo mis à jour (FR/EN/AR/ES) + clé
  `admin.logoCompressed`.
- `apps/api/src/core/logo.ts` — **nouveau** : `assertLogoPayload` (413 `logo_too_large`,
  400 `logo_invalid`) ; branché dans `AuthCore.createRestaurant/updateRestaurant`.
- `apps/admin/tests/image-resize.test.ts`, `apps/api/tests/logo.test.ts` — **nouveaux** ;
  `apps/api/tests/http.test.ts` — 2 cas logo (brut refusé, compressé accepté et exposé).
- `apps/client/src/services/realtime-session.ts` — **nouveau** : session de table courante,
  credential du canal temps réel pour un client anonyme.
- `apps/client/src/services/order-events.ts` — **nouveau** : `isOrderEvent` (règle pure).
- `apps/client/src/api.ts`, `apps/client/src/store.tsx`, `apps/client/src/pages/Order.tsx`
  — abonnement temps réel : le suivi de commande se rafraîchit à chaque `order_updated`.
- `apps/client/vite.config.ts` — proxy `/ws` (`ws: true`).
- `apps/client/tests/client-realtime-order-tracking.test.ts` — **nouveau**, 3 cas.
- `apps/api/src/http/realtime.ts` — credentials `?token=` **ou** `?session=` (invité).
- `apps/api/src/http/realtime-access.ts` — union `RealtimeSubscriber` (personnel / invité).
- `packages/api-client/src/index.ts`, `http.ts` — `createRealtimeClient(mode, getSessionId)`.
- `apps/api/tests/http.test.ts` — cas invité ajoutés ; harnais durci (une credential refusée
  fait échouer le test au lieu de passer à vide).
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

- **Point rouge client : reproduction en Node, pas en navigateur.** Le pipeline client a
  été revérifié avec les **vraies** classes contre le serveur compilé (flux menu, flux
  rechargement : `order_updated` reçu et onglet marqué). Le cas « client hors suivi »
  signalé n'a pas pu être reproduit en Node ; les changements couvrent le cas où le client
  est sur la **liste Commandes** (elle n'est plus considérée comme le suivi) et le cas où
  la commande en cours est **inconnue** (adoption d'une commande de la session). Si le point
  manque encore à l'écran : vérifier que la commande a été passée dans ce navigateur/onglet
  (session et commande mémorisées), que le client a rechargé le bundle, et que le statut
  changé est bien celui de la **commande en cours de la session**.
- **Alertes cuisine** : la lecture est ouverte à la cuisine (`kitchen`), le traitement non
  (`403`). L'UI cuisine affiche une pastille « En attente » non cliquable ; le rendez-vous
  temps réel (liste + point) n'est pas exercé en navigateur.
- **Temps réel : la preuve navigateur reste indirecte.** Le pipeline est vérifié de bout
  en bout avec les **vraies** classes client (`HttpApiClient.login`,
  `WebSocketRealtimeClient`) contre le serveur compilé, avec un faux `window` (jeton en
  `sessionStorage`, `WebSocket` réel) — mais pas dans un navigateur ni à travers le proxy
  Vite (`/ws`) : le build Vite est bloqué en sandbox.
- **Commande « en cours » côté client** : seule la commande de la **session courante** est
  suivie en direct. Si la session est clôturée/expirée (ou le stockage vidé), une nouvelle
  session est créée et l'ancienne commande n'est plus « en cours » (elle reste dans
  l'historique de l'appareil). Ouvrir une **ancienne** commande depuis l'historique
  remplace la commande suivie (`order`), donc le point rouge suit cette commande-ci
  jusqu'à la prochaine commande de la session.
- **Textes de suivi dérivés du statut, pas de `validation` seule.** `updateOrderStatus`
  ne passe pas `validation` à `approved` quand le personnel démarre la préparation : le
  client ne doit donc pas afficher « En attente de validation » dès que le statut a
  avancé. `orderFeedback` regarde le statut (et `validation` seulement tant que la
  commande est `received`). Le serveur reste inchangé : `validation` garde sa valeur
  d'origine (les tests API l'exigent) ; l'affichage, lui, suit le statut.
- **Alertes : la cuisine lit, le service traite.** `GET /api/restaurants/:id/alerts` est
  ouvert à `manager`, `server` et `kitchen` ; `POST /api/alerts/:id/handle` reste
  `manager`/`server` (403 pour la cuisine). L'UI cuisine remplace le bouton par une
  pastille « En attente ».
- **Point « Alertes » dès la connexion** : `hasPendingAlerts(listAlerts)` allume l'onglet
  s'il reste une alerte non traitée ; revérifié à chaque changement d'onglet pour refléter
  les alertes traitées depuis un autre terminal ; consommé sur l'onglet Alertes.
- **Point client : seul l'écran de suivi supprime le point.** La liste « Commandes »
  (`/orders`) n'est pas le suivi : un changement de statut pendant qu'on la consulte allume
  l'onglet (et la liste se rafraîchit en direct) ; ouvrir le suivi ou la liste consomme le
  point. Si la commande en cours est inconnue du client, une commande de sa session reçue
  en temps réel est adoptée (et mémorisée). La liste est filtrée sur le restaurant courant.
- **Credential temps réel : le jeton du personnel vit dans `sessionStorage`.** Le WebSocket
  le lit au même endroit que `HttpApiClient` (`storedAccessToken`) — l'ancien `localStorage`
  était un bug : le terminal n'était jamais authentifié (4401 en boucle, aucun événement).
  Un client qui fournit un provider de session est un **invité** : il n'envoie jamais le
  jeton du personnel, même sur une origine partagée. `realtimeUrlFor` est pur et testé.
- **Le client garde sa session de table** (`localStorage`, clés par restaurant) : reprise si
  même restaurant + même table + session utilisable, sinon nouvelle session ; il retrouve
  aussi sa commande en cours (id mémorisé). Sans cela, un rechargement crée une nouvelle
  session — autre credential — et le client ne reçoit plus les événements de sa commande
  (le point rouge « Commandes » ne peut pas fonctionner).
- **Points rouges = « activité non vue », pas un compteur.** Règles pures par app
  (`services/nav-unread.ts`) : événement → onglet, chemin → onglet. Rien n'est marqué si
  l'utilisateur est déjà sur l'onglet concerné (ou sur le suivi de commande / le menu côté
  client) ; ouvrir l'onglet efface le point. Côté client, seul l'événement de **la commande
  en cours** (`order.id`) compte — la commande d'un autre convive de la même table ne
  marque pas « Commandes ». Le point est visible sur les écrans qui affichent la barre
  basse (client : menu, panier, commandes, plus ; terminal : tous les onglets).
  Limite : après un rechargement complet de la page client, la commande en cours n'est
  plus en mémoire (`order`), donc plus de point tant qu'elle n'est pas rouverte.
- **Une adresse client = un seul restaurant, jamais un restaurant implicite.** Toutes les
  pages sont sous `/r/:slug` ; `/` est un écran neutre (le client « par défaut » de démo
  a été supprimé) ; `AppProvider` reçoit `restaurantRef` et `tableId` de la route et est
  remonté par `key={slug}` (session, panier, commande, profil repartent de zéro). Le QR
  canonique `/r/<slug>?table=<id>` conserve la table dans les liens ; l'ancien `?resto=`
  redirige. Le lien affiché par l'admin/le terminal (`restaurantAccessUrl`) et le contenu
  du QR utilisent la même fonction `buildQrUrl` — une seule source de vérité pour l'URL.
- **Plat indisponible : toutes les portes fermées côté client.** Règle pure
  `dishInteraction` (`services/dish.ts`) : un plat `available: false` n'est ni ouvrable
  depuis la liste, ni commandable, ni personnalisable — la fiche reste consultable par URL
  directe (grisée, bandeau, actions désactivées). Le favori (cœur) et le retour restent
  actifs : ce ne sont pas des actions de commande. La disponibilité bascule en direct via
  `menu_updated`.
- **Image d'un plat : photo du gérant d'abord.** `dishImageSource` (client) décide dans
  cet ordre : `dish.photoUrl` (photo uploadée/URL) → vignette de démo connue → dégradé +
  pictogramme. Le panier avait un cas spécial qui forçait `photoUrl: undefined` : supprimé.
  Le panier garde l'instantané du plat au moment de l'ajout (comportement inchangé).
- **Le QR encode l'adresse courante, pas un domaine en dur.** L'écran (admin/terminal)
  calcule `currentClientBase()` (dev : même hôte, port client 5173 ; prod : origine
  courante ; override `VITE_CLIENT_URL`) et transmet `?base=` à `/qr.svg`, qui valide
  http/https et encode exactement la même base que le lien affiché. Le serveur garde
  `CLIENT_URL`/domaine de production comme repli pour un appel direct sans `?base=`.
- **Un pop-up unique pour toutes les actions destructives** : `ConfirmDialog` + `useConfirm`
  dans `@resto-qr/ui`, jamais `window.confirm`. Focus initial sur « Annuler », Échap et clic
  sur le fond ferment, bouton de confirmation rouge (`tone="danger"`). Les bascules
  réversibles (favori, disponibilité d'un plat, langue) en sont exclues, ainsi que les
  restaurations (restaurer un restaurant, réactiver un compte).
- **Un seul type d'événement pour le menu** : `menu_updated { restaurantId }` est un signal
  « recharge le menu », pas un diff. Les écrans rappellent l'API (source de vérité) : robuste
  aux écritures multiples, rien à dupliquer côté client.
- **Le menu est public pour le restaurant** : contrairement aux commandes (cloisonnées à la
  session de table), un invité reçoit les `menu_updated` de son restaurant ; les alertes
  restent réservées au personnel. Invariant testé dans `realtime-access.test.ts`.
- **Un seul formulaire d'ingrédient** (`IngredientForm` dans `MenuAdmin.tsx`) : l'onglet
  Ingrédients et le formulaire de plat utilisent le même composant. Imbriqué dans le
  `<form>` du plat, il est rendu en `<div>` (HTML interdit les formulaires imbriqués) ;
  Entrée y soumet l'ingrédient, pas le plat. L'ingrédient créé est ajouté à la sélection
  par `selectIngredient` (règle pure testée).
- **Compression d'image partagée** : `@resto-qr/ui/src/image.ts` (512 px WebP, `fitWithin`,
  `formatBytes`) sert le logo (admin) et la photo de plat (terminal). Les constantes de
  dimension/qualité vivent dans l'UI ; `@resto-qr/validation` garde les limites de fichier
  et d'URL (`LOGO_FILE_MAX_BYTES`, `LOGO_DATA_URL_MAX_LENGTH`).
- **Photos de plats stockées comme les logos** : `ImageStorage` par dossier (`logos`,
  `dishes`), nom content-addressed, URL courte servie par l'API (`/api/uploads/dishes/…`),
  `413 photo_too_large` / `400 photo_invalid`. Même dette de purge que les logos.
- **Catégories de base = point de départ, pas liste fermée.** Les 4 catégories (Entrées,
  Plats, Boissons, Desserts) sont créées à l'ouverture de chaque restaurant depuis
  `BASE_CATEGORIES` (domaine) ; le gérant peut ensuite les renommer, les déplacer, les
  supprimer ou en ajouter. Le client affiche les catégories du menu comme filtres sous la
  recherche ; pour que les icônes de base marchent aussi sur les restaurants créés depuis
  l'admin (ids `category_…` générés), `categoryIconKey` retombe sur le libellé FR.
- **Menu : le CRUD est un contrat partagé, pas une affaire d'UI.** Les payloads vivent dans
  `@resto-qr/types`, les règles dans `apps/api/src/core/menu.ts`, et le mock rejoue les
  mêmes validations et messages pour que le client voie le même comportement en mock et en
  HTTP.
- **Suppressions protégées, pas de cascade silencieuse** : une catégorie non vide (409) et
  un plat présent dans une commande (409) sont refusés avec un message actionnable. Un
  ingrédient se supprime et est retiré des plats — les lignes de commande gardent leur
  snapshot.
- **`MemoryStore` gère plusieurs restaurants** (menus et catalogues indexés par id) : un
  restaurant créé depuis l'admin démarre avec un menu vide au lieu de retomber sur le menu
  de démo.
- **Allergènes : liste canonique dans `@resto-qr/domain`** (`ALLERGENS`, `isAllergen`),
  consommée par le serveur et le mock ; `ALLERGEN_VALUES` côté validation pour les formulaires.
- **Le slug devient l'identifiant public, l'id reste l'identifiant interne.** Le client
  envoie le slug aux routes publiques ; `requireRestaurant` résout **id puis slug** et
  les écritures (session, commande, alerte) enregistrent l'id réel. Le format historique
  `?resto=<id>` reste relu (QR déjà imprimés), le seed/mock sont alignés sur `/r/<slug>`.
  Une route `/r/:slug` côté client rend l'URL lisible et explicite.
- **Un QR encode l'URL affichée, jamais une autre** : le contenu passe par `buildQrUrl`
  (même fonction que l'UI) ; la base est `CLIENT_URL` sinon le domaine de production —
  un QR destiné à l'impression ne doit pas pointer vers localhost. Rendu **SVG**
  (vectoriel, imprimable à toute taille) avec correction d'erreur M ; `?table=` vérifie
  que la table appartient bien au restaurant.
- **Logo stocké en fichier, plus en base.** Le client continue d'envoyer une data URL
  compressée (aucun changement d'UX) ; le contrôleur la décode, l'écrit dans
  `UPLOADS_DIR/logos` et enregistre `/api/uploads/logos/<hash>.<ext>`. Le nom est le hash
  du contenu : réenvoyer la même image n'écrit pas de doublon. Le statique est monté sur
  `/api/uploads/` pour passer par le proxy `/api` existant des trois apps — aucune
  configuration CORS ni proxy supplémentaire.
- **Poids du logo : recompression à la source, plafond au serveur.** Un logo s'affiche à
  40–80 px : 512 px de côté en WebP q=0.85 est visuellement identique et divise le poids par
  ~30 (2 Mo → 20–60 Ko). Le SVG n'est **pas** rasterisé (vectoriel : le convertir dégraderait
  le rendu pour un gain nul). Le serveur refuse au-delà de 200 000 caractères (≈150 Ko) :
  les deux constantes (`@resto-qr/validation` ↔ `apps/api/src/core/logo.ts`) doivent rester
  alignées, c'est la même limite vue des deux côtés.
- **Un invité n'a pas de jeton** : pour la PWA client, la **session de table** sert de
  credential (`/ws?session=…`). Le serveur vérifie qu'elle existe sur le store et ne pousse
  que les événements dont `order.sessionId` correspond ; les alertes ne lui sont jamais
  envoyées. `RealtimeSessionIdProvider` est relu à **chaque** connexion, car la session est
  créée après le premier montage de l'app.
- **Un test d'isolation peut passer à vide** : si la credential est refusée, le socket
  s'ouvre puis se ferme, et un test « je ne reçois rien » passerait sans rien prouver.
  `http.test.ts` vérifie donc que le canal est **toujours ouvert** 150 ms après la poignée
  de main (ce défaut avait laissé passer un test dupliqué).
- **Temps réel : émission dans la façade, pas dans les cas d'usage.** `ordering.ts` reste
  pur (il renvoie ses résultats) ; c'est `createApiCore(store, events)` qui publie. Un
  `structuredClone` garantit qu'un abonné ne voit pas la commande muter après coup.
- **WebSocket brut, pas socket.io** : le client existait déjà (`WebSocketRealtimeClient`,
  JSON par message). Le jeton passe en query (`/ws?token=…`) car les navigateurs
  n'autorisent pas d'en-tête `Authorization` sur une poignée de main WebSocket.
- **Isolation multi-tenant testée à deux niveaux** : règle pure (`canReceive`, 5 cas) et
  bout en bout (un gérant d'un autre restaurant ne reçoit pas la commande, `http.test.ts`).
- **`ws` ajouté en dépendance** du serveur ; `Node ≥ 22` fournit `WebSocket` côté client de
  test, donc aucun client WS supplémentaire n'a été nécessaire.
- **Test de fumée HTTP** : il démarre la **vraie** application depuis `dist/api`, car les
  décorateurs ne s'exécutent pas depuis les sources. Conséquence : `pnpm check` construit
  l'API **avant** de lancer les tests serveur.
- **`USE_MEMORY_STORE=1`** force le store de démonstration. Ne pas compter sur
  `DATABASE_URL=` vide : Prisma Client recharge `apps/api/.env` au chargement du module et
  réinjecte la variable — symptôme observé : chaque requête HTTP mettait ~4 s puis échouait
  en 500 (PrismaStore en échec de connexion).
- **Client sur HTTP** : la PWA n'a plus de repli mock pour les commandes. Les écrans
  d'erreur + « Réessayer » sont le filet de sécurité, pas une base locale.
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
