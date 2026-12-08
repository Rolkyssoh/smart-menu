# resto-qr

Monorepo **Nx + pnpm** pour l'application de commande par QR code pour restaurants
(cahier des charges v1.1). 3 apps frontend séparées + 5 packages partagés, en
React + TypeScript + Vite.

## Structure

```
apps/
  client/        # PWA mobile-first : scan QR → menu → plat → panier → commande → « Je paie »
  restaurant/    # terminal serveur/cuisine + back-office gérant (routing par rôle)
  admin/         # super admin plateforme : restaurants + abonnements
packages/
  types/         # contrat partagé (statuts, rôles, DTOs) — source de vérité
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
pnpm build            # build des 3 apps (via Nx)
pnpm typecheck        # tsc --noEmit sur tous les projets
pnpm lint             # ESLint (flat config partagée)
pnpm graph            # graphe de dépendances Nx
```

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
(statuts, prix, disponibilité, alertes).

## Choix techniques

- **pnpm 11** : `nodeLinker: hoisted` et `onlyBuiltDependencies` dans
  `pnpm-workspace.yaml` (plus `.npmrc`).
- **Packages consommés en source** via les alias `@resto-qr/*` (tsconfig paths +
  `vite-tsconfig-paths`) ; les apps déclarent aussi les dépendances `workspace:*`
  pour le graphe Nx.
- **PWA** : `vite-plugin-pwa` sur l'app client (manifest + cache des images du menu).
- **i18n** : `react-i18next`, détection RTL pour l'arabe.

## Vérification

`pnpm check` est **le** point d'entrée (Node ≥ 22.6) :

1. `env` — Node + dépendances installées ;
2. `typecheck` — `tsc --noEmit` sur les 8 projets ;
3. `lint` — `eslint .` ;
4. `test` — `tests/smoke.test.ts`, les règles métier du mock (statuts, prix, RG6,
   disponibilité, temps réel) ;
5. `build` — `vite build` des 3 apps.

Sortie **0** = vérifié de bout en bout ; **1** = échec ; **2** = vérification incomplète
(étape bloquée/sautée, par ex. build impossible en sandbox). Le détail est écrit dans
`.check/last-run.json`.

`pnpm test` et `pnpm lint` restent disponibles séparément. En environnement sandboxé,
`vite build` et `nx graph` peuvent échouer (process enfants via pipes) : c'est pour cela
que `pnpm check` distingue « bloqué » de « vert ». Sur une machine classique, tout passe.

`pnpm build` (Nx) suppose des dépendances installées et un lockfile à jour.
