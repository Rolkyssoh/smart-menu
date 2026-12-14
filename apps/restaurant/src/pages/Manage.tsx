import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { restaurantAccessUrl } from '@resto-qr/config';
import { PasswordInput, Spinner } from '@resto-qr/ui';
import type { Dish, Table as TableType, User } from '@resto-qr/types';
import { api, realtime } from '../api';
import { useAuth } from '../store';
import { createStaffUserFormSchema } from '@resto-qr/validation';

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
  const { restaurantId } = useAuth();
  const [slug, setSlug] = useState<string | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [tables, setTables] = useState<TableType[]>([]);
  const [staff, setStaff] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'server' | 'kitchen'>('server');

  const refresh = useCallback(async () => {
    if (!restaurantId) return;
    setError('');
    try {
      const [menu, tbs, us, profile] = await Promise.all([
        api.getMenu(restaurantId),
        api.listTables(restaurantId),
        api.listUsers(restaurantId),
        api.getRestaurantProfile(restaurantId),
      ]);
      setDishes(menu.dishes);
      setTables(tbs);
      setStaff(us);
      setSlug(profile.slug);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    } finally {
      setLoading(false);
    }
  }, [restaurantId, t]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Le menu a changé ailleurs (autre terminal, page Menu du gérant) → on recharge les plats.
  useEffect(() => {
    return realtime.subscribe((event) => {
      if (event.type === 'menu_updated') void refresh();
    });
  }, [refresh]);

  const toggle = async (dish: Dish) => {
    if (!restaurantId) return;
    try {
      await api.setDishAvailability(restaurantId, dish.id, !dish.available);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    }
  };

  const addStaff = async (event: FormEvent) => {
    event.preventDefault();
    if (!restaurantId) return;
    setError('');
    const validation = createStaffUserFormSchema.safeParse({
      name: staffName,
      email: staffEmail,
      password: staffPassword,
      role: staffRole,
    });
    if (!validation.success) {
      setError(t(validation.error.issues[0]?.message ?? 'validation.invalid'));
      return;
    }
    try {
      const user = await api.createUser(restaurantId, validation.data);
      setStaff((current) => [...current, user]);
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    }
  };

  if (loading && !error) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  // Identifiant public : le slug (URL lisible `/r/<slug>`) ; l'id reste accepté en repli.
  const restaurantRef = slug ?? restaurantId ?? '';

  return (
    <div className="px-5">
      <h1 className="text-2xl font-bold text-ink">{t('restaurant.manage')}</h1>
      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {restaurantId && (
        <section className="mt-4">
          <h2 className="mb-2 text-sm font-bold text-ink">{t('restaurant.clientAccess')}</h2>
          <div className="rounded-2xl border border-tan bg-white p-4 shadow-sm">
            <a
              href={restaurantAccessUrl(restaurantRef)}
              target="_blank"
              rel="noreferrer"
              className="break-all text-sm font-semibold text-forest underline"
            >
              {restaurantAccessUrl(restaurantRef)}
            </a>
            <p className="mt-1 text-xs text-muted">{t('restaurant.clientAccessHint')}</p>
            <a
              href={`/api/restaurants/${restaurantRef}/qr.svg`}
              download={`qr-${restaurantRef}.svg`}
              title={t('restaurant.qrCode')}
              className="mt-3 inline-flex items-center gap-3 rounded-xl border border-tan p-2 text-xs font-semibold text-ink"
            >
              <img
                src={`/api/restaurants/${restaurantRef}/qr.svg`}
                alt={t('restaurant.qrCode')}
                className="h-16 w-16 rounded bg-white"
              />
              {t('restaurant.qrCodeDownload')}
            </a>
          </div>
        </section>
      )}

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
              {restaurantRef && (
                <a
                  href={`/api/restaurants/${restaurantRef}/qr.svg?table=${tb.id}`}
                  download={`qr-${restaurantRef}-table-${tb.number}.svg`}
                  title={t('restaurant.qrCode')}
                  className="mt-1 inline-block text-[0.65rem] font-semibold text-forest underline"
                >
                  {t('restaurant.qrCode')}
                </a>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-bold text-ink">{t('restaurant.staff')}</h2>
        <div className="divide-y divide-tan/50 overflow-hidden rounded-2xl border border-tan bg-white shadow-sm">
          {staff.map((u) => (
            <div key={u.id} className="flex items-center justify-between px-4 py-3">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-ink">{u.name}</span>
                <span className="text-xs text-muted">{u.email ?? '—'}</span>
              </span>
              <span className="rounded-full bg-cream-deep px-2.5 py-0.5 text-xs font-semibold text-forest">
                {t(`roles.${u.role}`)}
              </span>
            </div>
          ))}
        </div>
        <form noValidate onSubmit={addStaff} className="mt-4 space-y-3 rounded-2xl border border-tan bg-white p-4 shadow-sm">
          <h3 className="font-bold text-ink">{t('restaurant.addStaff')}</h3>
          <label className="block text-sm font-medium text-ink">
            {t('restaurant.staffName')}
            <input required value={staffName} onChange={(event) => setStaffName(event.target.value)} className="mt-1 w-full rounded-lg border border-tan px-3 py-2" />
          </label>
          <label className="block text-sm font-medium text-ink">
            {t('auth.email')}
            <input type="email" autoComplete="email" required value={staffEmail} onChange={(event) => setStaffEmail(event.target.value)} className="mt-1 w-full rounded-lg border border-tan px-3 py-2" />
          </label>
          <div className="text-sm font-medium text-ink">
            <label htmlFor="staff-password" className="block">
              {t('auth.password')} ({t('restaurant.staffPasswordHint')})
            </label>
            <PasswordInput
              id="staff-password"
              showLabel={t('auth.showPassword')}
              hideLabel={t('auth.hidePassword')}
              autoComplete="new-password"
              minLength={12}
              required
              value={staffPassword}
              onChange={(event) => setStaffPassword(event.target.value)}
              inputClassName="rounded-lg border border-tan px-3 py-2"
            />
          </div>
          <label className="block text-sm font-medium text-ink">
            {t('restaurant.staffRole')}
            <select value={staffRole} onChange={(event) => setStaffRole(event.target.value === 'kitchen' ? 'kitchen' : 'server')} className="mt-1 w-full rounded-lg border border-tan bg-white px-3 py-2">
              <option value="server">{t('roles.server')}</option>
              <option value="kitchen">{t('roles.kitchen')}</option>
            </select>
          </label>
          <button type="submit" className="rounded-xl bg-forest px-4 py-2 text-sm font-bold text-cream">
            {t('restaurant.createStaff')}
          </button>
        </form>
      </section>
    </div>
  );
}
