export type ApiErrorCode =
  | 'ABORTED'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'VALIDATION_ERROR'
  | 'SERVER_ERROR'
  | 'HTTP_ERROR';

export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;
  readonly isAborted: boolean;
  readonly isUnauthorized: boolean;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: ApiErrorCode;
      isNetworkError?: boolean;
      isTimeout?: boolean;
      isAborted?: boolean;
      cause?: unknown;
    } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status ?? 0;
    this.code = options.code ?? statusToErrorCode(this.status);
    this.isNetworkError = Boolean(options.isNetworkError);
    this.isTimeout = Boolean(options.isTimeout);
    this.isAborted = Boolean(options.isAborted);
    this.isUnauthorized = this.status === 401;
    if (options.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }
}

export function statusToErrorCode(status: number): ApiErrorCode {
  if (status === 401) return 'UNAUTHORIZED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 413) return 'PAYLOAD_TOO_LARGE';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 400 || status === 415 || status === 422) return 'VALIDATION_ERROR';
  if (status >= 500) return 'SERVER_ERROR';
  return 'HTTP_ERROR';
}

export function defaultStatusMessage(status: number): string {
  if (status === 400) return 'Data yang dikirim tidak valid. Periksa kembali isian Anda.';
  if (status === 401) return 'Sesi Anda telah berakhir. Silakan masuk kembali.';
  if (status === 403) return 'Anda tidak memiliki izin untuk melakukan tindakan ini.';
  if (status === 404) return 'Data atau endpoint yang diminta tidak ditemukan.';
  if (status === 409) return 'Data sudah ada atau terjadi konflik dengan data lain.';
  if (status === 413) return 'Ukuran data atau file terlalu besar.';
  if (status === 415) return 'Format data yang dikirim tidak didukung.';
  if (status === 429) return 'Terlalu banyak permintaan. Silakan tunggu beberapa saat.';
  if (status === 502 || status === 503 || status === 504) {
    return 'Server sementara tidak tersedia. Silakan coba beberapa saat lagi.';
  }
  if (status >= 500) return 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.';
  return `Permintaan gagal (${status}).`;
}

export function getErrorMessage(
  err: unknown,
  fallback = 'Terjadi kesalahan yang tidak terduga. Silakan coba lagi.',
): string {
  if (err instanceof ApiError) {
    return err.message || fallback;
  }
  if (err instanceof Error) {
    const msg = err.message?.trim();
    if (!msg) return fallback;
    if (
      err.name === 'TypeError' &&
      /failed to fetch|networkerror|load failed/i.test(msg) &&
      !/dynamically imported module/i.test(msg)
    ) {
      return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.';
    }
    if (err.name === 'AbortError') {
      return 'Permintaan dibatalkan atau melebihi batas waktu.';
    }
    return msg;
  }
  if (typeof err === 'string' && err.trim()) {
    return err.trim();
  }
  return fallback;
}

type UnauthorizedListener = (error: ApiError) => void;

let unauthorizedListener: UnauthorizedListener | null = null;

export function setUnauthorizedHandler(listener: UnauthorizedListener | null) {
  unauthorizedListener = listener;
}

export function notifyUnauthorizedError(error: ApiError) {
  unauthorizedListener?.(error);
}

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
  /** Skip triggering global unauthorized session-expired handler (e.g. login / initial /me check) */
  skipAuthHandler?: boolean;
}

export async function apiFetchJson<T>(
  url: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const { timeoutMs = 15000, skipAuthHandler = false, signal, ...fetchOptions } = options;

  const controller = new AbortController();
  let timedOut = false;
  let externallyAborted = false;

  const timer =
    timeoutMs > 0
      ? window.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : undefined;

  const onExternalAbort = () => {
    externallyAborted = true;
    controller.abort();
  };
  if (signal) {
    if (signal.aborted) {
      externallyAborted = true;
      controller.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      ...fetchOptions,
      signal: controller.signal,
    });
  } catch (err) {
    if (externallyAborted) {
      throw new ApiError('Permintaan dibatalkan.', {
        status: 0,
        code: 'ABORTED',
        isAborted: true,
        cause: err,
      });
    }
    if (timedOut) {
      throw new ApiError('Permintaan melebihi batas waktu. Silakan coba lagi.', {
        status: 0,
        code: 'TIMEOUT',
        isNetworkError: true,
        isTimeout: true,
        cause: err,
      });
    }
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new ApiError(
      offline
        ? 'Anda sedang offline. Periksa koneksi internet Anda lalu coba lagi.'
        : 'Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.',
      {
        status: 0,
        code: 'NETWORK_ERROR',
        isNetworkError: true,
        cause: err,
      },
    );
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onExternalAbort);
  }

  if (res.status === 204) {
    return {} as T;
  }

  const rawText = await res.text().catch(() => '');
  let data: Record<string, unknown> = {};
  if (rawText.trim()) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        data = parsed as Record<string, unknown>;
      }
    } catch {
      data = {};
    }
  }

  if (!res.ok) {
    const serverMessage =
      typeof data?.error === 'string' && data.error.trim()
        ? data.error.trim()
        : defaultStatusMessage(res.status);

    const apiError = new ApiError(serverMessage, {
      status: res.status,
      code:
        typeof data?.code === 'string'
          ? (data.code as ApiErrorCode)
          : statusToErrorCode(res.status),
    });

    if (res.status === 401 && !skipAuthHandler) {
      unauthorizedListener?.(apiError);
    }

    throw apiError;
  }

  return data as T;
}
