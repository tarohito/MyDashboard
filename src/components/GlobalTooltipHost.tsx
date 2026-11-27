import {
  arrow,
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  type Placement,
} from '@floating-ui/dom';
import { Show, createEffect, createSignal, onCleanup, onMount, type Component } from 'solid-js';
import { Portal } from 'solid-js/web';

interface ActiveTooltip {
  el: HTMLElement;
  text: string;
  placement: Placement;
  rich: boolean;
}

export const GlobalTooltipHost: Component = () => {
  const [active, setActive] = createSignal<ActiveTooltip | null>(null);

  let tooltipRef: HTMLDivElement | undefined;
  let arrowRef: HTMLSpanElement | undefined;

  const findTooltipTarget = (node: EventTarget | null): HTMLElement | null => {
    if (!(node instanceof Element)) return null;
    const target = node.closest<HTMLElement>('[data-tooltip]');
    if (!target) return null;
    const text = target.dataset.tooltip?.trim();
    return text ? target : null;
  };

  const showFor = (el: HTMLElement) => {
    const text = el.dataset.tooltip?.trim();
    if (!text) return;
    const placement = (el.dataset.tooltipPlacement as Placement) || 'top';
    const rich = el.dataset.tooltipRich === 'true';
    setActive({ el, text, placement, rich });
  };

  onMount(() => {
    const handlePointerOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const target = findTooltipTarget(e.target);
      if (target) {
        if (active()?.el !== target) {
          showFor(target);
        }
      } else if (active()) {
        setActive(null);
      }
    };

    const handlePointerOut = (e: PointerEvent) => {
      const current = active()?.el;
      if (!current) return;
      const related = e.relatedTarget instanceof Node ? e.relatedTarget : null;
      if (!related || !current.contains(related)) {
        const nextTarget = findTooltipTarget(related);
        if (nextTarget) {
          showFor(nextTarget);
        } else {
          setActive(null);
        }
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = findTooltipTarget(e.target);
      if (target) showFor(target);
    };

    const handleFocusOut = () => {
      setActive(null);
    };

    const handleClick = (e: MouseEvent) => {
      const target = findTooltipTarget(e.target);
      if (target && target.dataset.tooltipRich === 'true') {
        if (active()?.el === target) {
          setActive(null);
        } else {
          showFor(target);
        }
        return;
      }
      setActive(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && active()) {
        setActive(null);
      }
    };

    const handleScroll = () => {
      if (active()) setActive(null);
    };

    document.addEventListener('pointerover', handlePointerOver, true);
    document.addEventListener('pointerout', handlePointerOut, true);
    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);

    onCleanup(() => {
      document.removeEventListener('pointerover', handlePointerOver, true);
      document.removeEventListener('pointerout', handlePointerOut, true);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
    });
  });

  createEffect(() => {
    const current = active();
    if (!current) return;

    let stopAutoUpdate: (() => void) | undefined;

    const rafId = requestAnimationFrame(() => {
      if (!tooltipRef || !arrowRef || !current.el.isConnected) {
        setActive(null);
        return;
      }
      const triggerEl = current.el;
      const tooltipEl = tooltipRef;
      const arrowEl = arrowRef;

      stopAutoUpdate = autoUpdate(triggerEl, tooltipEl, () => {
        if (!triggerEl.isConnected) {
          setActive(null);
          return;
        }
        computePosition(triggerEl, tooltipEl, {
          placement: current.placement,
          middleware: [
            offset(9),
            flip({ padding: 12 }),
            shift({ padding: 12 }),
            arrow({ element: arrowEl, padding: 10 }),
          ],
        }).then(({ x, y, placement, middlewareData }) => {
          Object.assign(tooltipEl.style, {
            left: `${x}px`,
            top: `${y}px`,
            opacity: '1',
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
            [staticSide]: '-5px',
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
    <Show when={active()}>
      {(tip) => (
        <Portal>
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{ opacity: '0' }}
            class={`fixed top-0 left-0 z-[100] pointer-events-none transition-opacity duration-100 ${
              tip().rich
                ? 'max-w-[min(264px,calc(100vw-24px))]'
                : 'max-w-[min(240px,calc(100vw-24px))]'
            }`}
          >
            <div
              class={`relative bg-[var(--surface-elevated)] border border-[var(--border-strong)] shadow-[var(--shadow-popover)] text-[var(--text-primary)] ${
                tip().rich
                  ? 'px-3.5 py-2.5 rounded-[var(--radius-panel)] text-[12.5px] leading-relaxed'
                  : 'px-2.5 py-1.5 rounded-[var(--radius-compact)] text-xs font-medium leading-snug whitespace-nowrap'
              }`}
            >
              {tip().text}
              <span
                ref={arrowRef}
                aria-hidden="true"
                class="absolute w-2.5 h-2.5 rotate-45 bg-[var(--surface-elevated)] border-[var(--border-strong)] data-[side=top]:border-r data-[side=top]:border-b data-[side=bottom]:border-l data-[side=bottom]:border-t data-[side=left]:border-t data-[side=left]:border-r data-[side=right]:border-b data-[side=right]:border-l"
              />
            </div>
          </div>
        </Portal>
      )}
    </Show>
  );
};
