import type { Component } from 'solid-js';
import { ChevronDownIcon } from './Icons';

interface NumberInputProps {
  id?: string;
  value: string;
  min?: number;
  max?: number;
  step?: number;
  wrap?: boolean;
  padLength?: number;
  maxLength?: number;
  placeholder?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  wrapperClass?: string;
  inputClass?: string;
  onValueChange: (value: string) => void;
  onBlur?: () => void;
  onFocus?: (e: FocusEvent & { currentTarget: HTMLInputElement }) => void;
}

export const NumberInput: Component<NumberInputProps> = (props) => {
  const stepSize = () => Math.max(1, props.step ?? 1);

  const parseValue = (): number | null => {
    const raw = props.value.trim();
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.round(n) : null;
  };

  const formatNumber = (n: number): string => {
    const pad = props.padLength ?? 0;
    return pad > 0 ? String(n).padStart(pad, '0') : String(n);
  };

  const clamp = (n: number): number => {
    let next = n;
    if (props.min !== undefined) next = Math.max(props.min, next);
    if (props.max !== undefined) next = Math.min(props.max, next);
    return next;
  };

  const adjust = (delta: number) => {
    const fallbackBase = props.min !== undefined ? props.min : 0;
    const current = parseValue() ?? fallbackBase;
    let next = current + delta * stepSize();

    if (props.wrap && props.min !== undefined && props.max !== undefined) {
      const span = props.max - props.min + 1;
      next = ((((next - props.min) % span) + span) % span) + props.min;
    } else {
      next = clamp(next);
    }

    props.onValueChange(formatNumber(next));
  };

  const atMax = () => {
    if (props.wrap || props.max === undefined) return false;
    const n = parseValue();
    return n !== null && n >= props.max;
  };

  const atMin = () => {
    if (props.wrap || props.min === undefined) return false;
    const n = parseValue();
    return n !== null && n <= props.min;
  };

  return (
    <div class={`number-input-wrap ${props.wrapperClass ?? ''}`}>
      <input
        id={props.id}
        type="text"
        inputMode="numeric"
        role="spinbutton"
        autocomplete="off"
        spellcheck={false}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        aria-label={props.ariaLabel}
        aria-invalid={props.ariaInvalid ? 'true' : undefined}
        aria-valuemin={props.min}
        aria-valuemax={props.max}
        aria-valuenow={parseValue() ?? undefined}
        class={`domain-input number-input-field tabular-nums ${props.inputClass ?? ''}`}
        value={props.value}
        onFocus={(e) => props.onFocus?.(e)}
        onInput={(e) => {
          let digits = e.currentTarget.value.replace(/\D/g, '');
          if (props.maxLength !== undefined) {
            digits = digits.slice(0, props.maxLength);
          }
          e.currentTarget.value = digits;
          props.onValueChange(digits);
        }}
        onBlur={() => {
          if (props.onBlur) {
            props.onBlur();
            return;
          }
          const n = parseValue();
          if (n === null) {
            if (props.min !== undefined) {
              props.onValueChange(formatNumber(props.min));
            }
          } else {
            props.onValueChange(formatNumber(clamp(n)));
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            adjust(1);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            adjust(-1);
          }
        }}
      />

      <div class="number-input-steppers" aria-hidden="true">
        <button
          type="button"
          tabIndex={-1}
          class="number-input-step-btn"
          disabled={atMax()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => adjust(1)}
        >
          <ChevronDownIcon size={11} class="rotate-180" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          class="number-input-step-btn"
          disabled={atMin()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => adjust(-1)}
        >
          <ChevronDownIcon size={11} />
        </button>
      </div>
    </div>
  );
};
