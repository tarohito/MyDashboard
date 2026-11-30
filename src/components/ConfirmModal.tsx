import { Show, createEffect, onCleanup, type Component } from 'solid-js';
import { CloseIcon, TrashIcon } from './Icons';

interface ConfirmModalProps {
  open: boolean;
  entityLabel: string;
  itemName: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export const ConfirmModal: Component<ConfirmModalProps> = (props) => {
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
      <div
        class="modal-backdrop"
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
              <span class="w-9 h-9 rounded-[var(--radius-control)] bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 inline-flex items-center justify-center shrink-0">
                <TrashIcon size={17} />
              </span>
              <h2 id="confirm-modal-title" class="modal-title truncate">
                Hapus {props.entityLabel}?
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

          <p class="text-[13.5px] leading-relaxed text-[var(--text-secondary)] mb-5">
            Apakah Anda yakin ingin menghapus{' '}
            <mark class="px-1.5 py-0.5 rounded-[6px] bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-300 font-semibold break-words">
              {props.itemName}
            </mark>
            ? Data yang dihapus tidak dapat dikembalikan.
          </p>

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
              class="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-[var(--radius-control)] border border-transparent bg-red-600 hover:bg-red-700 text-white text-[13px] font-semibold leading-none cursor-pointer shadow-xs transition-colors active:translate-y-[1px] disabled:opacity-55 disabled:pointer-events-none"
              disabled={props.busy}
              onClick={() => void props.onConfirm()}
            >
              {props.busy ? 'Menghapus...' : (props.confirmLabel ?? 'Ya, Hapus')}
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
};
