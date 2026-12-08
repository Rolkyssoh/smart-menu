/**
 * Configuration partagée de l'application.
 * Les presets ESLint/Prettier vivent dans ce package (fichiers .js).
 * Ce module expose les constantes communes.
 */

/** Ports de dev de chaque application. */
export const appPorts = {
  client: 5173,
  restaurant: 5174,
  admin: 5175,
} as const;

/** Identifiant du restaurant de démonstration (mock). */
export const demoRestaurantId = 'resto_1';

/** Identifiant de la table de démonstration côté client (mock).
 * Table 8 pour reproduire la pastille « Table 08 » de la maquette. */
export const demoTableId = 'table_8';
