import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import { EmptyState, useConfirm } from '@resto-qr/ui';
import { BottomNav } from '../components/Layout';
import { DishVisual } from '../components/DishVisual';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ClockIcon,
  MinusIcon,
  PlusIcon,
  TrashIcon,
} from '../components/Icons';
import { cartTotals, itemLineTotal, useApp } from '../store';
import { restaurantPath } from '../services/paths';
import { dishImageSource } from '../services/dish-image';

/** Vignettes carrées (sans cœur) extraites de la maquette. */
const thumbPhotos: Record<string, string> = {
  dish_tajine_poulet: '/images/thumb-tajine.jpg',
  dish_couscous: '/images/thumb-couscous.jpg',
};

export function CartPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { cart, changeQuantity, clearCart, placeOrder, restaurantRef, tableId } = useApp();
  const [submitting, setSubmitting] = useState(false);
  const { confirm, dialog } = useConfirm();

  const { subtotal, tax, total } = cartTotals(cart);

  const submit = async () => {
    if (submitting || cart.length === 0) return;
    setSubmitting(true);
    try {
      const o = await placeOrder();
      navigate(restaurantPath(restaurantRef, `/order/${o.id}`, tableId));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#FDF6F0] pb-24">
      {/* En-tête */}
      <header className="grid grid-cols-[1fr_auto_1fr] items-center px-5 pt-5">
        <button
          type="button"
          onClick={() => navigate(restaurantPath(restaurantRef, '/', tableId))}
          aria-label={t('common.back')}
          className="flex h-9 w-9 items-center justify-center text-black"
        >
          <ArrowLeftIcon className="h-6 w-6" />
        </button>
        <h1 className="text-[22px] font-bold text-black">{t('client.cartTitle')}</h1>
        <div className="flex justify-end">
          {cart.length > 0 ? (
            <button
              type="button"
              onClick={() =>
                confirm({
                  title: t('client.clearCartConfirm'),
                  message: t('client.clearCartMessage'),
                  confirmLabel: t('client.clearCart'),
                  cancelLabel: t('common.cancel'),
                  onConfirm: clearCart,
                })
              }
              aria-label={t('client.clearCart')}
              className="flex h-9 w-9 items-center justify-center text-black"
            >
              <TrashIcon className="h-6 w-6" />
            </button>
          ) : null}
        </div>
      </header>

      <main className="px-5">
        {cart.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title={t('client.emptyCart')}
              action={
                <button
                  type="button"
                  onClick={() => navigate(restaurantPath(restaurantRef, '/', tableId))}
                  className="mt-2 rounded-xl bg-[#043923] px-4 py-2 text-sm font-semibold text-white"
                >
                  {t('client.menuTab')}
                </button>
              }
            />
          </div>
        ) : (
          <>
            {/* Articles */}
            <ul className="mt-4 divide-y divide-[#EFE7DF]">
              {cart.map((it, i) => {
                const addedNames = it.addedIngredients
                  .map((a) => it.dish.ingredients.find((x) => x.id === a.ingredientId)?.name.fr)
                  .filter(Boolean)
                  .join(', ');
                const subtitleParts: string[] = [];
                if (it.removedIngredients.length > 0)
                  subtitleParts.push(`Sans ${it.removedIngredients.join(', ').toLowerCase()}`);
                if (addedNames) subtitleParts.push(`+ ${addedNames}`);
                if (it.note) subtitleParts.push(`« ${it.note} »`);
                const image = dishImageSource(it.dish, thumbPhotos);

                return (
                  <li key={i} className="flex items-start gap-4 py-4">
                    {image.kind === 'placeholder' ? (
                      <DishVisual dish={it.dish} className="h-20 w-20 shrink-0 rounded-xl" />
                    ) : (
                      <img
                        src={image.src}
                        alt={it.dish.name.fr}
                        className="h-20 w-20 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[16px] font-bold text-black">
                        {it.dish.name.fr}
                      </p>
                      {subtitleParts.length > 0 && (
                        <p className="mt-0.5 truncate text-sm text-[#6B6259]">
                          {subtitleParts.join(' · ')}
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              // Décrémenter à 1 supprime la ligne : c'est une suppression.
                              if (it.quantity <= 1) {
                                confirm({
                                  title: t('client.removeItemConfirm', { name: it.dish.name.fr }),
                                  confirmLabel: t('common.remove'),
                                  cancelLabel: t('common.cancel'),
                                  onConfirm: () => changeQuantity(i, -1),
                                });
                              } else {
                                changeQuantity(i, -1);
                              }
                            }}
                            aria-label="Moins"
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F4EFEA] text-black"
                          >
                            <MinusIcon className="h-4 w-4" />
                          </button>
                          <span className="w-4 text-center text-[16px] font-bold text-black">
                            {it.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => changeQuantity(i, 1)}
                            aria-label="Plus"
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F4EFEA] text-black"
                          >
                            <PlusIcon className="h-4 w-4" />
                          </button>
                        </div>
                        <span className="whitespace-nowrap text-[16px] font-bold text-black">
                          {itemLineTotal(it)} MAD
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Totaux */}
            <div className="mt-2 border-t border-[#EFE7DF] pt-4">
              <div className="flex justify-between text-[17px]">
                <span className="text-[#3B3B3B]">{t('client.subtotal')}</span>
                <span className="font-bold text-black">{subtotal} MAD</span>
              </div>
              <div className="mt-2 flex justify-between text-[17px]">
                <span className="text-[#3B3B3B]">{t('client.taxes')}</span>
                <span className="font-bold text-black">{tax} MAD</span>
              </div>
              <div className="mt-4 flex justify-between text-[22px] font-bold">
                <span className="text-black">{t('common.total')}</span>
                <span className="text-[#0B3D26]">{total} MAD</span>
              </div>
            </div>

            {/* Confirmer */}
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              className="mt-5 flex w-full items-center justify-center gap-3 rounded-full bg-[#043923] px-6 py-4 text-[18px] font-bold text-white shadow-[0_10px_24px_rgba(4,57,35,0.25)] transition-colors hover:bg-[#032e1c] disabled:opacity-60"
            >
              {t('client.confirmOrder')}
              <ArrowRightIcon className="h-5 w-5" />
            </button>

            {/* Bandeau info */}
            <div className="mt-4 flex items-center gap-4 rounded-[20px] bg-[#FDE8CF] px-5 py-4">
              <ClockIcon className="h-9 w-9 shrink-0 text-[#E58B2A]" />
              <p className="text-sm font-bold leading-snug text-black">
                {t('client.preparedSoon')}
              </p>
            </div>
          </>
        )}
      </main>

      <BottomNav active="cart" />
      {dialog}
    </div>
  );
}
