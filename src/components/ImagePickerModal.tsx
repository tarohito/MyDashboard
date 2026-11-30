import { For, Show, createEffect, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import { Portal } from 'solid-js/web';
import {
  clearMediaError,
  mediaAssets,
  mediaError,
  mediaUploading,
  syncMediaLibrary,
  uploadMediaFile,
  type MediaAsset,
  type MediaFileType,
} from '../data/mediaLibrary';
import { CheckIcon, CloseIcon, SearchIcon } from './Icons';
import { SelectDropdown, type SelectOption } from './SelectDropdown';

export interface ImagePickerSelection {
  url: string;
  alt: string;
  name: string;
}

interface ImagePickerModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
  initialUrl?: string;
  onSelect: (selection: ImagePickerSelection) => void;
  onClose: () => void;
}

type ModalTab = 'library' | 'url';
type ViewMode = 'grid' | 'list';
type TypeFilter = 'ALL' | MediaFileType;

const TYPE_OPTIONS: SelectOption<TypeFilter>[] = [
  { value: 'ALL', label: 'Semua tipe' },
  { value: 'JPEG', label: 'JPEG' },
  { value: 'PNG', label: 'PNG' },
  { value: 'WEBP', label: 'WEBP' },
  { value: 'SVG', label: 'SVG' },
];

const PAGE_SIZE = 8;

export const ImagePickerModal: Component<ImagePickerModalProps> = (props) => {
  let fileInputRef: HTMLInputElement | undefined;

  const [activeTab, setActiveTab] = createSignal<ModalTab>('library');
  const [viewMode, setViewMode] = createSignal<ViewMode>('grid');
  const [searchQuery, setSearchQuery] = createSignal('');
  const [typeFilter, setTypeFilter] = createSignal<TypeFilter>('ALL');
  const [page, setPage] = createSignal(1);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [draggingFiles, setDraggingFiles] = createSignal(false);

  // "Dari URL" tab state
  const [urlInput, setUrlInput] = createSignal('');
  const [urlAltInput, setUrlAltInput] = createSignal('');
  const [urlPreviewError, setUrlPreviewError] = createSignal(false);

  // Sync state & hydrate from backend when modal opens
  createEffect(() => {
    if (!props.open) return;
    setActiveTab('library');
    setSearchQuery('');
    setTypeFilter('ALL');
    setPage(1);
    setUrlPreviewError(false);
    clearMediaError();
    void syncMediaLibrary();

    if (props.initialUrl) {
      const matched = mediaAssets().find((item) => item.url === props.initialUrl);
      if (matched) {
        setSelectedId(matched.id);
        setUrlInput('');
      } else {
        setSelectedId(null);
        setUrlInput(props.initialUrl);
      }
    } else {
      setSelectedId(null);
      setUrlInput('');
    }
    setUrlAltInput('');
  });

  // Escape to close
  createEffect(() => {
    if (!props.open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        props.onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    onCleanup(() => document.removeEventListener('keydown', handleKeyDown));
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

  const totalPages = createMemo(() => Math.max(1, Math.ceil(filteredAssets().length / PAGE_SIZE)));

  createEffect(() => {
    const maxP = totalPages();
    if (page() > maxP) setPage(maxP);
  });

  const pagedAssets = createMemo(() => {
    const start = (page() - 1) * PAGE_SIZE;
    return filteredAssets().slice(start, start + PAGE_SIZE);
  });

  const rangeStart = () => (filteredAssets().length === 0 ? 0 : (page() - 1) * PAGE_SIZE + 1);
  const rangeEnd = () => Math.min(page() * PAGE_SIZE, filteredAssets().length);

  const selectedAsset = createMemo<MediaAsset | undefined>(() =>
    mediaAssets().find((a) => a.id === selectedId()),
  );

  const normalizedExternalUrl = createMemo(() => {
    const raw = urlInput().trim();
    if (!raw) return '';
    if (/^(https?:\/\/|data:image\/)/i.test(raw)) return raw;
    if (/^[a-z0-9.-]+\.[a-z]{2,}\/.+/i.test(raw)) return `https://${raw}`;
    return '';
  });

  const canConfirm = createMemo(() => {
    if (activeTab() === 'library') return Boolean(selectedAsset());
    return Boolean(normalizedExternalUrl()) && !urlPreviewError();
  });

  const handleUploadFiles = async (files: FileList | null | undefined) => {
    if (!files || files.length === 0) return;
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    let firstUploaded: MediaAsset | null = null;
    for (const file of imageFiles) {
      const uploaded = await uploadMediaFile(file);
      if (uploaded && !firstUploaded) {
        firstUploaded = uploaded;
      }
    }

    if (firstUploaded) {
      setActiveTab('library');
      setSearchQuery('');
      setTypeFilter('ALL');
      setPage(1);
      setSelectedId(firstUploaded.id);
    }
  };

  const confirmSelection = () => {
    if (activeTab() === 'library') {
      const item = selectedAsset();
      if (!item) return;
      const cleanAlt = item.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      props.onSelect({ url: item.url, alt: cleanAlt, name: item.name });
      props.onClose();
      return;
    }

    const url = normalizedExternalUrl();
    if (!url || urlPreviewError()) return;
    const fileName = url.split('/').pop()?.split('?')[0] || 'gambar-url';
    props.onSelect({
      url,
      alt: urlAltInput().trim() || fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
      name: fileName,
    });
    props.onClose();
  };

  return (
    <Show when={props.open}>
      <Portal>
        <div
          class="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="image-picker-modal-title"
          onClick={props.onClose}
        >
          <div
            class={`modal-card !max-w-[880px] !max-h-[86vh] flex flex-col transition-colors ${
              draggingFiles() ? 'ring-2 ring-[var(--brand-primary)]' : ''
            }`}
            onClick={(e) => e.stopPropagation()}
            onDragOver={(e) => {
              e.preventDefault();
              setDraggingFiles(true);
            }}
            onDragLeave={() => setDraggingFiles(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDraggingFiles(false);
              handleUploadFiles(e.dataTransfer?.files);
            }}
          >
            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              class="hidden"
              onChange={(e) => {
                handleUploadFiles(e.currentTarget.files);
                e.currentTarget.value = '';
              }}
            />

            {/* Header */}
            <div class="modal-header !items-start">
              <div class="min-w-0">
                <h2 id="image-picker-modal-title" class="modal-title">
                  {props.title ?? 'Pilih Gambar Utama'}
                </h2>
                <p class="mt-1 text-[13px] text-[var(--text-muted)]">
                  {props.subtitle ?? 'Pilih gambar dari pustaka media atau unggah file baru.'}
                </p>
              </div>

              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal gambar"
                onClick={props.onClose}
              >
                <CloseIcon size={17} />
              </button>
            </div>

            {/* Top Tab & Upload Bar */}
            <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div
                class="inline-flex items-center gap-1 p-1 rounded-[var(--radius-control)] bg-[var(--surface-subtle)]"
                role="tablist"
                aria-label="Sumber gambar"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab() === 'library'}
                  class={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[var(--radius-compact)] text-[13px] font-medium transition-colors cursor-pointer ${
                    activeTab() === 'library'
                      ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  onClick={() => setActiveTab('library')}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="m21 15-5-5L5 21" />
                  </svg>
                  <span>Pustaka</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab() === 'url'}
                  class={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[var(--radius-compact)] text-[13px] font-medium transition-colors cursor-pointer ${
                    activeTab() === 'url'
                      ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  onClick={() => setActiveTab('url')}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                  </svg>
                  <span>Dari URL</span>
                </button>
              </div>

              <button
                type="button"
                class="subview-back-btn disabled:opacity-55 disabled:pointer-events-none"
                disabled={mediaUploading()}
                onClick={() => fileInputRef?.click()}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <span>{mediaUploading() ? 'Mengunggah...' : 'Unggah file'}</span>
              </button>
            </div>

            <Show when={mediaError()}>
              {(err) => (
                <div class="mb-3 px-3 py-2 rounded-[var(--radius-compact)] bg-red-50 dark:bg-red-500/15 text-[12.5px] text-red-700 dark:text-red-300">
                  {err()}
                </div>
              )}
            </Show>

            {/* Library Tab */}
            <Show when={activeTab() === 'library'}>
              {/* Filter & View Switcher Row */}
              <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div class="flex flex-wrap items-center gap-2.5 flex-1 min-w-[220px]">
                  <div class="relative flex-1 min-w-[180px] max-w-[280px]">
                    <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                      <SearchIcon size={14} />
                    </span>
                    <input
                      type="text"
                      class="domain-input !h-9 !pl-8 !text-[13px]"
                      placeholder="Cari nama file..."
                      value={searchQuery()}
                      onInput={(e) => {
                        setSearchQuery(e.currentTarget.value);
                        setPage(1);
                      }}
                    />
                  </div>

                  <div class="w-[144px]">
                    <SelectDropdown
                      value={typeFilter()}
                      options={TYPE_OPTIONS}
                      ariaLabel="Filter tipe gambar"
                      onChange={(val) => {
                        setTypeFilter(val);
                        setPage(1);
                      }}
                    />
                  </div>
                </div>

                {/* Grid / List View Switcher */}
                <div class="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] shrink-0">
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
              </div>

              {/* Scrollable Media Gallery */}
              <div class="flex-1 min-h-[240px] max-h-[380px] overflow-y-auto pr-0.5">
                <Show
                  when={pagedAssets().length > 0}
                  fallback={
                    <div class="h-[220px] rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] flex flex-col items-center justify-center gap-2 text-center px-4">
                      <p class="text-[13.5px] font-medium text-[var(--text-primary)]">
                        Tidak ada gambar yang cocok
                      </p>
                      <p class="text-[12.5px] text-[var(--text-muted)]">
                        Coba ubah kata kunci pencarian atau unggah gambar baru dari perangkat Anda.
                      </p>
                      <Show when={searchQuery() || typeFilter() !== 'ALL'}>
                        <button
                          type="button"
                          class="subview-back-btn mt-1 !h-8 !text-[12.5px]"
                          onClick={() => {
                            setSearchQuery('');
                            setTypeFilter('ALL');
                          }}
                        >
                          Reset filter
                        </button>
                      </Show>
                    </div>
                  }
                >
                  <Show
                    when={viewMode() === 'grid'}
                    fallback={
                      <div class="space-y-1.5">
                        <For each={pagedAssets()}>
                          {(item) => {
                            const isSelected = () => selectedId() === item.id;
                            return (
                              <button
                                type="button"
                                class={`w-full flex items-center gap-3 p-2 rounded-[var(--radius-panel)] text-left transition-all cursor-pointer ${
                                  isSelected()
                                    ? 'bg-[var(--brand-soft)] ring-1.5 ring-[var(--brand-primary)]'
                                    : 'bg-[var(--surface-subtle)] hover:bg-[var(--sidebar-hover)]'
                                }`}
                                onClick={() => setSelectedId(item.id)}
                                onDblClick={() => {
                                  setSelectedId(item.id);
                                  confirmSelection();
                                }}
                              >
                                <img
                                  src={item.url}
                                  alt={item.name}
                                  loading="lazy"
                                  class="w-14 h-10 rounded-[var(--radius-compact)] object-cover shrink-0 bg-[var(--surface-card)]"
                                />
                                <div class="flex-1 min-w-0">
                                  <div class="text-[13px] font-medium text-[var(--text-primary)] truncate">
                                    {item.name}
                                  </div>
                                  <Show when={item.sizeLabel}>
                                    <div class="text-[11.5px] text-[var(--text-muted)]">
                                      {item.sizeLabel}
                                    </div>
                                  </Show>
                                </div>
                                <span class="px-1.5 py-0.5 rounded-[5px] bg-[var(--surface-elevated)] text-[10.5px] font-semibold text-[var(--text-muted)] shrink-0">
                                  {item.type}
                                </span>
                                <Show when={isSelected()}>
                                  <span class="w-5 h-5 rounded-full bg-[var(--brand-primary)] text-white inline-flex items-center justify-center shrink-0">
                                    <CheckIcon size={12} />
                                  </span>
                                </Show>
                              </button>
                            );
                          }}
                        </For>
                      </div>
                    }
                  >
                    <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 p-0.5">
                      <For each={pagedAssets()}>
                        {(item) => {
                          const isSelected = () => selectedId() === item.id;
                          return (
                            <button
                              type="button"
                              class={`group relative flex flex-col rounded-[var(--radius-panel)] overflow-hidden text-left transition-all cursor-pointer bg-[var(--surface-card)] border ${
                                isSelected()
                                  ? 'border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/30 shadow-sm'
                                  : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:shadow-xs'
                              }`}
                              onClick={() => setSelectedId(item.id)}
                              onDblClick={() => {
                                setSelectedId(item.id);
                                confirmSelection();
                              }}
                            >
                              <div class="relative aspect-[16/10] w-full overflow-hidden bg-[var(--surface-subtle)]">
                                <img
                                  src={item.url}
                                  alt={item.name}
                                  loading="lazy"
                                  class="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                />
                                <Show when={isSelected()}>
                                  <span class="absolute top-2 right-2 w-6 h-6 rounded-full bg-[var(--brand-primary)] text-white inline-flex items-center justify-center shadow-sm">
                                    <CheckIcon size={13} />
                                  </span>
                                </Show>
                              </div>
                              <div class="flex items-center justify-between gap-2 px-2.5 py-2">
                                <span class="text-[12.5px] font-medium text-[var(--text-primary)] truncate">
                                  {item.name}
                                </span>
                                <span class="px-1.5 py-0.5 rounded-[5px] bg-[var(--surface-subtle)] text-[10px] font-semibold text-[var(--text-muted)] shrink-0">
                                  {item.type}
                                </span>
                              </div>
                            </button>
                          );
                        }}
                      </For>
                    </div>
                  </Show>
                </Show>
              </div>

              {/* Pagination Row */}
              <div class="flex flex-wrap items-center justify-between gap-3 pt-4 mt-2">
                <span class="text-[12.5px] text-[var(--text-muted)] tabular-nums">
                  Menampilkan {rangeStart()}–{rangeEnd()} dari {filteredAssets().length}
                </span>

                <div class="inline-flex items-center gap-1">
                  <button
                    type="button"
                    class="w-8 h-8 aspect-square rounded-[var(--radius-compact)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center text-[12px] cursor-pointer"
                    aria-label="Halaman pertama"
                    disabled={page() <= 1}
                    onClick={() => setPage(1)}
                  >
                    &laquo;
                  </button>
                  <button
                    type="button"
                    class="w-8 h-8 aspect-square rounded-[var(--radius-compact)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center text-[12px] cursor-pointer"
                    aria-label="Halaman sebelumnya"
                    disabled={page() <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    &lsaquo;
                  </button>
                  <span class="min-w-8 h-8 px-2.5 rounded-[var(--radius-compact)] border border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[12.5px] font-semibold text-[var(--text-primary)] inline-flex items-center justify-center tabular-nums">
                    {page()}
                  </span>
                  <button
                    type="button"
                    class="w-8 h-8 aspect-square rounded-[var(--radius-compact)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center text-[12px] cursor-pointer"
                    aria-label="Halaman berikutnya"
                    disabled={page() >= totalPages()}
                    onClick={() => setPage((p) => Math.min(totalPages(), p + 1))}
                  >
                    &rsaquo;
                  </button>
                  <button
                    type="button"
                    class="w-8 h-8 aspect-square rounded-[var(--radius-compact)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] disabled:opacity-40 disabled:pointer-events-none inline-flex items-center justify-center text-[12px] cursor-pointer"
                    aria-label="Halaman terakhir"
                    disabled={page() >= totalPages()}
                    onClick={() => setPage(totalPages())}
                  >
                    &raquo;
                  </button>
                </div>
              </div>
            </Show>

            {/* From URL Tab */}
            <Show when={activeTab() === 'url'}>
              <div class="space-y-4 py-1">
                <div class="space-y-1.5">
                  <label
                    for="image-picker-url-input"
                    class="block text-[13px] font-medium text-[var(--text-primary)]"
                  >
                    URL Gambar
                  </label>
                  <input
                    id="image-picker-url-input"
                    type="url"
                    class="domain-input"
                    placeholder="https://contoh.com/gambar-artikel.jpg"
                    value={urlInput()}
                    onInput={(e) => {
                      setUrlInput(e.currentTarget.value);
                      setUrlPreviewError(false);
                    }}
                  />
                </div>

                <div class="space-y-1.5">
                  <label
                    for="image-picker-alt-input"
                    class="block text-[13px] font-medium text-[var(--text-primary)]"
                  >
                    Teks Alt <span class="text-[var(--text-muted)] font-normal">(opsional, baik untuk SEO)</span>
                  </label>
                  <input
                    id="image-picker-alt-input"
                    type="text"
                    class="domain-input"
                    placeholder="Deskripsi singkat gambar..."
                    value={urlAltInput()}
                    onInput={(e) => setUrlAltInput(e.currentTarget.value)}
                  />
                </div>

                {/* Live Preview */}
                <div class="rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] p-4 min-h-[190px] flex items-center justify-center">
                  <Show
                    when={normalizedExternalUrl()}
                    fallback={
                      <p class="text-[13px] text-[var(--text-muted)] text-center">
                        Tempel tautan gambar di atas untuk melihat pratinjau langsung.
                      </p>
                    }
                  >
                    <Show
                      when={!urlPreviewError()}
                      fallback={
                        <p class="text-[13px] text-red-600 dark:text-red-400 text-center">
                          Gambar tidak dapat dimuat. Pastikan URL dapat diakses publik dan valid.
                        </p>
                      }
                    >
                      <img
                        src={normalizedExternalUrl()}
                        alt={urlAltInput() || 'Pratinjau gambar dari URL'}
                        class="max-h-[220px] max-w-full rounded-[var(--radius-compact)] object-contain"
                        onError={() => setUrlPreviewError(true)}
                      />
                    </Show>
                  </Show>
                </div>
              </div>
            </Show>

            {/* Right-aligned Unified Modal Footer */}
            <div class="modal-actions">
              <button
                type="button"
                class="subview-back-btn"
                onClick={props.onClose}
              >
                Batal
              </button>
              <button
                type="button"
                class="btn-primary disabled:opacity-45 disabled:pointer-events-none"
                disabled={!canConfirm()}
                onClick={confirmSelection}
              >
                {props.confirmLabel ?? 'Pilih'}
              </button>
            </div>
          </div>
        </div>
      </Portal>
    </Show>
  );
};
