import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { EmptyState, Spinner, StatusBadge, useConfirm } from '@resto-qr/ui';
import type { Order, OrderStatus } from '@resto-qr/types';
import { api, realtime } from '../api';
import { useAuth } from '../store';
import { TablePill } from '../components/Layout';
import { ClockIcon } from '../components/Icons';

const NEXT: Partial<Record<OrderStatus, OrderStatus>> = {
  received: 'in_preparation',
  in_preparation: 'ready',
  ready: 'served',
};

const FILTERS = ['all', 'received', 'in_preparation', 'ready', 'served'] as const;

const ACCENT: Record<OrderStatus, string> = {
  draft: 'border-l-stone-300',
  received: 'border-l-terracotta',
  in_preparation: 'border-l-gold',
  ready: 'border-l-leaf',
  served: 'border-l-muted-light',
  cancelled: 'border-l-red-400',
  refused: 'border-l-red-400',
};

function canAdvance(role: string | null, to: OrderStatus): boolean {
  if (role === 'manager') return true;
  if (role === 'kitchen') return to === 'in_preparation' || to === 'ready';
  if (role === 'server') return to === 'served';
  return false;
}

function SummaryCard({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-2xl border border-tan bg-white px-3 py-2.5 text-center shadow-sm">
      <p className={`text-xl font-bold ${tone}`}>{value}</p>
      <p className="text-[0.65rem] font-medium text-muted">{label}</p>
    </div>
  );
}

export function Orders() {
  const { t } = useTranslation();
  const { role, restaurantId } = useAuth();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all');
  const [error, setError] = useState('');
  const { confirm, dialog } = useConfirm();

  const refresh = useCallback(async () => {
    if (!restaurantId) return;
    try {
      setOrders(await api.listOrders(restaurantId));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    }
  }, [restaurantId, t]);

  useEffect(() => {
    refresh();
    return realtime.subscribe((e) => {
      if (e.type === 'order_created' || e.type === 'order_updated') refresh();
    });
  }, [refresh]);

  if (!orders) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  const counts = { received: 0, in_preparation: 0, ready: 0 };
  orders.forEach((o) => {
    if (o.status === 'received') counts.received += 1;
    else if (o.status === 'in_preparation') counts.in_preparation += 1;
    else if (o.status === 'ready') counts.ready += 1;
  });
  const inProgress = counts.received + counts.in_preparation + counts.ready;

  const visible = orders.filter((o) => (filter === 'all' ? true : o.status === filter));

  const transition = async (order: Order, status: OrderStatus) => {
    if (!restaurantId) return;
    try {
      await api.updateOrderStatus(restaurantId, order.id, { status });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    }
  };

  if (error && !orders) {
    return (
      <div className="p-5 text-sm text-red-700" role="alert">
        <p>{error}</p>
        <button type="button" onClick={() => void refresh()} className="mt-2 underline">
          {t('common.retry')}
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-end justify-between px-5">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t('restaurant.orders')}</h1>
          <p className="text-sm text-muted">
            {inProgress} {t('restaurant.inProgress')}
          </p>
        </div>
        {error && <p role="alert" className="mx-5 mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button
          type="button"
          onClick={refresh}
          className="text-sm font-semibold text-forest"
        >
          {t('restaurant.refresh')}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 px-5">
        <SummaryCard label={t('status.received')} value={counts.received} tone="text-terracotta" />
        <SummaryCard
          label={t('status.in_preparation')}
          value={counts.in_preparation}
          tone="text-gold"
        />
        <SummaryCard label={t('status.ready')} value={counts.ready} tone="text-leaf" />
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
        {FILTERS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              filter === s ? 'bg-forest text-cream' : 'border border-tan bg-white text-ink'
            }`}
          >
            {s === 'all' ? t('restaurant.allStatuses') : t(`status.${s}`)}
          </button>
        ))}
      </div>

      <ul className="mt-4 space-y-3 px-5">
        {visible.length === 0 ? (
          <li>
            <EmptyState title={t('restaurant.noOrders')} />
          </li>
        ) : (
          visible.map((o) => {
            const next = NEXT[o.status];
            const nextLabel =
              next === 'in_preparation'
                ? 'startPrep'
                : next === 'ready'
                  ? 'markReady'
                  : next === 'served'
                    ? 'markServed'
                    : null;
            return (
              <li key={o.id}>
                <article
                  className={`rounded-2xl border border-tan border-l-[3px] bg-white p-4 shadow-sm ${ACCENT[o.status]}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-lg font-bold text-ink">
                          #{String(o.number).padStart(3, '0')}
                        </span>
                        <TablePill number={o.tableNumber ?? null} />
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-xs text-muted">
                        <ClockIcon className="h-3.5 w-3.5" />
                        {new Date(o.createdAt).toLocaleTimeString('fr-FR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <StatusBadge status={o.status}>{t(`status.${o.status}`)}</StatusBadge>
                  </div>

                  <ul className="mt-3 space-y-1 border-t border-tan/60 pt-3">
                    {o.lines.map((l) => (
                      <li key={l.id} className="text-sm text-ink">
                        <span className="font-bold">{l.quantity}×</span> {l.dishName}
                        {l.removedIngredients.length > 0 && (
                          <span className="text-[#B23B32]">
                            {' '}
                            − {l.removedIngredients.join(', ')}
                          </span>
                        )}
                        {l.addedIngredients.length > 0 && (
                          <span className="text-leaf">
                            {' '}
                            + {l.addedIngredients.map((a) => a.name).join(', ')}
                          </span>
                        )}
                        {l.note && <span className="italic text-muted"> · « {l.note} »</span>}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {next && nextLabel && canAdvance(role, next) && (
                      <button
                        type="button"
                        onClick={() => transition(o, next)}
                        className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-cream transition-colors hover:bg-forest-dark"
                      >
                        {t(`restaurant.${nextLabel}`)}
                      </button>
                    )}
                    {o.status === 'received' && (role === 'kitchen' || role === 'manager') && (
                      <button
                        type="button"
                        onClick={() =>
                          confirm({
                            title: t('restaurant.refuseOrderConfirm', { number: o.number }),
                            message: t('restaurant.refuseOrderMessage'),
                            confirmLabel: t('restaurant.refuse'),
                            cancelLabel: t('common.cancel'),
                            onConfirm: () => transition(o, 'refused'),
                          })
                        }
                        className="rounded-full border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600"
                      >
                        {t('restaurant.refuse')}
                      </button>
                    )}
                  </div>
                </article>
              </li>
            );
          })
        )}
      </ul>
      {dialog}
    </div>
  );
}
