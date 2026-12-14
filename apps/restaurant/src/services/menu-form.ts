/**
 * Règles pures du formulaire de plat (terminal gérant, onglet « Menu »).
 *
 * Le formulaire d'ingrédient du formulaire de plat est **le même** que celui de l'onglet
 * Ingrédients ; quand un ingrédient y est créé, il est aussitôt sélectionné dans le plat.
 * Ces fonctions décrivent cette sélection sans React ni DOM, pour être testées in-process.
 */

/** Ajoute un ingrédient (créé depuis le formulaire de plat) à la sélection, une seule fois. */
export function selectIngredient(ids: readonly string[], ingredientId: string): string[] {
  return ids.includes(ingredientId) ? [...ids] : [...ids, ingredientId];
}

/** Coche / décoche un ingrédient dans la sélection (sans muter le tableau source). */
export function toggleIngredient(ids: readonly string[], ingredientId: string): string[] {
  return ids.includes(ingredientId)
    ? ids.filter((id) => id !== ingredientId)
    : [...ids, ingredientId];
}
