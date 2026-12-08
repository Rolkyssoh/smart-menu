# Handoff — état de la session

> Fichier **vivant** : réécrit à la fin de chaque session de travail (humain ou agent).
> Une nouvelle session le lit **avant** de toucher au code.
> Dernière mise à jour : **2026-11-13 01:05** par **agent DSH (session harnais)**.

## 1. État vérifié (la preuve, pas l'impression)

Commande : `pnpm check` → **INCOMPLET** — 5 étapes vertes, le build est bloqué par
l'environnement sandboxé (ce n'est pas une erreur du code).

```
RÉSULTAT : INCOMPLETE  (24.4 s)
  ✓ environnement (Node, dépendances)              PASS
  ✓ typecheck (8 projets, tsc --noEmit)            PASS
  ✓ lint (eslint .)                                PASS
  ✓ test de comportement (mock ApiClient)          PASS   (20/20)
  ✓ tests unitaires client (TDD)                   PASS   (114/114)
  ⚠ build (vite build x3)                          BLOCKED
```

Détail machine : `.check/last-run.json` (généré, non commité).

## 2. Ce qui est fini — avec sa preuve

| Fonctionnalité | Preuve exécutable | Statut |
|---|---|---|
| Harnais du dépôt (guide, handoff, vérification unique) | `pnpm check` + `AGENTS.md` + ce fichier | vérifié |
| Règles métier du mock (20 cas : statuts, prix, RG6, dispo, réel, alertes, addition, devices, favoris, historique, convives, validation, indispo, session, sans table) | `tests/smoke.test.ts` | vérifié |
| Facturation des ingrédients **ajoutés** (bug corrigé dans `mock.ts`) | cas « surcharge des ajouts » : 85 + 5 = 90 × 2 = 180 | vérifié |
| Lockfile resynchronisé avec `apps/admin` (`vite-plugin-pwa`) | `pnpm install` ne refuse plus le lockfile | vérifié |
| **Socle TDD de l'app client** (`apps/client/tests/`) | `pnpm test:client` — runner in-process + `tsconfig` dédié + garde-fou du backlog | vérifié |
| `client-menu-browsing` | 7 cas ; `services/menu.ts` ; `pages/Menu.tsx` | **done** |
| `client-dish-details` | 5 cas ; `services/dish.ts` ; `pages/Dish.tsx` | **done** |
| `client-ingredient-customization` (RG6) | 8 cas ; `services/pricing.ts` | **done** |
| `client-cart-and-order-validation` | 10 cas ; `services/cart.ts` ; `pages/Cart.tsx` | **done** |
| `client-language-selection` | 8 cas ; `services/language.ts` ; `main.tsx` + `More.tsx` | **done** |
| `client-call-waiter` | 6 cas ; `services/alerts.ts` ; `ApiClient.createAlert` | **done** |
| `client-bill-request` | 3 cas ; `services/bill.ts` ; `ApiClient.getBill` | **done** |
| `client-device-first-visit-registration` | 4 cas ; `services/device.ts` ; `ApiClient.registerDevice/getDevice` | **done** |
| `client-favorites` (local + serveur) | 5 cas ; `services/favorites.ts` ; `ApiClient.*Favorite*` | **done** |
| `client-order-history` | 3 cas ; `cartFromOrder` ; `store.history` ; `pages/Orders.tsx` | **done** |
| `client-diners-management` | 3 cas ; `services/diners.ts` ; `store.guests` ; `More.tsx` | **done** |
| `client-customer-privacy` | 3 cas ; `services/privacy.ts` ; mention `More.tsx` | **done** |
| `client-first-order-validation` | 3 cas ; `services/validation.ts` ; `ApiClient.approveOrder/refuseOrder` | **done** |
| `client-reorder-during-meal` | 3 cas ; `services/session.ts` ; bouton « Commander à nouveau » | **done** |
| `client-weak-network-resilience` | 3 cas ; `services/network.ts` ; `OfflineBanner` + `store.resync` | **done** |
| `client-unavailable-item-handling` | 3 cas ; `services/unavailable.ts` ; `ApiClient.markLineUnavailable/cancelUnavailableLine` | **done** |
| `client-session-management` | 2 cas ; `services/session.ts` ; `ApiClient.closeSession` | **done** |
| `client-single-restaurant-qr-mode` | `createSession(..., tableId?)` + `tableId/tableNumber` optionnels ; UI masquée ; smoke (19e cas) | **done** |
| `client-order-identification-without-table` | 3 cas ; `alertTarget` (table → numéro de commande) ; `CreateAlertPayload.orderNumber?` ; smoke (20e cas) | **done** |
| `client-lightweight-web-app` | routes `React.lazy` + `Suspense` ; hints images ; PWA | in_progress (Lighthouse à faire) |
| `client-order-tracking` (chronologie) | 8 cas ; `services/order.ts` ; `pages/Order.tsx` | in_progress (realtime restant) |
| `client-pay-button` | 8 cas ; `services/payment.ts` ; `Confirmation.tsx` affiche l'état | in_progress (transitions realtime) |
| `client-order-modification-cancellation` (annulation) | 2 cas ; `services/order.ts` ; `store.cancelOrder` | in_progress (modification restante) |
| `client-qr-code-access` (décodage) | 7 cas ; `services/qr.ts` ; `api.ts` lit l'URL | in_progress (génération QR resto restante) |
| `client-returning-device-recognition` | 3 cas ; `resolveDeviceIdentity` ; `store.isReturningDevice` | in_progress (rattachement API restant) |

## 3. Ce qui est cassé, incomplet ou bloqué

- **Build** : `BLOCKED` en sandbox (vite/esbuild ne peuvent pas créer leurs process
  enfants, EPERM). À exécuter sur une machine normale : `pnpm build`.
- **Temps réel** (`client-order-tracking`, `client-pay-button` transitions,
  `client-order-status-notifications`, `client-realtime-availability`) : le mock a un
  store par app — restaurant et client ne partagent pas d'état. Il faut un back-end
  réel ou un MSW partagé.
- **`client-order-modification-cancellation`** : modification sans API
  (`api-order-cancellation-modification`).
- **`client-qr-code-access`** : génération des QR côté restaurant
  (`resto-tables-qr-management`) restante.
- **`client-returning-device-recognition`** : rattachement sessions/paiements au device.
- **`client-device-loss-handling`** : récupération après perte de device (version
  suivante, back-end).
- **`client-lightweight-web-app`** : mesure Lighthouse à faire sur machine normale.
- **Mode sans table** : le toggle côté restaurant (`resto-table-management-settings`)
  n'existe pas encore ; le mode est actif dès qu'un QR n'encode pas de table.
- **`node_modules` local incomplet** : installation pnpm interrompue par le sandbox
  (≈ 20 s/paquet). `pnpm dev:*` échoue (`Cannot find package 'esbuild'`). Réparation
  sur machine normale : `pnpm install` (lockfile à jour).
- `pnpm typecheck` (via Nx) n'est pas fiable en sandbox : `pnpm check` exécute `tsc`
  directement, sans Nx.

## 4. Prochaine étape (une seule, la plus petite qui avance)

Sur une **machine normale** : `pnpm install && pnpm check` (doit sortir en **0** avec
le build), puis `pnpm dev:client` + **Lighthouse mobile** (valider
`client-lightweight-web-app` et le découpage par route). Le reste du backlog client
(temps réel, QR côté restaurant, modification de commande, rattachement device)
nécessite des contrats **back-end / restaurant** avant d'être poursuivi.

## 5. Fichiers / contrats touchés cette session

- `apps/client/tests/` — `README.md`, `run.ts`, `tsconfig.json`,
  `feature-list.test.ts` + 24 fichiers de test client.
- `apps/client/src/services/` — 18 services + `index.ts` (`alerts.ts` avec `alertTarget`).
- `apps/client/src/api.ts` — `TABLE_ID` possiblement `undefined` (mode sans table).
- `apps/client/src/App.tsx` — découpage par route (lazy) + bandeau hors ligne.
- `apps/client/src/components/` — `OfflineBanner`, `Layout` (`TablePill` masquée).
- `apps/client/src/pages/` — `Menu`, `Dish`, `Cart`, `Order`, `Payment`, `Orders`,
  `Confirmation`, `More`.
- `apps/client/src/store.tsx` — device, favoris, convives, historique, alertes
  (table ou numéro de commande), addition, annulations, indispo, `paymentRequest`,
  resync, gardes de session.
- `apps/restaurant/src/` — `TablePill` nullable, `Alerts` sans table, `Orders`.
- `apps/client/tsconfig.json` — `allowImportingTsExtensions`.
- `packages/types/src/index.ts` — `CreateAlertPayload.orderNumber?`,
  `Alert.orderNumber?`, `Session.tableId?`/`tableNumber?`, `Order.tableId?`/`tableNumber?`,
  `Alert.tableNumber?`, `PaymentRequest.tableNumber?`, `Bill.tableNumber?`,
  `Session.closedAt?`, `ValidationStatus`, `Order.validation?`,
  `OrderLine.unavailable?`, `BillScope`, `Bill`, `Order.sessionId?`, `Order.deviceId?`,
  `PlaceOrderPayload.deviceId?`, `DeviceType`, `Device`, `RegisterDevicePayload`, `Favorite`.
- `packages/api-client/src/` — `createSession(restaurantId, tableId?)`, `createAlert`
  (table ou numéro de commande), `getBill`, `registerDevice`, `getDevice`,
  `*Favorite*`, `listOrdersByDevice`, `getSession`, `addGuest`, `removeGuest`,
  `closeSession`, `approveOrder`, `refuseOrder`, `markLineUnavailable`,
  `cancelUnavailableLine`.
- `packages/i18n/src/index.ts` — `client.*` (cancelOrder, reorder, diners, addDiner,
  privacy, validation, offline, unavailable, removeLine, paymentStatus*).
- `tests/smoke.test.ts` — cas 10 à 20.
- `apps/client/feature_list.json` — **19 `done`**, 6 `in_progress`, 3 `pending`.
- `apps/client/package.json` — scripts `test:unit`, `typecheck:tests`.
- `package.json` — script `test:client`.
- `scripts/check.mjs` — étape « tests unitaires client (TDD) », build renuméroté.

## 6. Décisions et pièges rencontrés

- Tests exécutés **in-process** (`node tests/run.ts`) : `node --test` casse en
  sandbox (process enfants). Ne pas remplacer par `node --test` ni par Vitest.
- Tests unitaires client : **`node:test` + `node:assert/strict`, aucune dépendance**.
- **Piège Node** : un service importé par un test ne peut importer des **valeurs**
  d'un autre module qu'avec l'extension `.ts` → `allowImportingTsExtensions`.
- **Piège mock** : le mock renvoie les **mêmes objets** — capturer les valeurs avant
  mutation dans les assertions.
- **Contrat API étendu** : ajouter une méthode à `ApiClient` impose `mock.ts`,
  `http.ts`, `msw.ts` + un cas dans `tests/smoke.test.ts`.
- Mode sans table : `tableId`/`tableNumber` optionnels partout ; alerte identifiée par
  **table sinon numéro de commande** (`alertTarget`) ; le mock refuse une alerte sans
  identifiant.
- Session clôturée : `placeOrder` échoue (`Session clôturée`).
- Paiement : `store.paymentRequest` mémorisé et affiché sur la confirmation.
- `pnpm check` distingue **échec** (1) d'**incomplet** (2) : ne jamais annoncer
  « terminé » sur 2.
- Node ≥ 22.6 obligatoire : les tests importent du TypeScript sans build.
- Ne pas éditer `pnpm-lock.yaml` à la main.

---

## Checklist « état propre » (avant de rendre la main)

Le cours (leçon « clean handoff ») retient 5 dimensions, toutes obligatoires :

- [ ] **Build** : `pnpm check` exécuté ; si `BLOQUÉ`, c'est dit explicitement (pas de faux vert).
      → ici : bloqué par le sandbox, à refaire sur machine normale.
- [x] **Tests** : les fonctionnalités livrées ont des cas exécutables (`tests/smoke.test.ts`
      + `apps/client/tests/*.test.ts`, 114 cas verts).
- [x] **Progression** : ce fichier est à jour, section 4 remplie.
- [x] **Artefacts** : pas de `dist/`, pas de `.check/` commité (gitignore), pas de fichier temporaire.
- [x] **Démarrage** : les commandes de `AGENTS.md` sont exactes pour une machine normale.

Règle : si une case ne peut pas être cochée, elle va en section 3 — et on ne dit pas
« terminé ».
