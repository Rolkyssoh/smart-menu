import { NavLink } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import { RestaurantLogo } from '@resto-qr/ui';
import { useAuth, type StaffRole } from '../store';
import type { RestaurantTab } from '../services/nav-unread';
import {
  BellIcon,
  ChartIcon,
  LogOutIcon,
  LogoMark,
  MenuBookIcon,
  ReceiptIcon,
  TableIcon,
  UtensilsIcon,
} from './Icons';

/** Pastille « Table 08 » (sans numéro en mode sans table). */
export function TablePill({ number }: { number: number | null }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-cream-deep px-2.5 py-1 text-xs font-semibold text-forest">
      <TableIcon className="h-3.5 w-3.5" />
      {number != null
        ? `${t('restaurant.table')} ${String(number).padStart(2, '0')}`
        : t('restaurant.table')}
    </span>
  );
}

/** En-tête du terminal : emblème + nom du restaurant + rôle + déconnexion. */
export function RestaurantHeader({ role }: { role: StaffRole }) {
  const { t } = useTranslation();
  const { logout, profile } = useAuth();
  return (
    <header className="flex items-center justify-between px-5 pt-4">
      <div className="flex items-center gap-2.5">
        <RestaurantLogo
          src={profile?.logoUrl}
          alt={profile?.name ?? ''}
          className="h-9 w-12 shrink-0 rounded object-contain"
          fallback={<LogoMark className="h-9 w-12 shrink-0" />}
        />
        <div>
          <p className="text-[15px] font-bold leading-tight text-ink">
            {profile?.name ?? 'Dar Zitoun'}
          </p>
          <p className="text-[0.65rem] font-semibold leading-tight text-forest">
            {t(`roles.${role}`)}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={logout}
        aria-label={t('common.close')}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink shadow-sm"
      >
        <LogOutIcon className="h-5 w-5" />
      </button>
    </header>
  );
}

const TABS = [
  { to: '/orders', key: 'orders', icon: ReceiptIcon, managerOnly: false },
  { to: '/alerts', key: 'alerts', icon: BellIcon, managerOnly: false },
  { to: '/menu', key: 'menu', icon: MenuBookIcon, managerOnly: true },
  { to: '/manage', key: 'manage', icon: UtensilsIcon, managerOnly: true },
  { to: '/stats', key: 'stats', icon: ChartIcon, managerOnly: true },
] as const;

/** Barre de navigation basse (même style que l'app client). */
export function BottomNav({ unread }: { unread: ReadonlySet<RestaurantTab> }) {
  const { t } = useTranslation();
  const { role } = useAuth();
  const manager = role === 'manager';
  const labels: Record<string, string> = {
    orders: t('restaurant.orders'),
    alerts: t('restaurant.alerts'),
    menu: t('restaurant.menu'),
    manage: t('restaurant.manage'),
    stats: t('restaurant.stats'),
  };

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-center">
      <div className="flex h-16 w-full max-w-md items-center justify-around border-t border-tan bg-white/95 px-2 backdrop-blur">
        {TABS.filter((tab) => !tab.managerOnly || manager).map((tab) => {
          const Icon = tab.icon;
          const hasNews = unread.has(tab.key);
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              aria-label={hasNews ? `${labels[tab.key]} — ${t('common.newActivity')}` : undefined}
              className={({ isActive }) =>
                `flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-[0.65rem] font-medium transition-colors ${
                  isActive ? 'text-forest' : 'text-muted'
                }`
              }
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {hasNews && (
                  <span
                    aria-hidden="true"
                    data-unread-dot={tab.key}
                    className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white"
                  />
                )}
              </span>
              {labels[tab.key]}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
