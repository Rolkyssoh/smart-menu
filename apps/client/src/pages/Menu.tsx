import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import { EmptyState, Spinner } from '@resto-qr/ui';
import type { Dish, Menu as MenuType } from '@resto-qr/types';
import { api, realtime } from '../api';
import { restaurantPath } from '../services/paths';
import { useApp } from '../store';
import { BottomNav, TopBar } from '../components/Layout';
import { DishVisual } from '../components/DishVisual';
import { categoryIconKey, filterMenu, isMenuUpdated, sortedCategories } from '../services/menu';
import { dishInteraction } from '../services/dish';
import {
  BottleIcon,
  BowlIcon,
  ClocheIcon,
  CupIcon,
  HeartIcon,
  LeafIcon,
  PlusIcon,
  SearchIcon,
} from '../components/Icons';

const categoryIcons: Record<string, typeof ClocheIcon> = {
  cat_entrees: LeafIcon,
  cat_plats: BowlIcon,
  cat_desserts: CupIcon,
  cat_boissons: BottleIcon,
};

function CategoryChip({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof ClocheIcon;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-1 flex-col items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[0.7rem] font-semibold transition-colors ${
        active ? 'bg-forest text-cream' : 'bg-white text-ink'
      }`}
    >
      <Icon className={`h-5 w-5 ${active ? 'text-cream' : 'text-forest'}`} />
      {label}
    </button>
  );
}

export function Menu() {
  const { t } = useTranslation();
  const { addToCart, tableNumber, isFavorite, toggleFavorite, restaurantRef, tableId } = useApp();
  const [menu, setMenu] = useState<MenuType | null>(null);
  const [menuError, setMenuError] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // Un restaurant inconnu (lien ou QR erroné) ou une API coupée doit afficher une
  // erreur avec relance, jamais un chargement sans fin.
  /** Recharge le menu **sans vider l'écran** (rafraîchissement temps réel). */
  const reloadMenu = useCallback(() => {
    api.getMenu(restaurantRef).then(
      (loaded) => setMenu(loaded),
      (reason: unknown) => {
        setMenuError(reason instanceof Error ? reason.message : t('common.error'));
      }
    );
  }, [restaurantRef, t]);

  const loadMenu = useCallback(() => {
    setMenuError('');
    setMenu(null);
    reloadMenu();
  }, [reloadMenu]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  // Le gérant modifie le menu → le serveur pousse `menu_updated` → on recharge.
  useEffect(() => {
    return realtime.subscribe((event) => {
      if (isMenuUpdated(event)) reloadMenu();
    });
  }, [reloadMenu]);

  // Si la catégorie filtrée a disparu du menu, revenir à « All ».
  useEffect(() => {
    if (menu && cat && !menu.categories.some((category) => category.id === cat)) setCat(null);
  }, [menu, cat]);

  const visible = useMemo(
    () => (menu ? filterMenu(menu, { categoryId: cat, query }) : []),
    [menu, cat, query]
  );

  if (!menu) {
    if (menuError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-cream px-6 text-center">
          <p role="alert" className="text-sm font-semibold text-red-700">
            {menuError}
          </p>
          <button
            type="button"
            onClick={loadMenu}
            className="rounded-xl bg-forest px-4 py-2 text-sm font-bold text-cream"
          >
            {t('common.retry')}
          </button>
        </div>
      );
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream">
        <Spinner />
      </div>
    );
  }

  const quickAdd = (dish: Dish) => {
    if (!dishInteraction(dish).orderable) return;
    addToCart({ dish, quantity: 1, removedIngredients: [], addedIngredients: [] });
  };

  const categories = sortedCategories(menu.categories);

  return (
    <div className="mx-auto min-h-screen max-w-md bg-cream pb-24">
      <TopBar tableNumber={tableNumber} />

      {/* Bandeau « Bon appétit ! » — pleine largeur, sans arrondi ; la recherche le chevauche. */}
      <div className="relative">
        <img
          src="/images/hero.jpg"
          alt=""
          decoding="async"
          className="aspect-[384/264] w-full object-cover"
        />
        <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
        <div className="absolute inset-x-5 bottom-16 text-cream">
          <p className="text-[26px] font-bold leading-tight">{t('client.bonAppetit')}</p>
          <p className="mt-1 text-sm text-cream/85">{t('client.discoverMenu')}</p>
        </div>
        <div className="absolute inset-x-6 -bottom-5 flex items-center gap-3 rounded-lg bg-white px-5 py-3.5 shadow-[0_8px_20px_rgba(0,0,0,0.12)]">
          <SearchIcon className="h-5 w-5 shrink-0 text-ink" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('client.searchDish')}
            className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
          />
        </div>
      </div>

      {/* Catégories */}
      <nav className="mt-10 flex gap-2 px-4">
        <CategoryChip
          active={!cat}
          onClick={() => setCat(null)}
          icon={ClocheIcon}
          label={t('client.all')}
        />
        {categories.map((c) => (
          <CategoryChip
            key={c.id}
            active={cat === c.id}
            onClick={() => setCat(c.id)}
            icon={categoryIcons[categoryIconKey(c) ?? ''] ?? ClocheIcon}
            label={c.name.fr}
          />
        ))}
      </nav>

      {/* Grille de plats */}
      <main className="mt-3 px-4">
        {visible.length === 0 ? (
          <EmptyState title={t('client.noDishes')} />
        ) : (
          <ul className="grid grid-cols-2 gap-5">
            {visible.map((d) => {
              const action = dishInteraction(d);
              return (
                <li key={d.id}>
                  <article
                    className={`relative rounded-2xl bg-white shadow-sm ${
                      action.openable ? '' : 'opacity-70'
                    }`}
                  >
                    <div className="relative overflow-hidden rounded-t-2xl">
                      <Link
                        to={restaurantPath(restaurantRef, `/dish/${d.id}`, tableId)}
                        onClick={(event) => {
                          if (!action.openable) event.preventDefault();
                        }}
                        aria-disabled={!action.openable}
                        tabIndex={action.openable ? 0 : -1}
                        className={`block ${action.openable ? '' : 'pointer-events-none'}`}
                      >
                        <DishVisual
                          dish={d}
                          className={`aspect-[176/123] w-full ${
                            action.openable ? '' : 'grayscale'
                          }`}
                        />
                      </Link>
                      {!action.openable && (
                        <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[0.65rem] font-bold text-white">
                          {t('common.unavailable')}
                        </span>
                      )}
                      {/* Bouton favori — recouvre exactement le cœur de la photo */}
                      <button
                        type="button"
                        onClick={() => toggleFavorite(d.id)}
                        aria-label="Favori"
                        aria-pressed={isFavorite(d.id)}
                        style={{ left: '84.4%', top: '20.7%' }}
                        className="absolute flex aspect-square w-[18%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-sm"
                      >
                        <HeartIcon
                          filled={isFavorite(d.id)}
                          className={`h-[55%] w-[55%] ${
                            isFavorite(d.id) ? 'text-terracotta' : 'text-ink'
                          }`}
                        />
                      </button>
                    </div>
                    <Link
                      to={restaurantPath(restaurantRef, `/dish/${d.id}`, tableId)}
                      onClick={(event) => {
                        if (!action.openable) event.preventDefault();
                      }}
                      aria-disabled={!action.openable}
                      tabIndex={action.openable ? 0 : -1}
                      className={`block p-3 ${action.openable ? '' : 'pointer-events-none'}`}
                    >
                      <h3 className="truncate text-[15px] font-bold leading-tight text-ink">
                        {d.name.fr}
                      </h3>
                      <p className="mt-1 line-clamp-2 min-h-[2.1rem] text-[0.72rem] leading-snug text-muted">
                        {d.description.fr}
                      </p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[15px] font-bold text-ink">{d.price} MAD</span>
                        <span className="h-8 w-8" />
                      </div>
                    </Link>
                    <button
                      type="button"
                      disabled={!action.orderable}
                      onClick={() => quickAdd(d)}
                      aria-label={t('client.addToCart')}
                      className="absolute -bottom-2.5 -right-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border-4 border-cream-deep bg-forest text-cream shadow disabled:bg-stone-300"
                    >
                      <PlusIcon className="h-4 w-4" />
                    </button>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <BottomNav active="menu" />
    </div>
  );
}
