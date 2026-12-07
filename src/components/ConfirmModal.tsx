import { Show, createEffect, onCleanup, type Component } from 'solid-js';
import { Portal } from 'solid-js/web';
import { CloseIcon, TrashIcon } from './Icons';

export type ConfirmModalMode = 'delete' | 'trash';

interface ConfirmModalProps {
  open: boolean;
  entityLabel: string;
  itemName: string;
  mode?: ConfirmModalMode;
  warningText?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmModal: Component<ConfirmModalProps> = (props) => {
  const isTrashMode = () => props.mode === 'trash';

  createEffect(() => {
    if (!props.open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !props.busy) {
        props.onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    onCleanup(() => document.removeEventListener('keydown', handleKeyDown));
  });

  return (
    <Show when={props.open}>
      <Portal>
        <div
          class="modal-backdrop !z-[130]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          onClick={() => {
            if (!props.busy) props.onCancel();
          }}
        >
          <div
            class="modal-card !max-w-[430px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div class="modal-header">
              <div class="flex items-center gap-3 min-w-0">
                <span
                  class={`w-9 h-9 rounded-[var(--radius-control)] inline-flex items-center justify-center shrink-0 ${
                    isTrashMode()
                      ? 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                      : 'bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400'
                  }`}
                >
                  <TrashIcon size={17} />
                </span>
                <h2 id="confirm-modal-title" class="modal-title truncate">
                  {isTrashMode()
                    ? 'Pindahkan ke sampah?'
                    : `Hapus ${props.entityLabel}?`}
                </h2>
              </div>

              <button
                type="button"
                class="modal-close"
                aria-label="Tutup konfirmasi"
                disabled={props.busy}
                onClick={props.onCancel}
              >
                <CloseIcon size={17} />
              </button>
            </div>

            <p class="text-[13.5px] leading-relaxed text-[var(--text-secondary)] mb-3">
              <Show
                when={isTrashMode()}
                fallback={
                  <>
                    Apakah Anda yakin ingin menghapus{' '}
                    <mark class="px-1.5 py-0.5 rounded-[var(--radius-badge)] bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 font-semibold break-words">
                      {props.itemName}
                    </mark>
                    ? Data yang dihapus tidak dapat dikembalikan.
                  </>
                }
              >
                <strong class="font-semibold text-[var(--text-primary)] break-words">
                  {props.itemName}
                </strong>{' '}
                akan dipindahkan ke Tempat Sampah dan masih dapat dipulihkan.
              </Show>
            </p>

            <Show when={props.warningText}>
              {(note) => (
                <p class="text-[12.5px] leading-relaxed text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-[var(--radius-control)] px-3 py-2 mb-5">
                  {note()}
                </p>
              )}
            </Show>

            <Show when={!props.warningText}>
              <div class="mb-2" />
            </Show>

            <div class="modal-actions">
              <button
                type="button"
                class="subview-back-btn"
                disabled={props.busy}
                onClick={props.onCancel}
              >
                {props.cancelLabel ?? 'Batal'}
              </button>
              <button
                type="button"
                class="btn-danger"
                disabled={props.busy}
                onClick={() => void props.onConfirm()}
              >
                {props.busy
                  ? isTrashMode()
                    ? 'Memindahkan...'
                    : 'Menghapus...'
                  : (props.confirmLabel ?? (isTrashMode() ? 'Pindahkan' : 'Ya, Hapus'))}
              </button>
            </div>
          </div>
        </div>
      </Portal>
    </Show>
  );
};
