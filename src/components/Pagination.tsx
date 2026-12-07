import { For, Show, createMemo, type Component } from 'solid-js';

interface PaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  itemLabel?: string;
  pageSizeOptions?: readonly number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
}

type PageToken = number | 'ellipsis-left' | 'ellipsis-right';

function buildPageTokens(current: number, totalPages: number): PageToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const tokens: PageToken[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) {
    tokens.push('ellipsis-left');
  }
  for (let p = start; p <= end; p += 1) {
    tokens.push(p);
  }
  if (end < totalPages - 1) {
    tokens.push('ellipsis-right');
  }
  tokens.push(totalPages);

  return tokens;
}

export const Pagination: Component<PaginationProps> = (props) => {
  const totalPages = createMemo(() =>
    Math.max(1, Math.ceil(props.totalItems / Math.max(1, props.pageSize))),
  );
  const safePage = createMemo(() => Math.min(Math.max(1, props.page), totalPages()));
  const startIndex = createMemo(() =>
    props.totalItems === 0 ? 0 : (safePage() - 1) * props.pageSize + 1,
  );
  const endIndex = createMemo(() =>
    Math.min(props.totalItems, safePage() * props.pageSize),
  );
  const tokens = createMemo(() => buildPageTokens(safePage(), totalPages()));
  const sizeOptions = () => props.pageSizeOptions ?? [10, 20, 50];

  return (
    <Show when={props.totalItems > 0}>
      <div
        class="pt-3.5 mt-2 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12.5px] text-[var(--text-secondary)]"
        role="navigation"
        aria-label="Navigasi halaman"
      >
        <div class="flex flex-wrap items-center gap-3">
          <span class="tabular-nums">
            Menampilkan{' '}
            <strong class="font-semibold text-[var(--text-primary)]">
              {startIndex()}–{endIndex()}
            </strong>{' '}
            dari{' '}
            <strong class="font-semibold text-[var(--text-primary)]">
              {props.totalItems}
            </strong>{' '}
            {props.itemLabel ?? 'data'}
          </span>

          <Show when={props.onPageSizeChange}>
            <div class="inline-flex items-center gap-1.5">
              <span class="text-[var(--text-muted)]">Tampil:</span>
              <div
                class="inline-flex items-center rounded-[var(--radius-compact)] bg-[var(--surface-subtle)] p-0.5"
                role="group"
                aria-label="Jumlah item per halaman"
              >
                <For each={sizeOptions()}>
                  {(size) => (
                    <button
                      type="button"
                      class={`h-6 px-2 rounded-[6px] text-[11.5px] font-medium tabular-nums transition-colors cursor-pointer ${
                        props.pageSize === size
                          ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] font-semibold shadow-2xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                      onClick={() => props.onPageSizeChange?.(size)}
                    >
                      {size}
                    </button>
                  )}
                </For>
              </div>
            </div>
          </Show>
        </div>

        <Show when={totalPages() > 1}>
          <div class="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              class="h-8 px-2.5 rounded-[var(--radius-compact)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              disabled={safePage() <= 1}
              onClick={() => props.onPageChange(safePage() - 1)}
            >
              Sebelumnya
            </button>

            <For each={tokens()}>
              {(token) =>
                typeof token === 'number' ? (
                  <button
                    type="button"
                    aria-current={safePage() === token ? 'page' : undefined}
                    class={`min-w-[32px] h-8 px-2 rounded-[var(--radius-compact)] text-[12.5px] tabular-nums transition-colors cursor-pointer ${
                      safePage() === token
                        ? 'bg-[var(--brand-primary)] text-white font-semibold'
                        : 'border border-transparent text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)] font-medium'
                    }`}
                    onClick={() => props.onPageChange(token)}
                  >
                    {token}
                  </button>
                ) : (
                  <span class="px-1.5 text-[var(--text-muted)] select-none" aria-hidden="true">
                    …
                  </span>
                )
              }
            </For>

            <button
              type="button"
              class="h-8 px-2.5 rounded-[var(--radius-compact)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[12.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              disabled={safePage() >= totalPages()}
              onClick={() => props.onPageChange(safePage() + 1)}
            >
              Berikutnya
            </button>
          </div>
        </Show>
      </div>
    </Show>
  );
};
