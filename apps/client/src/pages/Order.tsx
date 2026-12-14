import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import { useConfirm } from '@resto-qr/ui';
import { ArrowLeftIcon, CheckIcon, TableIcon, UtensilsIcon } from '../components/Icons';
import { canCancelOrder, orderFeedback, orderTitleKey, orderTimeline } from '../services/order';
import { isOrderEvent } from '../services/order-events';
import { hasUnavailableLines, unavailableLines } from '../services/unavailable';
import { realtime } from '../api';
import { restaurantPath } from '../services/paths';
import { useApp } from '../store';

function timeLabel(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function OrderPage() {
  const { orderId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { trackOrder, order, cancelOrder, cancelUnavailableLine, restaurantRef, tableId } = useApp();
  const { confirm, dialog } = useConfirm();

  useEffect(() => {
    if (!orderId) return;
    void trackOrder(orderId);

    // Suivi en direct : le serveur pousse un événement à chaque changement de statut.
    return realtime.subscribe((event) => {
      if (isOrderEvent(event, orderId)) void trackOrder(orderId);
    });
  }, [orderId, trackOrder]);

  if (!order) return null;

  const timeline = orderTimeline(order.status, order.history);
  const feedback = orderFeedback(order);
  const tableNumber = order.tableNumber;

  const handleCancel = async () => {
    try {
      await cancelOrder();
      navigate(restaurantPath(restaurantRef, '/', tableId));
    } catch {
      // annulation refusée (déjà en préparation) : on reste sur le suivi
    }
  };

  const handleRemoveLine = async (lineId: string) => {
    try {
      await cancelUnavailableLine(lineId);
    } catch {
      // ligne déjà retirée
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#FDF9F6] pb-8">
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
        <h1 className="text-[18px] font-bold text-black">
          {t('client.orderLabel')} #CMD-{String(order.number).padStart(3, '0')}
        </h1>
        <span />
      </header>

      {/* Illustration cloche */}
      <img
        src="/images/order-cloche.png"
        alt=""
        decoding="async"
        className="mx-auto mt-3 w-[88%]"
      />

      <h2 className="mt-3 px-8 text-center text-[28px] font-bold leading-tight text-black">
        {t(orderTitleKey(order.status))}
      </h2>
      <p className="mt-2 px-10 text-center text-[15px] leading-snug text-[#3B3B3B]">
        {t('client.orderRegistered')}
      </p>

      {/* Message de suivi piloté par le statut de la commande : validation, préparation,
          prête, servie. « Bon appétit ! » est mis en avant (gras + couleur du cœur
          favori plein : terracotta). */}
      {feedback && feedback.tone === 'served' && (
        <p
          role="status"
          className="mt-4 px-8 text-center text-[26px] font-bold leading-tight text-terracotta"
        >
          {t(feedback.labelKey)}
        </p>
      )}
      {feedback && feedback.tone !== 'served' && (
        <div
          role="status"
          className={`mx-8 mt-3 rounded-2xl px-4 py-3 text-center text-[15px] font-semibold ${
            feedback.tone === 'error'
              ? 'bg-[#FBE9E7] text-[#B3261E]'
              : feedback.tone === 'success'
                ? 'bg-[#E8F5EC] text-[#0F7A3D]'
                : 'bg-[#FDECD8] text-[#8A5A16]'
          }`}
        >
          {feedback.tone === 'waiting' ? '⏳ ' : feedback.tone === 'success' ? '✓ ' : ''}
          {t(feedback.labelKey)}
        </div>
      )}

      {/* Lignes signalées indisponibles par le personnel */}
      {hasUnavailableLines(order) && (
        <div className="mx-8 mt-3 space-y-2">
          {unavailableLines(order).map((line) => (
            <div key={line.id} className="rounded-2xl bg-[#FBE9E7] px-4 py-3 text-center">
              <p className="text-[14px] font-semibold text-[#B3261E]">
                {t('client.unavailable')} : {line.dishName}
              </p>
              <button
                type="button"
                onClick={() =>
                  confirm({
                    title: t('client.removeLineConfirm', { name: line.dishName }),
                    confirmLabel: t('common.remove'),
                    cancelLabel: t('common.cancel'),
                    onConfirm: () => handleRemoveLine(line.id),
                  })
                }
                className="mt-2 rounded-full bg-[#B3261E] px-4 py-1.5 text-xs font-semibold text-white"
              >
                {t('client.removeLine')}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Chronologie */}
      <ol className="mt-7 px-10">
        {timeline.map((step, i) => {
          const done = step.state === 'done';
          const current = step.state === 'current';
          const time = step.at;
          return (
            <li key={step.status} className="relative flex gap-4 pb-7 last:pb-0">
              {i < timeline.length - 1 && (
                <span
                  className="absolute bottom-0 left-5 top-10 w-0.5 -translate-x-1/2 rounded"
                  style={
                    current
                      ? {
                          background:
                            'linear-gradient(to bottom,#FE990E 0%,#FE990E 32%,#D9D4CE 32%,#D9D4CE 100%)',
                        }
                      : { backgroundColor: done ? '#0F9F44' : '#D9D4CE' }
                  }
                />
              )}
              <span
                className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  done
                    ? 'bg-[#0F9F44] text-white'
                    : current
                      ? 'bg-[#FE990E] text-white'
                      : 'border-2 border-[#D9D4CE] bg-[#FDF9F6]'
                }`}
              >
                {done ? (
                  <CheckIcon className="h-5 w-5" />
                ) : current ? (
                  <UtensilsIcon className="h-5 w-5" />
                ) : null}
              </span>
              <div className="pt-0.5">
                <p
                  className={`text-[17px] font-bold ${
                    done ? 'text-[#0F7A3D]' : current ? 'text-black' : 'text-[#9A9A9A]'
                  }`}
                >
                  {t(step.labelKey)}
                </p>
                {time && <p className="mt-0.5 text-[15px] text-[#9A9A9A]">{timeLabel(time)}</p>}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Table (masquée en mode sans table) */}
      {tableNumber != null && (
        <div className="mx-8 mt-6 flex items-center justify-center gap-2 rounded-full bg-[#FDDFBD] py-3.5 text-[16px] font-bold text-black">
          <TableIcon className="h-5 w-5" />
          {t('restaurant.table')} {String(tableNumber).padStart(2, '0')}
        </div>
      )}

      {/* Voir le détail */}
      <div className="mx-8 mt-3">
        <button
          type="button"
          onClick={() => navigate(restaurantPath(restaurantRef, `/order/${order.id}/payment`, tableId))}
          className="flex w-full items-center justify-center rounded-full bg-[#053723] py-4 text-[18px] font-bold text-white shadow-[0_10px_24px_rgba(5,55,35,0.22)] transition-colors hover:bg-[#042c1c]"
        >
          {t('client.seeDetails')}
        </button>
      </div>

      {/* Commander à nouveau pendant le repas (même session) */}
      <div className="mx-8 mt-1">
        <button
          type="button"
          onClick={() => navigate(restaurantPath(restaurantRef, '/', tableId))}
          className="w-full rounded-full py-3 text-[15px] font-semibold text-[#0B1F14] transition-colors hover:text-[#053723]"
        >
          {t('client.reorder')}
        </button>
      </div>

      {/* Annulation tant que la commande est « reçue » */}
      {canCancelOrder(order.status) && (
        <div className="mx-8 mt-1">
          <button
            type="button"
            onClick={() =>
              confirm({
                title: t('client.cancelOrderConfirm'),
                message: t('client.cancelOrderMessage'),
                confirmLabel: t('client.confirmCancelOrder'),
                cancelLabel: t('client.keepOrder'),
                onConfirm: handleCancel,
              })
            }
            className="w-full rounded-full py-3 text-[15px] font-semibold text-[#9A9A9A] transition-colors hover:text-[#6B6259]"
          >
            {t('client.cancelOrder')}
          </button>
        </div>
      )}
      {dialog}
    </div>
  );
}
