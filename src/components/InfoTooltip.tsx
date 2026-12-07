import type { Component } from 'solid-js';

interface InfoTooltipProps {
  text: string;
  label?: string;
}

export const InfoTooltip: Component<InfoTooltipProps> = (props) => (
  <button
    type="button"
    data-tooltip={props.text}
    data-tooltip-rich="true"
    aria-label={props.label ?? 'Informasi'}
    class="w-5 h-5 rounded-full text-[var(--text-muted)] inline-flex items-center justify-center transition-colors hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]/40"
    onClick={(e) => e.preventDefault()}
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
);
