import type { OrderItem, PostItem, ServiceItem, TagItem } from '../data/dashboardStore';
import type { MediaAsset } from '../data/mediaLibrary';
import type {
  CloudflareBackupSettings,
  InvoiceSettings,
  SettingsResponsePayload,
} from '../data/settingsStore';
import {
  ApiError,
  apiFetchJson,
  defaultStatusMessage,
  notifyUnauthorizedError,
  type ApiFetchOptions,
} from './apiError';

let activeCsrfToken = '';

export function setCmsCsrfToken(token: string) {
  activeCsrfToken = token || '';
}

function cmsRequest<T>(url: string, options: ApiFetchOptions = {}): Promise<T> {
  const { headers, ...rest } = options;
  return apiFetchJson<T>(url, {
    credentials: 'include',
    ...rest,
    headers: {
      ...(activeCsrfToken ? { 'x-csrf-token': activeCsrfToken } : {}),
      ...(headers || {}),
    },
  });
}

// --- Media API (Cloudinary Direct Signed Upload + Local Fallback) ---
interface MediaUploadConfig {
  provider: 'cloudinary' | 'local';
  cloudName: string | null;
  maxBytes: number;
}

interface CloudinarySignatureResponse {
  cloudName: string;
  apiKey: string;
  folder: string;
  timestamp: number;
  signature: string;
  uploadUrl: string;
}

let cachedMediaConfig: MediaUploadConfig | null = null;

export async function fetchMediaConfigApi(): Promise<MediaUploadConfig> {
  if (cachedMediaConfig) return cachedMediaConfig;
  try {
    const cfg = await cmsRequest<MediaUploadConfig>('/api/media/config', { method: 'GET' });
    cachedMediaConfig = cfg;
    return cfg;
  } catch {
    return { provider: 'local', cloudName: null, maxBytes: 5 * 1024 * 1024 };
  }
}

export async function fetchMediaAssetsApi(signal?: AbortSignal): Promise<MediaAsset[]> {
  const data = await cmsRequest<{ assets: MediaAsset[] }>('/api/media', {
    method: 'GET',
    signal,
  });
  return Array.isArray(data.assets) ? data.assets : [];
}

export async function uploadMediaFileApi(file: File): Promise<MediaAsset> {
  const config = await fetchMediaConfigApi();

  if (config.provider === 'cloudinary') {
    const signed = await cmsRequest<CloudinarySignatureResponse>('/api/media/signature', {
      method: 'POST',
    });

    const cloudForm = new FormData();
    cloudForm.append('file', file);
    cloudForm.append('api_key', signed.apiKey);
    cloudForm.append('timestamp', String(signed.timestamp));
    cloudForm.append('folder', signed.folder);
    cloudForm.append('signature', signed.signature);

    const cloudRes = await fetch(signed.uploadUrl, {
      method: 'POST',
      body: cloudForm,
    });
    if (!cloudRes.ok) {
      throw new Error('Gagal mengunggah gambar langsung ke Cloudinary.');
    }
    const cloudJson = (await cloudRes.json()) as {
      secure_url?: string;
      public_id?: string;
      format?: string;
      bytes?: number;
    };

    const registered = await cmsRequest<{ asset: MediaAsset }>('/api/media/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: file.name,
        secureUrl: cloudJson.secure_url,
        publicId: cloudJson.public_id,
        format: cloudJson.format,
        bytes: cloudJson.bytes ?? file.size,
      }),
    });
    return registered.asset;
  }

  const formData = new FormData();
  formData.append('file', file);

  const data = await cmsRequest<{ asset: MediaAsset }>('/api/media/upload', {
    method: 'POST',
    body: formData,
    timeoutMs: 30000,
  });
  return data.asset;
}

export async function updateMediaAssetApi(
  id: string,
  payload: { name: string },
): Promise<MediaAsset> {
  const data = await cmsRequest<{ asset: MediaAsset }>(`/api/media/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data.asset;
}

export async function deleteMediaAssetApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/media/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Posts API (Light List Projection + On-Demand Detail) ---
export async function fetchPostsApi(signal?: AbortSignal): Promise<PostItem[]> {
  const data = await cmsRequest<{ posts: PostItem[] }>('/api/posts', {
    method: 'GET',
    signal,
  });
  return Array.isArray(data.posts) ? data.posts : [];
}

export async function fetchPostByIdApi(id: string, signal?: AbortSignal): Promise<PostItem> {
  const data = await cmsRequest<{ post: PostItem }>(`/api/posts/${encodeURIComponent(id)}`, {
    method: 'GET',
    signal,
  });
  return data.post;
}

export async function createPostApi(
  payload: Omit<PostItem, 'id' | 'views' | 'updatedAt' | 'featuredImage' | 'featuredImageAlt'> & {
    featuredImage?: string | null;
    featuredImageAlt?: string | null;
  },
): Promise<PostItem> {
  const data = await cmsRequest<{ post: PostItem }>('/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data.post;
}

export async function updatePostApi(
  id: string,
  patch: Partial<Omit<PostItem, 'id' | 'featuredImage' | 'featuredImageAlt'>> & {
    featuredImage?: string | null;
    featuredImageAlt?: string | null;
  },
): Promise<PostItem> {
  const data = await cmsRequest<{ post: PostItem }>(`/api/posts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return data.post;
}

export async function deletePostApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Trash (Tempat Sampah) API ---
export interface TrashPayload {
  posts: (PostItem & { deletedAt?: string })[];
  orders: (OrderItem & { deletedAt?: string })[];
  services: (ServiceItem & { deletedAt?: string })[];
  media: (MediaAsset & { deletedAt?: string })[];
  tags: (TagItem & { deletedAt?: string })[];
}

export async function fetchTrashApi(): Promise<TrashPayload> {
  const data = await cmsRequest<TrashPayload>('/api/trash', {
    method: 'GET',
  });
  return {
    posts: Array.isArray(data.posts) ? data.posts : [],
    orders: Array.isArray(data.orders) ? data.orders : [],
    services: Array.isArray(data.services) ? data.services : [],
    media: Array.isArray(data.media) ? data.media : [],
    tags: Array.isArray(data.tags) ? data.tags : [],
  };
}

export async function restorePostApi(id: string): Promise<PostItem> {
  const data = await cmsRequest<{ ok: boolean; post: PostItem }>(
    `/api/trash/posts/${encodeURIComponent(id)}/restore`,
    { method: 'POST' },
  );
  return data.post;
}

export async function permanentDeletePostApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/trash/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function restoreOrderApi(id: string): Promise<OrderItem> {
  const data = await cmsRequest<{ ok: boolean; order: OrderItem }>(
    `/api/trash/orders/${encodeURIComponent(id)}/restore`,
    { method: 'POST' },
  );
  return data.order;
}

export async function permanentDeleteOrderApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/trash/orders/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function restoreServiceApi(id: string): Promise<ServiceItem> {
  const data = await cmsRequest<{ ok: boolean; service: ServiceItem }>(
    `/api/trash/services/${encodeURIComponent(id)}/restore`,
    { method: 'POST' },
  );
  return data.service;
}

export async function permanentDeleteServiceApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/trash/services/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function restoreMediaApi(id: string): Promise<MediaAsset> {
  const data = await cmsRequest<{ ok: boolean; asset: MediaAsset }>(
    `/api/trash/media/${encodeURIComponent(id)}/restore`,
    { method: 'POST' },
  );
  return data.asset;
}

export async function permanentDeleteMediaApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/trash/media/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function restoreTagApi(id: string): Promise<TagItem> {
  const data = await cmsRequest<{ ok: boolean; tag: TagItem }>(
    `/api/trash/tags/${encodeURIComponent(id)}/restore`,
    { method: 'POST' },
  );
  return data.tag;
}

export async function permanentDeleteTagApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/trash/tags/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function emptyTrashApi(): Promise<void> {
  await cmsRequest<{ ok: boolean }>('/api/trash/empty', {
    method: 'DELETE',
  });
}

// --- Services (Katalog Jasa) API ---
export async function fetchServicesApi(): Promise<ServiceItem[]> {
  const data = await cmsRequest<{ services: ServiceItem[] }>('/api/services', {
    method: 'GET',
  });
  return Array.isArray(data.services) ? data.services : [];
}

export async function createServiceApi(
  payload: Omit<ServiceItem, 'id' | 'updatedAt' | 'updatedAtIso'>,
): Promise<ServiceItem> {
  const data = await cmsRequest<{ service: ServiceItem }>('/api/services', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data.service;
}

export async function updateServiceApi(
  id: string,
  payload: Partial<Omit<ServiceItem, 'id' | 'updatedAt' | 'updatedAtIso'>>,
): Promise<ServiceItem> {
  const data = await cmsRequest<{ service: ServiceItem }>(
    `/api/services/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return data.service;
}

export async function deleteServiceApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/services/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Orders & Transactions (Pesanan & Transaksi) API ---
export async function fetchOrdersApi(): Promise<OrderItem[]> {
  const data = await cmsRequest<{ orders: OrderItem[] }>('/api/orders', {
    method: 'GET',
  });
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function createOrderApi(
  payload: Omit<OrderItem, 'id' | 'invoiceNumber' | 'createdAt' | 'updatedAt' | 'updatedAtIso'>,
): Promise<OrderItem> {
  const data = await cmsRequest<{ order: OrderItem }>('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data.order;
}

export async function updateOrderApi(
  id: string,
  payload: Partial<Omit<OrderItem, 'id' | 'invoiceNumber' | 'createdAt' | 'updatedAt' | 'updatedAtIso'>>,
): Promise<OrderItem> {
  const data = await cmsRequest<{ order: OrderItem }>(`/api/orders/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data.order;
}

export async function deleteOrderApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/orders/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Tags (Kategori) API ---
export async function fetchTagsApi(): Promise<TagItem[]> {
  const data = await cmsRequest<{ tags: TagItem[] }>('/api/tags', {
    method: 'GET',
  });
  return Array.isArray(data.tags) ? data.tags : [];
}

export async function createTagApi(payload: Omit<TagItem, 'id'>): Promise<TagItem> {
  const data = await cmsRequest<{ tag: TagItem }>('/api/tags', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data.tag;
}

export async function updateTagApi(
  id: string,
  patch: Partial<Omit<TagItem, 'id'>>,
): Promise<{ tag: TagItem; updatedPostsCount: number }> {
  return cmsRequest<{ tag: TagItem; updatedPostsCount: number }>(
    `/api/tags/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
}

export async function deleteTagApi(
  id: string,
): Promise<{ ok: boolean; reassignedPostsCount: number; fallbackTag: string }> {
  return cmsRequest<{ ok: boolean; reassignedPostsCount: number; fallbackTag: string }>(
    `/api/tags/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}

// --- App Settings (Invoice & Cloudflare D1 Backup) API ---
export async function fetchSettingsApi(): Promise<SettingsResponsePayload> {
  return cmsRequest<SettingsResponsePayload>('/api/settings', { method: 'GET' });
}

export async function updateInvoiceSettingsApi(
  payload: InvoiceSettings,
): Promise<SettingsResponsePayload> {
  return cmsRequest<SettingsResponsePayload>('/api/settings/invoice', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function updateCloudflareSettingsApi(
  payload: Omit<CloudflareBackupSettings, 'lastBackupAt'>,
): Promise<SettingsResponsePayload> {
  return cmsRequest<SettingsResponsePayload>('/api/settings/cloudflare', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

async function triggerAuthenticatedDownload(
  url: string,
  fallbackFilename: string,
): Promise<string> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 30000);

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: activeCsrfToken ? { 'x-csrf-token': activeCsrfToken } : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut) {
      throw new ApiError('Unduhan melebihi batas waktu. Silakan coba lagi.', {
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
        : 'Tidak dapat terhubung ke server untuk mengunduh file.',
      {
        status: 0,
        code: 'NETWORK_ERROR',
        isNetworkError: true,
        cause: err,
      },
    );
  } finally {
    window.clearTimeout(timer);
  }

  if (!res.ok) {
    let message = defaultStatusMessage(res.status);
    try {
      const json = (await res.json()) as { error?: string };
      if (json?.error && json.error.trim()) message = json.error.trim();
    } catch {
      // ignore non-json error body
    }
    const apiErr = new ApiError(message, { status: res.status });
    if (res.status === 401) {
      notifyUnauthorizedError(apiErr);
    }
    throw apiErr;
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match?.[1]?.trim() || fallbackFilename;

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  return filename;
}

export async function downloadDatabaseBackupApi(
  format: 'json' | 'sql',
  includeTrash: boolean,
): Promise<string> {
  const stamp = new Date().toISOString().slice(0, 10);
  const ext = format === 'sql' ? 'sql' : 'json';
  const qs = new URLSearchParams({
    format,
    includeTrash: includeTrash ? '1' : '0',
  });
  return triggerAuthenticatedDownload(
    `/api/settings/backup/export?${qs.toString()}`,
    `mydashboard-backup-${stamp}.${ext}`,
  );
}

export async function restoreDatabaseBackupApi(
  rawJsonText: string,
): Promise<SettingsResponsePayload & { ok: boolean }> {
  return cmsRequest<SettingsResponsePayload & { ok: boolean }>('/api/settings/backup/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: rawJsonText,
    timeoutMs: 30000,
  });
}

