import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { restaurantAccessUrl } from '@resto-qr/config';
import { Badge, Card, PasswordInput, RestaurantLogo, Spinner, useConfirm } from '@resto-qr/ui';
import type { CreateRestaurantPayload, Currency, Restaurant, UpdateRestaurantPayload, User } from '@resto-qr/types';
import { api } from '../api';
import { AddressAutocomplete } from '../components/AddressAutocomplete';
import { LogoInput } from '../components/LogoInput';
import {
  createRestaurantFormSchema,
  managerAccountFormSchema,
  restaurantFormSchema,
} from '@resto-qr/validation';

interface RestaurantForm {
  name: string;
  slug: string;
  currency: Currency;
  address: string;
  logoUrl: string;
  alertDelaySeconds: string;
  cancellationRules: string;
  managerName: string;
  managerEmail: string;
  managerPassword: string;
}

const emptyForm = (): RestaurantForm => ({
  name: '',
  slug: '',
  currency: 'MAD',
  address: '',
  logoUrl: '',
  alertDelaySeconds: '120',
  cancellationRules: '',
  managerName: '',
  managerEmail: '',
  managerPassword: '',
});

export function Restaurants() {
  const { t } = useTranslation();
  const [restaurants, setRestaurants] = useState<Restaurant[] | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<RestaurantForm>(emptyForm);
  const [usersRestaurant, setUsersRestaurant] = useState<Restaurant | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [managerName, setManagerName] = useState('');
  const [managerEmail, setManagerEmail] = useState('');
  const [managerPassword, setManagerPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const { confirm, dialog } = useConfirm();

  const refresh = useCallback(async () => {
    setError('');
    try {
      setRestaurants(await api.listRestaurants(true));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const startCreate = () => {
    setFormOpen(true);
    setEditingId(null);
    setForm(emptyForm());
    setUsersRestaurant(null);
    setError('');
    setNotice('');
  };

  const startEdit = (restaurant: Restaurant) => {
    setFormOpen(true);
    setEditingId(restaurant.id);
    setForm({
      name: restaurant.name,
      slug: restaurant.slug,
      currency: restaurant.currency,
      address: restaurant.address ?? '',
      logoUrl: restaurant.logoUrl ?? '',
      alertDelaySeconds: String(restaurant.settings.alertDelaySeconds),
      cancellationRules: restaurant.settings.cancellationRules,
      managerName: '',
      managerEmail: '',
      managerPassword: '',
    });
    setUsersRestaurant(null);
    setError('');
    setNotice('');
  };

  const saveRestaurant = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    let operation:
      | { type: 'update'; restaurantId: string; payload: UpdateRestaurantPayload }
      | { type: 'create'; payload: CreateRestaurantPayload };
    if (editingId) {
      const validation = restaurantFormSchema.safeParse(form);
      if (!validation.success) {
        setError(t(validation.error.issues[0]?.message ?? 'validation.invalid'));
        return;
      }
      operation = {
        type: 'update',
        restaurantId: editingId,
        payload: {
          ...validation.data,
          address: validation.data.address ?? null,
          logoUrl: validation.data.logoUrl ?? null,
        },
      };
    } else {
      const validation = createRestaurantFormSchema.safeParse(form);
      if (!validation.success) {
        setError(t(validation.error.issues[0]?.message ?? 'validation.invalid'));
        return;
      }
      operation = { type: 'create', payload: validation.data };
    }
    setSaving(true);
    try {
      if (operation.type === 'update') {
        await api.updateRestaurant(operation.restaurantId, operation.payload);
        setNotice(t('common.save'));
      } else {
        const result = await api.createRestaurant(operation.payload);
        setNotice(`${t('admin.managerCreated')} · ${result.manager.email}`);
      }
      setEditingId(null);
      setFormOpen(false);
      setForm(emptyForm());
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  };

  const changeArchivedState = (restaurant: Restaurant) => {
    const archived = Boolean(restaurant.archivedAt);
    const run = async () => {
      setError('');
      try {
        if (archived) await api.restoreRestaurant(restaurant.id);
        else await api.archiveRestaurant(restaurant.id);
        await refresh();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : t('common.error'));
      }
    };
    // Restaurer n'est pas destructif : pas de confirmation. Archiver, si.
    if (archived) {
      void run();
      return;
    }
    confirm({
      title: t('admin.archiveRestaurantConfirm', { name: restaurant.name }),
      message: t('admin.archiveRestaurantMessage'),
      confirmLabel: t('admin.archiveRestaurant'),
      cancelLabel: t('common.cancel'),
      onConfirm: run,
    });
  };

  const openUsers = async (restaurant: Restaurant) => {
    setUsersRestaurant(restaurant);
    setManagerName('');
    setManagerEmail('');
    setManagerPassword('');
    setError('');
    try {
      setUsers(await api.listRestaurantUsers(restaurant.id));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    }
  };

  const addManager = async (event: FormEvent) => {
    event.preventDefault();
    if (!usersRestaurant) return;
    setError('');
    const validation = managerAccountFormSchema.safeParse({
      name: managerName,
      email: managerEmail,
      password: managerPassword,
    });
    if (!validation.success) {
      setError(t(validation.error.issues[0]?.message ?? 'validation.invalid'));
      return;
    }
    try {
      const created = await api.createRestaurantUser(usersRestaurant.id, {
        ...validation.data,
        role: 'manager',
      });
      setUsers((current) => [...current, created]);
      setManagerName('');
      setManagerEmail('');
      setManagerPassword('');
      setNotice(`${t('admin.managerCreated')} · ${created.email}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('common.error'));
    }
  };

  const toggleUser = (user: User) => {
    if (!usersRestaurant) return;
    const run = async () => {
      try {
        const updated = await api.updateRestaurantUser(usersRestaurant.id, user.id, {
          active: !user.active,
        });
        setUsers((current) => current.map((item) => (item.id === user.id ? updated : item)));
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : t('common.error'));
      }
    };
    // Réactiver n'est pas destructif ; désactiver déconnecte le compte : on confirme.
    if (!user.active) {
      void run();
      return;
    }
    confirm({
      title: t('admin.deactivateUserConfirm', { name: user.name }),
      message: t('admin.deactivateUserMessage'),
      confirmLabel: t('admin.deactivateUser'),
      cancelLabel: t('common.cancel'),
      onConfirm: run,
    });
  };

  const setField = <K extends keyof RestaurantForm>(key: K, value: RestaurantForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  if (!restaurants) {
    if (error) {
      return (
        <div className="py-10 text-center">
          <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>
          <button type="button" onClick={() => void refresh()} className="font-semibold text-forest underline">
            {t('common.retry')}
          </button>
        </div>
      );
    }
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t('admin.restaurants')}</h2>
        <button
          type="button"
          onClick={startCreate}
          className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white"
        >
          {t('admin.addRestaurant')}
        </button>
      </div>

      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">{notice}</p>}

      {formOpen && (
        <Card className="mb-5 p-4">
          <form noValidate onSubmit={saveRestaurant} className="grid gap-3 md:grid-cols-2">
            <h3 className="md:col-span-2 text-base font-semibold">
              {editingId ? t('admin.editRestaurant') : t('admin.addRestaurant')}
            </h3>
            <label className="text-sm font-medium">
              {t('admin.restaurantName')}
              <input className={inputClass} required value={form.name} onChange={(e) => setField('name', e.target.value)} />
            </label>
            <label className="text-sm font-medium">
              {t('admin.restaurantSlug')}
              <input
                className={inputClass}
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                value={form.slug}
                onChange={(e) => setField('slug', e.target.value.toLowerCase())}
              />
            </label>
            <label className="text-sm font-medium">
              {t('admin.restaurantCurrency')}
              <select
                className={inputClass}
                value={form.currency}
                onChange={(e) => {
                  const currency = e.target.value;
                  if (currency === 'MAD' || currency === 'EUR' || currency === 'USD') {
                    setField('currency', currency);
                  }
                }}
              >
                <option value="MAD">MAD</option>
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
              </select>
            </label>
            <AddressAutocomplete
              id="restaurant-address"
              value={form.address}
              onChange={(address) => setField('address', address)}
            />
            <LogoInput
              id="restaurant-logo"
              value={form.logoUrl}
              onChange={(logoUrl) => setField('logoUrl', logoUrl)}
              inputClassName={inputClass}
            />
            <label className="text-sm font-medium">
              {t('admin.alertDelay')}
              <input type="number" min="0" step="1" required className={inputClass} value={form.alertDelaySeconds} onChange={(e) => setField('alertDelaySeconds', e.target.value)} />
            </label>
            <label className="text-sm font-medium md:col-span-2">
              {t('admin.cancellationRules')}
              <textarea className={inputClass} rows={2} value={form.cancellationRules} onChange={(e) => setField('cancellationRules', e.target.value)} />
            </label>
            {!editingId && (
              <>
                <h4 className="md:col-span-2 text-sm font-semibold">{t('admin.firstManager')}</h4>
                <label className="text-sm font-medium">
                  {t('restaurant.staffName')}
                  <input className={inputClass} required value={form.managerName} onChange={(e) => setField('managerName', e.target.value)} />
                </label>
                <label className="text-sm font-medium">
                  {t('auth.email')}
                  <input type="email" autoComplete="email" className={inputClass} required value={form.managerEmail} onChange={(e) => setField('managerEmail', e.target.value)} />
                </label>
                <div className="text-sm font-medium md:col-span-2">
                  <label htmlFor="first-manager-password">
                    {t('auth.password')} ({t('restaurant.staffPasswordHint')})
                  </label>
                  <PasswordInput
                    id="first-manager-password"
                    showLabel={t('auth.showPassword')}
                    hideLabel={t('auth.hidePassword')}
                    autoComplete="new-password"
                    minLength={12}
                    inputClassName="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                    value={form.managerPassword}
                    onChange={(e) => setField('managerPassword', e.target.value)}
                  />
                </div>
              </>
            )}
            <div className="flex gap-2 md:col-span-2">
              <button type="submit" disabled={saving} className="rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                {saving ? t('common.loading') : t('admin.saveRestaurant')}
              </button>
              <button type="button" onClick={() => { setFormOpen(false); setEditingId(null); setForm(emptyForm()); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">
                {t('common.cancel')}
              </button>
            </div>
          </form>
        </Card>
      )}

      <ul className="space-y-3">
        {restaurants.map((restaurant) => (
          <li key={restaurant.id}>
            <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                <RestaurantLogo
                  src={restaurant.logoUrl}
                  alt={restaurant.name}
                  className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
                  fallback={
                    <div
                      aria-hidden="true"
                      className="h-10 w-10 shrink-0 rounded-lg border border-dashed border-slate-300"
                    />
                  }
                />
                <div>
                  <p className="font-semibold">{restaurant.name}</p>
                  <p className="text-sm text-slate-500">
                    <a
                      href={restaurantAccessUrl(restaurant.slug)}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all text-forest underline"
                    >
                      {restaurantAccessUrl(restaurant.slug)}
                    </a>
                    {' · '}
                    {restaurant.currency}
                  </p>
                  <a
                    href={`/api/restaurants/${restaurant.slug}/qr.svg`}
                    download={`qr-${restaurant.slug}.svg`}
                    title={t('admin.qrCode')}
                    className="mt-1 inline-flex items-center gap-2 text-xs font-normal text-slate-500 underline"
                  >
                    <img
                      src={`/api/restaurants/${restaurant.slug}/qr.svg`}
                      alt={t('admin.qrCode')}
                      className="h-9 w-9 rounded border border-slate-200 bg-white"
                    />
                    {t('admin.qrCode')}
                  </a>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={restaurant.archivedAt ? 'neutral' : 'success'}>
                  {restaurant.archivedAt ? t('admin.restaurantArchived') : t('admin.restaurantActive')}
                </Badge>
                <button type="button" onClick={() => startEdit(restaurant)} className="rounded-lg border px-3 py-1.5 text-sm">
                  {t('admin.editRestaurant')}
                </button>
                <button type="button" onClick={() => void openUsers(restaurant)} className="rounded-lg border px-3 py-1.5 text-sm">
                  {t('admin.users')}
                </button>
                <button type="button" onClick={() => changeArchivedState(restaurant)} className="rounded-lg border px-3 py-1.5 text-sm">
                  {restaurant.archivedAt ? t('admin.restoreRestaurant') : t('admin.archiveRestaurant')}
                </button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {usersRestaurant && (
        <Card className="mt-5 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">{t('admin.users')} · {usersRestaurant.name}</h3>
            <button type="button" onClick={() => setUsersRestaurant(null)} className="text-sm text-slate-600">
              {t('common.close')}
            </button>
          </div>
          <ul className="mb-4 divide-y">
            {users.map((user) => (
              <li key={user.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{user.name} · {user.email ?? '—'} · {t(`roles.${user.role}`)}</span>
                <button type="button" onClick={() => toggleUser(user)} className="text-forest underline">
                  {user.active ? t('restaurant.accountActive') : t('restaurant.accountInactive')}
                </button>
              </li>
            ))}
          </ul>
          {!usersRestaurant.archivedAt && <form noValidate onSubmit={addManager} className="grid gap-3 border-t pt-4 md:grid-cols-2">
            <h4 className="md:col-span-2 font-semibold">{t('admin.firstManager')}</h4>
            <label className="text-sm font-medium">
              {t('restaurant.staffName')}
              <input className={inputClass} required value={managerName} onChange={(e) => setManagerName(e.target.value)} />
            </label>
            <label className="text-sm font-medium">
              {t('auth.email')}
              <input type="email" className={inputClass} required value={managerEmail} onChange={(e) => setManagerEmail(e.target.value)} />
            </label>
            <div className="text-sm font-medium md:col-span-2">
              <label htmlFor="manager-password">
                {t('auth.password')} ({t('restaurant.staffPasswordHint')})
              </label>
              <PasswordInput
                id="manager-password"
                showLabel={t('auth.showPassword')}
                hideLabel={t('auth.hidePassword')}
                minLength={12}
                inputClassName="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
                value={managerPassword}
                onChange={(e) => setManagerPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="w-fit rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-white">
              {t('restaurant.createStaff')}
            </button>
          </form>}
        </Card>
      )}
      {dialog}
    </div>
  );
}
