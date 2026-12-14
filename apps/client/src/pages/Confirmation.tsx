import { useNavigate } from 'react-router-dom';
import { useTranslation } from '@resto-qr/i18n';
import { paymentStatusLabelKey } from '../services/payment';
import { restaurantPath } from '../services/paths';
import { useApp } from '../store';

export function ConfirmationPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { paymentRequest, restaurantRef, tableId } = useApp();

  return (
    <div className="mx-auto min-h-screen max-w-md bg-[#FCF6EF]">
      {/* Coche verte + étincelles (décor extrait de la maquette) */}
      <img
        src="/images/confirm-check.png"
        alt=""
        decoding="async"
        className="mx-auto mt-6 w-full"
      />

      <h1 className="mt-2 px-8 text-center text-[28px] font-bold leading-tight text-black">
        {t('client.thankYou')}
      </h1>
      <p className="mt-3 px-6 text-center text-[16px] text-black">
        {t('client.enjoyMeal')} 😊
      </p>

      {paymentRequest && (
        <p className="mx-auto mt-3 w-fit rounded-full bg-[#ECFBED] px-4 py-1.5 text-[14px] font-semibold text-[#0F7A3D]">
          {t(paymentStatusLabelKey(paymentRequest.status))}
        </p>
      )}

      {/* Illustration table dressée + vagues + bouton « Retour au menu » */}
      <div className="relative mt-2">
        <img
          src="/images/confirm-scene.png"
          alt=""
          loading="lazy"
          decoding="async"
          className="w-full"
        />
        <button
          type="button"
          onClick={() => navigate(restaurantPath(restaurantRef, '/', tableId))}
          aria-label={t('client.backToMenu')}
          className="absolute left-[10%] right-[8.5%] top-[59%] h-[12%] rounded-full focus:outline-none"
        />
      </div>
    </div>
  );
}
