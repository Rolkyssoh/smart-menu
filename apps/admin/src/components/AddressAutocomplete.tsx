import { useEffect, useState, type KeyboardEvent } from 'react';
import { i18n, useTranslation, type LanguageCode } from '@resto-qr/i18n';
import {
  AddressSearchTimeoutError,
  searchAddresses,
  type AddressSuggestion,
} from '../services/geocoding';

interface AddressAutocompleteProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

function getLanguage(language: string): LanguageCode {
  const baseLanguage = language.split('-')[0]?.toLowerCase();
  if (baseLanguage === 'en' || baseLanguage === 'ar' || baseLanguage === 'es') {
    return baseLanguage;
  }
  return 'fr';
}

export function AddressAutocomplete({ id, value, onChange }: AddressAutocompleteProps) {
  const { t } = useTranslation();
  const language = getLanguage(i18n.resolvedLanguage ?? i18n.language);
  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<'failed' | 'timeout' | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const listId = `${id}-suggestions`;

  useEffect(() => {
    const query = value.trim();
    if (!isOpen || query.length < 3) {
      setSuggestions([]);
      setActiveIndex(-1);
      setLoading(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    setSuggestions([]);
    setActiveIndex(-1);
    setLoading(true);
    setSearchError(null);

    const timeout = window.setTimeout(() => {
      void searchAddresses(query, language, controller.signal)
        .then((results) => {
          if (!controller.signal.aborted) setSuggestions(results);
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setSearchError(error instanceof AddressSearchTimeoutError ? 'timeout' : 'failed');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 350);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [isOpen, language, retryCount, value]);

  const selectSuggestion = (suggestion: AddressSuggestion) => {
    onChange(suggestion.label);
    setIsOpen(false);
    setSuggestions([]);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
      return;
    }
    if (suggestions.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => (current <= 0 ? suggestions.length - 1 : current - 1));
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      const suggestion = suggestions[activeIndex];
      if (suggestion) selectSuggestion(suggestion);
    }
  };

  return (
    <div
      className="text-sm font-medium"
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
          setIsOpen(false);
        }
      }}
    >
      <label htmlFor={id}>{t('admin.restaurantAddress')}</label>
      <div className="relative mt-1">
        <input
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-expanded={isOpen && suggestions.length > 0}
          aria-controls={suggestions.length > 0 ? listId : undefined}
          aria-activedescendant={
            activeIndex >= 0 ? `${id}-suggestion-${activeIndex}` : undefined
          }
          autoComplete="off"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          style={{ paddingInlineEnd: '2.5rem' }}
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            onChange(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-slate-400"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-5 w-5"
          >
            <path d="M20 10.5c0 5.2-8 10-8 10s-8-4.8-8-10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10.5" r="2.5" />
          </svg>
        </span>
        {isOpen && suggestions.length > 0 && (
          <ul
            id={listId}
            role="listbox"
            className="absolute inset-x-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
          >
            {suggestions.map((suggestion, index) => (
              <li key={suggestion.id}>
                <button
                  id={`${id}-suggestion-${index}`}
                  type="button"
                  role="option"
                  aria-selected={activeIndex === index}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectSuggestion(suggestion)}
                  className={`w-full px-3 py-2 text-left text-sm hover:bg-slate-100 ${
                    activeIndex === index ? 'bg-slate-100' : ''
                  }`}
                >
                  {suggestion.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-xs font-normal text-slate-500">
        <span>{t('admin.addressSearchHint')}</span>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          {t('admin.addressSearchAttribution')}
        </a>
      </div>
      {loading && (
        <p role="status" className="mt-1 text-xs text-slate-500">
          {t('admin.addressSearchLoading')}
        </p>
      )}
      {isOpen && !loading && suggestions.length === 0 && !searchError && value.trim().length >= 3 && (
        <p role="status" className="mt-1 text-xs text-slate-500">
          {t('admin.addressSearchNoResults')}
        </p>
      )}
      {searchError && (
        <p role="alert" className="mt-1 flex items-center gap-2 text-xs text-red-700">
          <span>
            {t(
              searchError === 'timeout'
                ? 'admin.addressSearchTimeout'
                : 'admin.addressSearchError'
            )}
          </span>
          <button
            type="button"
            onClick={() => setRetryCount((current) => current + 1)}
            className="font-semibold underline"
          >
            {t('common.retry')}
          </button>
        </p>
      )}
    </div>
  );
}
