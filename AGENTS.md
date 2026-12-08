# resto-qr — guide agent

Application de commande par QR code pour restaurants (cahier des charges v1.1).
Monorepo **Nx + pnpm**, React 19 + TypeScript + Vite. Pas de back-end : l'API est une
façade typée avec implémentation **mock in-memory** (et MSW), remplaçable par du HTTP.

## Carte du dépôt

| Chemin | Rôle |
|---|---|
| `apps/client` | PWA mobile : scan QR → menu → plat → panier → commande → « Je paie » |
| `apps/restaurant` | terminal serveur/cuisine + back-office gérant (routage par rôle) |
| `apps/admin` | super admin plateforme : restaurants, abonnements |
| `packages/types/src/index.ts` | **contrat partagé** (statuts, rôles, DTO) — source de vérité |
| `packages/api-client/src/index.ts` | façade `ApiClient` / `RealtimeClient` |
| `packages/api-client/src/mock.ts` | **règles métier** + données de démo (source de vérité comportementale) |
| `packages/api-client/src/msw.ts` | mêmes règles exposées en HTTP (`startMockWorker`) |
| `packages/api-client/src/http.ts` | implémentation HTTP/WS réelle (non branchée) |
| `packages/ui` | design system (tokens CSS + composants) |
| `packages/i18n` | FR / EN / AR / ES + RTL (arabe) |
| `packages/config` | constantes (ports, ids de démo) + preset ESLint |
| `design/` | maquette de référence (image) |
| `tests/smoke.test.ts` | preuve de comportement des règles métier du mock |

## Commandes

Depuis la racine. Node **≥ 22.6** requis (exécution directe du TypeScript pour les tests).

```bash
pnpm install            # après toute modification d'un package.json
pnpm check              # LA commande de vérification — voir ci-dessous
pnpm dev:client         # http://localhost:5173
pnpm dev:restaurant     # http://localhost:5174
pnpm dev:admin          # http://localhost:5175
pnpm lint               # ESLint seul
pnpm typecheck          # tsc via Nx (peut échouer en sandbox : préférer pnpm check)
pnpm build              # vite build x3 (peut échouer en sandbox : voir pièges)
```

## Définition de « terminé » (non négociable)

Une tâche n'est **pas** terminée parce que le code est écrit ou que ça compile.

1. `pnpm check` sort en **0** (typecheck 8/8 + lint + test de comportement).
2. Le comportement livré est couvert par `tests/smoke.test.ts` — sinon tu ajoutes le cas.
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
- Mock et MSW partagent les mêmes règles : corriger dans `mock.ts`, jamais en double.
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
- `node --test` échoue en sandbox DSH (process enfants via pipes) : `pnpm check` exécute
  les tests en in-process, ne pas remplacer par `node --test`.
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
