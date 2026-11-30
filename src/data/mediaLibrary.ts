import { createSignal } from 'solid-js';
import {
  deleteMediaAssetApi,
  fetchMediaAssetsApi,
  uploadMediaFileApi,
} from '../services/cmsClient';

export type MediaFileType = 'JPEG' | 'PNG' | 'WEBP' | 'SVG';

export interface MediaAsset {
  id: string;
  name: string;
  url: string;
  storedName?: string;
  type: MediaFileType;
  sizeLabel?: string;
  addedAt: number;
  deletedAt?: string;
}

const [mediaAssets, setMediaAssets] = createSignal<MediaAsset[]>([]);
const [mediaLoading, setMediaLoading] = createSignal(false);
const [mediaUploading, setMediaUploading] = createSignal(false);
const [mediaError, setMediaError] = createSignal<string | null>(null);

export function inferMediaType(filename: string, mime?: string): MediaFileType {
  const lower = `${filename} ${mime ?? ''}`.toLowerCase();
  if (lower.includes('png')) return 'PNG';
  if (lower.includes('webp')) return 'WEBP';
  if (lower.includes('svg')) return 'SVG';
  return 'JPEG';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function syncMediaLibrary(): Promise<void> {
  setMediaLoading(true);
  setMediaError(null);
  try {
    const assets = await fetchMediaAssetsApi();
    setMediaAssets(assets);
  } catch (err) {
    setMediaError(err instanceof Error ? err.message : 'Gagal memuat pustaka media.');
  } finally {
    setMediaLoading(false);
  }
}

export async function uploadMediaFile(file: File): Promise<MediaAsset | null> {
  setMediaUploading(true);
  setMediaError(null);
  try {
    const uploaded = await uploadMediaFileApi(file);
    setMediaAssets((prev) => [uploaded, ...prev.filter((a) => a.id !== uploaded.id)]);
    return uploaded;
  } catch (err) {
    setMediaError(err instanceof Error ? err.message : 'Gagal mengunggah gambar.');
    return null;
  } finally {
    setMediaUploading(false);
  }
}

export async function deleteMediaAsset(id: string): Promise<boolean> {
  setMediaError(null);
  try {
    await deleteMediaAssetApi(id);
    setMediaAssets((prev) => prev.filter((a) => a.id !== id));
    return true;
  } catch (err) {
    setMediaError(err instanceof Error ? err.message : 'Gagal menghapus gambar.');
    return false;
  }
}

export function clearMediaError() {
  setMediaError(null);
}

export { mediaAssets, mediaError, mediaLoading, mediaUploading };
