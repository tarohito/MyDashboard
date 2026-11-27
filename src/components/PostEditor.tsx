import { For, Show, createMemo, createSignal, type Component } from 'solid-js';
import type {
  PostAccess,
  PostItem,
  PostStatus,
  TagItem,
} from '../data/dashboardStore';
import { ChevronDownIcon, DockPanelIcon, EditIcon } from './Icons';
import { SelectDropdown } from './SelectDropdown';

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
  const [textAlign, setTextAlign] = createSignal<'left' | 'center' | 'right'>('left');
  const [sidebarOpen, setSidebarOpen] = createSignal(true);
  const [outlineOpen, setOutlineOpen] = createSignal(true);
  const [showAdvancedSidebar, setShowAdvancedSidebar] = createSignal(false);
  const [history, setHistory] = createSignal<string[]>([initial?.content ?? '']);
  const [historyIdx, setHistoryIdx] = createSignal(0);

  let fileInputRef: HTMLInputElement | undefined;
  let contentRef: HTMLTextAreaElement | undefined;

  const tagOptions = createMemo(() =>
    props.tags.map((t) => ({ value: t.name, label: t.name, tone: 'neutral' as const })),
  );

  // Extract Markdown headings (# / ## / ###) for the right Kerangka (Outline) panel
  const outlineHeadings = createMemo(() => {
    const lines = content().split('\n');
    const found: { level: number; text: string }[] = [];
    for (const line of lines) {
      const m = line.match(/^(#{1,3})\s+(.+)/);
      if (m) {
        found.push({ level: m[1].length, text: m[2].trim() });
      }
    }
    return found;
  });

  const handleTitleInput = (value: string) => {
    setTitle(value);
    if (!slugTouched()) {
      setSlug(slugify(value));
    }
  };

  const pushContent = (next: string) => {
    const sliced = history().slice(0, historyIdx() + 1);
    const updated = [...sliced, next].slice(-30);
    setHistory(updated);
    setHistoryIdx(updated.length - 1);
    setContent(next);
  };

  const handleUndo = () => {
    if (historyIdx() <= 0) return;
    const nextIdx = historyIdx() - 1;
    setHistoryIdx(nextIdx);
    setContent(history()[nextIdx]);
  };

  const handleRedo = () => {
    if (historyIdx() >= history().length - 1) return;
    const nextIdx = historyIdx() + 1;
    setHistoryIdx(nextIdx);
    setContent(history()[nextIdx]);
  };

  const wrapSelection = (before: string, after = before, placeholder = 'teks') => {
    const el = contentRef;
    const current = content();
    if (!el) {
      pushContent(`${current}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const selected = current.slice(start, end) || placeholder;
    const next = current.slice(0, start) + before + selected + after + current.slice(end);
    pushContent(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const insertLinePrefix = (prefix: string, placeholder = 'Tulis di sini') => {
    const el = contentRef;
    const current = content();
    if (!el) {
      pushContent(`${current}\n${prefix}${placeholder}`);
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const selected = current.slice(start, end) || placeholder;
    const needsNewline = start > 0 && current[start - 1] !== '\n' ? '\n' : '';
    const next = current.slice(0, start) + needsNewline + prefix + selected + current.slice(end);
    pushContent(next);
    requestAnimationFrame(() => {
      el.focus();
    });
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
        content()
          .replace(/[#*_>`]/g, '')
          .trim()
          .slice(0, 140) ||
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

  const toolbarBtnClass =
    'h-8 min-w-8 px-2 rounded-[var(--radius-compact)] text-[13px] font-medium text-[var(--text-secondary)] inline-flex items-center justify-center transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)]';

  return (
    <div class="flex flex-col flex-1 min-h-0 bg-[var(--canvas-bg)]">
      {/* Top Editor Header Bar */}
      <header class="shrink-0 h-14 px-4 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 min-w-0">
          <button
            type="button"
            class="w-8 h-8 rounded-[var(--radius-compact)] text-[var(--text-secondary)] inline-flex items-center justify-center transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)]"
            aria-label="Kembali ke daftar posts"
            title="Kembali ke Posts"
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
            title={sidebarOpen() ? 'Sembunyikan panel kanan' : 'Tampilkan panel kanan'}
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
              <div class="flex items-center gap-1.5">
                <span class="text-[13px] font-semibold text-[var(--text-primary)]">
                  Featured Image
                </span>
                <span
                  class="text-[var(--text-muted)] inline-flex"
                  title="Gambar sampul utama yang tampil di daftar artikel dan pratinjau situs."
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 16v-4" />
                    <path d="M12 8h.01" />
                  </svg>
                </span>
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

            {/* Content + Rich Formatting Toolbar */}
            <div class="space-y-2.5">
              <label
                for="editor-post-content"
                class="block text-[13px] font-semibold text-[var(--text-primary)]"
              >
                Content
              </label>

              {/* Formatting Toolbar */}
              <div
                class="flex flex-wrap items-center gap-1 p-1.5 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]"
                role="toolbar"
                aria-label="Format teks"
              >
                <button
                  type="button"
                  class={`${toolbarBtnClass} font-bold`}
                  title="Tebal (Bold)"
                  onClick={() => wrapSelection('**', '**', 'teks tebal')}
                >
                  B
                </button>
                <button
                  type="button"
                  class={`${toolbarBtnClass} italic font-serif`}
                  title="Miring (Italic)"
                  onClick={() => wrapSelection('*', '*', 'teks miring')}
                >
                  I
                </button>
                <button
                  type="button"
                  class={`${toolbarBtnClass} underline`}
                  title="Garis bawah"
                  onClick={() => wrapSelection('<u>', '</u>', 'garis bawah')}
                >
                  U
                </button>
                <button
                  type="button"
                  class={`${toolbarBtnClass} line-through`}
                  title="Coret"
                  onClick={() => wrapSelection('~~', '~~', 'teks coret')}
                >
                  S
                </button>
                <button
                  type="button"
                  class={`${toolbarBtnClass} font-mono text-xs`}
                  title="Kode inline"
                  onClick={() => wrapSelection('`', '`', 'kode')}
                >
                  &lt;/&gt;
                </button>

                <span class="w-px h-5 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />

                <button
                  type="button"
                  class={toolbarBtnClass}
                  title="Heading 2"
                  onClick={() => insertLinePrefix('## ', 'Subjudul Bagian')}
                >
                  H2
                </button>
                <button
                  type="button"
                  class={toolbarBtnClass}
                  title="Heading 3"
                  onClick={() => insertLinePrefix('### ', 'Subjudul Kecil')}
                >
                  H3
                </button>

                <span class="w-px h-5 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />

                <button
                  type="button"
                  class={toolbarBtnClass}
                  title="Daftar poin"
                  onClick={() => insertLinePrefix('- ', 'Poin daftar')}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <line x1="9" y1="6" x2="20" y2="6" />
                    <line x1="9" y1="12" x2="20" y2="12" />
                    <line x1="9" y1="18" x2="20" y2="18" />
                    <circle cx="4.5" cy="6" r="1.2" fill="currentColor" />
                    <circle cx="4.5" cy="12" r="1.2" fill="currentColor" />
                    <circle cx="4.5" cy="18" r="1.2" fill="currentColor" />
                  </svg>
                </button>
                <button
                  type="button"
                  class={toolbarBtnClass}
                  title="Daftar bernomor"
                  onClick={() => insertLinePrefix('1. ', 'Langkah pertama')}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <line x1="10" y1="6" x2="20" y2="6" />
                    <line x1="10" y1="12" x2="20" y2="12" />
                    <line x1="10" y1="18" x2="20" y2="18" />
                    <path d="M4 6h1v4" />
                    <path d="M4 10h2" />
                    <path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
                  </svg>
                </button>
                <button
                  type="button"
                  class={toolbarBtnClass}
                  title="Kutipan"
                  onClick={() => insertLinePrefix('> ', 'Kutipan penting')}
                >
                  &ldquo;&rdquo;
                </button>
                <button
                  type="button"
                  class={toolbarBtnClass}
                  title="Tautan"
                  onClick={() => wrapSelection('[', '](https://)', 'teks tautan')}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                  </svg>
                </button>

                <span class="w-px h-5 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />

                <button
                  type="button"
                  class={`${toolbarBtnClass} ${
                    textAlign() === 'left'
                      ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300'
                      : ''
                  }`}
                  title="Rata kiri"
                  onClick={() => setTextAlign('left')}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="3" y1="12" x2="15" y2="12" />
                    <line x1="3" y1="18" x2="18" y2="18" />
                  </svg>
                </button>
                <button
                  type="button"
                  class={`${toolbarBtnClass} ${
                    textAlign() === 'center'
                      ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300'
                      : ''
                  }`}
                  title="Rata tengah"
                  onClick={() => setTextAlign('center')}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="6" y1="12" x2="18" y2="12" />
                    <line x1="4" y1="18" x2="20" y2="18" />
                  </svg>
                </button>
                <button
                  type="button"
                  class={`${toolbarBtnClass} ${
                    textAlign() === 'right'
                      ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300'
                      : ''
                  }`}
                  title="Rata kanan"
                  onClick={() => setTextAlign('right')}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="9" y1="12" x2="21" y2="12" />
                    <line x1="6" y1="18" x2="21" y2="18" />
                  </svg>
                </button>

                <span class="w-px h-5 bg-[var(--border-subtle)] mx-1" aria-hidden="true" />

                <button
                  type="button"
                  class={toolbarBtnClass}
                  title="Urungkan (Undo)"
                  disabled={historyIdx() <= 0}
                  onClick={handleUndo}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <path d="M9 14 4 9l5-5" />
                    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
                  </svg>
                </button>
                <button
                  type="button"
                  class={toolbarBtnClass}
                  title="Ulangi (Redo)"
                  disabled={historyIdx() >= history().length - 1}
                  onClick={handleRedo}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9">
                    <path d="m15 14 5-5-5-5" />
                    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
                  </svg>
                </button>
              </div>

              {/* Writing Surface */}
              <textarea
                ref={contentRef}
                id="editor-post-content"
                rows={12}
                class={`w-full min-h-[260px] p-4 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[14px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none resize-y transition-colors focus:border-[var(--brand-primary)] ${
                  textAlign() === 'center'
                    ? 'text-center'
                    : textAlign() === 'right'
                      ? 'text-right'
                      : 'text-left'
                }`}
                placeholder="Mulai menulis, atau gunakan tombol format di atas (mis. ## Judul Bagian)..."
                value={content()}
                onInput={(e) => pushContent(e.currentTarget.value)}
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
                <span class="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                  Bahasa konten
                </span>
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
              <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">Byline</h2>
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
                  <ul class="space-y-1.5 text-xs text-[var(--text-secondary)]">
                    <For each={outlineHeadings()}>
                      {(heading) => (
                        <li
                          class="truncate"
                          style={{ 'padding-left': `${(heading.level - 1) * 10}px` }}
                        >
                          {heading.text}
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
