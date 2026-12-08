/**
 * Calcul de prix du panier — feature `client-ingredient-customization` (RG6).
 *
 * Règles :
 *  - prix unitaire = plat + suppléments des ingrédients ajoutés
 *    − prix des ingrédients payants retirés (RG6) ;
 *  - la quantité multiplie le prix de ligne ;
 *  - taxes affichées : 10 % du sous-total (cf. maquette « Taxes (10%) »).
 */
import type { Dish } from '@resto-qr/types';

export interface CartItem {
  dish: Dish;
  quantity: number;
  removedIngredients: string[];
  addedIngredients: { ingredientId: string; quantity: number }[];
  note?: string;
}

/** Taux de TVA affiché côté client. */
export const TAX_RATE = 0.1;

const round2 = (value: number) => Math.round(value * 100) / 100;

export interface Totals {
  subtotal: number;
  tax: number;
  total: number;
}

/** Prix unitaire d'une ligne (RG6 : le retrait d'un ingrédient payant réduit le prix). */
export function itemUnitPrice(item: CartItem): number {
  const extra = item.addedIngredients.reduce((sum, added) => {
    const ingredient = item.dish.ingredients.find((i) => i.id === added.ingredientId);
    return sum + (ingredient?.price ?? 0) * added.quantity;
  }, 0);

  const removedCost = item.removedIngredients.reduce((sum, name) => {
    const ingredient = item.dish.ingredients.find((i) => i.name.fr === name);
    return sum + (ingredient?.price ?? 0);
  }, 0);

  return item.dish.price + extra - removedCost;
}

export function itemLineTotal(item: CartItem): number {
  return itemUnitPrice(item) * item.quantity;
}

export function cartTotals(cart: CartItem[]): Totals {
  const subtotal = round2(cart.reduce((sum, item) => sum + itemLineTotal(item), 0));
  const tax = round2(subtotal * TAX_RATE);
  return { subtotal, tax, total: round2(subtotal + tax) };
}

/** Totaux d'une commande (accepte tout objet possédant des lignes chiffrées). */
export function orderTotals(order: { lines: { lineTotal: number }[] }): Totals {
  const subtotal = round2(order.lines.reduce((sum, line) => sum + line.lineTotal, 0));
  const tax = round2(subtotal * TAX_RATE);
  return { subtotal, tax, total: round2(subtotal + tax) };
}
