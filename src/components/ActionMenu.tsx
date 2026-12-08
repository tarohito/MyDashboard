import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';
import {
  For,
  Show,
  createEffect,
  createSignal,
  onCleanup,
  type Component,
  type JSX,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { MoreVerticalIcon } from './Icons';

export interface ActionMenuItem {
  label: string;
  icon?: () => JSX.Element;
  danger?: boolean;
  dividerBefore?: boolean;
  onClick: () => void;
}

interface ActionMenuProps {
  ariaLabel: string;
  items: ActionMenuItem[];
}

export const ActionMenu: Component<ActionMenuProps> = (props) => {
  const [open, setOpen] = createSignal(false);
  const [coords, setCoords] = createSignal<{ x: number; y: number }>({ x: -9999, y: -9999 });
  const [positioned, setPositioned] = createSignal(false);

  let triggerRef: HTMLButtonElement | undefined;
  let menuRef: HTMLDivElement | undefined;
  let closeTimer: number | undefined;

  const cancelClose = () => {
    if (closeTimer !== undefined) {
      window.clearTimeout(closeTimer);
      closeTimer = undefined;
    }
  };

  const openMenu = () => {
    cancelClose();
    setOpen(true);
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer = window.setTimeout(() => {
      setOpen(false);
    }, 130);
  };

  const closeImmediately = () => {
    cancelClose();
    setOpen(false);
  };

  createEffect(() => {
    if (!open()) {
      setPositioned(false);
      return;
    }

    const trigger = triggerRef;
    const menu = menuRef;
    if (!trigger || !menu) return;

    const update = () => {
      computePosition(trigger, menu, {
        placement: 'bottom-end',
        strategy: 'fixed',
        middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
      }).then(({ x, y }) => {
        setCoords({ x, y });
        setPositioned(true);
      });
    };

    const cleanupAuto = autoUpdate(trigger, menu, update);

    const handleDocPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (trigger.contains(target) || menu.contains(target)) return;
      closeImmediately();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeImmediately();
        trigger.focus();
      }
    };

    document.addEventListener('mousedown', handleDocPointerDown);
    document.addEventListener('keydown', handleKeyDown);

    onCleanup(() => {
      cleanupAuto();
      document.removeEventListener('mousedown', handleDocPointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    });
  });

  onCleanup(() => {
    cancelClose();
  });

  return (
    <div
      class="inline-flex"
      onMouseEnter={openMenu}
      onMouseLeave={scheduleClose}
    >
      <button
        ref={triggerRef}
        type="button"
        class={`icon-action-btn ${open() ? 'is-open' : ''}`}
        aria-label={props.ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open()}
        onClick={(e) => {
          e.stopPropagation();
          if (open()) {
            closeImmediately();
          } else {
            openMenu();
          }
        }}
      >
        <MoreVerticalIcon size={16} />
      </button>

      <Show when={open()}>
        <Portal>
          <div
            ref={menuRef}
            role="menu"
            aria-label={props.ariaLabel}
            class="fixed z-[950] min-w-[176px] p-1.5 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)] transition-opacity duration-120"
            style={{
              left: `${coords().x}px`,
              top: `${coords().y}px`,
              opacity: positioned() ? 1 : 0,
            }}
            onMouseEnter={openMenu}
            onMouseLeave={scheduleClose}
          >
            <For each={props.items}>
              {(item) => (
                <>
                  <Show when={item.dividerBefore}>
                    <div class="my-1 h-px bg-[var(--border-subtle)]" role="separator" />
                  </Show>
                  <button
                    type="button"
                    role="menuitem"
                    class={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[var(--radius-compact)] text-[13px] font-medium text-left cursor-pointer transition-colors ${
                      item.danger
                        ? 'text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15'
                        : 'text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)]'
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      item.onClick();
                      closeImmediately();
                    }}
                  >
                    <Show when={item.icon}>
                      <span
                        class={`inline-flex items-center justify-center w-4 h-4 shrink-0 ${
                          item.danger ? 'text-red-500 dark:text-red-400' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {item.icon?.()}
                      </span>
                    </Show>
                    <span class="truncate">{item.label}</span>
                  </button>
                </>
              )}
            </For>
          </div>
        </Portal>
      </Show>
    </div>
  );
};
