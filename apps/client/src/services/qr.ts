/**
 * Décodage du QR code d'accès — feature `client-qr-code-access`.
 *
 * Le QR encode le restaurant et, si la gestion de table est active, la table.
 * Format canonique : `<base courante>/r/<slug>?table=<id>`.
 *
 * L'implémentation vit dans `@resto-qr/config` : les mêmes règles servent à l'admin et
 * au terminal restaurant pour afficher l'URL d'accès et générer le QR (une seule
 * implémentation).
 */
export {
  DEFAULT_CLIENT_BASE as DEFAULT_QR_BASE,
  QR_RESTAURANT_PARAM,
  QR_TABLE_PARAM,
  buildQrUrl,
  currentClientBase,
  parseQrTarget,
  restaurantAccessUrl,
  restaurantQrPath,
  type QrTarget,
} from '@resto-qr/config';
