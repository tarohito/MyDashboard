import { For, Show, createMemo, createSignal, type Component } from 'solid-js';
import type {
  PostItem,
  PostSeoMeta,
  PostStatus,
  TagItem,
} from '../data/dashboardStore';
import { uploadMediaFile } from '../data/mediaLibrary';
import { ChevronDownIcon, DockPanelIcon, EditIcon } from './Icons';
import { ImagePickerModal } from './ImagePickerModal';
import { InfoTooltip } from './InfoTooltip';
import { ScheduleCalendarPicker } from './ScheduleCalendarPicker';
import { SelectDropdown } from './SelectDropdown';
import { SeoInspectorSection } from './SeoInspectorSection';
import { TiptapEditor, type OutlineHeading } from './TiptapEditor';

export interface PostEditorPayload {
  title: string;
  slug: string;
  content: string;
  featuredImage?: string;
  featuredImageAlt?: string;
  excerpt: string;
  tag: string;
  status: PostStatus;
  author: string;
  scheduledAt?: string;
  seo?: PostSeoMeta;
}

interface PostEditorProps {
  initialPost?: PostItem | null;
  defaultStatus?: PostStatus;
  defaultAuthor?: string;
  tags: TagItem[];
  onSave: (payload: PostEditorPayload) => void;
  onCancel: () => void;
}

const POST_STATUS_OPTIONS: {
  value: PostStatus;
  label: string;
  tone: 'success' | 'brand' | 'neutral';
}[] = [
  { value: 'Draft', label: 'Draf', tone: 'neutral' },
  { value: 'Scheduled', label: 'Dijadwalkan', tone: 'brand' },
  { value: 'Published', label: 'Terbit', tone: 'success' },
];

const BYLINE_OPTIONS = [
  { value: 'Admin', label: 'Admin' },
  { value: 'Tim Editorial', label: 'Tim Editorial' },
  { value: 'Kontributor Tamu', label: 'Kontributor Tamu' },
];

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export const PostEditor: Component<PostEditorProps> = (props) => {
  const initial = props.initialPost;

  const [title, setTitle] = createSignal(initial?.title ?? '');
  const [slug, setSlug] = createSignal(
    initial?.slug ?? (initial?.title ? slugify(initial.title) : ''),
  );
  const [slugTouched, setSlugTouched] = createSignal(Boolean(initial?.slug));
  const [featuredImage, setFeaturedImage] = createSignal<string | undefined>(
    initial?.featuredImage,
  );
  const [featuredImageAlt, setFeaturedImageAlt] = createSignal(
    initial?.featuredImageAlt ?? '',
  );
  const [seo, setSeo] = createSignal<PostSeoMeta>({
    metaTitle: initial?.seo?.metaTitle ?? '',
    metaDescription: initial?.seo?.metaDescription ?? '',
    focusKeyword: initial?.seo?.focusKeyword ?? '',
    canonicalUrl: initial?.seo?.canonicalUrl ?? '',
    noIndex: Boolean(initial?.seo?.noIndex),
    tldr: initial?.seo?.tldr ?? '',
  });
  const [draggingFile, setDraggingFile] = createSignal(false);
  const [content, setContent] = createSignal(initial?.content ?? '');
  const [contentPlainText, setContentPlainText] = createSignal('');
  const [outlineHeadings, setOutlineHeadings] = createSignal<OutlineHeading[]>([]);
  const [excerpt, setExcerpt] = createSignal(initial?.excerpt ?? '');
  const [status, setStatus] = createSignal<PostStatus>(
    initial?.status ?? props.defaultStatus ?? 'Draft',
  );
  const [tag, setTag] = createSignal(
    initial?.tag ?? props.tags[0]?.name ?? 'Engineering',
  );
  const [author, setAuthor] = createSignal(initial?.author ?? props.defaultAuthor ?? 'Admin');
  const [scheduledAt, setScheduledAt] = createSignal(
    initial?.scheduledAt ?? '05 Des 2026 · 09:00',
  );
  const [sidebarOpen, setSidebarOpen] = createSignal(true);
  const [outlineOpen, setOutlineOpen] = createSignal(true);
  const [showAdvancedSidebar, setShowAdvancedSidebar] = createSignal(false);
  const [imagePickerOpen, setImagePickerOpen] = createSignal(false);

  let tiptapControls: { focusHeading: (pos: number) => void } | undefined;

  const tagOptions = createMemo(() =>
    props.tags.map((t) => ({ value: t.name, label: t.name, tone: 'neutral' as const })),
  );

  const bylineOptions = createMemo(() => {
    const names = new Set<string>();
    const list: { value: string; label: string }[] = [];
    for (const candidate of [
      initial?.author,
      props.defaultAuthor,
      ...BYLINE_OPTIONS.map((o) => o.value),
    ]) {
      const clean = candidate?.trim();
      if (clean && !names.has(clean)) {
        names.add(clean);
        list.push({ value: clean, label: clean });
      }
    }
    return list;
  });

  const handleTitleInput = (value: string) => {
    setTitle(value);
    if (!slugTouched()) {
      setSlug(slugify(value));
    }
  };

  const loadImageFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const uploaded = await uploadMediaFile(file);
    if (uploaded) {
      setFeaturedImage(uploaded.url);
      if (!featuredImageAlt().trim()) {
        setFeaturedImageAlt(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      }
    }
  };

  const handleSubmit = (e?: Event) => {
    e?.preventDefault();
    const finalTitle = title().trim() || 'Tanpa Judul';
    const finalExcerpt =
      excerpt().trim() ||
      contentPlainText().trim().slice(0, 140) ||
      'Ringkasan singkat konten publikasi.';
    props.onSave({
      title: finalTitle,
      slug: slug().trim() || slugify(finalTitle) || `post-${Date.now()}`,
      content: content(),
      featuredImage: featuredImage(),
      featuredImageAlt: featuredImageAlt().trim() || undefined,
      excerpt: finalExcerpt,
      tag: tag(),
      status: status(),
      author: author(),
      scheduledAt: status() === 'Scheduled' ? scheduledAt().trim() : undefined,
      seo: {
        ...seo(),
        tldr: excerpt().trim() || finalExcerpt,
      },
    });
  };

  const saveLabel = () => {
    if (initial) return 'Simpan perubahan';
    if (status() === 'Published') return 'Terbitkan';
    if (status() === 'Scheduled') return 'Jadwalkan';
    return 'Simpan draf';
  };

  return (
    <div class="flex flex-col flex-1 min-h-0 bg-[var(--canvas-bg)]">
      {/* Top Editor Header Bar */}
      <header class="shrink-0 h-14 px-4 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 min-w-0">
          <button
            type="button"
            class="w-9 h-9 aspect-square shrink-0 rounded-[var(--radius-control)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] active:translate-y-[1px]"
            aria-label="Kembali ke daftar postingan"
            data-tooltip="Kembali ke daftar postingan"
            onClick={props.onCancel}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
          </button>

          <nav class="flex items-center gap-1.5 text-[13.5px] min-w-0" aria-label="Navigasi halaman">
            <button
              type="button"
              class="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              onClick={props.onCancel}
            >
              Postingan
            </button>
            <span class="text-[var(--text-muted)]">/</span>
            <span class="font-semibold text-[var(--text-primary)] truncate max-w-[200px] sm:max-w-[360px] md:max-w-[480px]">
              {title().trim() || (initial ? 'Edit postingan' : 'Postingan baru')}
            </span>
          </nav>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button type="button" class="btn-primary" onClick={handleSubmit}>
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
            <span>{saveLabel()}</span>
          </button>

          <button
            type="button"
            class={`btn-icon-square ${
              sidebarOpen()
                ? '!bg-[var(--brand-soft)] !border-[var(--brand-primary)]/35 !text-[var(--brand-primary)] dark:!text-violet-300'
                : ''
            }`}
            aria-label={sidebarOpen() ? 'Sembunyikan panel pengaturan' : 'Tampilkan panel pengaturan'}
            data-tooltip={sidebarOpen() ? 'Sembunyikan panel pengaturan' : 'Tampilkan panel pengaturan'}
            onClick={() => setSidebarOpen((v) => !v)}
          >
            <DockPanelIcon size={17} />
          </button>
        </div>
      </header>

      {/* Main Split Editor Body */}
      <div class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Writing Canvas */}
        <form
          class="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 pb-20 sm:pb-10"
          onSubmit={handleSubmit}
        >
          <div class="max-w-3xl mx-auto pt-6 space-y-6">
            {/* Judul */}
            <div class="space-y-2">
              <label
                for="editor-post-title"
                class="block text-[13px] font-semibold text-[var(--text-primary)]"
              >
                Judul
              </label>
              <input
                id="editor-post-title"
                type="text"
                class="domain-input"
                placeholder="Tulis judul artikel..."
                value={title()}
                onInput={(e) => handleTitleInput(e.currentTarget.value)}
              />
            </div>

            {/* Gambar Utama */}
            <div class="space-y-2">
              <div class="flex items-center gap-1">
                <span class="text-[13px] font-semibold text-[var(--text-primary)]">
                  Gambar Utama
                </span>
                <InfoTooltip
                  label="Informasi Gambar Utama"
                  text="Ditampilkan sebagai gambar sampul artikel di halaman daftar dan bagian atas artikel."
                />
              </div>

              <Show
                when={featuredImage()}
                fallback={
                  <div
                    class={`rounded-[var(--radius-card)] border-2 border-dashed px-6 py-10 text-center transition-colors cursor-pointer ${
                      draggingFile()
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)]'
                        : 'border-[var(--border-input)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]'
                    }`}
                    onClick={() => setImagePickerOpen(true)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDraggingFile(true);
                    }}
                    onDragLeave={() => setDraggingFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDraggingFile(false);
                      loadImageFile(e.dataTransfer?.files?.[0]);
                    }}
                  >
                    <div class="flex flex-col items-center justify-center gap-2.5">
                      <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center">
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.8"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        >
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="17 8 12 3 7 8" />
                          <line x1="12" y1="3" x2="12" y2="15" />
                        </svg>
                      </span>
                      <p class="text-[13px] text-[var(--text-secondary)]">
                        Seret gambar ke sini atau{' '}
                        <span class="font-semibold text-[var(--text-primary)] underline underline-offset-2">
                          pilih dari pustaka
                        </span>
                      </p>
                    </div>
                  </div>
                }
              >
                {(imgUrl) => (
                  <div class="space-y-2.5">
                    <div class="relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
                      <img
                        src={imgUrl()}
                        alt={featuredImageAlt() || 'Pratinjau gambar utama'}
                        class="w-full max-h-64 object-cover block"
                      />
                      <div class="absolute top-3 right-3 flex items-center gap-2">
                        <button
                          type="button"
                          class="h-8 px-3 rounded-[var(--radius-compact)] bg-[var(--surface-elevated)]/95 border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] shadow-sm hover:bg-[var(--sidebar-hover)] cursor-pointer"
                          onClick={() => setImagePickerOpen(true)}
                        >
                          Ganti
                        </button>
                        <button
                          type="button"
                          class="h-8 px-3 rounded-[var(--radius-compact)] bg-red-600 text-xs font-semibold text-white shadow-sm hover:bg-red-700 cursor-pointer"
                          onClick={() => {
                            setFeaturedImage(undefined);
                            setFeaturedImageAlt('');
                          }}
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      class="domain-input"
                      placeholder="Teks alt gambar sampul (penting untuk SEO Google, Bing & aksesibilitas)"
                      value={featuredImageAlt()}
                      onInput={(e) => setFeaturedImageAlt(e.currentTarget.value)}
                    />
                  </div>
                )}
              </Show>
            </div>

            {/* Isi Artikel */}
            <div class="space-y-2.5">
              <span class="block text-[13px] font-semibold text-[var(--text-primary)]">
                Isi Artikel
              </span>
              <TiptapEditor
                initialContent={initial?.content ?? ''}
                onChange={(html, plainText) => {
                  setContent(html);
                  setContentPlainText(plainText);
                }}
                onHeadingsChange={setOutlineHeadings}
                onReady={(controls) => {
                  tiptapControls = controls;
                }}
              />
            </div>

            {/* Ringkasan */}
            <div class="space-y-2">
              <label
                for="editor-post-excerpt"
                class="block text-[13px] font-semibold text-[var(--text-primary)]"
              >
                Ringkasan
              </label>
              <textarea
                id="editor-post-excerpt"
                rows={3}
                class="w-full p-3.5 rounded-[var(--radius-control)] border border-[var(--border-input)] bg-[var(--surface-input)] text-[13.5px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none resize-y transition-colors focus:border-[var(--brand-primary)]"
                placeholder="Tulis ringkasan singkat isi artikel..."
                value={excerpt()}
                onInput={(e) => setExcerpt(e.currentTarget.value)}
              />
            </div>
          </div>
        </form>

        {/* Right Inspector Sidebar (smooth collapse/expand) */}
        <aside
          aria-label="Pengaturan postingan"
          aria-hidden={!sidebarOpen()}
          class={`shrink-0 bg-[var(--surface-card)] overflow-hidden transition-[width,max-height,opacity,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarOpen()
              ? 'w-full lg:w-[320px] max-h-[1400px] lg:max-h-none opacity-100 border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)]'
              : 'w-full lg:w-0 max-h-0 lg:max-h-none opacity-0 border-t-0 lg:border-l-0 border-transparent pointer-events-none select-none'
          }`}
        >
          <div
            class={`w-full lg:w-[320px] h-full overflow-y-auto pb-20 lg:pb-8 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              sidebarOpen() ? 'translate-x-0' : 'lg:translate-x-4'
            }`}
          >
            {/* Section 1: Publikasi */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-3.5">
              <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">Publikasi</h2>

              <div class="flex items-start gap-2.5 p-3 rounded-[var(--radius-control)] bg-[var(--surface-subtle)]">
                <span
                  class={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                    status() === 'Published'
                      ? 'bg-emerald-500'
                      : status() === 'Scheduled'
                        ? 'bg-[var(--brand-primary)]'
                        : 'border-2 border-dashed border-amber-500'
                  }`}
                />
                <div class="space-y-1 text-xs">
                  <strong class="block font-semibold text-[var(--text-primary)]">
                    {status() === 'Draft'
                      ? 'Masih draf'
                      : status() === 'Scheduled'
                        ? 'Dijadwalkan tayang'
                        : 'Siap diterbitkan'}
                  </strong>
                  <p class="text-[var(--text-secondary)] leading-relaxed">
                    {status() === 'Draft'
                      ? 'Artikel disimpan sebagai draf dan belum tampil di situs. Anda bisa menerbitkannya kapan saja.'
                      : status() === 'Scheduled'
                        ? 'Artikel akan terbit otomatis sesuai jadwal yang Anda tentukan.'
                        : 'Artikel akan langsung tayang dan dapat dibaca pengunjung situs.'}
                  </p>
                </div>
              </div>

              <div class="space-y-3">
                <div class="form-field">
                  <span>Status</span>
                  <SelectDropdown<PostStatus>
                    ariaLabel="Status publikasi"
                    value={status()}
                    options={POST_STATUS_OPTIONS}
                    onChange={setStatus}
                  />
                </div>

                <Show when={status() === 'Scheduled'}>
                  <div class="form-field">
                    <span>Jadwal terbit</span>
                    <ScheduleCalendarPicker
                      value={scheduledAt()}
                      onChange={setScheduledAt}
                    />
                  </div>
                </Show>
              </div>
            </div>

            {/* Section 2: Tautan (URL) */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-3.5">
              <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">Tautan (URL)</h2>

              <label class="form-field">
                <span>Alamat URL</span>
                <input
                  type="text"
                  class="domain-input font-mono text-[12.5px]"
                  placeholder="judul-artikel-anda"
                  value={slug()}
                  onInput={(e) => {
                    setSlugTouched(true);
                    setSlug(slugify(e.currentTarget.value));
                  }}
                />
              </label>
            </div>

            {/* Section 3: Penulis */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-3">
              <div class="flex items-center gap-1">
                <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">Penulis</h2>
                <InfoTooltip
                  label="Informasi Penulis"
                  text="Nama penulis yang ditampilkan pada halaman artikel."
                />
              </div>
              <SelectDropdown<string>
                ariaLabel="Pilih penulis artikel"
                value={author()}
                options={bylineOptions()}
                onChange={setAuthor}
              />
            </div>

            {/* Section 4: Daftar Isi */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-3">
              <button
                type="button"
                class="w-full flex items-center justify-between text-[14px] font-semibold text-[var(--text-primary)]"
                aria-expanded={outlineOpen()}
                onClick={() => setOutlineOpen((v) => !v)}
              >
                <span>Daftar Isi</span>
                <ChevronDownIcon
                  size={15}
                  class={`text-[var(--text-muted)] transition-transform duration-150 ${
                    outlineOpen() ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <Show when={outlineOpen()}>
                <Show
                  when={outlineHeadings().length > 0}
                  fallback={
                    <p class="text-xs text-[var(--text-muted)]">
                      Belum ada subjudul di artikel
                    </p>
                  }
                >
                  <ul class="space-y-1 text-xs text-[var(--text-secondary)]">
                    <For each={outlineHeadings()}>
                      {(heading) => (
                        <li>
                          <button
                            type="button"
                            class="w-full text-left py-1 rounded-[var(--radius-compact)] truncate hover:text-[var(--text-primary)] hover:bg-[var(--sidebar-hover)] transition-colors px-1.5"
                            style={{ 'padding-left': `${(heading.level - 1) * 10 + 6}px` }}
                            onClick={() => tiptapControls?.focusHeading(heading.pos)}
                          >
                            {heading.text}
                          </button>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </Show>
            </div>

            {/* Section 5: SEO & AI Search */}
            <SeoInspectorSection
              title={title()}
              slug={slug()}
              excerpt={excerpt()}
              author={author()}
              tag={tag()}
              featuredImage={featuredImage()}
              featuredImageAlt={featuredImageAlt()}
              headingCount={outlineHeadings().filter((h) => h.level >= 2).length}
              seo={seo()}
              onChangeSeo={(patch) => setSeo((prev) => ({ ...prev, ...patch }))}
            />

            {/* Pengaturan Lanjutan (Kategori) */}
            <Show when={showAdvancedSidebar()}>
              <div class="p-5 border-b border-[var(--border-subtle)] space-y-3.5">
                <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">
                  Kategori
                </h2>

                <div class="form-field">
                  <span>Kategori / Tag</span>
                  <SelectDropdown<string>
                    ariaLabel="Kategori atau tag"
                    value={tag()}
                    options={tagOptions()}
                    onChange={setTag}
                  />
                </div>
              </div>
            </Show>

            {/* Footer: Pengaturan lanjutan */}
            <div class="p-4">
              <button
                type="button"
                class="w-full flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-control)] text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)] transition-colors"
                onClick={() => setShowAdvancedSidebar((v) => !v)}
              >
                <EditIcon size={15} />
                <span>
                  {showAdvancedSidebar()
                    ? 'Sembunyikan pengaturan lanjutan'
                    : 'Pengaturan lanjutan'}
                </span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      <ImagePickerModal
        open={imagePickerOpen()}
        title="Pilih Gambar Utama"
        subtitle="Pilih gambar dari pustaka media atau unggah file baru."
        confirmLabel="Pilih"
        initialUrl={featuredImage()}
        onSelect={({ url, alt }) => {
          setFeaturedImage(url);
          if (alt && !featuredImageAlt().trim()) {
            setFeaturedImageAlt(alt);
          }
        }}
        onClose={() => setImagePickerOpen(false)}
      />
    </div>
  );
};
