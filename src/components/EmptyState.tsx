import { Match, Show, Switch, type Component } from 'solid-js';

export type EmptyStateVariant = 'posts' | 'orders' | 'services' | 'tags' | 'users' | 'ssh' | 'search';

interface EmptyStateProps {
  variant: EmptyStateVariant;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

const EmptyIllustration: Component<{ variant: EmptyStateVariant; size: number }> = (props) => (
  <svg
    width={props.size}
    height={props.size}
    viewBox="0 0 72 72"
    fill="none"
    stroke="currentColor"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    class="text-[var(--illustration-stroke)] shrink-0"
    aria-hidden="true"
  >
    <Switch>
      {/* Editorial Article + Pen */}
      <Match when={props.variant === 'posts'}>
        <path d="M18 12h24l12 12v32a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4Z" />
        <path d="M42 12v12h12" />
        <path d="M22 32h18" />
        <path d="M22 40h14" />
        <path d="M22 48h10" />
        <circle cx="51" cy="49" r="11" fill="var(--surface-card)" />
        <path d="m47 53 1.2-4.2 6.3-6.3a1.6 1.6 0 0 1 2.3 2.3l-6.3 6.3L47 53Z" />
      </Match>

      {/* Client Service Orders / Invoice */}
      <Match when={props.variant === 'orders'}>
        <path d="M16 12h40v48l-6-4-7 4-7-4-7 4-7-4-6 4V12Z" />
        <path d="M25 25h22" />
        <path d="M25 34h22" />
        <path d="M25 43h14" />
      </Match>

      {/* Services Briefcase */}
      <Match when={props.variant === 'services'}>
        <rect x="12" y="22" width="48" height="36" rx="5" />
        <path d="M26 22v-5a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v5" />
        <path d="M12 36h48" />
        <path d="M31 36v5h10v-5" />
      </Match>

      {/* Category Tag */}
      <Match when={props.variant === 'tags'}>
        <path d="M16 37.5V18a4 4 0 0 1 4-4h19.5a4 4 0 0 1 2.83 1.17l17.5 17.5a4 4 0 0 1 0 5.66L42.33 55.83a4 4 0 0 1-5.66 0l-19.5-19.5A4 4 0 0 1 16 37.5Z" />
        <circle cx="27" cy="25" r="3.2" />
        <path d="M35 37 45 47" />
        <path d="M40 32 50 42" />
      </Match>

      {/* Team Users */}
      <Match when={props.variant === 'users'}>
        <circle cx="30" cy="25" r="9" />
        <path d="M14 55a16 16 0 0 1 32 0" />
        <circle cx="51" cy="28" r="6" />
        <path d="M51 39a11 11 0 0 1 10 10.5" />
      </Match>

      {/* SSH Key */}
      <Match when={props.variant === 'ssh'}>
        <circle cx="25" cy="45" r="12" />
        <circle cx="25" cy="45" r="4" />
        <path d="M33.8 36.2 56 14" />
        <path d="m47 23 6 6" />
        <path d="m52 18 5 5" />
      </Match>

      {/* Search No Results */}
      <Match when={props.variant === 'search'}>
        <circle cx="33" cy="33" r="17" />
        <path d="m45.5 45.5 12.5 12.5" />
        <path d="M27 33h12" />
      </Match>
    </Switch>
  </svg>
);

export const EmptyState: Component<EmptyStateProps> = (props) => {
  return (
    <div
      class={`flex flex-col items-center justify-center text-center ${
        props.compact ? 'py-10 px-5 gap-3' : 'py-14 px-6 min-h-[300px] gap-3.5'
      }`}
    >
      <div class="mb-1 inline-flex items-center justify-center">
        <EmptyIllustration variant={props.variant} size={props.compact ? 56 : 74} />
      </div>

      <div class="space-y-1.5 max-w-md">
        <h3
          class={`font-semibold tracking-tight text-[var(--text-primary)] ${
            props.compact ? 'text-[15px]' : 'text-[18px]'
          }`}
        >
          {props.title}
        </h3>
        <p class="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
          {props.description}
        </p>
      </div>

      <Show when={props.actionLabel && props.onAction}>
        <div class="pt-2">
          <button type="button" class="btn-primary !px-5" onClick={props.onAction}>
            {props.actionLabel}
          </button>
        </div>
      </Show>
    </div>
  );
};
