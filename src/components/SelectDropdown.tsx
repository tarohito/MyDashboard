import {
  For,
  Show,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type Component,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { CheckIcon, ChevronDownIcon, CloseIcon, SearchIcon } from './Icons';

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
  searchable?: boolean;
  searchPlaceholder?: string;
  emptySearchText?: string;
}

interface DropdownCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export function SelectDropdown<T extends string = string>(
  props: SelectDropdownProps<T>,
) {
  const [isOpen, setIsOpen] = createSignal(false);
  const [searchQuery, setSearchQuery] = createSignal('');
  const [coords, setCoords] = createSignal<DropdownCoords>({
    top: 0,
    left: 0,
    width: 160,
    maxHeight: 320,
  });

  let triggerRef: HTMLButtonElement | undefined;
  let menuRef: HTMLDivElement | undefined;
  let searchInputRef: HTMLInputElement | undefined;

  const selectedOption = () =>
    props.options.find((o) => o.value === props.value) ?? props.options[0];

  const hasDescriptions = () => props.options.some((o) => Boolean(o.description));

  const filteredOptions = createMemo(() => {
    if (!props.searchable) return props.options;
    const q = searchQuery().trim().toLowerCase();
    if (!q) return props.options;
    return props.options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.description && opt.description.toLowerCase().includes(q)),
    );
  });

  const updatePosition = () => {
    if (!triggerRef) return;
    const rect = triggerRef.getBoundingClientRect();
    const rich = hasDescriptions();
    const minMenuWidth = Math.min(
      window.innerWidth - 16,
      Math.max(rect.width, rich ? 320 : 180),
    );
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const preferredMax = props.searchable ? 340 : 300;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const availableSpace = openUp ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(preferredMax, Math.max(150, availableSpace));

    const left = Math.min(
      Math.max(8, rect.left),
      window.innerWidth - minMenuWidth - 8,
    );

    if (openUp) {
      setCoords({
        bottom: window.innerHeight - rect.top + 6,
        left,
        width: minMenuWidth,
        maxHeight,
      });
    } else {
      setCoords({
        top: rect.bottom + 6,
        left,
        width: minMenuWidth,
        maxHeight,
      });
    }
  };

  const closeMenu = (restoreFocus = false) => {
    setIsOpen(false);
    setSearchQuery('');
    if (restoreFocus) {
      triggerRef?.focus();
    }
  };

  const toggleOpen = () => {
    if (isOpen()) {
      closeMenu();
      return;
    }
    setSearchQuery('');
    updatePosition();
    setIsOpen(true);
    if (props.searchable) {
      queueMicrotask(() => searchInputRef?.focus());
    }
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
        closeMenu();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen()) {
        closeMenu(true);
      }
    };

    const handleResize = () => {
      if (isOpen()) updatePosition();
    };

    const handleScroll = (e: Event) => {
      if (!isOpen()) return;
      const target = e.target as Node | null;
      // Izinkan scroll di dalam daftar opsi dropdown tanpa menutup menu
      if (target && menuRef?.contains(target)) return;
      closeMenu();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);

    onCleanup(() => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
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
        <span class="truncate">{selectedOption()?.label ?? props.value}</span>
        <ChevronDownIcon
          size={14}
          class={`select-chevron ${isOpen() ? 'is-open' : ''}`}
        />
      </button>

      <Show when={isOpen()}>
        <Portal>
          <div
            ref={menuRef}
            class={`unified-dropdown-menu ${hasDescriptions() ? 'has-descriptions' : ''}`}
            style={{
              ...(coords().top !== undefined ? { top: `${coords().top}px` } : {}),
              ...(coords().bottom !== undefined ? { bottom: `${coords().bottom}px` } : {}),
              left: `${coords().left}px`,
              width: `${coords().width}px`,
              'max-height': `${coords().maxHeight}px`,
            }}
          >
            <Show when={props.searchable}>
              <div class="select-search-header">
                <span class="select-search-icon" aria-hidden="true">
                  <SearchIcon size={14} />
                </span>
                <input
                  ref={searchInputRef}
                  type="text"
                  class="select-search-input"
                  placeholder={props.searchPlaceholder ?? 'Cari opsi...'}
                  aria-label={props.searchPlaceholder ?? 'Cari opsi'}
                  autocomplete="off"
                  spellcheck={false}
                  value={searchQuery()}
                  onInput={(e) => setSearchQuery(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const first = filteredOptions()[0];
                      if (first) {
                        props.onChange(first.value);
                        closeMenu(true);
                      }
                    }
                  }}
                />
                <Show when={searchQuery()}>
                  <button
                    type="button"
                    class="select-search-clear"
                    aria-label="Hapus pencarian"
                    onClick={() => {
                      setSearchQuery('');
                      searchInputRef?.focus();
                    }}
                  >
                    <CloseIcon size={13} />
                  </button>
                </Show>
              </div>
            </Show>

            <div class="select-options-scroll" role="listbox">
              <Show
                when={filteredOptions().length > 0}
                fallback={
                  <div class="select-empty-state">
                    {props.emptySearchText ?? 'Tidak ditemukan hasil yang cocok.'}
                  </div>
                }
              >
                <For each={filteredOptions()}>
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
                          closeMenu(true);
                        }}
                      >
                        <Show
                          when={opt.description}
                          fallback={
                            <span class="select-option-label">
                              <Show when={opt.tone}>
                                <span class={`option-dot is-${opt.tone}`} />
                              </Show>
                              <span class="truncate">{opt.label}</span>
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
              </Show>
            </div>
          </div>
        </Portal>
      </Show>
    </div>
  );
}

export const SelectDropdownComponent: Component<SelectDropdownProps> = SelectDropdown;
