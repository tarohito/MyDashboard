import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  type Component,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import type {
  PostItem,
  PostSeoMeta,
  PostStatus,
  TagItem,
} from '../data/dashboardStore';
import { notifyError } from '../data/errorStore';
import { isSupportedImageFile, uploadMediaFile } from '../data/mediaLibrary';
import { getErrorMessage } from '../services/apiError';
import {
  focusFirstInvalidField,
  validateHttpUrl,
  validateRequiredText,
} from '../utils/formValidation';
import { FieldError } from './FieldError';
import { ChevronDownIcon, CloseIcon, DockPanelIcon, EditIcon } from './Icons';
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
  featuredImage?: string | null;
  featuredImageAlt?: string | null;
  excerpt: string;
  tag: string;
  status: PostStatus;
  author: string;
  scheduledAt?: string;
  seo?: PostSeoMeta;
}

interface PostEditorProps {
  initialPost?: PostItem | null;
  loadingContent?: boolean;
  contentLoadError?: string | null;
  onRetryLoadContent?: () => void;
  defaultStatus?: PostStatus;
  defaultAuthor?: string;
  tags: TagItem[];
  onAutosave?: (
    payload: PostEditorPayload,
    existingId: string | null,
  ) => Promise<string | null>;
  onRegisterLeaveGuard?: (fn: ((proceed: () => void) => boolean) | null) => void;
  onSave: (
    payload: PostEditorPayload,
    existingId?: string | null,
  ) => Promise<boolean> | boolean | void;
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

  // Autosave & Unsaved Changes Guard state
  const [savedPostId, setSavedPostId] = createSignal<string | null>(initial?.id ?? null);
  const [saveState, setSaveState] = createSignal<'idle' | 'unsaved' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [titleError, setTitleError] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);
  const [lastSavedTime, setLastSavedTime] = createSignal('');
  const [leaveConfirmOpen, setLeaveConfirmOpen] = createSignal(false);

  let tiptapControls:
    | {
        focusHeading: (pos: number) => void;
        setContent: (html: string) => void;
        getPlainText: () => string;
      }
    | undefined;
  let autosaveTimer: number | undefined;
  let pendingExitAction: (() => void) | null = null;
  let contentHydrated = initial?.content !== undefined;
  let userEditedContent = false;

  const backupKey = () => `rolab_cms_draft_backup_${savedPostId() ?? 'new'}`;

  const formatClock = (d = new Date()) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  const buildPayload = (): PostEditorPayload => {
    const finalTitle = title().trim() || 'Tanpa Judul';
    const finalExcerpt =
      excerpt().trim() ||
      contentPlainText().trim().slice(0, 140) ||
      'Ringkasan singkat konten publikasi.';
    return {
      title: finalTitle,
      slug: slug().trim() || slugify(finalTitle) || `post-${Date.now()}`,
      content: content(),
      featuredImage: featuredImage() ?? null,
      featuredImageAlt: featuredImageAlt().trim() || null,
      excerpt: finalExcerpt,
      tag: tag(),
      status: status(),
      author: author(),
      scheduledAt: status() === 'Scheduled' ? scheduledAt().trim() : undefined,
      seo: {
        ...seo(),
        tldr: excerpt().trim() || finalExcerpt,
      },
    };
  };

  const draftFingerprint = createMemo(() =>
    JSON.stringify({
      title: title(),
      slug: slug(),
      content: content(),
      featuredImage: featuredImage() ?? '',
      featuredImageAlt: featuredImageAlt(),
      excerpt: excerpt(),
      tag: tag(),
      status: status(),
      author: author(),
      scheduledAt: scheduledAt(),
      seo: seo(),
    }),
  );

  const [lastSavedFingerprint, setLastSavedFingerprint] = createSignal(draftFingerprint());

  // Hydrate full post content when fetched asynchronously after opening an existing post
  createEffect(() => {
    const post = props.initialPost;
    if (!post || post.content === undefined || contentHydrated || userEditedContent) return;
    contentHydrated = true;
    setContent(post.content);
    if (tiptapControls) {
      tiptapControls.setContent(post.content);
      setContentPlainText(tiptapControls.getPlainText());
    }
    setLastSavedFingerprint(draftFingerprint());
    setSaveState('idle');
  });

  const hasUnsavedChanges = createMemo(() => draftFingerprint() !== lastSavedFingerprint());

  const hasMeaningfulContent = createMemo(
    () =>
      title().trim().length > 0 ||
      contentPlainText().trim().length > 0 ||
      excerpt().trim().length > 0 ||
      Boolean(featuredImage()),
  );

  const runAutosaveNow = async (forceSave = false) => {
    if (!hasMeaningfulContent() || props.loadingContent || props.contentLoadError) return;

    const currentFp = draftFingerprint();
    const payload = buildPayload();

    try {
      localStorage.setItem(backupKey(), JSON.stringify({ ...payload, savedAt: Date.now() }));
    } catch {
      // ignore localStorage quota issues
    }

    // Only auto-sync Drafts silently; Published/Scheduled require explicit Save or Ctrl+S
    if (!forceSave && status() !== 'Draft') {
      setSaveState('unsaved');
      return;
    }

    setSaveState('saving');
    setSaveError(null);
    try {
      if (props.onAutosave) {
        const returnedId = await props.onAutosave(payload, savedPostId());
        if (returnedId) setSavedPostId(returnedId);
      }
      setLastSavedFingerprint(currentFp);
      setLastSavedTime(formatClock());
      setSaveState('saved');
    } catch (err) {
      setSaveState('error');
      setSaveError(getErrorMessage(err, 'Gagal menyimpan otomatis ke server.'));
    }
  };

  // Mark unsaved immediately when content changes
  createEffect(() => {
    const fp = draftFingerprint();
    if (fp === lastSavedFingerprint()) return;
    if (!hasMeaningfulContent()) return;
    setSaveState('unsaved');
  });

  // Periodic autosave every 5 minutes when there are unsaved changes
  createEffect(() => {
    autosaveTimer = window.setInterval(() => {
      if (hasUnsavedChanges() && hasMeaningfulContent()) {
        void runAutosaveNow(false);
      }
    }, 5 * 60 * 1000);

    onCleanup(() => {
      if (autosaveTimer) {
        window.clearInterval(autosaveTimer);
        autosaveTimer = undefined;
      }
    });
  });

  // Ctrl+S / Cmd+S quick save shortcut + Escape for leave modal
  createEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void runAutosaveNow(true);
      } else if (e.key === 'Escape' && leaveConfirmOpen()) {
        setLeaveConfirmOpen(false);
        pendingExitAction = null;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    onCleanup(() => window.removeEventListener('keydown', handleKeyDown));
  });

  // Browser tab close / refresh protection when unsaved changes exist
  createEffect(() => {
    if (!hasUnsavedChanges() && saveState() !== 'saving') return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    onCleanup(() => window.removeEventListener('beforeunload', handleBeforeUnload));
  });

  const clearLocalBackup = () => {
    try {
      localStorage.removeItem(backupKey());
      localStorage.removeItem('rolab_cms_draft_backup_new');
    } catch {
      // ignore
    }
  };

  const interceptExit = (proceed: () => void): boolean => {
    if (hasUnsavedChanges() && hasMeaningfulContent()) {
      pendingExitAction = proceed;
      setLeaveConfirmOpen(true);
      return true;
    }
    clearLocalBackup();
    return false;
  };

  // Register navigation guard for Sidebar & TopBar links while editor is open
  createEffect(() => {
    props.onRegisterLeaveGuard?.(interceptExit);
    onCleanup(() => {
      props.onRegisterLeaveGuard?.(null);
    });
  });

  const handleRequestExit = () => {
    if (interceptExit(props.onCancel)) return;
    props.onCancel();
  };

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
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      notifyError(`File "${file.name}" bukan gambar JPEG, PNG, WEBP, atau GIF yang didukung.`, {
        title: 'Format File Tidak Didukung',
      });
      return;
    }
    const uploaded = await uploadMediaFile(file);
    if (uploaded) {
      setFeaturedImage(uploaded.url);
      if (!featuredImageAlt().trim()) {
        setFeaturedImageAlt(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      }
    }
  };

  const handleSubmit = async (e?: Event) => {
    e?.preventDefault();
    if (submitting() || props.loadingContent || props.contentLoadError) return;

    const tErr = validateRequiredText(title(), 'Judul artikel', {
      minLength: 2,
      maxLength: 180,
    });
    setTitleError(tErr);
    if (focusFirstInvalidField([['editor-post-title', tErr]])) {
      setSaveError(tErr);
      return;
    }

    if (status() === 'Scheduled' && !scheduledAt().trim()) {
      setSaveError('Jadwal tayang wajib dipilih untuk postingan berstatus Dijadwalkan.');
      return;
    }

    const canonicalErr = validateHttpUrl(seo().canonicalUrl ?? '', 'Canonical URL');
    if (canonicalErr) {
      setSaveError(canonicalErr);
      return;
    }

    setSubmitting(true);
    setSaveError(null);
    setSaveState('saving');
    const payload = buildPayload();
    const currentFp = draftFingerprint();

    try {
      const ok = await props.onSave(payload, savedPostId());
      if (ok === false) {
        setSaveState('error');
        setSaveError('Gagal menyimpan postingan ke server. Perubahan Anda masih aman di editor.');
        return;
      }
      if (autosaveTimer) {
        window.clearInterval(autosaveTimer);
        autosaveTimer = undefined;
      }
      setLastSavedFingerprint(currentFp);
      clearLocalBackup();
    } catch (err) {
      setSaveState('error');
      setSaveError(getErrorMessage(err, 'Gagal menyimpan postingan ke server.'));
    } finally {
      setSubmitting(false);
    }
  };

  const saveLabel = () => {
    if (props.loadingContent) return 'Memuat isi...';
    if (submitting()) return 'Menyimpan...';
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
            class="w-9 h-9 aspect-square shrink-0 rounded-[var(--radius-control)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)] active:translate-y-[1px]"
            aria-label="Kembali ke daftar postingan"
            data-tooltip="Kembali ke daftar postingan"
            onClick={handleRequestExit}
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
              onClick={handleRequestExit}
            >
              Postingan
            </button>
            <span class="text-[var(--text-muted)]">/</span>
            <span class="font-semibold text-[var(--text-primary)] truncate max-w-[200px] sm:max-w-[360px] md:max-w-[480px]">
              {title().trim() || (initial ? 'Edit postingan' : 'Postingan baru')}
            </span>
          </nav>
        </div>

        <div class="flex items-center gap-2.5 shrink-0">
          <Show when={saveState() !== 'idle'}>
            <span
              class={`hidden sm:inline-flex items-center gap-1.5 text-[12px] tabular-nums select-none ${
                saveState() === 'error'
                  ? 'text-red-600 dark:text-red-400 font-medium'
                  : 'text-[var(--text-muted)]'
              }`}
              aria-live="polite"
            >
              <span
                class={`w-1.5 h-1.5 rounded-full ${
                  saveState() === 'saving'
                    ? 'bg-[var(--brand-primary)] animate-pulse'
                    : saveState() === 'saved'
                      ? 'bg-emerald-500'
                      : saveState() === 'error'
                        ? 'bg-red-500'
                        : 'bg-amber-500'
                }`}
              />
              <span>
                {saveState() === 'saving'
                  ? 'Menyimpan...'
                  : saveState() === 'saved'
                    ? `Tersimpan · ${lastSavedTime()}`
                    : saveState() === 'error'
                      ? 'Gagal menyimpan'
                      : 'Belum disimpan'}
              </span>
            </span>
          </Show>

          <button
            type="button"
            class="btn-primary"
            disabled={submitting() || Boolean(props.loadingContent) || Boolean(props.contentLoadError)}
            onClick={() => void handleSubmit()}
          >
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

      <Show when={props.contentLoadError}>
        {(errMsg) => (
          <div
            role="alert"
            class="shrink-0 px-4 sm:px-6 py-2.5 bg-amber-50 dark:bg-amber-500/10 border-b border-amber-200 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-3 text-[13px] text-amber-800 dark:text-amber-200"
          >
            <span>Isi artikel gagal dimuat: {errMsg()}</span>
            <Show when={props.onRetryLoadContent}>
              <button
                type="button"
                class="shrink-0 px-2.5 py-1 rounded-[var(--radius-compact)] border border-amber-300 dark:border-amber-500/40 bg-white/80 dark:bg-transparent text-xs font-semibold hover:bg-amber-100/80 dark:hover:bg-amber-500/20 cursor-pointer"
                onClick={() => props.onRetryLoadContent?.()}
              >
                Muat ulang isi
              </button>
            </Show>
          </div>
        )}
      </Show>

      <Show when={saveError()}>
        {(errMsg) => (
          <div
            role="alert"
            class="shrink-0 px-4 sm:px-6 py-2.5 bg-red-50 dark:bg-red-500/10 border-b border-red-200 dark:border-red-500/30 flex items-center justify-between gap-3 text-[13px] text-red-700 dark:text-red-300"
          >
            <span>{errMsg()}</span>
            <button
              type="button"
              class="shrink-0 text-xs font-semibold underline hover:opacity-80 cursor-pointer"
              onClick={() => setSaveError(null)}
            >
              Tutup
            </button>
          </div>
        )}
      </Show>

      {/* Main Split Editor Body */}
      <div class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Writing Canvas */}
        <form
          class="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 pb-20 sm:pb-10"
          onSubmit={(e) => void handleSubmit(e)}
          novalidate
        >
          <div class="max-w-3xl mx-auto pt-6 space-y-6">
            {/* Judul */}
            <div class="space-y-2">
              <label
                for="editor-post-title"
                class="inline-block w-fit cursor-pointer text-[13px] font-semibold text-[var(--text-primary)]"
              >
                Judul <span aria-hidden="true" class="text-red-500">*</span>
              </label>
              <input
                id="editor-post-title"
                name="title"
                type="text"
                required
                class="domain-input"
                placeholder="Tulis judul artikel..."
                value={title()}
                aria-invalid={titleError() ? 'true' : 'false'}
                aria-describedby={titleError() ? 'editor-post-title-error' : undefined}
                onInput={(e) => {
                  handleTitleInput(e.currentTarget.value);
                  if (titleError()) setTitleError(null);
                  if (saveError()) setSaveError(null);
                }}
                onBlur={() => {
                  if (title().trim()) {
                    setTitleError(
                      validateRequiredText(title(), 'Judul artikel', {
                        minLength: 2,
                        maxLength: 180,
                      }),
                    );
                  }
                }}
              />
              <FieldError id="editor-post-title-error" message={titleError()} />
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
                    class={`group rounded-[var(--radius-card)] border-2 border-dashed px-6 py-10 text-center transition-all duration-150 cursor-pointer ${
                      draggingFile()
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)]'
                        : 'border-[var(--border-input)] bg-[var(--surface-card)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-soft)]/60'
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
                      <span
                        class={`w-10 h-10 rounded-[var(--radius-panel)] inline-flex items-center justify-center transition-colors duration-150 ${
                          draggingFile()
                            ? 'bg-[var(--brand-primary)]/15 text-[var(--brand-primary)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] group-hover:bg-[var(--brand-primary)]/15 group-hover:text-[var(--brand-primary)]'
                        }`}
                      >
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
                        <span class="font-semibold text-[var(--text-primary)] underline underline-offset-2 transition-colors duration-150 group-hover:text-[var(--brand-primary)]">
                          pilih dari pustaka
                        </span>
                      </p>
                    </div>
                  </div>
                }
              >
                {(imgUrl) => (
                  <div class="space-y-2.5">
                    <div class="relative overflow-hidden rounded-[var(--radius-card)] border border-transparent bg-[var(--surface-card)] shadow-[var(--shadow-card)] transition-all duration-150 hover:border-[var(--brand-primary)] hover:ring-2 hover:ring-[var(--brand-primary)]/20">
                      <img
                        src={imgUrl()}
                        alt={featuredImageAlt() || 'Pratinjau gambar utama'}
                        class="w-full max-h-64 object-cover block"
                      />
                      <div class="absolute top-3 right-3 flex items-center gap-2">
                        <button
                          type="button"
                          class="h-8 px-3 rounded-[var(--radius-compact)] bg-[var(--surface-elevated)]/95 border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] shadow-sm hover:bg-[var(--menu-item-hover)] cursor-pointer"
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
                      placeholder="Alt Text gambar utama (penting untuk SEO Google, Bing & aksesibilitas)"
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
                initialContent={content()}
                onChange={(html, plainText) => {
                  userEditedContent = true;
                  setContent(html);
                  setContentPlainText(plainText);
                }}
                onHeadingsChange={setOutlineHeadings}
                onReady={(controls) => {
                  tiptapControls = controls;
                  const latest = props.initialPost?.content;
                  if (latest !== undefined && !userEditedContent && latest !== content()) {
                    contentHydrated = true;
                    setContent(latest);
                    controls.setContent(latest);
                    setContentPlainText(controls.getPlainText());
                    setLastSavedFingerprint(draftFingerprint());
                    setSaveState('idle');
                  } else {
                    setContentPlainText(controls.getPlainText());
                  }
                }}
              />
            </div>

            {/* Ringkasan */}
            <div class="space-y-2">
              <label
                for="editor-post-excerpt"
                class="inline-block w-fit cursor-pointer text-[13px] font-semibold text-[var(--text-primary)]"
              >
                Ringkasan
              </label>
              <textarea
                id="editor-post-excerpt"
                rows={3}
                class="w-full p-3.5 rounded-[var(--radius-control)] border border-[var(--border-input)] bg-[var(--surface-input)] text-[13.5px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-placeholder)] outline-none resize-y transition-colors focus:border-[var(--brand-primary)]"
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

            {/* Section 2: URL Slug */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-3.5">
              <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">URL Slug</h2>

              <div class="form-field">
                <label for="editor-post-slug">Slug</label>
                <input
                  id="editor-post-slug"
                  type="text"
                  class="domain-input font-mono text-[12.5px]"
                  placeholder="judul-artikel-anda"
                  value={slug()}
                  onInput={(e) => {
                    setSlugTouched(true);
                    setSlug(slugify(e.currentTarget.value));
                  }}
                />
              </div>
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
                            class="w-full text-left py-1 rounded-[var(--radius-compact)] truncate hover:text-[var(--text-primary)] hover:bg-[var(--menu-item-hover)] transition-colors px-1.5"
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
                class="w-full flex items-center gap-2.5 px-3 py-2 rounded-[var(--radius-control)] text-[13px] font-medium text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)] transition-colors"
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

      {/* Unsaved Changes Confirmation Modal */}
      <Show when={leaveConfirmOpen()}>
        <Portal>
          <div
            class="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-editor-modal-title"
            onClick={() => {
              setLeaveConfirmOpen(false);
              pendingExitAction = null;
            }}
          >
            <div
              class="modal-card !max-w-[496px]"
              onClick={(e) => e.stopPropagation()}
            >
              <div class="modal-header">
                <div class="flex items-center gap-3 min-w-0">
                  <span class="w-9 h-9 rounded-[var(--radius-control)] bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 inline-flex items-center justify-center shrink-0">
                    <svg
                      width="17"
                      height="17"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                  </span>
                  <h2 id="leave-editor-modal-title" class="modal-title truncate">
                    Perubahan belum disimpan
                  </h2>
                </div>

                <button
                  type="button"
                  class="modal-close"
                  aria-label="Tutup dialog"
                  onClick={() => {
                    setLeaveConfirmOpen(false);
                    pendingExitAction = null;
                  }}
                >
                  <CloseIcon size={17} />
                </button>
              </div>

              <p class="text-[13.5px] leading-relaxed text-[var(--text-secondary)] mb-6">
                Anda masih memiliki perubahan yang belum disimpan pada artikel ini. Simpan terlebih dahulu agar tulisan tidak hilang, atau keluar tanpa menyimpan.
              </p>

              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => {
                    setLeaveConfirmOpen(false);
                    pendingExitAction = null;
                  }}
                >
                  Tetap menulis
                </button>
                <button
                  type="button"
                  class="btn-danger-soft"
                  onClick={() => {
                    const proceed = pendingExitAction ?? props.onCancel;
                    pendingExitAction = null;
                    setLeaveConfirmOpen(false);
                    setLastSavedFingerprint(draftFingerprint());
                    clearLocalBackup();
                    proceed();
                  }}
                >
                  Buang
                </button>
                <button
                  type="button"
                  class="btn-primary"
                  onClick={async () => {
                    const proceed = pendingExitAction;
                    pendingExitAction = null;
                    setLeaveConfirmOpen(false);
                    if (proceed && proceed !== props.onCancel) {
                      await runAutosaveNow(true);
                      clearLocalBackup();
                      proceed();
                    } else {
                      handleSubmit();
                    }
                  }}
                >
                  Simpan &amp; keluar
                </button>
              </div>
            </div>
          </div>
        </Portal>
      </Show>
    </div>
  );
};
