import { useEffect, useState } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { Badge, Card, Spinner } from '@resto-qr/ui';
import type { Restaurant } from '@resto-qr/types';
import { api } from '../api';

export function Restaurants() {
  const { t } = useTranslation();
  const [restaurants, setRestaurants] = useState<Restaurant[] | null>(null);

  useEffect(() => {
    api.listRestaurants().then(setRestaurants);
  }, []);

  if (!restaurants) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold">{t('admin.restaurants')}</h2>
      </div>
      <ul className="space-y-3">
        {restaurants.map((r) => (
          <li key={r.id}>
            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="font-semibold">{r.name}</p>
                <p className="text-sm text-slate-500">
                  {r.slug} · {r.currency}
                </p>
              </div>
              <Badge tone="success">{t('admin.statuses.active')}</Badge>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
