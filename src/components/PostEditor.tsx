import { For, Show, createMemo, createSignal, type Component } from 'solid-js';
import type {
  PostAccess,
  PostItem,
  PostStatus,
  TagItem,
} from '../data/dashboardStore';
import { ChevronDownIcon, DockPanelIcon, EditIcon } from './Icons';
import { InfoTooltip } from './InfoTooltip';
import { SelectDropdown } from './SelectDropdown';
import { TiptapEditor, type OutlineHeading } from './TiptapEditor';

export interface PostEditorPayload {
  title: string;
  slug: string;
  content: string;
  featuredImage?: string;
  language: 'ID' | 'EN';
  excerpt: string;
  tag: string;
  status: PostStatus;
  access: PostAccess;
  isNewsletter: boolean;
  author: string;
  scheduledAt?: string;
}

interface PostEditorProps {
  initialPost?: PostItem | null;
  defaultStatus?: PostStatus;
  defaultAccess?: PostAccess;
  tags: TagItem[];
  onSave: (payload: PostEditorPayload) => void;
  onCancel: () => void;
}

const POST_STATUS_OPTIONS: {
  value: PostStatus;
  label: string;
  tone: 'success' | 'brand' | 'neutral';
}[] = [
  { value: 'Draft', label: 'Versi draf', tone: 'neutral' },
  { value: 'Scheduled', label: 'Dijadwalkan', tone: 'brand' },
  { value: 'Published', label: 'Dipublikasikan', tone: 'success' },
];

const POST_ACCESS_OPTIONS: {
  value: PostAccess;
  label: string;
  tone: 'warn' | 'success';
}[] = [
  { value: 'Free', label: 'Free', tone: 'warn' },
  { value: 'Paid', label: 'Paid', tone: 'success' },
];

const LANGUAGE_OPTIONS: { value: 'ID' | 'EN'; label: string }[] = [
  { value: 'ID', label: 'Indonesia (ID)' },
  { value: 'EN', label: 'English (EN)' },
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
  const [draggingFile, setDraggingFile] = createSignal(false);
  const [content, setContent] = createSignal(initial?.content ?? '');
  const [contentPlainText, setContentPlainText] = createSignal('');
  const [outlineHeadings, setOutlineHeadings] = createSignal<OutlineHeading[]>([]);
  const [excerpt, setExcerpt] = createSignal(initial?.excerpt ?? '');
  const [status, setStatus] = createSignal<PostStatus>(
    initial?.status ?? props.defaultStatus ?? 'Draft',
  );
  const [access, setAccess] = createSignal<PostAccess>(
    initial?.access ?? props.defaultAccess ?? 'Free',
  );
  const [tag, setTag] = createSignal(
    initial?.tag ?? props.tags[0]?.name ?? 'Engineering',
  );
  const [language, setLanguage] = createSignal<'ID' | 'EN'>(initial?.language ?? 'ID');
  const [author, setAuthor] = createSignal(initial?.author ?? 'Admin');
  const [isNewsletter, setIsNewsletter] = createSignal(initial?.isNewsletter ?? true);
  const [scheduledAt, setScheduledAt] = createSignal(
    initial?.scheduledAt ?? '05 Des 2026 · 09:00',
  );
  const [sidebarOpen, setSidebarOpen] = createSignal(true);
  const [outlineOpen, setOutlineOpen] = createSignal(true);
  const [showAdvancedSidebar, setShowAdvancedSidebar] = createSignal(false);

  let fileInputRef: HTMLInputElement | undefined;
  let tiptapControls: { focusHeading: (pos: number) => void } | undefined;

  const tagOptions = createMemo(() =>
    props.tags.map((t) => ({ value: t.name, label: t.name, tone: 'neutral' as const })),
  );

  const handleTitleInput = (value: string) => {
    setTitle(value);
    if (!slugTouched()) {
      setSlug(slugify(value));
    }
  };

  const loadImageFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFeaturedImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e?: Event) => {
    e?.preventDefault();
    const finalTitle = title().trim() || 'Tanpa Judul';
    props.onSave({
      title: finalTitle,
      slug: slug().trim() || slugify(finalTitle) || `post-${Date.now()}`,
      content: content(),
      featuredImage: featuredImage(),
      language: language(),
      excerpt:
        excerpt().trim() ||
        contentPlainText().trim().slice(0, 140) ||
        'Ringkasan singkat konten publikasi.',
      tag: tag(),
      status: status(),
      access: access(),
      isNewsletter: isNewsletter(),
      author: author(),
      scheduledAt: status() === 'Scheduled' ? scheduledAt().trim() : undefined,
    });
  };

  const saveLabel = () => {
    if (initial) return 'Simpan perubahan';
    if (status() === 'Published') return 'Publikasikan';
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
            class="w-8 h-8 rounded-[var(--radius-compact)] text-[var(--text-secondary)] inline-flex items-center justify-center transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)]"
            aria-label="Kembali ke daftar posts"
            data-tooltip="Kembali ke Posts"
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

          <nav class="flex items-center gap-1.5 text-[13.5px] min-w-0" aria-label="Breadcrumb">
            <button
              type="button"
              class="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              onClick={props.onCancel}
            >
              Posts
            </button>
            <span class="text-[var(--text-muted)]">/</span>
            <span class="font-semibold text-[var(--text-primary)] truncate">
              {initial ? 'Edit post' : 'Post baru'}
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
            class={`w-9 h-9 rounded-[var(--radius-control)] border border-[var(--border-subtle)] inline-flex items-center justify-center transition-colors ${
              sidebarOpen()
                ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                : 'bg-[var(--surface-card)] text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)]'
            }`}
            aria-label={sidebarOpen() ? 'Sembunyikan panel kanan' : 'Tampilkan panel kanan'}
            data-tooltip={sidebarOpen() ? 'Sembunyikan panel kanan' : 'Tampilkan panel kanan'}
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
          class="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-6 pb-20 sm:pb-10"
          onSubmit={handleSubmit}
        >
          <div class="max-w-3xl mx-auto space-y-6">
            {/* Title */}
            <div class="space-y-2">
              <label
                for="editor-post-title"
                class="block text-[13px] font-semibold text-[var(--text-primary)]"
              >
                Title
              </label>
              <input
                id="editor-post-title"
                type="text"
                class="domain-input"
                placeholder="Masukkan judul artikel..."
                value={title()}
                onInput={(e) => handleTitleInput(e.currentTarget.value)}
              />
            </div>

            {/* Featured Image Dropzone */}
            <div class="space-y-2">
              <div class="flex items-center gap-1">
                <span class="text-[13px] font-semibold text-[var(--text-primary)]">
                  Featured Image
                </span>
                <InfoTooltip
                  label="Informasi Featured Image"
                  text="Digunakan sebagai visual utama postingan ini di halaman daftar dan di atas postingan"
                />
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                class="hidden"
                onChange={(e) => loadImageFile(e.currentTarget.files?.[0])}
              />

              <Show
                when={featuredImage()}
                fallback={
                  <div
                    class={`rounded-[var(--radius-card)] border-2 border-dashed px-6 py-10 text-center transition-colors cursor-pointer ${
                      draggingFile()
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)]'
                        : 'border-[var(--border-input)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]'
                    }`}
                    onClick={() => fileInputRef?.click()}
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
                      <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center">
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
                        Lepaskan gambar di sini atau{' '}
                        <span class="font-semibold text-[var(--text-primary)] underline underline-offset-2">
                          telusuri
                        </span>
                      </p>
                    </div>
                  </div>
                }
              >
                {(imgUrl) => (
                  <div class="relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
                    <img
                      src={imgUrl()}
                      alt="Featured preview"
                      class="w-full max-h-64 object-cover block"
                    />
                    <div class="absolute top-3 right-3 flex items-center gap-2">
                      <button
                        type="button"
                        class="h-8 px-3 rounded-[var(--radius-compact)] bg-[var(--surface-elevated)]/95 border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] shadow-sm hover:bg-[var(--sidebar-hover)]"
                        onClick={() => fileInputRef?.click()}
                      >
                        Ganti
                      </button>
                      <button
                        type="button"
                        class="h-8 px-3 rounded-[var(--radius-compact)] bg-red-600 text-xs font-semibold text-white shadow-sm hover:bg-red-700"
                        onClick={() => setFeaturedImage(undefined)}
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                )}
              </Show>
            </div>

            {/* Content (Tiptap Rich-Text WYSIWYG Editor) */}
            <div class="space-y-2.5">
              <span class="block text-[13px] font-semibold text-[var(--text-primary)]">
                Content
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

            {/* Excerpt */}
            <div class="space-y-2">
              <label
                for="editor-post-excerpt"
                class="block text-[13px] font-semibold text-[var(--text-primary)]"
              >
                Excerpt
              </label>
              <textarea
                id="editor-post-excerpt"
                rows={3}
                class="w-full p-3.5 rounded-[var(--radius-control)] border border-[var(--border-input)] bg-[var(--surface-input)] text-[13.5px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none resize-y transition-colors focus:border-[var(--brand-primary)]"
                placeholder="Masukkan ringkasan singkat atau konten markdown..."
                value={excerpt()}
                onInput={(e) => setExcerpt(e.currentTarget.value)}
              />
            </div>
          </div>
        </form>

        {/* Right Inspector Sidebar (smooth collapse/expand) */}
        <aside
          aria-label="Pengaturan post"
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
            {/* Section 1: Publikasikan */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-3.5">
              <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">Publikasikan</h2>

              <div class="flex items-start gap-2.5 p-3 rounded-[var(--radius-control)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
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
                      ? 'Versi draf'
                      : status() === 'Scheduled'
                        ? 'Terjadwal tayang'
                        : 'Siap dipublikasikan'}
                  </strong>
                  <p class="text-[var(--text-secondary)] leading-relaxed">
                    {status() === 'Draft'
                      ? 'Menyimpan membuat draf yang tetap sembunyi dari situs. Anda dapat memublikasikan itu setelah penyimpanan pertama.'
                      : status() === 'Scheduled'
                        ? 'Post akan tayang otomatis sesuai jadwal yang ditentukan.'
                        : 'Post akan langsung tampil di halaman situs publik.'}
                  </p>
                </div>
              </div>

              <div class="space-y-3">
                <label class="form-field">
                  <span>Status</span>
                  <SelectDropdown<PostStatus>
                    ariaLabel="Status publikasi"
                    value={status()}
                    options={POST_STATUS_OPTIONS}
                    onChange={setStatus}
                  />
                </label>

                <Show when={status() === 'Scheduled'}>
                  <label class="form-field">
                    <span>Jadwal tayang</span>
                    <input
                      type="text"
                      class="domain-input"
                      value={scheduledAt()}
                      onInput={(e) => setScheduledAt(e.currentTarget.value)}
                    />
                  </label>
                </Show>
              </div>
            </div>

            {/* Section 2: URL & bahasa */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-3.5">
              <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">URL &amp; bahasa</h2>

              <label class="form-field">
                <span>Slug</span>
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

              <div class="flex items-center justify-between gap-3 pt-0.5">
                <div class="inline-flex items-center gap-1">
                  <span class="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Bahasa konten
                  </span>
                  <InfoTooltip
                    label="Informasi Bahasa konten"
                    text="Menentukan bahasa utama konten untuk optimasi pencarian dan aksesibilitas pembaca."
                  />
                </div>
                <div class="w-[162px]">
                  <SelectDropdown<'ID' | 'EN'>
                    ariaLabel="Bahasa konten"
                    value={language()}
                    options={LANGUAGE_OPTIONS}
                    onChange={setLanguage}
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Byline */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-3">
              <div class="flex items-center gap-1">
                <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">Byline</h2>
                <InfoTooltip
                  label="Informasi Byline"
                  text="Nama penulis yang ditampilkan pada halaman artikel dan arsip publikasi."
                />
              </div>
              <SelectDropdown<string>
                ariaLabel="Pilih byline penulis"
                value={author()}
                options={BYLINE_OPTIONS}
                onChange={setAuthor}
              />
            </div>

            {/* Section 4: Kerangka (Outline) */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-3">
              <button
                type="button"
                class="w-full flex items-center justify-between text-[14px] font-semibold text-[var(--text-primary)]"
                aria-expanded={outlineOpen()}
                onClick={() => setOutlineOpen((v) => !v)}
              >
                <span>Kerangka</span>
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
                      Tidak ada judul di dokumen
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

            {/* Optional Extra Post Settings (Tag, Access, Newsletter) */}
            <Show when={showAdvancedSidebar()}>
              <div class="p-5 border-b border-[var(--border-subtle)] space-y-3.5">
                <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">
                  Distribusi &amp; Tag
                </h2>

                <label class="form-field">
                  <span>Tag utama</span>
                  <SelectDropdown<string>
                    ariaLabel="Tag utama"
                    value={tag()}
                    options={tagOptions()}
                    onChange={setTag}
                  />
                </label>

                <label class="form-field">
                  <span>Akses member</span>
                  <SelectDropdown<PostAccess>
                    ariaLabel="Akses member"
                    value={access()}
                    options={POST_ACCESS_OPTIONS}
                    onChange={setAccess}
                  />
                </label>

                <div class="flex items-center justify-between gap-2 pt-1">
                  <span class="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                    Kirim Newsletter
                  </span>
                  <button
                    type="button"
                    class="h-8 px-3 rounded-[var(--radius-compact)] border border-[var(--border-input)] bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-2 hover:bg-[var(--sidebar-hover)]"
                    onClick={() => setIsNewsletter((v) => !v)}
                  >
                    <span>{isNewsletter() ? 'Aktif' : 'Nonaktif'}</span>
                    <span
                      class={`w-2 h-2 rounded-full ${
                        isNewsletter() ? 'bg-red-500' : 'bg-slate-400'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </Show>

            {/* Footer: Sesuaikan bilah samping */}
            <div class="p-4">
              <button
                type="button"
                class="w-full flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-control)] text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)] transition-colors"
                onClick={() => setShowAdvancedSidebar((v) => !v)}
              >
                <EditIcon size={15} />
                <span>
                  {showAdvancedSidebar()
                    ? 'Sembunyikan opsi tambahan'
                    : 'Sesuaikan bilah samping'}
                </span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
