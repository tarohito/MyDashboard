import type { PageItem, PostItem, TagItem } from '../data/dashboardStore';
import type { MediaAsset } from '../data/mediaLibrary';
import { apiFetchJson, type ApiFetchOptions } from './apiError';

let activeCsrfToken = '';

export function setCmsCsrfToken(token: string) {
  activeCsrfToken = token || '';
}

export function getCmsCsrfToken(): string {
  return activeCsrfToken;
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
  payload: Omit<PostItem, 'id' | 'views' | 'updatedAt'>,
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
  patch: Partial<Omit<PostItem, 'id'>>,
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
  pages: (PageItem & { deletedAt?: string })[];
  media: (MediaAsset & { deletedAt?: string })[];
  tags: (TagItem & { deletedAt?: string })[];
}

export async function fetchTrashApi(): Promise<TrashPayload> {
  const data = await cmsRequest<TrashPayload>('/api/trash', {
    method: 'GET',
  });
  return {
    posts: Array.isArray(data.posts) ? data.posts : [],
    pages: Array.isArray(data.pages) ? data.pages : [],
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

export async function restorePageApi(id: string): Promise<PageItem> {
  const data = await cmsRequest<{ ok: boolean; page: PageItem }>(
    `/api/trash/pages/${encodeURIComponent(id)}/restore`,
    { method: 'POST' },
  );
  return data.page;
}

export async function permanentDeletePageApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/trash/pages/${encodeURIComponent(id)}`, {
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

// --- Pages (Halaman) API ---
export async function fetchPagesApi(): Promise<PageItem[]> {
  const data = await cmsRequest<{ pages: PageItem[] }>('/api/pages', {
    method: 'GET',
  });
  return Array.isArray(data.pages) ? data.pages : [];
}

export async function createPageApi(
  payload: Omit<PageItem, 'id' | 'updatedAt'>,
): Promise<PageItem> {
  const data = await cmsRequest<{ page: PageItem }>('/api/pages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data.page;
}

export async function updatePageApi(
  id: string,
  payload: Partial<Omit<PageItem, 'id' | 'updatedAt'>>,
): Promise<PageItem> {
  const data = await cmsRequest<{ page: PageItem }>(`/api/pages/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return data.page;
}

export async function deletePageApi(id: string): Promise<void> {
  await cmsRequest<{ ok: boolean }>(`/api/pages/${encodeURIComponent(id)}`, {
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
