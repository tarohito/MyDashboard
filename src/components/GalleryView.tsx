import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onMount,
  type Component,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import {
  clearMediaError,
  deleteMediaAsset,
  getOptimizedImageUrl,
  mediaAssets,
  mediaError,
  mediaUploading,
  syncMediaLibrary,
  uploadMediaFile,
  type MediaAsset,
  type MediaFileType,
} from '../data/mediaLibrary';
import { notifyWarning } from '../data/errorStore';
import type { UserRole } from '../services/authClient';
import { ActionMenu } from './ActionMenu';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import { CheckIcon, CloseIcon, SearchIcon, TrashIcon } from './Icons';
import { Pagination } from './Pagination';
import { SelectDropdown, type SelectOption } from './SelectDropdown';

interface GalleryViewProps {
  userRole: UserRole;
  uploadTrigger?: number;
}

type TypeFilter = 'ALL' | MediaFileType;
type ViewMode = 'grid' | 'list';

const TYPE_OPTIONS: SelectOption<TypeFilter>[] = [
  { value: 'ALL', label: 'Semua tipe' },
  { value: 'JPEG', label: 'JPEG' },
  { value: 'PNG', label: 'PNG' },
  { value: 'WEBP', label: 'WEBP' },
  { value: 'SVG', label: 'SVG' },
];

export const GalleryView: Component<GalleryViewProps> = (props) => {
  let fileInputRef: HTMLInputElement | undefined;

  const [searchQuery, setSearchQuery] = createSignal('');
  const [typeFilter, setTypeFilter] = createSignal<TypeFilter>('ALL');
  const [viewMode, setViewMode] = createSignal<ViewMode>('grid');
  const [page, setPage] = createSignal(1);
  const [pageSize, setPageSize] = createSignal(12);
  const [dragging, setDragging] = createSignal(false);
  const [copiedId, setCopiedId] = createSignal<string | null>(null);
  const [previewAsset, setPreviewAsset] = createSignal<MediaAsset | null>(null);
  const [pendingDelete, setPendingDelete] = createSignal<MediaAsset | null>(null);
  const [deleting, setDeleting] = createSignal(false);

  const canDeleteMedia = () =>
    props.userRole === 'Owner' || props.userRole === 'Admin' || props.userRole === 'Editor';

  onMount(() => {
    clearMediaError();
    void syncMediaLibrary();
  });

  const filteredAssets = createMemo(() => {
    const q = searchQuery().trim().toLowerCase();
    const t = typeFilter();
    return mediaAssets().filter((item) => {
      if (t !== 'ALL' && item.type !== t) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  createEffect(() => {
    searchQuery();
    typeFilter();
    setPage(1);
  });

  const paginatedAssets = createMemo(() => {
    const list = filteredAssets();
    const size = pageSize();
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const current = Math.min(page(), totalPages);
    const start = (current - 1) * size;
    return list.slice(start, start + size);
  });

  const handleUploadFiles = async (files: FileList | null | undefined) => {
    if (!files || files.length === 0) return;
    const allFiles = Array.from(files);
    const imageFiles = allFiles.filter((f) => f.type.startsWith('image/'));
    const skippedCount = allFiles.length - imageFiles.length;
    if (skippedCount > 0) {
      notifyWarning(
        `${skippedCount} file dilewati karena bukan format gambar yang didukung.`,
        { title: 'File Tidak Didukung' },
      );
    }
    for (const file of imageFiles) {
      await uploadMediaFile(file);
    }
  };

  const handleCopyUrl = (asset: MediaAsset) => {
    const absoluteUrl = asset.url.startsWith('/')
      ? `${window.location.origin}${asset.url}`
      : asset.url;
    if (!navigator.clipboard) {
      notifyWarning('Browser tidak mendukung penyalinan otomatis ke clipboard.');
      return;
    }
    navigator.clipboard
      .writeText(absoluteUrl)
      .then(() => {
        setCopiedId(asset.id);
        window.setTimeout(() => {
          if (copiedId() === asset.id) setCopiedId(null);
        }, 1800);
      })
      .catch((err) => {
        notifyWarning(
          err instanceof Error ? err.message : 'Gagal menyalin tautan gambar ke clipboard.',
          { title: 'Gagal Menyalin' },
        );
      });
  };

  const handleConfirmDelete = async () => {
    const target = pendingDelete();
    if (!target) return;
    setDeleting(true);
    const ok = await deleteMediaAsset(target.id);
    setDeleting(false);
    if (ok) {
      if (previewAsset()?.id === target.id) setPreviewAsset(null);
      setPendingDelete(null);
    }
  };

  return (
    <div
      class={`space-y-4 transition-colors ${dragging() ? 'ring-2 ring-[var(--brand-primary)] rounded-[var(--radius-card)] p-1' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void handleUploadFiles(e.dataTransfer?.files);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        class="hidden"
        onChange={(e) => {
          void handleUploadFiles(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />

      {/* Toolbar Card */}
      <div class="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-[var(--radius-card)] p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
            <label class="search-box !max-w-[320px]">
              <SearchIcon size={15} class="text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                class="search-box-input"
                placeholder="Cari nama file di galeri..."
                value={searchQuery()}
                onInput={(e) => setSearchQuery(e.currentTarget.value)}
              />
            </label>

            <div class="w-[152px] [&_.field-select-trigger]:!h-[38px]">
              <SelectDropdown
                value={typeFilter()}
                options={TYPE_OPTIONS}
                ariaLabel="Filter tipe gambar"
                onChange={setTypeFilter}
              />
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <div class="inline-flex items-center gap-0.5 h-[38px] p-[3px] rounded-[var(--radius-control)] bg-[var(--surface-subtle)]">
              <button
                type="button"
                class={`w-8 h-8 aspect-square rounded-[var(--radius-compact)] inline-flex items-center justify-center transition-colors cursor-pointer ${
                  viewMode() === 'grid'
                    ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
                aria-label="Tampilan grid"
                data-tooltip="Tampilan grid"
                onClick={() => setViewMode('grid')}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
              </button>
              <button
                type="button"
                class={`w-8 h-8 aspect-square rounded-[var(--radius-compact)] inline-flex items-center justify-center transition-colors cursor-pointer ${
                  viewMode() === 'list'
                    ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
                aria-label="Tampilan daftar"
                data-tooltip="Tampilan daftar"
                onClick={() => setViewMode('list')}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                  <line x1="8" y1="6" x2="21" y2="6" />
                  <line x1="8" y1="12" x2="21" y2="12" />
                  <line x1="8" y1="18" x2="21" y2="18" />
                  <circle cx="4" cy="6" r="1" fill="currentColor" />
                  <circle cx="4" cy="12" r="1" fill="currentColor" />
                  <circle cx="4" cy="18" r="1" fill="currentColor" />
                </svg>
              </button>
            </div>

            <button
              type="button"
              class="btn-primary disabled:opacity-55 disabled:pointer-events-none"
              disabled={mediaUploading()}
              onClick={() => fileInputRef?.click()}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span>{mediaUploading() ? 'Mengunggah...' : 'Unggah gambar'}</span>
            </button>
          </div>
        </div>

        <Show when={mediaError()}>
          {(err) => (
            <div class="px-3.5 py-2.5 rounded-[var(--radius-control)] bg-red-50 dark:bg-red-500/15 text-[13px] text-red-700 dark:text-red-300">
              {err()}
            </div>
          )}
        </Show>

        {/* Gallery Content */}
        <Show
          when={filteredAssets().length > 0}
          fallback={
            <EmptyState
              variant={searchQuery() || typeFilter() !== 'ALL' ? 'search' : 'posts'}
              title={
                searchQuery() || typeFilter() !== 'ALL'
                  ? 'Tidak ada gambar yang cocok'
                  : 'Galeri masih kosong'
              }
              description={
                searchQuery() || typeFilter() !== 'ALL'
                  ? 'Coba ubah kata kunci pencarian atau filter tipe gambar.'
                  : 'Unggah gambar pertama Anda untuk digunakan di artikel dan publikasi Anda.'
              }
              actionLabel={
                searchQuery() || typeFilter() !== 'ALL' ? 'Reset filter' : 'Unggah gambar'
              }
              onAction={() => {
                if (searchQuery() || typeFilter() !== 'ALL') {
                  setSearchQuery('');
                  setTypeFilter('ALL');
                } else {
                  fileInputRef?.click();
                }
              }}
            />
          }
        >
          <Show
            when={viewMode() === 'grid'}
            fallback={
              <div class="space-y-2">
                <For each={paginatedAssets()}>
                  {(asset) => (
                    <div class="flex items-center gap-3.5 p-2.5 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] hover:bg-[var(--menu-item-hover)] transition-colors">
                      <button
                        type="button"
                        class="flex items-center gap-3.5 flex-1 min-w-0 text-left cursor-pointer"
                        onClick={() => setPreviewAsset(asset)}
                      >
                        <img
                          src={getOptimizedImageUrl(asset.url, 240)}
                          alt={asset.name}
                          loading="lazy"
                          decoding="async"
                          class="w-14 h-10 rounded-[var(--radius-compact)] object-cover shrink-0 bg-[var(--surface-card)]"
                        />
                        <div class="min-w-0 flex-1">
                          <div class="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                            {asset.name}
                          </div>
                          <div class="text-[12px] text-[var(--text-muted)]">
                            {asset.type}
                            {asset.sizeLabel ? ` · ${asset.sizeLabel}` : ''}
                          </div>
                        </div>
                      </button>

                      <div class="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          class="subview-back-btn !h-8 !px-3 !text-[12px]"
                          onClick={() => handleCopyUrl(asset)}
                        >
                          {copiedId() === asset.id ? (
                            <>
                              <CheckIcon size={13} />
                              <span>Disalin</span>
                            </>
                          ) : (
                            <span>Salin URL</span>
                          )}
                        </button>

                        <ActionMenu
                          ariaLabel={`Aksi untuk ${asset.name}`}
                          items={[
                            {
                              label: 'Lihat detail',
                              onClick: () => setPreviewAsset(asset),
                            },
                            {
                              label: 'Salin URL',
                              onClick: () => handleCopyUrl(asset),
                            },
                            ...(canDeleteMedia()
                              ? [
                                  {
                                    label: 'Pindahkan ke sampah',
                                    icon: () => <TrashIcon size={15} />,
                                    danger: true,
                                    dividerBefore: true,
                                    onClick: () => setPendingDelete(asset),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </div>
                    </div>
                  )}
                </For>
              </div>
            }
          >
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              <For each={paginatedAssets()}>
                {(asset) => (
                  <div class="group rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden hover:border-[var(--border-strong)] transition-all">
                    <button
                      type="button"
                      class="block w-full aspect-[16/10] overflow-hidden bg-[var(--surface-subtle)] cursor-pointer"
                      onClick={() => setPreviewAsset(asset)}
                    >
                      <img
                        src={getOptimizedImageUrl(asset.url, 480)}
                        alt={asset.name}
                        loading="lazy"
                        decoding="async"
                        class="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    </button>

                    <div class="flex items-center justify-between gap-2 px-3 py-2.5">
                      <div class="min-w-0">
                        <div class="text-[13px] font-medium text-[var(--text-primary)] truncate">
                          {asset.name}
                        </div>
                        <div class="flex items-center gap-1.5 mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                          <span class="px-1.5 py-0.5 rounded-[var(--radius-badge)] bg-[var(--surface-subtle)] text-[10px] font-semibold">
                            {asset.type}
                          </span>
                          <Show when={asset.sizeLabel}>
                            <span>{asset.sizeLabel}</span>
                          </Show>
                        </div>
                      </div>

                      <ActionMenu
                        ariaLabel={`Aksi untuk ${asset.name}`}
                        items={[
                          {
                            label: 'Lihat detail',
                            onClick: () => setPreviewAsset(asset),
                          },
                          {
                            label: copiedId() === asset.id ? 'URL disalin!' : 'Salin URL',
                            onClick: () => handleCopyUrl(asset),
                          },
                          ...(canDeleteMedia()
                            ? [
                                {
                                  label: 'Pindahkan ke sampah',
                                  icon: () => <TrashIcon size={15} />,
                                  danger: true,
                                  dividerBefore: true,
                                  onClick: () => setPendingDelete(asset),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>

          <Pagination
            page={page()}
            pageSize={pageSize()}
            totalItems={filteredAssets().length}
            itemLabel="gambar"
            pageSizeOptions={[12, 24, 48]}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </Show>
      </div>

      {/* Preview Detail Modal */}
      <Show when={previewAsset()}>
        {(asset) => (
          <Portal>
            <div
              class="modal-backdrop"
              role="dialog"
              aria-modal="true"
              aria-labelledby="gallery-preview-title"
              onClick={() => setPreviewAsset(null)}
            >
              <div
                class="modal-card !max-w-[640px]"
                onClick={(e) => e.stopPropagation()}
              >
                <div class="modal-header">
                  <h2 id="gallery-preview-title" class="modal-title truncate">
                    {asset().name}
                  </h2>
                  <button
                    type="button"
                    class="modal-close"
                    aria-label="Tutup pratinjau"
                    onClick={() => setPreviewAsset(null)}
                  >
                    <CloseIcon size={17} />
                  </button>
                </div>

                <div class="rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] p-3 flex items-center justify-center mb-4">
                  <img
                    src={asset().url}
                    alt={asset().name}
                    class="max-h-[360px] max-w-full rounded-[var(--radius-compact)] object-contain"
                  />
                </div>

                <div class="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[var(--text-secondary)] mb-5">
                  <span>
                    Tipe: <strong class="text-[var(--text-primary)]">{asset().type}</strong>
                    {asset().sizeLabel ? ` · Ukuran: ${asset().sizeLabel}` : ''}
                  </span>
                  <span class="font-mono text-[11.5px] text-[var(--text-muted)] truncate max-w-[300px]">
                    {asset().url}
                  </span>
                </div>

                <div class="modal-actions">
                  <Show when={canDeleteMedia()}>
                    <button
                      type="button"
                      class="btn-danger-soft"
                      onClick={() => setPendingDelete(asset())}
                    >
                      <TrashIcon size={15} />
                      <span>Pindahkan ke sampah</span>
                    </button>
                  </Show>
                  <button
                    type="button"
                    class="subview-back-btn"
                    onClick={() => handleCopyUrl(asset())}
                  >
                    {copiedId() === asset().id ? 'URL disalin!' : 'Salin URL'}
                  </button>
                  <button
                    type="button"
                    class="btn-primary"
                    onClick={() => setPreviewAsset(null)}
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </Portal>
        )}
      </Show>

      {/* Move to Trash Confirmation Modal */}
      <ConfirmModal
        open={Boolean(pendingDelete())}
        title="Pindahkan gambar ke sampah?"
        description={
          <>
            Gambar{' '}
            <strong class="font-semibold text-[var(--text-primary)] break-words">
              {pendingDelete()?.name ?? ''}
            </strong>{' '}
            akan dipindahkan ke Tempat Sampah dan masih dapat dipulihkan.
          </>
        }
        confirmLabel="Pindahkan"
        busyLabel="Memindahkan..."
        busy={deleting()}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
