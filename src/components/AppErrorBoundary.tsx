import { ErrorBoundary, Show, createSignal, type JSX, type ParentComponent } from 'solid-js';
import { getErrorMessage } from '../services/apiError';

interface AppErrorBoundaryProps {
  /** 'page' for full-screen root boundary, 'section' for contained dashboard view boundary */
  variant?: 'page' | 'section';
  contextLabel?: string;
  children: JSX.Element;
}

export const AppErrorBoundary: ParentComponent<AppErrorBoundaryProps> = (props) => {
  const variant = () => props.variant ?? 'section';

  return (
    <ErrorBoundary
      fallback={(err, reset) => {
        console.error(
          `[AppErrorBoundary:${props.contextLabel || variant()}]`,
          err,
        );

        const [retrying, setRetrying] = createSignal(false);
        const friendlyMessage = getErrorMessage(
          err,
          'Terjadi kesalahan saat menampilkan halaman ini.',
        );
        const technicalDetail =
          err instanceof Error
            ? `${err.name}: ${err.message}${err.stack ? `\n\n${err.stack}` : ''}`
            : String(err);

        const handleRetry = () => {
          setRetrying(true);
          window.setTimeout(() => {
            setRetrying(false);
            reset();
          }, 80);
        };

        const HeadingTag = () =>
          variant() === 'page' ? (
            <h1 class="text-lg font-bold text-[var(--text-primary)] tracking-tight">
              Terjadi kesalahan tak terduga
            </h1>
          ) : (
            <h2 class="text-base font-bold text-[var(--text-primary)] tracking-tight">
              Bagian ini gagal dimuat
            </h2>
          );

        return (
          <div
            role="alert"
            class={
              variant() === 'page'
                ? 'min-h-screen w-full flex items-center justify-center p-6 bg-[var(--canvas-bg)]'
                : 'w-full flex items-center justify-center p-6 sm:p-10'
            }
          >
            <div class="w-full max-w-lg rounded-[var(--radius-card)] bg-[var(--surface-card)] border border-[var(--border-subtle)] shadow-sm p-6 sm:p-7 space-y-5">
              <div class="flex items-start gap-3.5">
                <div
                  class="w-10 h-10 rounded-full shrink-0 bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400 inline-flex items-center justify-center"
                  aria-hidden="true"
                >
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>

                <div class="min-w-0 flex-1 space-y-1.5">
                  {HeadingTag()}
                  <p class="text-[13.5px] leading-relaxed text-[var(--text-secondary)] break-words">
                    {friendlyMessage}
                  </p>
                  <Show when={props.contextLabel}>
                    <p class="text-xs text-[var(--text-muted)]">
                      Area: {props.contextLabel}
                    </p>
                  </Show>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  class="btn-primary"
                  disabled={retrying()}
                  onClick={handleRetry}
                >
                  {retrying() ? 'Memuat ulang...' : 'Coba lagi'}
                </button>
                <button
                  type="button"
                  class="px-3.5 py-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                  onClick={() => window.location.reload()}
                >
                  Muat ulang halaman
                </button>
              </div>

              <details class="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                <summary class="cursor-pointer font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] select-none">
                  Detail teknis error
                </summary>
                <pre class="mt-2.5 max-h-44 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {technicalDetail}
                </pre>
              </details>
            </div>
          </div>
        );
      }}
    >
      {props.children}
    </ErrorBoundary>
  );
};
