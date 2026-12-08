import { useEffect, useState } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { Spinner } from '@resto-qr/ui';
import type { StatsSummary } from '@resto-qr/types';
import { api } from '../api';
import { ClockIcon } from '../components/Icons';
import { useAuth } from '../store';

export function Stats() {
  const { t } = useTranslation();
  const { restaurantId } = useAuth();
  const [stats, setStats] = useState<StatsSummary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!restaurantId) return;
    api.getStats(restaurantId)
      .then(setStats)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : t('common.error')));
  }, [restaurantId, t]);

  if (error) return <p role="alert" className="p-5 text-sm text-red-700">{error}</p>;
  if (!stats) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  const totalRevenue = stats.revenueByPeriod.reduce((s, r) => s + r.amount, 0);
  const maxRevenue = Math.max(...stats.revenueByPeriod.map((r) => r.amount), 1);
  const avgMinutes = Math.round(stats.avgPreparationSeconds / 60);

  return (
    <div className="px-5">
      <h1 className="text-2xl font-bold text-ink">{t('restaurant.stats')}</h1>

      {/* Revenus */}
      <div className="mt-4 rounded-2xl bg-forest p-5 text-cream shadow-lg shadow-forest/20">
        <p className="text-sm text-cream/70">{t('admin.revenue')}</p>
        <p className="mt-1 text-3xl font-bold">{totalRevenue} MAD</p>
      </div>

      {/* Temps moyen de préparation */}
      <div className="mt-3 rounded-2xl border border-tan bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2 text-muted">
          <ClockIcon className="h-4 w-4" />
          <span className="text-sm">{t('restaurant.avgPrep')}</span>
        </div>
        <p className="mt-1 text-2xl font-bold text-ink">{avgMinutes} min</p>
      </div>

      {/* Revenus par période */}
      <section className="mt-4 rounded-2xl border border-tan bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-bold text-ink">{t('admin.overview')}</h2>
        <div className="flex items-end gap-3">
          {stats.revenueByPeriod.map((r) => (
            <div key={r.period} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[0.6rem] text-muted">{r.amount}</span>
              <div
                className="w-full rounded-t-lg bg-forest/80"
                style={{ height: `${Math.max(6, (r.amount / maxRevenue) * 110)}px` }}
              />
              <span className="text-[0.65rem] text-muted">{r.period}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Plats les plus vendus */}
      <section className="mt-4 rounded-2xl border border-tan bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-sm font-bold text-ink">{t('restaurant.topDishes')}</h2>
        <ul className="space-y-2">
          {stats.topDishes.map((d, i) => (
            <li key={d.dishName} className="flex items-center gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cream-deep text-xs font-bold text-forest">
                {i + 1}
              </span>
              <span className="flex-1 text-sm text-ink">{d.dishName}</span>
              <span className="text-sm font-bold text-ink">{d.count}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
