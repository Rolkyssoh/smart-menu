/**
 * Photo d'un plat — même comportement que le logo d'un restaurant :
 * choisir une image, elle est **recompressée dans le navigateur** (512 px WebP, ~20–60 Ko),
 * aperçu + poids réel, possibilité de retirer ou de saisir une URL.
 *
 * L'image part en data URL dans le formulaire ; le serveur la stocke en fichier et
 * renvoie une URL courte (`/api/uploads/dishes/…`), comme pour le logo.
 */
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { compressImageFile, formatBytes } from '@resto-qr/ui';
import { LOGO_DATA_URL_MAX_LENGTH, LOGO_FILE_MAX_BYTES } from '@resto-qr/validation';

interface DishPhotoInputProps {
  /** URL existante ou data URL compressée ; `''` = aucune photo. */
  value: string;
  onChange: (value: string) => void;
  inputClassName: string;
}

const SMALL_BUTTON =
  'rounded-full border border-tan bg-white px-3 py-1 text-xs font-semibold text-ink disabled:opacity-60';

export function DishPhotoInput({ value, onChange, inputClassName }: DishPhotoInputProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [weight, setWeight] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);
  const fromFile = value.startsWith('data:');

  useEffect(() => {
    setPreviewFailed(false);
    if (!value.startsWith('data:')) setWeight('');
  }, [value]);

  const selectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError(t('restaurant.menuPhotoInvalid'));
      return;
    }
    if (file.size > LOGO_FILE_MAX_BYTES) {
      setError(t('restaurant.menuPhotoTooLarge'));
      return;
    }

    try {
      const image = await compressImageFile(file);
      if (image.dataUrl.length > LOGO_DATA_URL_MAX_LENGTH) {
        setError(t('restaurant.menuPhotoTooLarge'));
        return;
      }
      setError('');
      setWeight(
        [formatBytes(image.bytes), image.width ? `${image.width}×${image.height}` : '']
          .filter(Boolean)
          .join(' · ')
      );
      onChange(image.dataUrl);
    } catch {
      setError(t('restaurant.menuPhotoInvalid'));
    }
  };

  return (
    <div className="text-sm font-medium text-ink">
      <label htmlFor="dish-photo">{t('restaurant.menuPhotoUrl')}</label>
      <input
        id="dish-photo"
        type="url"
        className={`mt-1 ${inputClassName}`}
        value={fromFile ? t('restaurant.menuPhotoLoaded') : value}
        readOnly={fromFile}
        placeholder="/images/plat.jpg"
        onChange={(event) => {
          setError('');
          onChange(event.target.value);
        }}
      />
      <div className="mt-2 flex items-start gap-3">
        {value && !previewFailed ? (
          <img
            src={value}
            alt={t('restaurant.menuPhotoPreview')}
            className="h-20 w-20 shrink-0 rounded-lg border border-tan bg-white object-contain p-1"
            onError={() => setPreviewFailed(true)}
          />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-tan-deep bg-cream px-1 text-center text-[0.65rem] font-normal text-muted">
            {value ? t('restaurant.menuPhotoPreviewUnavailable') : t('restaurant.menuPhotoNone')}
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-normal">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={SMALL_BUTTON}
            >
              {t('restaurant.menuPhotoChoose')}
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  onChange('');
                }}
                className={SMALL_BUTTON}
              >
                {t('restaurant.menuPhotoRemove')}
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              className="sr-only"
              aria-label={t('restaurant.menuPhotoChoose')}
              onChange={selectFile}
            />
          </div>
          <p className="mt-1 text-xs font-normal text-muted">
            {t('restaurant.menuPhotoUrlHint')}
            {weight ? ` · ${t('restaurant.menuPhotoCompressed')} ${weight}` : ''}
          </p>
          {error && (
            <p role="alert" className="mt-1 text-xs font-normal text-red-700">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
