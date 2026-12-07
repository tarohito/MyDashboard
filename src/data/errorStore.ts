import { createSignal } from 'solid-js';
import { getErrorMessage } from '../services/apiError';

export type NotificationSeverity = 'error' | 'warning' | 'info' | 'success';

export interface AppNotification {
  id: string;
  severity: NotificationSeverity;
  title?: string;
  message: string;
  /** Persistent notifications stay until manually dismissed (default true for errors). */
  persistent: boolean;
  durationMs: number;
  createdAt: number;
}

export interface NotifyOptions {
  title?: string;
  persistent?: boolean;
  durationMs?: number;
}

const MAX_NOTIFICATIONS = 5;
const DEDUPE_WINDOW_MS = 3000;

const [notifications, setNotifications] = createSignal<AppNotification[]>([]);
const [isOffline, setIsOffline] = createSignal(
  typeof navigator !== 'undefined' ? navigator.onLine === false : false,
);
const [politeAnnouncement, setPoliteAnnouncement] = createSignal('');
const [assertiveAnnouncement, setAssertiveAnnouncement] = createSignal('');

let announcementSeq = 0;

function announceToScreenReader(text: string, urgent: boolean) {
  const clean = text.trim();
  if (!clean) return;

  // Prefer native ariaNotify() when available (Modern Web Guidance), fall back to live regions
  const docWithNotify = document as Document & {
    ariaNotify?: (message: string, options?: { priority?: 'normal' | 'high' }) => void;
  };
  if (typeof docWithNotify.ariaNotify === 'function') {
    try {
      docWithNotify.ariaNotify(clean, { priority: urgent ? 'high' : 'normal' });
      return;
    } catch {
      // Fall through to ARIA live region fallback
    }
  }

  announcementSeq += 1;
  // Append zero-width space alternation so identical sequential messages are still announced
  const suffix = announcementSeq % 2 === 0 ? '\u200B' : '';
  if (urgent) {
    setAssertiveAnnouncement(`${clean}${suffix}`);
  } else {
    setPoliteAnnouncement(`${clean}${suffix}`);
  }
}

export function pushNotification(
  severity: NotificationSeverity,
  message: string,
  options: NotifyOptions = {},
): string | null {
  const trimmed = message.trim();
  if (!trimmed) return null;

  const now = Date.now();
  const duplicate = notifications().find(
    (item) =>
      item.severity === severity &&
      item.message === trimmed &&
      now - item.createdAt < DEDUPE_WINDOW_MS,
  );
  if (duplicate) {
    return duplicate.id;
  }

  const id = `notif-${now}-${Math.random().toString(36).slice(2, 7)}`;
  const persistent = options.persistent ?? severity === 'error';
  const durationMs = options.durationMs ?? (severity === 'warning' ? 6500 : 4500);

  const entry: AppNotification = {
    id,
    severity,
    title: options.title,
    message: trimmed,
    persistent,
    durationMs,
    createdAt: now,
  };

  setNotifications((prev) => [entry, ...prev].slice(0, MAX_NOTIFICATIONS));

  const spokenText = options.title ? `${options.title}. ${trimmed}` : trimmed;
  announceToScreenReader(spokenText, severity === 'error');

  return id;
}

export function notifyError(err: unknown, options: NotifyOptions = {}): string | null {
  const message = getErrorMessage(err);
  return pushNotification('error', message, {
    title: options.title ?? 'Terjadi Kesalahan',
    persistent: options.persistent ?? true,
    durationMs: options.durationMs,
  });
}

export function notifyWarning(message: string, options: NotifyOptions = {}): string | null {
  return pushNotification('warning', message, {
    title: options.title ?? 'Peringatan',
    persistent: options.persistent ?? false,
    durationMs: options.durationMs,
  });
}

export function notifyInfo(message: string, options: NotifyOptions = {}): string | null {
  return pushNotification('info', message, {
    title: options.title,
    persistent: options.persistent ?? false,
    durationMs: options.durationMs,
  });
}

export function notifySuccess(message: string, options: NotifyOptions = {}): string | null {
  return pushNotification('success', message, {
    title: options.title,
    persistent: options.persistent ?? false,
    durationMs: options.durationMs,
  });
}

export function dismissNotification(id: string) {
  setNotifications((prev) => prev.filter((item) => item.id !== id));
}

export function clearNotifications() {
  setNotifications([]);
}

export function setNetworkOffline(offline: boolean) {
  const wasOffline = isOffline();
  setIsOffline(offline);
  if (offline && !wasOffline) {
    announceToScreenReader(
      'Koneksi internet terputus. Perubahan mungkin tidak tersimpan ke server.',
      true,
    );
  } else if (!offline && wasOffline) {
    notifySuccess('Koneksi internet kembali tersambung.', { title: 'Kembali Online' });
  }
}

export {
  assertiveAnnouncement,
  isOffline,
  notifications,
  politeAnnouncement,
};
