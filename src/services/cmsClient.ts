import type { PostItem } from '../data/dashboardStore';
import type { MediaAsset } from '../data/mediaLibrary';

let activeCsrfToken = '';

export function setCmsCsrfToken(token: string) {
  activeCsrfToken = token || '';
}

export function getCmsCsrfToken(): string {
  return activeCsrfToken;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      (data && typeof data.error === 'string' && data.error) ||
        `Permintaan gagal (${res.status})`,
    );
  }
  return data as T;
}

// --- Media API ---
export async function fetchMediaAssetsApi(): Promise<MediaAsset[]> {
  const res = await fetch('/api/media', {
    method: 'GET',
    credentials: 'include',
  });
  const data = await parseJsonOrThrow<{ assets: MediaAsset[] }>(res);
  return Array.isArray(data.assets) ? data.assets : [];
}

export async function uploadMediaFileApi(file: File): Promise<MediaAsset> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch('/api/media/upload', {
    method: 'POST',
    credentials: 'include',
    headers: activeCsrfToken ? { 'x-csrf-token': activeCsrfToken } : undefined,
    body: formData,
  });
  const data = await parseJsonOrThrow<{ asset: MediaAsset }>(res);
  return data.asset;
}

export async function deleteMediaAssetApi(id: string): Promise<void> {
  const res = await fetch(`/api/media/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: activeCsrfToken ? { 'x-csrf-token': activeCsrfToken } : undefined,
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}

// --- Posts API ---
export async function fetchPostsApi(): Promise<PostItem[]> {
  const res = await fetch('/api/posts', {
    method: 'GET',
    credentials: 'include',
  });
  const data = await parseJsonOrThrow<{ posts: PostItem[] }>(res);
  return Array.isArray(data.posts) ? data.posts : [];
}

export async function createPostApi(
  payload: Omit<PostItem, 'id' | 'views' | 'updatedAt'>,
): Promise<PostItem> {
  const res = await fetch('/api/posts', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(activeCsrfToken ? { 'x-csrf-token': activeCsrfToken } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ post: PostItem }>(res);
  return data.post;
}

export async function updatePostApi(
  id: string,
  patch: Partial<Omit<PostItem, 'id'>>,
): Promise<PostItem> {
  const res = await fetch(`/api/posts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(activeCsrfToken ? { 'x-csrf-token': activeCsrfToken } : {}),
    },
    body: JSON.stringify(patch),
  });
  const data = await parseJsonOrThrow<{ post: PostItem }>(res);
  return data.post;
}

export async function deletePostApi(id: string): Promise<void> {
  const res = await fetch(`/api/posts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: activeCsrfToken ? { 'x-csrf-token': activeCsrfToken } : undefined,
  });
  await parseJsonOrThrow<{ ok: boolean }>(res);
}
