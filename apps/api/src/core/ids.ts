/**
 * Génération d'identifiants et d'horodatages du serveur.
 *
 * Isolé dans un module pour que les tests puissent raisonner sur des valeurs
 * stables et que le futur adaptateur base de données puisse les remplacer
 * (UUID PostgreSQL, `now()` SQL) sans toucher aux règles.
 */
let sequence = 0;

export const newId = (prefix: string): string =>
  `${prefix}_${(++sequence).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const nowIso = (): string => new Date().toISOString();
