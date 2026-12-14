import { useState } from 'react';
import { useTranslation, setLanguage, type LanguageCode } from '@resto-qr/i18n';
import { useConfirm } from '@resto-qr/ui';
import type { AlertType } from '@resto-qr/types';
import { BottomNav, ScreenHeader, TablePill } from '../components/Layout';
import { BellIcon, CupIcon } from '../components/Icons';
import { alertTypeLabelKey, canSendAlert, persistLastAlertAt, readLastAlertAt } from '../services/alerts';
import { billScopeLabelKey, canRequestBill } from '../services/bill';
import { canRemoveGuest } from '../services/diners';
import { persistLanguage } from '../services/language';
import { useApp } from '../store';

const LANGS: LanguageCode[] = ['fr', 'en', 'ar', 'es'];

export function MorePage() {
  const { t, i18n } = useTranslation();
  const { tableNumber, callWaiter, requestBill, guests, activeGuestId, selectGuest, addGuest, removeGuest } =
    useApp();
  const [sent, setSent] = useState<AlertType | null>(null);
  const [billTotal, setBillTotal] = useState<number | null>(null);
  const { confirm, dialog } = useConfirm();
  const current = (i18n.language as LanguageCode) ?? 'fr';

  const changeLanguage = (language: LanguageCode) => {
    setLanguage(language);
    try {
      persistLanguage(window.localStorage, language);
    } catch {
      // stockage indisponible : la langue reste appliquée pour la session
    }
  };

  const send = async (type: AlertType) => {
    try {
      // Anti-spam : on ignore un nouvel appel trop rapproché du précédent.
      if (!canSendAlert(readLastAlertAt(window.localStorage, type), Date.now())) return;
      await callWaiter(type);
      persistLastAlertAt(window.localStorage, type, new Date().toISOString());
      setSent(type);
    } catch {
      // stockage indisponible ou envoi échoué : le client peut réessayer
    }
  };

  const sendBill = async () => {
    try {
      if (!canSendAlert(readLastAlertAt(window.localStorage, 'bill_request'), Date.now())) return;

      const bill = await requestBill('table');
      if (!canRequestBill(bill)) return;

      persistLastAlertAt(window.localStorage, 'bill_request', new Date().toISOString());
      setBillTotal(bill.total);
      setSent('bill_request');
    } catch {
      // rien à régler ou envoi échoué : le client peut réessayer
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-cream pb-24">
      <ScreenHeader title={t('client.moreTab')} />

      <div className="px-4">
        <div className="flex justify-center">
          <TablePill number={tableNumber} />
        </div>

        <section className="mt-6">
          <h2 className="text-sm font-bold text-ink">{t('common.language')}</h2>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => changeLanguage(l)}
                className={`rounded-xl border py-2 text-sm font-semibold uppercase transition-colors ${
                  current === l
                    ? 'border-forest bg-forest text-cream'
                    : 'border-tan bg-white text-ink'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-6">
          <h2 className="text-sm font-bold text-ink">{t('client.diners')}</h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {guests.map((guest, index) => (
              <span key={guest.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => selectGuest(guest.id)}
                  className={`rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors ${
                    activeGuestId === guest.id
                      ? 'border-forest bg-forest text-cream'
                      : 'border-tan bg-white text-ink'
                  }`}
                >
                  {guest.name}
                </button>
                {index > 0 && canRemoveGuest(guests) && (
                  <button
                    type="button"
                    onClick={() =>
                      confirm({
                        title: t('client.removeDinerConfirm', { name: guest.name }),
                        confirmLabel: t('common.remove'),
                        cancelLabel: t('common.cancel'),
                        onConfirm: () => removeGuest(guest.id),
                      })
                    }
                    aria-label={`Retirer ${guest.name}`}
                    className="ml-1 flex h-6 w-6 items-center justify-center rounded-full border border-tan text-xs text-muted"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
            <button
              type="button"
              onClick={() => void addGuest().catch(() => {})}
              className="rounded-xl border border-dashed border-tan px-3 py-1.5 text-sm font-semibold text-forest"
            >
              + {t('client.addDiner')}
            </button>
          </div>
        </section>

        <section className="mt-6 space-y-2">
          <button
            type="button"
            onClick={() => void send('call_waiter')}
            className="flex w-full items-center gap-3 rounded-2xl border border-tan bg-white px-4 py-3.5 text-left shadow-sm"
          >
            <BellIcon className="h-5 w-5 text-forest" />
            <span className="text-sm font-semibold text-ink">{t(alertTypeLabelKey('call_waiter'))}</span>
          </button>
          <button
            type="button"
            onClick={() => void sendBill()}
            className="flex w-full items-center gap-3 rounded-2xl border border-tan bg-white px-4 py-3.5 text-left shadow-sm"
          >
            <CupIcon className="h-5 w-5 text-forest" />
            <span className="text-sm font-semibold text-ink">{t(alertTypeLabelKey('bill_request'))}</span>
          </button>
        </section>

        {sent && (
          <div className="mt-4 rounded-2xl bg-cream-deep p-4 text-sm font-medium text-ink">
            ✅ {t('client.requestSent')}
            {sent === 'bill_request' && billTotal !== null && (
              <span className="mt-1 block font-bold">
                {t(billScopeLabelKey('table'))} : {billTotal} MAD
              </span>
            )}
          </div>
        )}

        <section className="mt-6 rounded-2xl border border-tan bg-white p-4">
          <h2 className="text-sm font-bold text-ink">{t('client.privacyTitle')}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t('client.privacyNotice')}</p>
        </section>
      </div>

      <BottomNav active="more" />
      {dialog}
    </div>
  );
}
