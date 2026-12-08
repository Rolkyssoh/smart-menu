import { useEffect, useState } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { isOffline } from '../services/network';
import { useApp } from '../store';

/**
 * Bandeau global : signale une coupure réseau et déclenche une resynchronisation
 * (historique + commande en cours) dès que la connexion revient.
 */
export function OfflineBanner() {
  const { t } = useTranslation();
  const { resync } = useApp();
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const handleOffline = () => setOnline(false);
    const handleOnline = () => {
      setOnline(true);
      void resync();
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [resync]);

  if (!isOffline(online)) return null;

  return (
    <div className="fixed inset-x-0 top-0 z-50 bg-[#B3261E] py-1.5 text-center text-xs font-semibold text-white">
      {t('client.offline')}
    </div>
  );
}
