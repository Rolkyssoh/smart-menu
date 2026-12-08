/**
 * Opérations pures du panier — feature `client-cart-and-order-validation`.
 *
 * Toutes les fonctions retournent un **nouveau** tableau (aucune mutation), ce qui
 * les rend testables sans React et sûres pour les mises à jour d'état.
 */
import type { Dish, Order } from '@resto-qr/types';
import type { CartItem } from './pricing';

/** Deux lignes = même plat avec exactement la même personnalisation (retraits, ajouts, note). */
export function sameLine(a: CartItem, b: CartItem): boolean {
  if (a.dish.id !== b.dish.id) return false;
  if (a.note !== b.note) return false;
  if (a.removedIngredients.length !== b.removedIngredients.length) return false;
  if (!a.removedIngredients.every((x) => b.removedIngredients.includes(x))) return false;
  if (a.addedIngredients.length !== b.addedIngredients.length) return false;
  return a.addedIngredients.every((x) =>
    b.addedIngredients.some((y) => y.ingredientId === x.ingredientId && y.quantity === x.quantity)
  );
}

/** Ajoute un plat ; si une ligne identique existe déjà, incrémente sa quantité. */
export function addOrMergeItem(cart: CartItem[], item: CartItem): CartItem[] {
  const index = cart.findIndex((line) => sameLine(line, item));
  if (index === -1) return [...cart, item];
  return cart.map((line, i) =>
    i === index ? { ...line, quantity: line.quantity + item.quantity } : line
  );
}

/** Incrémente la quantité de la ligne (index invalide → panier inchangé). */
export function incrementLine(cart: CartItem[], index: number): CartItem[] {
  if (index < 0 || index >= cart.length) return cart;
  return cart.map((line, i) => (i === index ? { ...line, quantity: line.quantity + 1 } : line));
}

/**
 * Décrémente la quantité ; à 1, la ligne est **supprimée** du panier
 * (index invalide → panier inchangé).
 */
export function decrementLine(cart: CartItem[], index: number): CartItem[] {
  if (index < 0 || index >= cart.length) return cart;
  const line = cart[index];
  if (line.quantity <= 1) return cart.filter((_, i) => i !== index);
  return cart.map((item, i) => (i === index ? { ...item, quantity: item.quantity - 1 } : item));
}

/** Supprime la ligne (index invalide → panier inchangé). */
export function removeLine(cart: CartItem[], index: number): CartItem[] {
  if (index < 0 || index >= cart.length) return cart;
  return cart.filter((_, i) => i !== index);
}

/** Une commande ne peut être validée que si le panier contient au moins un plat. */
export function canPlaceOrder(cart: CartItem[]): boolean {
  return cart.length > 0;
}

/**
 * Reconstruit un panier depuis les lignes d'une commande passée (historique).
 * Les plats retirés du menu sont ignorés.
 */
export function cartFromOrder(order: Pick<Order, 'lines'>, dishes: readonly Dish[]): CartItem[] {
  const byId = new Map(dishes.map((dish) => [dish.id, dish]));

  return order.lines.reduce<CartItem[]>((cart, line) => {
    const dish = byId.get(line.dishId);
    if (!dish) return cart;

    cart.push({
      dish,
      quantity: line.quantity,
      removedIngredients: [...line.removedIngredients],
      addedIngredients: line.addedIngredients.map(({ ingredientId, quantity }) => ({
        ingredientId,
        quantity,
      })),
      note: line.note,
    });
    return cart;
  }, []);
}
