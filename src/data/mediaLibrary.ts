import { createSignal } from 'solid-js';
import { ApiError, getErrorMessage } from '../services/apiError';
import {
  deleteMediaAssetApi,
  fetchMediaAssetsApi,
  updateMediaAssetApi,
  uploadMediaFileApi,
} from '../services/cmsClient';
import { notifyError, notifySuccess } from './errorStore';

export type MediaFileType = 'JPEG' | 'PNG' | 'WEBP' | 'SVG';

export interface MediaAsset {
  id: string;
  name: string;
  url: string;
  storedName?: string;
  publicId?: string;
  provider?: 'cloudinary' | 'local';
  type: MediaFileType;
  sizeLabel?: string;
  addedAt: number;
  deletedAt?: string;
}

const [mediaAssets, setMediaAssets] = createSignal<MediaAsset[]>([]);
const [mediaLoading, setMediaLoading] = createSignal(false);
const [mediaUploading, setMediaUploading] = createSignal(false);
const [mediaError, setMediaError] = createSignal<string | null>(null);

export const MAX_MEDIA_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_RASTER_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif)$/i;

export function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime) {
    return ALLOWED_RASTER_MIMES.has(mime);
  }
  return IMAGE_EXT_REGEX.test(file.name || '');
}

/**
 * Automatically injects Cloudinary responsive delivery transforms (f_auto, q_auto, w_*)
 * without touching non-Cloudinary URLs.
 */
export function getOptimizedImageUrl(url: string, width = 480): string {
  if (!url) return url;
  if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(url)) {
    const marker = '/image/upload/';
    const idx = url.indexOf(marker);
    if (idx !== -1) {
      const rest = url.slice(idx + marker.length);
      if (rest.startsWith('f_auto')) return url;
      return `${url.slice(0, idx + marker.length)}f_auto,q_auto,w_${width},c_limit/${rest}`;
    }
  }
  return url;
}

export async function syncMediaLibrary(): Promise<void> {
  setMediaLoading(true);
  setMediaError(null);
  try {
    const assets = await fetchMediaAssetsApi();
    setMediaAssets(assets);
  } catch (err) {
    const message = getErrorMessage(err, 'Gagal memuat pustaka media.');
    setMediaError(message);
    if (!(err instanceof ApiError && err.isUnauthorized)) {
      notifyError(message, { title: 'Gagal Memuat Galeri' });
    }
  } finally {
    setMediaLoading(false);
  }
}

export async function uploadMediaFile(file: File): Promise<MediaAsset | null> {
  if (!isSupportedImageFile(file)) {
    const message = `File "${file.name}" bukan gambar yang didukung.`;
    setMediaError(message);
    notifyError(message, { title: 'Format File Tidak Didukung' });
    return null;
  }
  if (file.size === 0) {
    const message = `File "${file.name}" kosong dan tidak dapat diunggah.`;
    setMediaError(message);
    notifyError(message, { title: 'File Kosong' });
    return null;
  }
  if (file.size > MAX_MEDIA_UPLOAD_BYTES) {
    const message = `Ukuran "${file.name}" melebihi batas maksimal 5 MB.`;
    setMediaError(message);
    notifyError(message, { title: 'Ukuran File Terlalu Besar' });
    return null;
  }

  setMediaUploading(true);
  setMediaError(null);
  try {
    const uploaded = await uploadMediaFileApi(file);
    setMediaAssets((prev) => [uploaded, ...prev.filter((a) => a.id !== uploaded.id)]);
    notifySuccess(`Gambar "${uploaded.name}" berhasil diunggah.`, {
      title: 'Unggah Berhasil',
    });
    return uploaded;
  } catch (err) {
    const message = getErrorMessage(err, 'Gagal mengunggah gambar.');
    setMediaError(message);
    if (!(err instanceof ApiError && err.isUnauthorized)) {
      notifyError(message, { title: 'Unggah Gambar Gagal' });
    }
    return null;
  } finally {
    setMediaUploading(false);
  }
}

export async function renameMediaAsset(id: string, name: string): Promise<MediaAsset | null> {
  const prevSnapshot = mediaAssets();
  const cleanName = name.trim();
  setMediaError(null);
  setMediaAssets((prev) => prev.map((a) => (a.id === id ? { ...a, name: cleanName } : a)));
  try {
    const updated = await updateMediaAssetApi(id, { name: cleanName });
    setMediaAssets((prev) => prev.map((a) => (a.id === id ? updated : a)));
    notifySuccess(`Nama gambar berhasil diubah menjadi "${updated.name}".`, {
      title: 'Media Diperbarui',
    });
    return updated;
  } catch (err) {
    setMediaAssets(prevSnapshot);
    const message = getErrorMessage(err, 'Gagal mengubah nama gambar.');
    setMediaError(message);
    if (!(err instanceof ApiError && err.isUnauthorized)) {
      notifyError(message, { title: 'Gagal Memperbarui Media' });
    }
    return null;
  }
}

export async function deleteMediaAsset(id: string): Promise<boolean> {
  setMediaError(null);
  const existing = mediaAssets().find((a) => a.id === id);
  try {
    await deleteMediaAssetApi(id);
    setMediaAssets((prev) => prev.filter((a) => a.id !== id));
    notifySuccess(
      existing
        ? `Gambar "${existing.name}" dipindahkan ke Tempat Sampah.`
        : 'Gambar dipindahkan ke Tempat Sampah.',
      { title: 'Dipindahkan ke Sampah' },
    );
    return true;
  } catch (err) {
    const message = getErrorMessage(err, 'Gagal memindahkan gambar ke Tempat Sampah.');
    setMediaError(message);
    if (!(err instanceof ApiError && err.isUnauthorized)) {
      notifyError(message, { title: 'Gagal Memindahkan Gambar' });
    }
    return false;
  }
}

export function clearMediaError() {
  setMediaError(null);
}

export { mediaAssets, mediaError, mediaLoading, mediaUploading };
