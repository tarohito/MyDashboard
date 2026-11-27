import {
  arrow,
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
} from '@floating-ui/dom';
import { Show, createEffect, createSignal, onCleanup, type Component } from 'solid-js';
import { Portal } from 'solid-js/web';

interface InfoTooltipProps {
  text: string;
  label?: string;
}

export const InfoTooltip: Component<InfoTooltipProps> = (props) => {
  const [open, setOpen] = createSignal(false);

  let triggerRef: HTMLButtonElement | undefined;
  let tooltipRef: HTMLDivElement | undefined;
  let arrowRef: HTMLSpanElement | undefined;

  createEffect(() => {
    if (!open()) return;

    let stopAutoUpdate: (() => void) | undefined;

    const rafId = requestAnimationFrame(() => {
      if (!triggerRef || !tooltipRef || !arrowRef) return;
      const triggerEl = triggerRef;
      const tooltipEl = tooltipRef;
      const arrowEl = arrowRef;

      stopAutoUpdate = autoUpdate(triggerEl, tooltipEl, () => {
        computePosition(triggerEl, tooltipEl, {
          placement: 'top',
          middleware: [
            offset(10),
            flip({ padding: 12 }),
            shift({ padding: 12 }),
            arrow({ element: arrowEl, padding: 12 }),
          ],
        }).then(({ x, y, placement, middlewareData }) => {
          Object.assign(tooltipEl.style, {
            left: `${x}px`,
            top: `${y}px`,
          });

          const side = placement.split('-')[0] as 'top' | 'bottom' | 'left' | 'right';
          const staticSide = {
            top: 'bottom',
            right: 'left',
            bottom: 'top',
            left: 'right',
          }[side];

          const arrowX = middlewareData.arrow?.x;
          const arrowY = middlewareData.arrow?.y;

          Object.assign(arrowEl.style, {
            left: arrowX != null ? `${arrowX}px` : '',
            top: arrowY != null ? `${arrowY}px` : '',
            right: '',
            bottom: '',
            [staticSide]: '-6px',
          });

          arrowEl.dataset.side = side;
        });
      });
    });

    onCleanup(() => {
      cancelAnimationFrame(rafId);
      stopAutoUpdate?.();
    });
  });

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        class="w-5 h-5 rounded-full text-[var(--text-muted)] inline-flex items-center justify-center transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]/40"
        aria-label={props.label ?? 'Informasi'}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.preventDefault();
          setOpen((v) => !v);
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
            ref={tooltipRef}
            role="tooltip"
            class="fixed top-0 left-0 z-[90] max-w-[min(264px,calc(100vw-24px))] pointer-events-none"
          >
            <div class="relative px-3.5 py-2.5 rounded-[var(--radius-panel)] bg-[var(--surface-elevated)] border border-[var(--border-strong)] shadow-[var(--shadow-popover)] text-[12.5px] leading-relaxed text-[var(--text-primary)]">
              {props.text}
              <span
                ref={arrowRef}
                aria-hidden="true"
                class="absolute w-2.5 h-2.5 rotate-45 bg-[var(--surface-elevated)] border-[var(--border-strong)] data-[side=top]:border-r data-[side=top]:border-b data-[side=bottom]:border-l data-[side=bottom]:border-t"
              />
            </div>
          </div>
        </Portal>
      </Show>
    </>
  );
};
