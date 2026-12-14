import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import type { PaymentMode, PaymentScope } from '@resto-qr/types';
import {
  ArrowLeftIcon,
  CardIcon,
  CashIcon,
  CheckIcon,
  InfoIcon,
  ShieldCheckIcon,
  TrashIcon,
} from '../components/Icons';
import { DEFAULT_PAYMENT_SELECTION, isPayable, scopeLabelKey } from '../services/payment';
import { restaurantPath } from '../services/paths';
import { orderTotals, useApp } from '../store';

function ModeCard({
  selected,
  onClick,
  icon: Icon,
  label,
  badge,
}: {
  selected: boolean;
  onClick: () => void;
  icon: typeof CashIcon;
  label: string;
  badge?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex h-[130px] flex-col items-center justify-center gap-3 rounded-[16px] border-2 transition-colors ${
        selected ? 'border-[#3FA46A] bg-[#ECFBED]' : 'border-[#E8E2DB] bg-white'
      }`}
    >
      {badge && (
        <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#0C7A3C] text-white shadow">
          <CheckIcon className="h-4 w-4" />
        </span>
      )}
      <Icon className="h-8 w-8 text-black" />
      <span className="text-[16px] font-bold text-black">{label}</span>
    </button>
  );
}

function ScopeRow({
  selected,
  onClick,
  label,
}: {
  selected: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 py-4 text-left"
    >
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
          selected ? 'bg-[#0C893A]' : 'border-2 border-[#C9C2BA]'
        }`}
      >
        {selected && <span className="h-2.5 w-2.5 rotate-45 bg-white" />}
      </span>
      <span className="text-[17px] font-medium text-black">{label}</span>
    </button>
  );
}

export function PaymentPage() {
  const { orderId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { order, trackOrder, requestPayment, restaurantRef, tableId } = useApp();

  const [mode, setMode] = useState<PaymentMode>(DEFAULT_PAYMENT_SELECTION.mode);
  const [scope, setScope] = useState<PaymentScope>(DEFAULT_PAYMENT_SELECTION.scope);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (orderId) void trackOrder(orderId);
  }, [orderId, trackOrder]);

  if (!order) return null;

  const { total } = orderTotals(order);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await requestPayment(order.id, scope, mode);
      navigate(restaurantPath(restaurantRef, `/order/${order.id}/confirmation`, tableId));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#FDFAF8] pb-10">
      {/* En-tête */}
      <header className="grid grid-cols-[1fr_auto_1fr] items-center px-5 pt-5">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={t('common.back')}
          className="flex h-9 w-9 items-center justify-center text-black"
        >
          <ArrowLeftIcon className="h-6 w-6" />
        </button>
        <h1 className="text-[22px] font-bold text-black">{t('client.jePaie')}</h1>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => navigate(restaurantPath(restaurantRef, '/', tableId))}
            aria-label="Annuler"
            className="flex h-9 w-9 items-center justify-center text-black"
          >
            <TrashIcon className="h-5 w-5" />
          </button>
        </div>
      </header>

      <div className="px-5">
        {/* Montant à régler */}
        <div className="mt-4 rounded-[20px] bg-[#FDECD8] px-6 py-6 text-center">
          <p className="text-[17px] font-bold text-black">{t('client.amountToPay')}</p>
          <p className="mt-1 text-[32px] font-bold leading-tight text-black">{total} MAD</p>
        </div>

        {/* Mode de paiement */}
        <h2 className="mt-5 text-[18px] font-bold text-black">
          {t('client.choosePaymentMode')}
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <ModeCard
            selected={mode === 'cash'}
            onClick={() => setMode('cash')}
            icon={CashIcon}
            label={t('client.cash')}
          />
          <ModeCard
            selected={mode === 'card'}
            onClick={() => setMode('card')}
            icon={CardIcon}
            label={t('client.cardBank')}
            badge
          />
        </div>

        {/* Régler pour */}
        <div className="mt-5 flex items-center justify-between">
          <h2 className="text-[18px] font-bold text-black">{t('client.payFor')}</h2>
          <InfoIcon className="h-5 w-5 text-[#0C7A3C]" />
        </div>
        <div className="mt-2 rounded-[16px] border border-[#E8E2DB] bg-white px-4">
          <ScopeRow
            selected={scope === 'table'}
            onClick={() => setScope('table')}
            label={t(scopeLabelKey('table'))}
          />
          <ScopeRow
            selected={scope === 'guest'}
            onClick={() => setScope('guest')}
            label={t(scopeLabelKey('guest'))}
          />
        </div>

        {/* Confirmer */}
        <button
          type="button"
          onClick={confirm}
          disabled={busy || !isPayable(order)}
          className="mt-6 flex w-full items-center justify-center rounded-full bg-[#053C26] px-6 py-4 text-[19px] font-bold text-white shadow-[0_10px_24px_rgba(5,60,38,0.25)] transition-colors hover:bg-[#042e1c] disabled:opacity-60"
        >
          {t('client.confirmPayment')}
        </button>

        {/* Paiement sécurisé */}
        <p className="mt-4 flex items-center justify-center gap-2 text-[15px] text-[#3B3B3B]">
          <ShieldCheckIcon className="h-5 w-5 text-[#0C7A3C]" />
          {t('client.securePayment')}
        </p>
      </div>
    </div>
  );
}
