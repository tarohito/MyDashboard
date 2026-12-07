import { For, Show, createSignal, onCleanup, onMount, type Component } from 'solid-js';
import { Portal } from 'solid-js/web';
import { CheckIcon, ChevronDownIcon, ChevronsUpDownIcon } from './Icons';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  tone?: 'success' | 'brand' | 'warn' | 'danger' | 'neutral';
}

interface SelectDropdownProps<T extends string = string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  variant?: 'field' | 'pill';
  tone?: 'success' | 'brand' | 'warn' | 'danger' | 'neutral';
  ariaLabel?: string;
}

export function SelectDropdown<T extends string = string>(
  props: SelectDropdownProps<T>,
) {
  const [isOpen, setIsOpen] = createSignal(false);
  const [coords, setCoords] = createSignal({ top: 0, left: 0, width: 160 });

  let triggerRef: HTMLButtonElement | undefined;
  let menuRef: HTMLDivElement | undefined;

  const selectedOption = () =>
    props.options.find((o) => o.value === props.value) ?? props.options[0];

  const hasDescriptions = () => props.options.some((o) => Boolean(o.description));

  const updatePosition = () => {
    if (!triggerRef) return;
    const rect = triggerRef.getBoundingClientRect();
    const rich = hasDescriptions();
    const minMenuWidth = Math.min(
      window.innerWidth - 16,
      Math.max(rect.width, rich ? 280 : 168),
    );
    const estimatedHeight = props.options.length * (rich ? 58 : 38) + 16;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight + 12 && rect.top > estimatedHeight + 12;

    const left = Math.min(
      Math.max(8, rect.left),
      window.innerWidth - minMenuWidth - 8,
    );
    const top = openUp ? rect.top - estimatedHeight - 6 : rect.bottom + 6;

    setCoords({ top, left, width: minMenuWidth });
  };

  const toggleOpen = () => {
    if (isOpen()) {
      setIsOpen(false);
      return;
    }
    updatePosition();
    setIsOpen(true);
  };

  onMount(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (!isOpen()) return;
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef?.contains(target) &&
        !menuRef?.contains(target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen()) {
        setIsOpen(false);
      }
    };

    const handleReposition = () => {
      if (isOpen()) setIsOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    onCleanup(() => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    });
  });

  const toneClass = () => {
    const tone = props.tone ?? selectedOption()?.tone;
    if (tone === 'success') return 'is-success';
    if (tone === 'brand') return 'is-brand';
    if (tone === 'warn') return 'is-warn';
    if (tone === 'danger') return 'is-danger';
    return 'is-neutral';
  };

  return (
    <div class="select-dropdown-wrap">
      <button
        ref={triggerRef}
        type="button"
        class={
          props.variant === 'pill'
            ? `status-select-trigger ${toneClass()} ${isOpen() ? 'is-open' : ''}`
            : `field-select-trigger ${isOpen() ? 'is-open' : ''}`
        }
        aria-label={props.ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen()}
        onClick={toggleOpen}
      >
        <span>{selectedOption()?.label ?? props.value}</span>
        <Show
          when={hasDescriptions() && props.variant !== 'pill'}
          fallback={
            <ChevronDownIcon
              size={14}
              class={`select-chevron ${isOpen() ? 'is-open' : ''}`}
            />
          }
        >
          <ChevronsUpDownIcon size={15} class="select-chevron shrink-0" />
        </Show>
      </button>

      <Show when={isOpen()}>
        <Portal>
          <div
            ref={menuRef}
            class={`unified-dropdown-menu ${hasDescriptions() ? 'has-descriptions' : ''}`}
            role="listbox"
            style={{
              top: `${coords().top}px`,
              left: `${coords().left}px`,
              'min-width': `${coords().width}px`,
            }}
          >
            <For each={props.options}>
              {(opt) => {
                const isSelected = () => opt.value === props.value;
                return (
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected()}
                    class={`dropdown-action-btn select-option-btn ${
                      opt.description ? 'has-description' : ''
                    } ${isSelected() ? 'is-selected' : ''}`}
                    onClick={() => {
                      props.onChange(opt.value);
                      setIsOpen(false);
                    }}
                  >
                    <Show
                      when={opt.description}
                      fallback={
                        <span class="select-option-label">
                          <Show when={opt.tone}>
                            <span class={`option-dot is-${opt.tone}`} />
                          </Show>
                          <span>{opt.label}</span>
                        </span>
                      }
                    >
                      <span class="select-option-copy">
                        <span class="select-option-title">{opt.label}</span>
                        <span class="select-option-desc">{opt.description}</span>
                      </span>
                    </Show>
                    <Show when={isSelected()}>
                      <CheckIcon
                        size={opt.description ? 15 : 14}
                        class="select-option-check"
                      />
                    </Show>
                  </button>
                );
              }}
            </For>
          </div>
        </Portal>
      </Show>
    </div>
  );
}

export const SelectDropdownComponent: Component<SelectDropdownProps> = SelectDropdown;
