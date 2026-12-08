/**
 * Prix du panier — feature `client-ingredient-customization` (RG6).
 *
 * Les règles (suppléments des ajouts, retrait d'un ingrédient payant, taxes 10 %)
 * sont implémentées **une seule fois** dans `@resto-qr/domain`, partagées avec le
 * mock et le futur serveur. Ce module n'est qu'un **adaptateur** : il traduit la
 * forme du panier client (`CartItem`) vers les fonctions pures du domaine.
 *
 * Conséquence : une correction de règle de prix se fait dans `packages/domain`,
 * jamais ici — voir AGENTS.md.
 */
import type { Dish } from '@resto-qr/types';
import {
  TAX_RATE,
  computeUnitPrice,
  lineTotal,
  totalsFromSubtotal,
  type Totals,
} from '@resto-qr/domain';

export { TAX_RATE };
export type { Totals };

export interface CartItem {
  dish: Dish;
  quantity: number;
  removedIngredients: string[];
  addedIngredients: { ingredientId: string; quantity: number }[];
  note?: string;
}

/**
 * Résolution d'une référence d'ingrédient dans le plat courant : par identifiant
 * (ingrédients ajoutés) ou par libellé FR (« sans oignon », ingrédients retirés).
 */
const lookupIn = (dish: Dish) => (ref: string) =>
  dish.ingredients.find((ingredient) => ingredient.id === ref) ??
  dish.ingredients.find((ingredient) => ingredient.name.fr === ref);

/** Prix unitaire d'une ligne (RG6 : le retrait d'un ingrédient payant réduit le prix). */
export function itemUnitPrice(item: CartItem): number {
  return computeUnitPrice(
    item.dish.price,
    { added: item.addedIngredients, removed: item.removedIngredients },
    lookupIn(item.dish)
  );
}

export function itemLineTotal(item: CartItem): number {
  return lineTotal(itemUnitPrice(item), item.quantity);
}

export function cartTotals(cart: CartItem[]): Totals {
  return totalsFromSubtotal(cart.reduce((sum, item) => sum + itemLineTotal(item), 0));
}

/** Totaux d'une commande (accepte tout objet possédant des lignes chiffrées). */
export function orderTotals(order: { lines: { lineTotal: number }[] }): Totals {
  return totalsFromSubtotal(order.lines.reduce((sum, line) => sum + line.lineTotal, 0));
}
