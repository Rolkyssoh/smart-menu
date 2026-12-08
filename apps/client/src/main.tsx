import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { initI18n, type LanguageCode } from '@resto-qr/i18n';
import { resolveInitialLanguage } from './services/language';
import './index.css';

/** Langue mémorisée sinon langue du navigateur, avec repli français. */
function initialLanguage(): LanguageCode {
  try {
    const browserLanguages =
      navigator.languages.length > 0 ? navigator.languages : [navigator.language];
    return resolveInitialLanguage(window.localStorage, browserLanguages);
  } catch {
    return 'fr';
  }
}

initI18n(initialLanguage());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
