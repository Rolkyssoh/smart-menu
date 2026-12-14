import { useTranslation } from '@resto-qr/i18n';
import { LogoMark } from '../components/Icons';

/**
 * Écran d'entrée neutre de `/` : **aucune interface de restaurant**.
 *
 * Chaque restaurant n'est accessible que par sa propre adresse `/r/<slug>` (QR code ou
 * lien fourni par le restaurant). Sans slug dans l'URL, on invite simplement le client à
 * scanner le QR de sa table — on n'affiche jamais le menu d'un restaurant « par défaut ».
 */
export function LandingPage() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream px-6 text-center">
      <LogoMark className="h-14 w-20" />
      <h1 className="text-2xl font-bold text-ink">{t('client.scanTitle')}</h1>
      <p className="max-w-xs text-sm leading-relaxed text-muted">{t('client.scanSubtitle')}</p>
    </div>
  );
}
