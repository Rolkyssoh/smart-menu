import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from '@resto-qr/i18n';
import { LOGO_DATA_URL_MAX_LENGTH, LOGO_FILE_MAX_BYTES } from '@resto-qr/validation';
import { compressImageFile, formatBytes } from '../services/image-resize';
import { logoFieldState } from './logo-field';

interface LogoInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  inputClassName: string;
}

export function LogoInput({ id, value, onChange, inputClassName }: LogoInputProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileWeight, setFileWeight] = useState('');
  const [previewFailed, setPreviewFailed] = useState(false);
  const field = logoFieldState(value, fileName, t('admin.logoFileLoaded'));
  const loadedFromFile = field.loadedFromFile;

  useEffect(() => {
    setPreviewFailed(false);
    if (!value.startsWith('data:')) {
      setFileName('');
      setFileWeight('');
    }
  }, [value]);

  /**
   * Le fichier est **recompressé avant l'envoi** (`image-resize.ts`) : un logo affiché
   * à 80 px n'a pas besoin de peser 2 Mo. L'aperçu affiche le poids réel obtenu.
   */
  const selectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFileError(t('admin.logoFileInvalid'));
      return;
    }
    if (file.size > LOGO_FILE_MAX_BYTES) {
      setFileError(t('admin.logoFileTooLarge'));
      return;
    }

    try {
      const logo = await compressImageFile(file);
      if (logo.dataUrl.length > LOGO_DATA_URL_MAX_LENGTH) {
        setFileError(t('admin.logoFileTooLarge'));
        return;
      }

      setFileError('');
      setFileName(file.name);
      setFileWeight(
        [formatBytes(logo.bytes), logo.width ? `${logo.width}×${logo.height}` : '']
          .filter(Boolean)
          .join(' · ')
      );
      onChange(logo.dataUrl);
    } catch {
      setFileError(t('admin.logoFileInvalid'));
    }
  };

  return (
    <div className="text-sm font-medium">
      <label htmlFor={id}>{t('admin.restaurantLogo')}</label>
      <input
        id={id}
        type="url"
        className={inputClassName}
        value={field.displayedValue}
        readOnly={field.readOnly}
        title={loadedFromFile ? t('admin.logoFileLoaded') : undefined}
        placeholder="https://…"
        onChange={(event) => {
          setFileError('');
          onChange(event.target.value);
        }}
      />
      <div className="mt-2 flex items-start gap-3">
        {value && !previewFailed ? (
          <img
            src={value}
            alt={t('admin.logoPreview')}
            className="h-20 w-20 shrink-0 rounded-lg border border-slate-300 bg-white object-contain p-1"
            onError={() => setPreviewFailed(true)}
          />
        ) : (
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-1 text-center text-[0.65rem] font-normal text-slate-500">
            {value ? t('admin.logoPreviewUnavailable') : t('admin.logoNoImage')}
          </div>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-normal">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-slate-300 px-3 py-1.5"
            >
              {t('admin.logoChooseFile')}
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  setFileError('');
                  onChange('');
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5"
              >
                {t('admin.logoRemove')}
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              className="sr-only"
              aria-label={t('admin.logoChooseFile')}
              onChange={selectFile}
            />
          </div>
          <p className="mt-1 text-xs font-normal text-slate-500">
            {t('admin.logoFileHint')}
            {fileWeight ? ` · ${t('admin.logoCompressed')} ${fileWeight}` : ''}
          </p>
          {fileError && (
            <p role="alert" className="mt-1 text-xs font-normal text-red-700">
              {fileError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
