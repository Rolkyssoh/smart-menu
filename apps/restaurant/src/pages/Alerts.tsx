import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { EmptyState, Spinner } from '@resto-qr/ui';
import type { Alert } from '@resto-qr/types';
import { api, realtime } from '../api';
import { BellIcon, CheckIcon } from '../components/Icons';
import { useAuth } from '../store';

export function Alerts() {
  const { t } = useTranslation();
  const { restaurantId, role } = useAuth();
  // La cuisine voit les alertes en temps réel mais **en lecture seule** : elle ne peut ni
  // les traiter ni cliquer dessus (le serveur refuse aussi `POST /alerts/:id/handle`).
  const readOnly = role === 'kitchen';
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!restaurantId) return;
    try {
      setAlerts(await api.listAlerts(restaurantId));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    }
  }, [restaurantId, t]);

  useEffect(() => {
    refresh();
    return realtime.subscribe((e) => {
      if (e.type === 'alert_created') refresh();
    });
  }, [refresh]);

  if (error && !alerts) {
    return (
      <div className="p-5 text-sm text-red-700" role="alert">
        <p>{error}</p>
        <button type="button" onClick={() => void refresh()} className="mt-2 underline">
          {t('common.retry')}
        </button>
      </div>
    );
  }
  if (!alerts) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  const handle = async (id: string) => {
    if (readOnly) return;
    try {
      await api.handleAlert(id);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    }
  };

  const typeLabel = (type: Alert['type']) => {
    if (type === 'payment_request') return t('client.payTitle');
    if (type === 'call_waiter') return t('client.callWaiter');
    if (type === 'bill_request') return t('client.askBill');
    return t('restaurant.alerts');
  };

  const unhandled = alerts.filter((a) => !a.handled).length;

  return (
    <div className="px-5">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">{t('restaurant.alerts')}</h1>
          <p className="text-sm text-muted">
            {unhandled} {t('restaurant.todo')}
          </p>
        </div>
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="mt-4">
        {alerts.length === 0 ? (
          <EmptyState title={t('restaurant.noAlerts')} />
        ) : (
          <ul className="space-y-3">
            {alerts.map((a) => (
              <li key={a.id}>
                <article
                  className={`flex items-center justify-between gap-3 rounded-2xl border border-tan bg-white p-4 shadow-sm ${
                    a.handled ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        a.handled ? 'bg-stone-100 text-muted' : 'bg-terracotta/10 text-terracotta'
                      }`}
                    >
                      <BellIcon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-ink">{typeLabel(a.type)}</p>
                      <p className="text-xs text-muted">
                        {a.tableNumber != null && (
                          <>
                            {t('restaurant.table')} {String(a.tableNumber).padStart(2, '0')} ·{' '}
                          </>
                        )}
                        {new Date(a.createdAt).toLocaleTimeString('fr-FR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                  {a.handled ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-leaf">
                      <CheckIcon className="h-4 w-4" />
                      {t('restaurant.treated')}
                    </span>
                  ) : readOnly ? (
                    <span className="shrink-0 rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold text-muted">
                      {t('restaurant.pending')}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handle(a.id)}
                      className="shrink-0 rounded-full bg-forest px-4 py-2 text-sm font-semibold text-cream transition-colors hover:bg-forest-dark"
                    >
                      {t('common.confirm')}
                    </button>
                  )}
                </article>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
