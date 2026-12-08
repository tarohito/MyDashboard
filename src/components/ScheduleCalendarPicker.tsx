import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  type Component,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { ChevronDownIcon, CloseIcon, GlobeIcon } from './Icons';
import { NumberInput } from './NumberInput';

export interface CalendarPickerProps {
  id?: string;
  value: string;
  onChange: (formatted: string) => void;
  /** 'datetime' = "DD MMM YYYY · HH:mm WIB" (default), 'date' = ISO "YYYY-MM-DD" */
  mode?: 'datetime' | 'date';
  placeholder?: string;
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
  clearable?: boolean;
  ariaLabel?: string;
}

const MONTHS_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const DAY_HEADERS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDateValue(raw: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  hasValue: boolean;
} {
  const now = new Date();
  const fallback = {
    year: now.getFullYear(),
    month: now.getMonth(),
    day: now.getDate(),
    hour: 9,
    minute: 0,
    hasValue: false,
  };

  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;

  // Match ISO YYYY-MM-DD
  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]) - 1;
    const day = Number(iso[3]);
    if (!Number.isNaN(year) && month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return { year, month, day, hour: 9, minute: 0, hasValue: true };
    }
  }

  // Match e.g. "05 Des 2026 · 09:00" or "30 Nov 2026 · 14:30 WIB"
  const m = trimmed.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})(?:\s*[·•-]\s*(\d{1,2}):(\d{2}))?/);
  if (!m) return fallback;

  const day = Math.min(31, Math.max(1, Number(m[1])));
  const monthToken = m[2].slice(0, 3).toLowerCase();
  const monthIdx = MONTHS_SHORT.findIndex((s) => s.toLowerCase() === monthToken);
  const year = Number(m[3]);
  const hour = m[4] !== undefined ? Math.min(23, Math.max(0, Number(m[4]))) : 9;
  const minute = m[5] !== undefined ? Math.min(59, Math.max(0, Number(m[5]))) : 0;

  if (monthIdx === -1 || Number.isNaN(year)) return fallback;
  return { year, month: monthIdx, day, hour, minute, hasValue: true };
}

function formatScheduleString(d: {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}): string {
  return `${pad2(d.day)} ${MONTHS_SHORT[d.month]} ${d.year} · ${pad2(d.hour)}:${pad2(d.minute)} WIB`;
}

function formatIsoDate(d: { year: number; month: number; day: number }): string {
  return `${d.year}-${pad2(d.month + 1)}-${pad2(d.day)}`;
}

function formatDisplayDate(raw: string): string {
  const parsed = parseDateValue(raw);
  if (!parsed.hasValue) return '';
  return `${pad2(parsed.day)} ${MONTHS_SHORT[parsed.month]} ${parsed.year}`;
}

interface CalendarCell {
  year: number;
  month: number;
  day: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prevMonthDate = new Date(year, month, 0);
  const prevYear = prevMonthDate.getFullYear();
  const prevMonth = prevMonthDate.getMonth();
  const daysInPrevMonth = prevMonthDate.getDate();

  const nextMonthDate = new Date(year, month + 1, 1);
  const nextYear = nextMonthDate.getFullYear();
  const nextMonth = nextMonthDate.getMonth();

  const cells: CalendarCell[] = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    cells.push({
      year: prevYear,
      month: prevMonth,
      day: daysInPrevMonth - i,
      inCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ year, month, day: d, inCurrentMonth: true });
  }

  const remaining = 42 - cells.length;
  for (let d = 1; d <= remaining; d++) {
    cells.push({
      year: nextYear,
      month: nextMonth,
      day: d,
      inCurrentMonth: false,
    });
  }

  return cells;
}

export const CalendarPicker: Component<CalendarPickerProps> = (props) => {
  const mode = () => props.mode ?? 'datetime';
  const [open, setOpen] = createSignal(false);

  const initial = parseDateValue(props.value);
  const [viewYear, setViewYear] = createSignal(initial.year);
  const [viewMonth, setViewMonth] = createSignal(initial.month);
  const [selYear, setSelYear] = createSignal(initial.year);
  const [selMonth, setSelMonth] = createSignal(initial.month);
  const [selDay, setSelDay] = createSignal(initial.day);
  const [hourInput, setHourInput] = createSignal(pad2(initial.hour));
  const [minuteInput, setMinuteInput] = createSignal(pad2(initial.minute));

  let triggerRef: HTMLButtonElement | undefined;

  const modalTitleId = () => `${props.id ?? 'calendar-picker'}-modal-title`;

  const openPicker = () => {
    const parsed = parseDateValue(props.value);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setSelYear(parsed.year);
    setSelMonth(parsed.month);
    setSelDay(parsed.day);
    setHourInput(pad2(parsed.hour));
    setMinuteInput(pad2(parsed.minute));
    setOpen(true);
  };

  createEffect(() => {
    if (!open()) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    onCleanup(() => document.removeEventListener('keydown', handleKeyDown));
  });

  const cells = createMemo(() => buildMonthGrid(viewYear(), viewMonth()));

  const prevMonth = () => {
    if (viewMonth() === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth() === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelYear(now.getFullYear());
    setSelMonth(now.getMonth());
    setSelDay(now.getDate());
  };

  const selectCell = (cell: CalendarCell) => {
    setSelYear(cell.year);
    setSelMonth(cell.month);
    setSelDay(cell.day);
    if (!cell.inCurrentMonth) {
      setViewYear(cell.year);
      setViewMonth(cell.month);
    }
  };

  const hourInvalid = createMemo(() => {
    const raw = hourInput().trim();
    if (!raw || !/^\d{1,2}$/.test(raw)) return true;
    const n = Number(raw);
    return n < 0 || n > 23;
  });

  const minuteInvalid = createMemo(() => {
    const raw = minuteInput().trim();
    if (!raw || !/^\d{1,2}$/.test(raw)) return true;
    const n = Number(raw);
    return n < 0 || n > 59;
  });

  const timeError = createMemo(() => {
    if (mode() === 'date') return '';
    if (hourInvalid() && minuteInvalid()) {
      return 'Jam harus antara 00–23 dan menit antara 00–59.';
    }
    if (hourInvalid()) {
      return 'Jam tidak valid. Masukkan angka antara 00 hingga 23.';
    }
    if (minuteInvalid()) {
      return 'Menit tidak valid. Masukkan angka antara 00 hingga 59.';
    }
    return '';
  });

  const handleConfirm = () => {
    if (mode() === 'date') {
      props.onChange(
        formatIsoDate({
          year: selYear(),
          month: selMonth(),
          day: selDay(),
        }),
      );
      setOpen(false);
      return;
    }

    if (timeError()) return;
    const finalHour = Number(hourInput());
    const finalMinute = Number(minuteInput());
    setHourInput(pad2(finalHour));
    setMinuteInput(pad2(finalMinute));
    props.onChange(
      formatScheduleString({
        year: selYear(),
        month: selMonth(),
        day: selDay(),
        hour: finalHour,
        minute: finalMinute,
      }),
    );
    setOpen(false);
  };

  const handleClear = () => {
    props.onChange('');
    setOpen(false);
  };

  const triggerDisplay = createMemo(() => {
    if (!props.value || !props.value.trim()) return '';
    return mode() === 'date' ? formatDisplayDate(props.value) : props.value;
  });

  const defaultPlaceholder = () =>
    props.placeholder ?? (mode() === 'date' ? 'Pilih tanggal' : 'Pilih tanggal & waktu');

  const defaultTitle = () =>
    props.title ?? (mode() === 'date' ? 'Pilih tanggal' : 'Jadwalkan publikasi');

  const defaultSubtitle = () =>
    props.subtitle ??
    (mode() === 'date'
      ? 'Pilih tanggal yang diinginkan dari kalender.'
      : 'Pilih tanggal dan waktu artikel ini diterbitkan.');

  const defaultConfirmLabel = () =>
    props.confirmLabel ?? (mode() === 'date' ? 'Terapkan' : 'Jadwalkan');

  const today = new Date();
  const isToday = (cell: CalendarCell) =>
    cell.year === today.getFullYear() &&
    cell.month === today.getMonth() &&
    cell.day === today.getDate();

  const isSelected = (cell: CalendarCell) =>
    cell.year === selYear() &&
    cell.month === selMonth() &&
    cell.day === selDay();

  return (
    <>
      <button
        id={props.id}
        ref={triggerRef}
        type="button"
        class="domain-input !flex items-center justify-between gap-2 text-left cursor-pointer"
        aria-label={props.ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open()}
        onClick={() => (open() ? setOpen(false) : openPicker())}
      >
        <span class="inline-flex items-center gap-2 min-w-0">
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="text-[var(--text-muted)] shrink-0"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
          </svg>
          <span
            class={`truncate text-[13px] ${
              triggerDisplay()
                ? 'font-medium text-[var(--text-primary)]'
                : 'font-normal text-[var(--text-placeholder)]'
            }`}
          >
            {triggerDisplay() || defaultPlaceholder()}
          </span>
        </span>
        <ChevronDownIcon
          size={14}
          class={`select-chevron ${open() ? 'is-open' : ''}`}
        />
      </button>

      <Show when={open()}>
        <Portal>
          <div
            class="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby={modalTitleId()}
            onClick={() => setOpen(false)}
          >
            <div
              class="modal-card !max-w-[400px]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div class="modal-header !items-start">
                <div class="space-y-1">
                  <h2 id={modalTitleId()} class="modal-title">
                    {defaultTitle()}
                  </h2>
                  <p class="text-[12.5px] text-[var(--text-secondary)]">
                    {defaultSubtitle()}
                  </p>
                </div>
                <button
                  type="button"
                  class="modal-close"
                  aria-label="Tutup kalender"
                  onClick={() => setOpen(false)}
                >
                  <CloseIcon size={17} />
                </button>
              </div>

              <div class="space-y-5">
                {/* Month Navigation */}
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[14px] font-semibold text-[var(--text-primary)]">
                    {MONTHS_FULL[viewMonth()]} {viewYear()}
                  </span>
                  <div class="flex items-center gap-1">
                    <button
                      type="button"
                      class="h-7 px-2 rounded-[var(--radius-compact)] text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      onClick={jumpToToday}
                    >
                      Hari ini
                    </button>
                    <button
                      type="button"
                      class="icon-action-btn"
                      aria-label="Bulan sebelumnya"
                      onClick={prevMonth}
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path d="m15 18-6-6 6-6" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      class="icon-action-btn"
                      aria-label="Bulan berikutnya"
                      onClick={nextMonth}
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      >
                        <path d="m9 18 6-6-6-6" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Calendar Grid */}
                <div class="space-y-1.5">
                  <div class="grid grid-cols-7 text-center">
                    <For each={DAY_HEADERS}>
                      {(day) => (
                        <span class="text-[11.5px] font-medium text-[var(--text-muted)] py-1">
                          {day}
                        </span>
                      )}
                    </For>
                  </div>

                  <div class="grid grid-cols-7 gap-y-1 text-center">
                    <For each={cells()}>
                      {(cell) => {
                        const selected = () => isSelected(cell);
                        const currentDay = () => isToday(cell);
                        return (
                          <button
                            type="button"
                            class={`relative mx-auto w-9 h-9 aspect-square rounded-[var(--radius-compact)] text-[13px] inline-flex items-center justify-center cursor-pointer transition-colors ${
                              selected()
                                ? 'bg-[var(--brand-primary)] text-white font-semibold shadow-xs'
                                : cell.inCurrentMonth
                                  ? 'text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)]'
                                  : 'text-[var(--text-muted)]/55 hover:bg-[var(--menu-item-hover)]/60'
                            }`}
                            onClick={() => selectCell(cell)}
                          >
                            <span>{cell.day}</span>
                            <Show when={currentDay() && !selected()}>
                              <span class="absolute bottom-1 w-1 h-1 rounded-full bg-[var(--brand-primary)]" />
                            </Show>
                          </button>
                        );
                      }}
                    </For>
                  </div>
                </div>

                {/* Time Selector (hanya untuk mode datetime) */}
                <Show when={mode() === 'datetime'}>
                  <div class="space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-[13px] font-semibold text-[var(--text-primary)]">Waktu</span>
                      <span class="text-[11px] text-[var(--text-muted)]">
                        Format 24 jam (00:00–23:59)
                      </span>
                    </div>
                    <div class="flex items-center gap-2.5 w-full">
                      <NumberInput
                        min={0}
                        max={23}
                        wrap
                        padLength={2}
                        maxLength={2}
                        ariaLabel="Jam"
                        ariaInvalid={hourInvalid()}
                        placeholder="00"
                        wrapperClass="flex-1 min-w-0"
                        inputClass={`!h-10 !pl-3.5 text-left text-[14px] font-medium ${
                          hourInvalid()
                            ? '!border-red-500 dark:!border-red-400 focus:!shadow-[0_0_0_3px_rgba(239,68,68,0.16)]'
                            : ''
                        }`}
                        value={hourInput()}
                        onFocus={(e) => e.currentTarget.select()}
                        onValueChange={setHourInput}
                        onBlur={() => {
                          if (!hourInvalid()) {
                            setHourInput(pad2(Number(hourInput())));
                          }
                        }}
                      />
                      <span class="text-sm font-semibold text-[var(--text-muted)] shrink-0">:</span>
                      <NumberInput
                        min={0}
                        max={59}
                        wrap
                        padLength={2}
                        maxLength={2}
                        ariaLabel="Menit"
                        ariaInvalid={minuteInvalid()}
                        placeholder="00"
                        wrapperClass="flex-1 min-w-0"
                        inputClass={`!h-10 !pl-3.5 text-left text-[14px] font-medium ${
                          minuteInvalid()
                            ? '!border-red-500 dark:!border-red-400 focus:!shadow-[0_0_0_3px_rgba(239,68,68,0.16)]'
                            : ''
                        }`}
                        value={minuteInput()}
                        onFocus={(e) => e.currentTarget.select()}
                        onValueChange={setMinuteInput}
                        onBlur={() => {
                          if (!minuteInvalid()) {
                            setMinuteInput(pad2(Number(minuteInput())));
                          }
                        }}
                      />
                      <span class="inline-flex items-center justify-center h-10 px-3.5 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] text-[13px] font-semibold text-[var(--text-secondary)] shrink-0">
                        WIB
                      </span>
                    </div>

                    <Show when={timeError()}>
                      <p
                        role="alert"
                        class="text-[12px] font-medium text-red-600 dark:text-red-400 leading-snug"
                      >
                        {timeError()}
                      </p>
                    </Show>

                    <div class="flex items-center gap-2 text-xs text-[var(--text-muted)] pt-0.5">
                      <GlobeIcon size={14} class="shrink-0" />
                      <span>Asia/Jakarta (GMT+7)</span>
                    </div>
                  </div>
                </Show>
              </div>

              {/* Footer Actions */}
              <div class="modal-actions !justify-between">
                <div>
                  <Show when={props.clearable && triggerDisplay()}>
                    <button
                      type="button"
                      class="h-9 px-2.5 rounded-[var(--radius-control)] text-[12.5px] font-medium text-[var(--text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
                      onClick={handleClear}
                    >
                      Kosongkan
                    </button>
                  </Show>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    class="subview-back-btn"
                    onClick={() => setOpen(false)}
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    class="btn-primary"
                    disabled={Boolean(timeError())}
                    onClick={handleConfirm}
                  >
                    {defaultConfirmLabel()}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Portal>
      </Show>
    </>
  );
};

export const ScheduleCalendarPicker: Component<CalendarPickerProps> = CalendarPicker;
