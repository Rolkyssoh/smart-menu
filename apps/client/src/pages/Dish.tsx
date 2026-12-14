import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import type { Dish as DishType } from '@resto-qr/types';
import { api, realtime } from '../api';
import { useApp, itemUnitPrice, type CartItem } from '../store';
import { restaurantPath } from '../services/paths';
import { DishVisual } from '../components/DishVisual';
import {
  dishAllergens,
  dishInteraction,
  isGlutenFree,
  optionalIngredients,
  removableIngredients,
} from '../services/dish';
import { dishImageSource } from '../services/dish-image';
import { isMenuUpdated } from '../services/menu';
import {
  ArrowLeftIcon,
  CartIcon,
  CheckIcon,
  CloseIcon,
  HeartIcon,
  LeafIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  StarIcon,
} from '../components/Icons';

const detailPhotos: Record<string, string> = {
  dish_tajine_poulet: '/images/dish-detail.jpg',
};

export function DishPage() {
  const { dishId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { addToCart, isFavorite, toggleFavorite, restaurantRef, tableId } = useApp();

  const [dish, setDish] = useState<DishType | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const [loadFailed, setLoadFailed] = useState(false);

  const loadDish = useCallback(() => {
    api
      .getMenu(restaurantRef)
      .then((menu) => {
        setDish(menu.dishes.find((item) => item.id === dishId) ?? null);
        setLoadFailed(false);
        setLoaded(true);
      })
      .catch(() => setLoadFailed(true));
  }, [dishId, restaurantRef]);

  useEffect(() => {
    loadDish();
  }, [loadDish]);

  // Le gérant modifie le plat (prix, photo, disponibilité…) ou le retire : la fiche
  // se met à jour en direct.
  useEffect(() => {
    return realtime.subscribe((event) => {
      if (isMenuUpdated(event)) loadDish();
    });
  }, [loadDish]);

  if (loadFailed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream px-6 text-center">
        <p role="alert" className="text-sm font-semibold text-red-700">
          {t('common.error')}
        </p>
      </div>
    );
  }

  if (!dish) {
    if (!loaded) return null;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-cream px-6 text-center">
        <p role="alert" className="text-sm font-semibold text-ink">
          {t('client.unavailable')}
        </p>
        <button
          type="button"
          onClick={() => navigate(restaurantPath(restaurantRef, '/', tableId))}
          className="rounded-xl bg-forest px-4 py-2 text-sm font-bold text-cream"
        >
          {t('common.back')}
        </button>
      </div>
    );
  }

  const removable = removableIngredients(dish);
  const optional = optionalIngredients(dish);
  const allergens = dishAllergens(dish);
  const image = dishImageSource(dish, detailPhotos);
  const action = dishInteraction(dish);

  const lineTotal =
    itemUnitPrice({
      dish,
      quantity,
      removedIngredients: removed,
      addedIngredients: added.map((id) => ({ ingredientId: id, quantity: 1 })),
    }) * quantity;

  const toggleRemoved = (name: string) =>
    setRemoved((r) => (r.includes(name) ? r.filter((x) => x !== name) : [...r, name]));
  const toggleAdded = (id: string) =>
    setAdded((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  const add = () => {
    if (!action.orderable) return;
    const item: CartItem = {
      dish,
      quantity,
      removedIngredients: removed,
      addedIngredients: added.map((id) => ({ ingredientId: id, quantity: 1 })),
      note: note || undefined,
    };
    addToCart(item);
    navigate(restaurantPath(restaurantRef, '/cart', tableId));
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#FDF9F7] pb-28">
      {/* Photo pleine largeur + boutons réels retour (gauche) et favori (droite),
          positionnés sur les icônes de la maquette. */}
      <div className="relative">
        {image.kind === 'placeholder' ? (
          <DishVisual
            dish={dish}
            className={`aspect-[368/218] w-full ${action.openable ? '' : 'grayscale opacity-60'}`}
          />
        ) : (
          <img
            src={image.src}
            alt={dish.name.fr}
            className={`aspect-[368/218] w-full object-cover ${
              action.openable ? '' : 'grayscale opacity-60'
            }`}
          />
        )}

        {/* Plat marqué indisponible par le restaurant : bandeau sur la photo */}
        {!action.openable && (
          <span className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-black/75 px-3 py-1 text-xs font-bold text-white">
            {t('common.unavailable')}
          </span>
        )}

        {/* Retour */}
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t('common.back')}
          style={{ left: '12.2%', top: '18.8%' }}
          className="absolute flex aspect-square w-[13%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#0B1F14] text-white shadow-md"
        >
          <ArrowLeftIcon className="h-6 w-6" />
        </button>

        {/* Favori */}
        <button
          type="button"
          onClick={() => toggleFavorite(dish.id)}
          aria-label="Favori"
          aria-pressed={isFavorite(dish.id)}
          style={{ left: '90.5%', top: '19.3%' }}
          className="absolute flex aspect-square w-[11%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-sm"
        >
          <HeartIcon
            filled={isFavorite(dish.id)}
            className={`h-6 w-6 ${isFavorite(dish.id) ? 'text-terracotta' : 'text-ink'}`}
          />
        </button>
      </div>

      {!action.openable && (
        <div
          role="status"
          className="mx-5 mt-4 rounded-xl border border-[#F1C9C4] bg-[#FBE9E7] px-4 py-3 text-sm font-semibold text-[#B3261E]"
        >
          {t('client.unavailable')}
        </div>
      )}

      {/* Toute la personnalisation (ingrédients, quantité, note) est un fieldset : un plat
          indisponible désactive nativement boutons et saisie, et le bloc est grisé. */}
      <fieldset
        disabled={!action.orderable}
        className={`m-0 w-full min-w-0 border-0 px-5 pt-4 ${
          action.orderable ? '' : 'opacity-60'
        }`}
      >
        <h1 className="text-[24px] font-bold leading-tight text-black">{dish.name.fr}</h1>
        <p className="mt-0.5 text-[24px] font-bold leading-tight text-black">{dish.price} MAD</p>
        <p className="mt-2 text-sm leading-relaxed text-[#6B6259]">{dish.description.fr}</p>

        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
          {dish.rating != null && (
            <span className="flex items-center gap-1.5">
              <StarIcon className="h-4 w-4 text-gold" />
              <span className="font-bold text-black">{dish.rating.toFixed(1)}</span>
              <span className="text-[#6B6259]">
                ({dish.reviewCount ?? 0} {t('client.reviews')})
              </span>
            </span>
          )}
          {isGlutenFree(dish) && (
            <span className="flex items-center gap-1.5 font-medium text-leaf">
              <LeafIcon className="h-4 w-4" />
              {t('client.noGluten')}
            </span>
          )}
        </div>

        {allergens.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {allergens.map((allergen) => (
              <span
                key={allergen}
                className="rounded-full bg-[#F0EAE5] px-2.5 py-0.5 text-[0.7rem] font-semibold text-[#6B6259]"
              >
                {t(`allergens.${allergen}`)}
              </span>
            ))}
          </div>
        )}

        <hr className="my-4 border-[#F0EAE5]" />

        <h2 className="text-[15px] font-bold text-black">{t('client.personalization')}</h2>

        {removable.length > 0 && (
          <div className="mt-3 flex items-center gap-3">
            <span className="w-[6.5rem] shrink-0 text-sm font-bold text-black">
              {t('client.removeLabel')} :
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {removable.map((ing) => {
                const on = removed.includes(ing.name.fr);
                return (
                  <span key={ing.id} className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleRemoved(ing.name.fr)}
                      className={`rounded-xl px-4 py-1.5 text-sm font-semibold transition-colors ${
                        on
                          ? 'bg-[#F6DADA] text-[#B23B32] line-through'
                          : 'bg-[#F0EAE5] text-black'
                      }`}
                    >
                      {ing.name.fr}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleRemoved(ing.name.fr)}
                      aria-label={t('client.removeLabel')}
                      className="text-[#C0392B]"
                    >
                      <CloseIcon className="h-4 w-4" />
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {optional.length > 0 && (
          <div className="mt-3 flex items-start gap-3">
            <span className="w-[6.5rem] shrink-0 pt-1.5 text-sm font-bold text-black">
              {t('client.addLabel')} :
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {optional.map((ing, idx) => {
                const on = added.includes(ing.id);
                return (
                  <span key={ing.id} className="inline-flex items-center gap-2">
                    <span className="rounded-xl bg-[#F0EAE5] px-3 py-1 text-center text-xs font-semibold leading-tight text-black">
                      {ing.name.fr}
                      {ing.price > 0 && (
                        <span className="block text-[0.68rem] text-[#6B6259]">
                          (+{ing.price} MAD)
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleAdded(ing.id)}
                      aria-label={ing.name.fr}
                      className={`flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors ${
                        on
                          ? 'border-leaf bg-leaf text-white'
                          : idx === 0
                            ? 'border-[#C08A4E]'
                            : 'border-[#C9C2BA]'
                      }`}
                    >
                      {on && <CheckIcon className="h-3 w-3" />}
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-5 flex items-center justify-between">
          <span className="text-[15px] font-bold text-black">{t('client.quantity')}</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              disabled={!action.orderable}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              aria-label="Moins"
              className={`flex h-9 w-9 items-center justify-center rounded-full border border-[#E5DFD8] ${
                action.orderable ? 'text-black' : 'cursor-not-allowed text-[#B8B0A8]'
              }`}
            >
              <MinusIcon className="h-4 w-4" />
            </button>
            <span className="text-lg font-bold text-black">{quantity}</span>
            <button
              type="button"
              disabled={!action.orderable}
              onClick={() => setQuantity((q) => q + 1)}
              aria-label="Plus"
              className={`flex h-9 w-9 items-center justify-center rounded-full border border-[#E5DFD8] ${
                action.orderable ? 'text-black' : 'cursor-not-allowed text-[#B8B0A8]'
              }`}
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 rounded-xl border border-[#EDE6DF] bg-white px-4 py-3">
          <PencilIcon className="h-5 w-5 shrink-0 text-[#8A8179]" />
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('client.specialNote')}
            className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-black placeholder:text-[#8A8179] focus:outline-none"
          />
        </div>
      </fieldset>

      {/* Barre d'action fixe (pas de navigation basse sur cet écran) */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center border-t border-[#F0EAE5] bg-[#FDF9F7]">
        <div className="flex w-full max-w-md items-center gap-4 px-5 py-3">
          <span
            className={`whitespace-nowrap text-xl font-bold ${
              action.orderable ? 'text-black' : 'text-[#B8B0A8]'
            }`}
          >
            {lineTotal} MAD
          </span>
          <button
            type="button"
            onClick={add}
            disabled={!action.orderable}
            className={`flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-3.5 text-base font-bold text-white transition-colors ${
              action.orderable
                ? 'bg-[#E26712] shadow-[0_10px_24px_rgba(226,103,18,0.35)] hover:bg-[#cc5c10]'
                : 'cursor-not-allowed bg-stone-300'
            }`}
          >
            <CartIcon className="h-5 w-5" />
            {t('client.addToCart')}
          </button>
        </div>
      </div>
    </div>
  );
}
