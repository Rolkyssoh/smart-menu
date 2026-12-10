/**
 * Décodage du QR code d'accès — feature `client-qr-code-access`.
 *
 * Le QR encode le restaurant et, si la gestion de table est active, la table.
 * Format : `https://app.resto-qr.ma/?resto=<id>&table=<id>`.
 *
 * L'implémentation vit dans `@resto-qr/config` : les mêmes règles servent à l'admin et
 * au terminal restaurant pour afficher l'URL d'accès (une seule implémentation).
 */
export {
  DEFAULT_CLIENT_BASE as DEFAULT_QR_BASE,
  QR_RESTAURANT_PARAM,
  QR_TABLE_PARAM,
  buildQrUrl,
  parseQrTarget,
  restaurantAccessUrl,
  type QrTarget,
} from '@resto-qr/config';
