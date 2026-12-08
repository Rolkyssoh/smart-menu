import { useEffect, useState } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { Badge, Card, Spinner } from '@resto-qr/ui';
import type { Subscription } from '@resto-qr/types';
import { api } from '../api';

export function Subscriptions() {
  const { t } = useTranslation();
  const [subscriptions, setSubscriptions] = useState<Subscription[] | null>(null);

  useEffect(() => {
    api.listSubscriptions().then(setSubscriptions);
  }, []);

  if (!subscriptions) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  return (
    <div>
      <h2 className="mb-4 text-lg font-bold">{t('admin.subscriptions')}</h2>
      <ul className="space-y-3">
        {subscriptions.map((s) => (
          <li key={s.id}>
            <Card className="flex items-center justify-between p-4">
              <div>
                <p className="font-semibold">{t(`admin.plans.${s.plan}`)}</p>
                <p className="text-sm text-slate-500">
                  {new Date(s.renewsAt).toLocaleDateString()}
                </p>
              </div>
              <Badge tone={s.status === 'active' ? 'success' : s.status === 'trial' ? 'info' : 'danger'}>
                {t(`admin.statuses.${s.status}`)}
              </Badge>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
