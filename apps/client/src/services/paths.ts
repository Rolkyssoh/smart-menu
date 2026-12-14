/**
 * URLs du client PWA — **toujours rattachées à un restaurant**.
 *
 * Toutes les pages d'un restaurant vivent sous `/r/<slug>` :
 *   `/r/<slug>`, `/r/<slug>/dish/:dishId`, `/r/<slug>/cart`, `/r/<slug>/orders`,
 *   `/r/<slug>/order/:orderId(/payment|/confirmation)`, `/r/<slug>/more`.
 *
 * Une adresse n'affiche donc **qu'un seul restaurant** ; `/` (sans slug) est un écran
 * neutre (« Scannez le QR code ») et ne montre jamais le menu d'un restaurant.
 *
 * Le `tableId` du QR (`?table=<id>`) est reporté dans chaque lien pour qu'un
 * rafraîchissement ou un partage de lien conserve la table.
 */
export function restaurantPath(restaurantRef: string, path = '/', tableId?: string): string {
  const ref = encodeURIComponent(restaurantRef);
  const suffix = path.replace(/^\/+/, '').replace(/\/+$/, '');
  const base = suffix === '' ? `/r/${ref}` : `/r/${ref}/${suffix}`;
  return tableId ? `${base}?table=${encodeURIComponent(tableId)}` : base;
}
