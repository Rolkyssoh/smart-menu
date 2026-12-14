/**
 * Boîte de dialogue de confirmation — remplace `window.confirm` pour **toutes** les
 * actions destructives de la plateforme (suppression, archivage, désactivation,
 * annulation, vidage du panier…).
 *
 * `ConfirmDialog` est contrôlé ; `useConfirm()` fournit l'état et le rendu :
 *
 *   const { confirm, dialog } = useConfirm();
 *   …
 *   onClick={() => confirm({
 *     title: t('…Confirm', { name }),
 *     confirmLabel: t('…Delete'),
 *     cancelLabel: t('common.cancel'),
 *     onConfirm: () => …,
 *   })}
 *   …
 *   {dialog}
 *
 * Accessibilité : `role="alertdialog"`, `aria-modal`, titre lié (`aria-labelledby`),
 * focus initial sur « Annuler » (le choix sûr), Échap et clic sur le fond ferment.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** `danger` (rouge, par défaut) pour une action destructrice ; `default` sinon. */
  tone?: 'danger' | 'default';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      role="presentation"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4 py-6"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"
      >
        <h2 id={titleId} className="text-base font-bold text-ink">
          {title}
        </h2>
        {message ? <p className="mt-2 text-sm leading-relaxed text-slate-600">{message}</p> : null}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            ref={cancelRef}
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border border-tan bg-white px-4 py-2 text-sm font-semibold text-ink disabled:opacity-60"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-xl px-4 py-2 text-sm font-bold text-white disabled:opacity-60 ${
              tone === 'danger' ? 'bg-red-600' : 'bg-forest'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  tone?: 'danger' | 'default';
  /** Action exécutée après confirmation ; peut être asynchrone. */
  onConfirm: () => void | Promise<void>;
}

export interface ConfirmController {
  /** Ouvre la boîte de dialogue pour l'action décrite. */
  confirm: (options: ConfirmOptions) => void;
  /** Rend `null` hors ouverture : à placer une fois dans le JSX de l'écran. */
  dialog: ReactNode;
}

/** État + rendu de la boîte de confirmation. */
export function useConfirm(): ConfirmController {
  const [request, setRequest] = useState<ConfirmOptions | null>(null);
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    if (!request || busy) return;
    setBusy(true);
    try {
      await request.onConfirm();
    } catch {
      // Les écrans gèrent eux-mêmes l'affichage de leurs erreurs.
    } finally {
      setBusy(false);
      setRequest(null);
    }
  };

  const dialog = (
    <ConfirmDialog
      open={request !== null}
      title={request?.title ?? ''}
      message={request?.message}
      confirmLabel={request?.confirmLabel ?? ''}
      cancelLabel={request?.cancelLabel ?? ''}
      tone={request?.tone ?? 'danger'}
      busy={busy}
      onConfirm={() => void handleConfirm()}
      onCancel={() => {
        if (!busy) setRequest(null);
      }}
    />
  );

  return { confirm: (options) => setRequest(options), dialog };
}
