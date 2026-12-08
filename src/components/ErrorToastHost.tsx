import {
  For,
  Show,
  createEffect,
  createSignal,
  onCleanup,
  type Component,
} from 'solid-js';
import {
  assertiveAnnouncement,
  dismissNotification,
  isOffline,
  notifications,
  politeAnnouncement,
  type AppNotification,
  type NotificationSeverity,
} from '../data/errorStore';
import { CloseIcon } from './Icons';

const SUPPORTS_POPOVER =
  typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

function severityStyles(severity: NotificationSeverity) {
  switch (severity) {
    case 'error':
      return {
        border: 'border-red-200 dark:border-red-500/35',
        iconBg: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400',
        title: 'text-red-900 dark:text-red-200',
      };
    case 'warning':
      return {
        border: 'border-amber-200 dark:border-amber-500/35',
        iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
        title: 'text-amber-900 dark:text-amber-200',
      };
    case 'success':
      return {
        border: 'border-emerald-200 dark:border-emerald-500/35',
        iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
        title: 'text-emerald-900 dark:text-emerald-200',
      };
    default:
      return {
        border: 'border-indigo-200 dark:border-indigo-500/35',
        iconBg: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300',
        title: 'text-indigo-900 dark:text-indigo-200',
      };
  }
}

interface ToastItemProps {
  item: AppNotification;
  onDismiss: (id: string, fromKeyboardOrButton: boolean) => void;
}

const ToastItem: Component<ToastItemProps> = (props) => {
  const [paused, setPaused] = createSignal(false);
  let timer: number | undefined;
  let remainingMs = props.item.durationMs;
  let startedAt = 0;

  createEffect(() => {
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timer = undefined;
    }

    if (props.item.persistent) return;

    if (paused()) {
      if (startedAt > 0) {
        remainingMs = Math.max(0, remainingMs - (Date.now() - startedAt));
        startedAt = 0;
      }
      return;
    }

    if (remainingMs <= 0) {
      props.onDismiss(props.item.id, false);
      return;
    }

    startedAt = Date.now();
    timer = window.setTimeout(() => {
      startedAt = 0;
      remainingMs = 0;
      props.onDismiss(props.item.id, false);
    }, remainingMs);

    onCleanup(() => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
    });
  });

  const styles = () => severityStyles(props.item.severity);

  return (
    <div
      class={`toast-card pointer-events-auto w-full rounded-[var(--radius-card)] bg-[var(--surface-card)] border ${styles().border} shadow-lg p-3.5 flex items-start gap-3`}
      data-toast-id={props.item.id}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusIn={() => setPaused(true)}
      onFocusOut={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
    >
      <span
        class={`w-7 h-7 rounded-full shrink-0 inline-flex items-center justify-center ${styles().iconBg}`}
        aria-hidden="true"
      >
        <Show
          when={props.item.severity === 'error' || props.item.severity === 'warning'}
          fallback={
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          }
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.1"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
        </Show>
      </span>

      <div class="min-w-0 flex-1 space-y-0.5">
        <Show when={props.item.title}>
          <p class={`text-[13px] font-semibold leading-snug break-words ${styles().title}`}>
            {props.item.title}
          </p>
        </Show>
        <p class="text-[12.5px] leading-relaxed text-[var(--text-secondary)] break-words">
          {props.item.message}
        </p>
      </div>

      <button
        type="button"
        class="toast-dismiss-btn shrink-0 min-w-[28px] min-h-[28px] rounded-[var(--radius-compact)] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)] transition-colors cursor-pointer"
        aria-label={`Tutup notifikasi: ${props.item.title ?? props.item.message}`}
        onClick={() => props.onDismiss(props.item.id, true)}
      >
        <CloseIcon size={15} />
      </button>
    </div>
  );
};

export const ErrorToastHost: Component = () => {
  let stackRef: HTMLDivElement | undefined;

  // Promote toast stack into browser Top Layer via popover="manual" when supported
  createEffect(() => {
    const hasItems = notifications().length > 0;
    const el = stackRef as (HTMLDivElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    }) | undefined;
    if (!SUPPORTS_POPOVER || !el) return;

    try {
      if (hasItems && !el.matches(':popover-open')) {
        el.showPopover?.();
      } else if (!hasItems && el.matches(':popover-open')) {
        el.hidePopover?.();
      }
    } catch {
      // Ignore if element is detached or popover state transitions concurrently
    }
  });

  const handleDismiss = (id: string, fromUserAction: boolean) => {
    const currentList = notifications();
    const index = currentList.findIndex((n) => n.id === id);
    const nextTargetId =
      currentList[index + 1]?.id ?? currentList[index - 1]?.id ?? null;

    dismissNotification(id);

    if (fromUserAction && nextTargetId) {
      queueMicrotask(() => {
        const nextBtn = stackRef?.querySelector<HTMLButtonElement>(
          `[data-toast-id="${CSS.escape(nextTargetId)}"] .toast-dismiss-btn`,
        );
        nextBtn?.focus();
      });
    }
  };

  return (
    <>
      {/* Persistent Offline Banner */}
      <Show when={isOffline()}>
        <div
          role="alert"
          class="offline-banner fixed top-0 inset-x-0 z-[1200] bg-amber-600 text-white px-4 py-2 text-center text-[13px] font-medium shadow-md flex items-center justify-center gap-2"
        >
          <span aria-hidden="true">⚠</span>
          <span>
            Koneksi internet terputus. Anda sedang offline — perubahan mungkin tidak tersimpan ke server.
          </span>
        </div>
      </Show>

      {/* Centralized ARIA Live Regions (fallback for browsers without document.ariaNotify) */}
      <div class="visually-hidden">
        <p>Pengumuman status aplikasi</p>
        <div aria-live="assertive" aria-atomic="true">
          {assertiveAnnouncement()}
        </div>
        <div aria-live="polite" aria-atomic="true">
          {politeAnnouncement()}
        </div>
      </div>

      {/* Consistent Notification Region Container */}
      <div
        ref={stackRef}
        role="region"
        aria-label="Notifikasi"
        class="toast-stack-region"
        {...(SUPPORTS_POPOVER ? { popover: 'manual' } : {})}
      >
        <For each={notifications()}>
          {(item) => <ToastItem item={item} onDismiss={handleDismiss} />}
        </For>
      </div>
    </>
  );
};
