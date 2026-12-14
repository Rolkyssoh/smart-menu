import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import { RestaurantLogo } from '@resto-qr/ui';
import { useApp } from '../store';
import { restaurantPath } from '../services/paths';
import {
  ArrowLeftIcon,
  CartIcon,
  GridIcon,
  HomeIcon,
  LogoMark,
  ReceiptIcon,
} from './Icons';

/** Pastille « Table 08 » (masquée en mode sans table). */
export function TablePill({ number }: { number: number | null }) {
  const { t } = useTranslation();
  if (number == null) return null;

  return (
    <span className="rounded-full bg-[#FDE0BE] px-3.5 py-2 text-xs font-bold text-ink">
      {t('restaurant.table')} {String(number).padStart(2, '0')}
    </span>
  );
}

/** En-tête de l'écran menu : emblème + nom du restaurant + pastille table. */
export function TopBar({ tableNumber }: { tableNumber: number | null }) {
  const { t } = useTranslation();
  const { restaurantProfile } = useApp();
  return (
    <header className="flex items-center justify-between px-4 pt-3">
      <div className="flex items-center gap-2.5">
        <RestaurantLogo
          src={restaurantProfile?.logoUrl}
          alt={restaurantProfile?.name ?? ''}
          className="h-9 w-12 shrink-0 rounded object-contain"
          fallback={<LogoMark className="h-9 w-12 shrink-0" />}
        />
        <div>
          <p className="text-[16px] font-bold leading-tight text-ink">
            {restaurantProfile?.name ?? t('app.client')}
          </p>
          <p className="text-[0.6rem] font-semibold leading-tight text-forest">
            {t('client.restaurantTagline')}
          </p>
        </div>
      </div>
      <TablePill number={tableNumber} />
    </header>
  );
}

/** En-tête d'écran avec bouton retour + titre (+ action à droite). */
export function ScreenHeader({
  title,
  onBack,
  action,
}: {
  title: string;
  onBack?: () => void;
  action?: ReactNode;
}) {
  return (
    <header className="flex h-16 items-center justify-between px-4">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink shadow-sm"
          aria-label="Retour"
        >
          <ArrowLeftIcon className="h-5 w-5" />
        </button>
      ) : (
        <span className="h-9 w-9" />
      )}
      <h1 className="text-base font-bold text-ink">{title}</h1>
      <div className="flex h-9 w-9 items-center justify-center text-ink">{action}</div>
    </header>
  );
}

export type NavTab = 'menu' | 'cart' | 'orders' | 'more';

const navItems = [
  { key: 'menu', icon: HomeIcon, path: '/' },
  { key: 'cart', icon: CartIcon, path: '/cart' },
  { key: 'orders', icon: ReceiptIcon, path: '/orders' },
  { key: 'more', icon: GridIcon, path: '/more' },
] as const;

/** Barre de navigation basse (Menu / Panier / Commandes / Plus). */
export function BottomNav({ active }: { active: NavTab }) {
  const { t } = useTranslation();
  const { cart, restaurantRef, tableId, unreadTabs } = useApp();
  const labels: Record<NavTab, string> = {
    menu: t('client.menuTab'),
    cart: t('client.cartTab'),
    orders: t('client.ordersTab'),
    more: t('client.moreTab'),
  };

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-center">
      <div className="flex h-16 w-full max-w-md items-center justify-around border-t border-tan bg-white/95 px-2 backdrop-blur">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.key;
          const showBadge = item.key === 'cart' && cart.length > 0;
          const hasNews = unreadTabs.has(item.key);
          return (
            <Link
              key={item.key}
              to={restaurantPath(restaurantRef, item.path, tableId)}
              aria-label={hasNews ? `${labels[item.key]} — ${t('common.newActivity')}` : undefined}
              className={`relative flex h-full flex-1 flex-col items-center justify-center gap-0.5 text-[0.65rem] font-medium transition-colors ${
                isActive ? 'text-forest' : 'text-muted'
              }`}
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {showBadge && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-terracotta px-1 text-[0.6rem] font-bold text-white">
                    {cart.length}
                  </span>
                )}
                {hasNews && (
                  <span
                    aria-hidden="true"
                    data-unread-dot={item.key}
                    className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white"
                  />
                )}
              </span>
              {labels[item.key]}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
