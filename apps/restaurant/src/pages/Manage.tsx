import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { Spinner } from '@resto-qr/ui';
import type { Dish, Table as TableType, User } from '@resto-qr/types';
import { api, RESTAURANT_ID } from '../api';

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
        on ? 'bg-leaf' : 'bg-tan-deep'
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
          on ? 'left-[1.375rem]' : 'left-0.5'
        }`}
      />
    </button>
  );
}

export function Manage() {
  const { t } = useTranslation();
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [tables, setTables] = useState<TableType[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const [menu, tbs, us] = await Promise.all([
      api.getMenu(RESTAURANT_ID),
      api.listTables(RESTAURANT_ID),
      api.listUsers(RESTAURANT_ID),
    ]);
    setDishes(menu.dishes);
    setTables(tbs);
    setStaff(us);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const toggle = async (dish: Dish) => {
    await api.setDishAvailability(RESTAURANT_ID, dish.id, !dish.available);
    refresh();
  };

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="px-5">
      <h1 className="text-2xl font-bold text-ink">{t('restaurant.manage')}</h1>

      <section className="mt-4">
        <h2 className="mb-2 text-sm font-bold text-ink">{t('restaurant.menu')}</h2>
        <div className="divide-y divide-tan/50 overflow-hidden rounded-2xl border border-tan bg-white shadow-sm">
          {dishes.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p
                  className={`truncate text-[15px] font-semibold ${
                    d.available ? 'text-ink' : 'text-muted line-through'
                  }`}
                >
                  {d.name.fr}
                </p>
                <p className="text-xs text-muted">{d.price} MAD</p>
              </div>
              <Toggle on={d.available} onClick={() => toggle(d)} />
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-bold text-ink">{t('restaurant.tables')}</h2>
        <div className="grid grid-cols-4 gap-2">
          {tables.map((tb) => (
            <div
              key={tb.id}
              className="rounded-2xl border border-tan bg-white px-2 py-3 text-center shadow-sm"
            >
              <p className="text-lg font-bold text-ink">{tb.number}</p>
              <p className="text-[0.65rem] text-muted">{t('restaurant.table')}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-bold text-ink">{t('restaurant.staff')}</h2>
        <div className="divide-y divide-tan/50 overflow-hidden rounded-2xl border border-tan bg-white shadow-sm">
          {staff.map((u) => (
            <div key={u.id} className="flex items-center justify-between px-4 py-3">
              <span className="text-[15px] font-semibold text-ink">{u.name}</span>
              <span className="rounded-full bg-cream-deep px-2.5 py-0.5 text-xs font-semibold text-forest">
                {t(`roles.${u.role}`)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
