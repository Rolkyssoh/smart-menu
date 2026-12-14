import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import type { Order } from '@resto-qr/types';
import { EmptyState, StatusBadge } from '@resto-qr/ui';
import { BottomNav, ScreenHeader } from '../components/Layout';
import { orderTotals, useApp } from '../store';
import { realtime } from '../api';
import { restaurantPath } from '../services/paths';

export function OrdersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    order,
    history,
    loadHistory,
    reorderFromOrder,
    trackOrder,
    restaurantRef,
    tableId,
    restaurantProfile,
  } = useApp();

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // La liste reste à jour : commande créée ou statut modifié → historique rechargé et
  // commande en cours re-suivie. (Le point rouge n'est pas affiché sur l'onglet actif.)
  useEffect(() => {
    return realtime.subscribe((event) => {
      if (event.type !== 'order_created' && event.type !== 'order_updated') return;
      void loadHistory();
      if (order && event.order.id === order.id) void trackOrder(order.id);
    });
  }, [loadHistory, order, trackOrder]);

  const reorder = async (source: Order) => {
    try {
      const added = await reorderFromOrder(source);
      if (added > 0) navigate(restaurantPath(restaurantRef, '/cart', tableId));
    } catch {
      // plat retiré du menu : on reste sur l'historique
    }
  };

  // Historique du device **de ce restaurant** (la liste ne mélange pas les restaurants),
  // avec la commande en cours de la session toujours en tête si elle n'y figure pas.
  const scopedHistory = restaurantProfile
    ? history.filter((entry) => entry.restaurantId === restaurantProfile.id)
    : history;
  const orders =
    order && !scopedHistory.some((entry) => entry.id === order.id)
      ? [order, ...scopedHistory]
      : scopedHistory;

  return (
    <div className="mx-auto min-h-screen max-w-md bg-cream pb-24">
      <ScreenHeader title={t('client.ordersTab')} />

      <div className="px-4">
        {orders.length > 0 ? (
          <ul className="space-y-3">
            {orders.map((entry) => (
              <li key={entry.id} className="rounded-2xl border border-tan bg-white p-4 shadow-sm">
                <button
                  type="button"
                  onClick={() => navigate(restaurantPath(restaurantRef, `/order/${entry.id}`, tableId))}
                  className="w-full text-left"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">
                      #{String(entry.number).padStart(3, '0')}
                    </span>
                    <StatusBadge status={entry.status}>{t(`status.${entry.status}`)}</StatusBadge>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {new Date(entry.createdAt).toLocaleDateString()}
                    {entry.tableNumber != null
                      ? ` · ${t('restaurant.table')} ${String(entry.tableNumber).padStart(2, '0')}`
                      : ''}
                  </p>
                  <p className="mt-2 font-bold text-ink">{orderTotals(entry).total} MAD</p>
                </button>

                <button
                  type="button"
                  onClick={() => void reorder(entry)}
                  className="mt-2 rounded-xl bg-forest px-3 py-1.5 text-xs font-semibold text-cream"
                >
                  {t('client.reorder')}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={t('restaurant.noOrders')}
            action={
              <button
                type="button"
                onClick={() => navigate(restaurantPath(restaurantRef, '/', tableId))}
                className="mt-2 rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-cream"
              >
                {t('client.menuTab')}
              </button>
            }
          />
        )}
      </div>

      <BottomNav active="orders" />
    </div>
  );
}
