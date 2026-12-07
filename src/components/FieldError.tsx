import { Show, type Component } from 'solid-js';

interface FieldErrorProps {
  id: string;
  message?: string | null;
}

export const FieldError: Component<FieldErrorProps> = (props) => (
  <Show when={props.message}>
    {(msg) => (
      <p id={props.id} class="form-field-error">
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
          class="shrink-0 mt-[2px]"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <span>{msg()}</span>
      </p>
    )}
  </Show>
);
