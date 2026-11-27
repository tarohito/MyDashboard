import { Show, createSignal, type Component } from 'solid-js';
import { Portal } from 'solid-js/web';

interface InfoTooltipProps {
  text: string;
  label?: string;
}

export const InfoTooltip: Component<InfoTooltipProps> = (props) => {
  const [open, setOpen] = createSignal(false);
  const [pos, setPos] = createSignal({ top: 0, left: 0, arrowLeft: 120 });

  let triggerRef: HTMLButtonElement | undefined;

  const updatePos = () => {
    if (!triggerRef) return;
    const rect = triggerRef.getBoundingClientRect();
    const tooltipWidth = 264;
    const margin = 12;
    const centerX = rect.left + rect.width / 2;
    const rawLeft = centerX - tooltipWidth / 2;
    const clampedLeft = Math.min(
      Math.max(margin, rawLeft),
      window.innerWidth - tooltipWidth - margin,
    );
    const arrowLeft = Math.min(
      Math.max(16, centerX - clampedLeft),
      tooltipWidth - 16,
    );
    setPos({
      top: rect.top - 10,
      left: clampedLeft,
      arrowLeft,
    });
  };

  const handleOpen = () => {
    updatePos();
    setOpen(true);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        class="w-5 h-5 rounded-full text-[var(--text-muted)] inline-flex items-center justify-center transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]/40"
        aria-label={props.label ?? 'Informasi'}
        onMouseEnter={handleOpen}
        onMouseLeave={() => setOpen(false)}
        onFocus={handleOpen}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          if (open()) {
            setOpen(false);
          } else {
            handleOpen();
          }
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.85"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 16v-4" />
          <path d="M12 8h.01" />
        </svg>
      </button>

      <Show when={open()}>
        <Portal>
          <div
            role="tooltip"
            class="fixed z-[90] w-[264px] -translate-y-full pointer-events-none"
            style={{
              top: `${pos().top}px`,
              left: `${pos().left}px`,
            }}
          >
            <div class="relative px-3.5 py-2.5 rounded-[var(--radius-panel)] bg-[var(--surface-elevated)] border border-[var(--border-strong)] shadow-[var(--shadow-popover)] text-[12.5px] leading-relaxed text-[var(--text-primary)]">
              {props.text}
              {/* Bottom caret arrow */}
              <span
                aria-hidden="true"
                class="absolute -bottom-[6px] -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-[var(--surface-elevated)] border-r border-b border-[var(--border-strong)]"
                style={{ left: `${pos().arrowLeft}px` }}
              />
            </div>
          </div>
        </Portal>
      </Show>
    </>
  );
};
