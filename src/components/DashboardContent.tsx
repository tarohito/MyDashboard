import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  type Component,
  type JSX,
} from 'solid-js';
import {
  formatCount,
  type DashboardStore,
  type PageItem,
  type PageStatus,
  type PostItem,
  type PostStatus,
  type TagItem,
} from '../data/dashboardStore';
import {
  CheckIcon,
  CloseIcon,
  EditIcon,
  ExternalLinkIcon,
  EyeIcon,
  GlobeIcon,
  MonitorIcon,
  PagesIcon,
  PlusIcon,
  PostsIcon,
  RefreshIcon,
  SearchIcon,
  SmartphoneIcon,
  TabletIcon,
  TagsIcon,
  TrashIcon,
} from './Icons';
import { ActionMenu } from './ActionMenu';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import { FieldError } from './FieldError';
import { GalleryView } from './GalleryView';
import { Pagination } from './Pagination';
import { PostEditor, type PostEditorPayload } from './PostEditor';
import { SelectDropdown } from './SelectDropdown';
import type { NavSectionId, PostsSubId } from './Sidebar';
import { TrashView } from './TrashView';
import { UsersView } from './UsersView';
import {
  canManageAllPosts,
  canManagePagesAndTags,
  canManageUsers,
  type AuthUser,
} from '../services/authClient';
import { fetchPostByIdApi } from '../services/cmsClient';
import {
  focusFirstInvalidField,
  validateRequiredText,
  validateSlug,
} from '../utils/formValidation';

const LIVE_SITE_URL = 'https://rolab-web.rolabdesain.workers.dev/';

interface DashboardContentProps {
  store: DashboardStore;
  currentUser: AuthUser;
  csrfToken: string;
  activeNav: NavSectionId;
  activePostsSub: PostsSubId;
  newPostTrigger: number;
  onSelectNav: (nav: NavSectionId) => void;
  onSelectPostsSub: (sub: PostsSubId) => void;
  onRegisterLeaveGuard?: (fn: ((proceed: () => void) => boolean) | null) => void;
  onCurrentUserUpdated: (user: AuthUser) => void;
}

const NAV_TITLES: Record<NavSectionId, string> = {
  dashboard: 'Dasbor',
  'view-site': 'Lihat Situs',
  posts: 'Postingan',
  pages: 'Halaman',
  tags: 'Kategori',
  gallery: 'Galeri',
  users: 'Pengguna',
  trash: 'Tempat Sampah',
  account: 'Informasi Akun',
};

const NAV_SUBTITLES: Record<NavSectionId, string> = {
  dashboard: 'Ringkasan publikasi, draf tulisan, dan performa konten terbaru.',
  'view-site': 'Pratinjau langsung tampilan halaman publik situs Anda.',
  posts: 'Kelola draf, jadwal terbit, dan seluruh artikel yang sudah diterbitkan.',
  pages: 'Kelola halaman statis seperti Tentang dan Kebijakan.',
  tags: 'Organisasi topik konten dan pengelompokan artikel publikasi.',
  gallery: 'Kelola seluruh gambar dan aset media yang digunakan pada publikasi Anda.',
  users: 'Kelola akun tim, peran akses (Pemilik, Admin, Editor, Penulis), dan sesi aktif.',
  trash: 'Pulihkan postingan, halaman, kategori, atau gambar yang dipindahkan ke sampah, atau hapus secara permanen.',
  account: 'Kelola informasi pribadi, keamanan, dan preferensi akun Anda.',
};

const POSTS_SUB_LABELS: Record<PostsSubId, string> = {
  all: 'Semua Postingan',
  drafts: 'Draf',
  scheduled: 'Dijadwalkan',
  published: 'Terbit',
};

const POST_STATUS_OPTIONS: {
  value: PostStatus;
  label: string;
  tone: 'success' | 'brand' | 'neutral';
}[] = [
  { value: 'Published', label: 'Terbit', tone: 'success' },
  { value: 'Scheduled', label: 'Dijadwalkan', tone: 'brand' },
  { value: 'Draft', label: 'Draf', tone: 'neutral' },
];

const PAGE_STATUS_OPTIONS: {
  value: PageStatus;
  label: string;
  tone: 'success' | 'neutral';
}[] = [
  { value: 'Published', label: 'Terbit', tone: 'success' },
  { value: 'Draft', label: 'Draf', tone: 'neutral' },
];

function postStatusLabel(status: PostStatus): string {
  if (status === 'Published') return 'Terbit';
  if (status === 'Scheduled') return 'Dijadwalkan';
  return 'Draf';
}

function badgeToneClass(tone: 'success' | 'brand' | 'neutral'): string {
  if (tone === 'success') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
  }
  if (tone === 'brand') {
    return 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300';
  }
  return 'bg-gray-100 text-gray-600 dark:bg-[#252b3b] dark:text-slate-300';
}

const cardSurfaceClass =
  'bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5';

const itemRowClass =
  'flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)]';

const tagPillClass =
  'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300';

const textLinkBtnClass =
  'inline-flex items-center h-8 px-2.5 rounded-[var(--radius-compact)] text-xs font-semibold text-[var(--brand-primary)] hover:bg-[var(--brand-soft)] cursor-pointer transition-colors';

export const DashboardContent: Component<DashboardContentProps> = (props) => {
  const [postQuery, setPostQuery] = createSignal('');
  const [postTagFilter, setPostTagFilter] = createSignal<string>('ALL');

  // Full-page Post Editor state
  const [postEditorOpen, setPostEditorOpen] = createSignal(false);
  const [editingPost, setEditingPost] = createSignal<PostItem | null>(null);

  // Page Modal state
  const [pageModalOpen, setPageModalOpen] = createSignal(false);
  const [editingPageId, setEditingPageId] = createSignal<string | null>(null);
  const [pageTitle, setPageTitle] = createSignal('');
  const [pageSlug, setPageSlug] = createSignal('');
  const [pageStatus, setPageStatus] = createSignal<PageStatus>('Published');
  const [pageTitleError, setPageTitleError] = createSignal<string | null>(null);
  const [pageSlugError, setPageSlugError] = createSignal<string | null>(null);

  // Tag Modal state
  const [tagModalOpen, setTagModalOpen] = createSignal(false);
  const [editingTagId, setEditingTagId] = createSignal<string | null>(null);
  const [tagName, setTagName] = createSignal('');
  const [tagSlug, setTagSlug] = createSignal('');
  const [tagDescription, setTagDescription] = createSignal('');
  const [tagColor, setTagColor] = createSignal('#6366f1');
  const [tagNameError, setTagNameError] = createSignal<string | null>(null);
  const [tagSlugError, setTagSlugError] = createSignal<string | null>(null);
  const [tagDescError, setTagDescError] = createSignal<string | null>(null);
  const [savingTag, setSavingTag] = createSignal(false);

  // Move-to-Trash Confirmation Modal state
  const [pendingDelete, setPendingDelete] = createSignal<{
    title: string;
    description: () => JSX.Element | string;
    confirmLabel?: string;
    warningText?: string;
    onConfirm: () => void;
  } | null>(null);

  const openNewPostModal = () => {
    setEditingPost(null);
    setPostEditorOpen(true);
  };

  let postDetailAbort: AbortController | null = null;
  onCleanup(() => {
    postDetailAbort?.abort();
  });

  const openEditPostModal = (post: PostItem) => {
    postDetailAbort?.abort();
    setEditingPost(post);
    setPostEditorOpen(true);

    if (post.content === undefined) {
      const controller = new AbortController();
      postDetailAbort = controller;
      void fetchPostByIdApi(post.id, controller.signal)
        .then((fullPost) => {
          if (controller.signal.aborted) return;
          if (editingPost()?.id === fullPost.id) {
            setEditingPost(fullPost);
          }
        })
        .catch(() => {
          // ignore abort or transient detail fetch error; editor keeps summary fields
        });
    }
  };

  const [siteViewport, setSiteViewport] = createSignal<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [siteReloadKey, setSiteReloadKey] = createSignal(0);
  const [siteLoading, setSiteLoading] = createSignal(true);

  const reloadLiveSite = () => {
    setSiteLoading(true);
    setSiteReloadKey((k) => k + 1);
  };

  let lastNav = props.activeNav;
  let lastSub = props.activePostsSub;
  createEffect(() => {
    const nav = props.activeNav;
    const sub = props.activePostsSub;
    if (nav !== lastNav || sub !== lastSub) {
      lastNav = nav;
      lastSub = sub;
      setPostEditorOpen(false);
      if (nav === 'view-site') {
        setSiteLoading(true);
      }
    }
  });

  let lastTrigger = props.newPostTrigger;
  createEffect(() => {
    const trigger = props.newPostTrigger;
    if (trigger > lastTrigger) {
      lastTrigger = trigger;
      openNewPostModal();
    }
  });

  const [createUserTrigger, setCreateUserTrigger] = createSignal(0);

  const canEditPost = (post: PostItem) =>
    canManageAllPosts(props.currentUser.role) ||
    post.authorId === props.currentUser.id ||
    post.author === props.currentUser.name;

  const handleAutosavePostEditor = async (
    payload: PostEditorPayload,
    existingId: string | null,
  ): Promise<string | null> => {
    const targetId = existingId || editingPost()?.id || null;
    if (targetId) {
      await props.store.updatePost(targetId, payload, { silent: true });
      return targetId;
    }
    const saved = await props.store.addPost(
      {
        ...payload,
        status: 'Draft',
        authorId: props.currentUser.id,
      },
      { silent: true },
    );
    setEditingPost(saved);
    return saved.id;
  };

  const handleSavePostEditor = async (
    payload: PostEditorPayload,
    existingId?: string | null,
  ): Promise<boolean> => {
    const targetId = existingId || editingPost()?.id || null;
    try {
      if (targetId) {
        await props.store.updatePost(targetId, payload);
      } else {
        await props.store.addPost({
          ...payload,
          authorId: props.currentUser.id,
        });
      }
      setPostEditorOpen(false);
      setEditingPost(null);
      props.onSelectPostsSub('all');
      return true;
    } catch {
      // Store already rolled back and notified the user; keep editor open
      return false;
    }
  };

  const openNewPageModal = () => {
    setEditingPageId(null);
    setPageTitle('');
    setPageSlug('/');
    setPageStatus('Published');
    setPageTitleError(null);
    setPageSlugError(null);
    setPageModalOpen(true);
  };

  const openEditPageModal = (page: PageItem) => {
    setEditingPageId(page.id);
    setPageTitle(page.title);
    setPageSlug(page.slug);
    setPageStatus(page.status);
    setPageTitleError(null);
    setPageSlugError(null);
    setPageModalOpen(true);
  };

  const handleSavePage = (e: Event) => {
    e.preventDefault();
    const titleErr = validateRequiredText(pageTitle(), 'Judul halaman', {
      minLength: 2,
      maxLength: 120,
    });
    let slugErr = validateSlug(pageSlug().toLowerCase(), {
      allowLeadingSlash: true,
      label: 'Alamat URL',
    });

    const rawSlug = pageSlug().trim();
    const generatedSlug = `/${pageTitle()
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}`;
    const resolvedSlug =
      rawSlug && rawSlug !== '/'
        ? rawSlug.startsWith('/')
          ? rawSlug.toLowerCase()
          : `/${rawSlug.toLowerCase()}`
        : generatedSlug;

    const editId = editingPageId();
    if (
      !slugErr &&
      resolvedSlug !== '/' &&
      props.store.pages().some((p) => p.slug.toLowerCase() === resolvedSlug && p.id !== editId)
    ) {
      slugErr = `Alamat URL "${resolvedSlug}" sudah digunakan halaman lain.`;
    }

    setPageTitleError(titleErr);
    setPageSlugError(slugErr);

    if (
      focusFirstInvalidField([
        ['page-modal-title', titleErr],
        ['page-modal-slug', slugErr],
      ])
    ) {
      return;
    }

    if (editId) {
      props.store.updatePage(editId, {
        title: pageTitle().trim(),
        slug: resolvedSlug,
        status: pageStatus(),
      });
    } else {
      props.store.addPage({
        title: pageTitle().trim(),
        slug: resolvedSlug,
        status: pageStatus(),
      });
    }
    setPageModalOpen(false);
  };

  const TAG_COLOR_PRESETS = [
    { hex: '#6366f1', label: 'Indigo' },
    { hex: '#8b5cf6', label: 'Ungu' },
    { hex: '#10b981', label: 'Hijau' },
    { hex: '#0ea5e9', label: 'Biru Langit' },
    { hex: '#3b82f6', label: 'Biru' },
    { hex: '#f59e0b', label: 'Kuning' },
    { hex: '#f97316', label: 'Oranye' },
    { hex: '#ef4444', label: 'Merah' },
  ] as const;

  const [tagSlugTouched, setTagSlugTouched] = createSignal(false);

  const slugifyTag = (raw: string) =>
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  createEffect(() => {
    if (!tagModalOpen()) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingTag()) {
        setTagModalOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    onCleanup(() => document.removeEventListener('keydown', onKeyDown));
  });

  const openNewTagModal = () => {
    setEditingTagId(null);
    setTagName('');
    setTagSlug('');
    setTagSlugTouched(false);
    setTagDescription('');
    setTagColor('#6366f1');
    setTagNameError(null);
    setTagSlugError(null);
    setTagDescError(null);
    setTagModalOpen(true);
  };

  const openEditTagModal = (tag: TagItem) => {
    setEditingTagId(tag.id);
    setTagName(tag.name);
    setTagSlug(tag.slug);
    setTagSlugTouched(true);
    setTagDescription(tag.description);
    setTagColor(tag.color || '#6366f1');
    setTagNameError(null);
    setTagSlugError(null);
    setTagDescError(null);
    setTagModalOpen(true);
  };

  const handleSaveTag = async (e: Event) => {
    e.preventDefault();
    if (savingTag()) return;

    const editId = editingTagId();
    let nameErr = validateRequiredText(tagName(), 'Nama kategori', {
      minLength: 2,
      maxLength: 60,
    });
    let slugErr = validateSlug(tagSlug().toLowerCase(), {
      allowLeadingSlash: false,
      label: 'Alamat URL',
    });
    const descErr =
      tagDescription().trim().length > 240
        ? 'Deskripsi maksimal 240 karakter.'
        : null;

    const cleanName = tagName().trim();
    const resolvedSlug = (
      tagSlug().trim() ||
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    ).toLowerCase();

    if (
      !nameErr &&
      props.store
        .tags()
        .some((t) => t.id !== editId && t.name.toLowerCase() === cleanName.toLowerCase())
    ) {
      nameErr = `Kategori "${cleanName}" sudah ada.`;
    }
    if (
      !slugErr &&
      resolvedSlug &&
      props.store
        .tags()
        .some((t) => t.id !== editId && t.slug.toLowerCase() === resolvedSlug)
    ) {
      slugErr = `Slug "${resolvedSlug}" sudah digunakan kategori lain.`;
    }

    setTagNameError(nameErr);
    setTagSlugError(slugErr);
    setTagDescError(descErr);

    if (
      focusFirstInvalidField([
        ['tag-modal-name', nameErr],
        ['tag-modal-slug', slugErr],
        ['tag-modal-desc', descErr],
      ])
    ) {
      return;
    }

    const payload = {
      name: cleanName,
      slug: resolvedSlug || `kategori-${Date.now()}`,
      description: tagDescription().trim() || 'Kategori topik publikasi.',
      color: tagColor(),
    };

    setSavingTag(true);
    try {
      if (editId) {
        const previousTag = props.store.tags().find((t) => t.id === editId);
        const updated = await props.store.updateTag(editId, payload);
        if (
          previousTag &&
          postTagFilter().toLowerCase() === previousTag.name.toLowerCase()
        ) {
          setPostTagFilter(updated.name);
        }
      } else {
        await props.store.addTag(payload);
      }
      setEditingTagId(null);
      setTagName('');
      setTagSlug('');
      setTagDescription('');
      setTagNameError(null);
      setTagSlugError(null);
      setTagDescError(null);
      setTagModalOpen(false);
    } catch {
      // Store already rolled back and notified user; keep modal open
    } finally {
      setSavingTag(false);
    }
  };

  const publishedPosts = createMemo(() =>
    props.store.posts().filter((p) => p.status === 'Published'),
  );
  const draftPostsCount = createMemo(
    () => props.store.posts().filter((p) => p.status === 'Draft').length,
  );
  const scheduledPostsCount = createMemo(
    () => props.store.posts().filter((p) => p.status === 'Scheduled').length,
  );
  const totalViews = createMemo(() =>
    props.store.posts().reduce((acc, p) => acc + p.views, 0),
  );

  const postTagFilterOptions = createMemo(() => [
    { value: 'ALL', label: 'Semua kategori' },
    ...props.store.tags().map((t) => ({ value: t.name, label: t.name })),
  ]);

  // Reset selected category filter if that category was deleted
  createEffect(() => {
    const activeTag = postTagFilter();
    if (activeTag === 'ALL') return;
    const stillExists = props.store
      .tags()
      .some((t) => t.name.toLowerCase() === activeTag.toLowerCase());
    if (!stillExists) {
      setPostTagFilter('ALL');
    }
  });

  const filteredPosts = createMemo(() => {
    const q = postQuery().trim().toLowerCase();
    const sub = props.activePostsSub;
    const selectedTag = postTagFilter();
    return props.store.posts().filter((post) => {
      const matchSub =
        sub === 'all' ||
        (sub === 'drafts' && post.status === 'Draft') ||
        (sub === 'scheduled' && post.status === 'Scheduled') ||
        (sub === 'published' && post.status === 'Published');
      const matchTag =
        selectedTag === 'ALL' ||
        post.tag.toLowerCase() === selectedTag.toLowerCase();
      const matchQ =
        !q ||
        post.title.toLowerCase().includes(q) ||
        post.tag.toLowerCase().includes(q) ||
        post.excerpt.toLowerCase().includes(q);
      return matchSub && matchTag && matchQ;
    });
  });

  const [postsPage, setPostsPage] = createSignal(1);
  const [postsPageSize, setPostsPageSize] = createSignal(10);
  createEffect(() => {
    props.activePostsSub;
    postQuery();
    postTagFilter();
    setPostsPage(1);
  });
  const paginatedPosts = createMemo(() => {
    const list = filteredPosts();
    const size = postsPageSize();
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const current = Math.min(postsPage(), totalPages);
    const start = (current - 1) * size;
    return list.slice(start, start + size);
  });

  const [pagesQuery, setPagesQuery] = createSignal('');
  const [pagesPage, setPagesPage] = createSignal(1);
  const [pagesPageSize, setPagesPageSize] = createSignal(10);
  const filteredPages = createMemo(() => {
    const q = pagesQuery().trim().toLowerCase();
    if (!q) return props.store.pages();
    return props.store.pages().filter((p) =>
      `${p.title} ${p.slug}`.toLowerCase().includes(q),
    );
  });
  createEffect(() => {
    pagesQuery();
    setPagesPage(1);
  });
  const paginatedPages = createMemo(() => {
    const list = filteredPages();
    const size = pagesPageSize();
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const current = Math.min(pagesPage(), totalPages);
    const start = (current - 1) * size;
    return list.slice(start, start + size);
  });

  const [tagsQuery, setTagsQuery] = createSignal('');
  const [tagsPage, setTagsPage] = createSignal(1);
  const [tagsPageSize, setTagsPageSize] = createSignal(12);
  const filteredTags = createMemo(() => {
    const q = tagsQuery().trim().toLowerCase();
    if (!q) return props.store.tags();
    return props.store.tags().filter((t) =>
      `${t.name} ${t.slug} ${t.description}`.toLowerCase().includes(q),
    );
  });
  createEffect(() => {
    tagsQuery();
    setTagsPage(1);
  });
  const paginatedTags = createMemo(() => {
    const list = filteredTags();
    const size = tagsPageSize();
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const current = Math.min(tagsPage(), totalPages);
    const start = (current - 1) * size;
    return list.slice(start, start + size);
  });

  const pageTitleText = () =>
    props.activeNav === 'posts'
      ? POSTS_SUB_LABELS[props.activePostsSub]
      : NAV_TITLES[props.activeNav];

  return (
    <Show
      when={!postEditorOpen()}
      fallback={
        <PostEditor
          initialPost={editingPost()}
          defaultStatus={
            props.activePostsSub === 'scheduled'
              ? 'Scheduled'
              : props.activePostsSub === 'published'
                ? 'Published'
                : 'Draft'
          }
          defaultAuthor={props.currentUser.name}
          tags={props.store.tags()}
          onAutosave={handleAutosavePostEditor}
          onRegisterLeaveGuard={props.onRegisterLeaveGuard}
          onSave={handleSavePostEditor}
          onCancel={() => {
            setPostEditorOpen(false);
            setEditingPost(null);
          }}
        />
      }
    >
      <div
        class={`main-scroll flex-1 overflow-y-auto px-4 pt-5 pb-20 sm:px-6 sm:pb-8 md:px-8 md:pt-7 ${
          props.activeNav === 'view-site' ? 'flex flex-col gap-4 !pb-6' : 'space-y-5'
        }`}
      >
      {/* Page Header */}
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1">
          <h1 class="text-[22px] font-semibold tracking-tight text-[var(--text-primary)] leading-tight">
            {pageTitleText()}
          </h1>
          <p class="text-[13px] text-[var(--text-secondary)]">
            {NAV_SUBTITLES[props.activeNav]}
          </p>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <Show when={props.activeNav === 'posts'}>
            <button type="button" class="btn-primary" onClick={openNewPostModal}>
              <PlusIcon size={16} />
              <span>Tulis Postingan</span>
            </button>
          </Show>
          <Show
            when={
              props.activeNav === 'tags' &&
              canManagePagesAndTags(props.currentUser.role)
            }
          >
            <button type="button" class="btn-primary" onClick={openNewTagModal}>
              <PlusIcon size={16} />
              <span>Tambah Kategori</span>
            </button>
          </Show>
          <Show when={props.activeNav === 'pages'}>
            <button type="button" class="btn-primary" onClick={openNewPageModal}>
              <PlusIcon size={16} />
              <span>Buat Halaman</span>
            </button>
          </Show>
          <Show when={props.activeNav === 'users' && canManageUsers(props.currentUser.role)}>
            <button
              type="button"
              class="btn-primary"
              onClick={() => setCreateUserTrigger((n) => n + 1)}
            >
              <PlusIcon size={16} />
              <span>Tambah Pengguna</span>
            </button>
          </Show>
        </div>
      </div>

      <Switch>
        {/* 1. DASBOR */}
        <Match when={props.activeNav === 'dashboard'}>
          <div class="space-y-5">
            {/* Editorial Blog Hero Banner */}
            <section
              aria-label="Ringkasan publikasi blog"
              class="relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]"
            >
              {/* Smooth right-to-left linear gradient wash */}
              <div
                aria-hidden="true"
                class="pointer-events-none absolute inset-0 bg-gradient-to-l from-[#dfd8ff]/85 via-[#f1edff]/40 to-transparent dark:from-[#673de6]/25 dark:via-[#673de6]/8 dark:to-transparent"
              />

              <div class="relative flex flex-col md:flex-row items-stretch justify-between gap-6 px-6 py-6 sm:px-8 sm:py-7 min-h-[196px]">
                {/* Left Copy & CTA */}
                <div class="flex flex-col justify-center gap-3 max-w-md z-10">
                  <h2 class="text-[24px] sm:text-[26px] font-semibold tracking-tight leading-[1.2] text-[var(--text-primary)]">
                    Tulis &amp; publikasikan artikel berikutnya
                  </h2>
                  <p class="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                    Kelola draf tulisan, jadwalkan penerbitan artikel, dan pantau performa blog Anda di satu tempat.
                  </p>
                  <div class="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      class="btn-primary"
                      onClick={openNewPostModal}
                    >
                      <PlusIcon size={16} />
                      <span>Tulis artikel baru</span>
                    </button>
                    <button
                      type="button"
                      class="subview-back-btn"
                      onClick={() => props.onSelectPostsSub('all')}
                    >
                      Kelola postingan
                    </button>
                  </div>
                </div>

                {/* Right Layered Editorial UI Illustration */}
                <div
                  aria-hidden="true"
                  class="hidden md:block relative w-[360px] lg:w-[410px] shrink-0 select-none"
                >
                  {/* Floating tilted purple badge icon */}
                  <div class="absolute left-0 bottom-7 z-20 w-12 h-12 rounded-[14px] bg-[var(--brand-primary)] text-white shadow-lg shadow-[#673de6]/30 -rotate-12 inline-flex items-center justify-center">
                    <PostsIcon size={22} />
                  </div>

                  {/* Back Posts preview card */}
                  <div class="absolute left-7 right-0 -bottom-7 rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-md p-4 space-y-2.5">
                    <div class="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      Postingan
                    </div>

                    {/* Row 1 */}
                    <div class="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--surface-subtle)]">
                      <div class="flex items-center gap-2.5 min-w-0">
                        <div class="w-12 h-9 rounded-lg bg-gradient-to-br from-violet-500 via-fuchsia-500 to-amber-400 shrink-0 flex items-center justify-center">
                          <span class="w-6 h-5 rounded bg-white/90 block" />
                        </div>
                        <div class="min-w-0">
                          <div class="text-[11.5px] font-semibold text-[var(--text-primary)] truncate">
                            Editorial &rsquo;26
                          </div>
                          <div class="text-[10px] text-[var(--text-muted)]">
                            Terbit hari ini
                          </div>
                        </div>
                      </div>
                      <div class="text-right shrink-0 pl-2 border-l border-[var(--border-subtle)]">
                        <div class="text-[9.5px] text-[var(--text-muted)]">Rasio buka</div>
                        <div class="text-[11.5px] font-bold text-[var(--text-primary)]">68%</div>
                      </div>
                    </div>

                    {/* Row 2 peeking */}
                    <div class="flex items-center gap-2.5 p-2 rounded-xl bg-[var(--surface-subtle)] opacity-70">
                      <div class="w-12 h-7 rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 shrink-0" />
                      <div class="space-y-1 flex-1">
                        <div class="h-2 w-24 rounded-full bg-[var(--border-strong)]" />
                        <div class="h-1.5 w-16 rounded-full bg-[var(--border-subtle)]" />
                      </div>
                    </div>
                  </div>

                  {/* Floating Readers / Sparkline Stat Card */}
                  <div class="absolute right-4 -top-1 z-30 w-[166px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)] p-3.5">
                    <div class="text-[10.5px] font-medium text-[var(--text-muted)]">
                      Pembaca aktif
                    </div>
                    <div class="mt-0.5 flex items-center gap-1.5">
                      <strong class="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">
                        {formatCount(totalViews())}
                      </strong>
                      <span class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        +18,4%
                      </span>
                    </div>

                    {/* Smooth Emerald Sparkline */}
                    <svg
                      viewBox="0 0 140 44"
                      class="w-full h-10 mt-2 overflow-visible"
                      fill="none"
                    >
                      <defs>
                        <linearGradient id="bannerSparkFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stop-color="#10b981" stop-opacity="0.22" />
                          <stop offset="100%" stop-color="#10b981" stop-opacity="0" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M2 36 C 24 34, 34 31, 52 29 C 72 27, 84 23, 102 18 C 116 14, 126 10, 136 6 L 136 42 L 2 42 Z"
                        fill="url(#bannerSparkFill)"
                      />
                      <path
                        d="M2 36 C 24 34, 34 31, 52 29 C 72 27, 84 23, 102 18 C 116 14, 126 10, 136 6"
                        stroke="#059669"
                        stroke-width="2"
                        stroke-linecap="round"
                      />
                      <circle cx="136" cy="6" r="3" fill="#059669" />
                    </svg>
                  </div>
                </div>
              </div>
            </section>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
              <button
                type="button"
                class="flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-subtle)]"
                onClick={() => props.onSelectPostsSub('drafts')}
              >
                <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                  <EditIcon size={20} />
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Draf Postingan</span>
                  <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {draftPostsCount()}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">Siap disunting</span>
                </div>
              </button>

              <button
                type="button"
                class="flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-subtle)] sm:border-l lg:border-l-0 border-[var(--border-subtle)]"
                onClick={() => props.onSelectPostsSub('published')}
              >
                <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                  <PostsIcon size={20} />
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Postingan Terbit</span>
                  <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {publishedPosts().length}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">
                    {draftPostsCount()} draf · {scheduledPostsCount()} terjadwal
                  </span>
                </div>
              </button>

              <button
                type="button"
                class="flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-subtle)]"
                onClick={() => props.onSelectPostsSub('all')}
              >
                <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                  <EyeIcon size={20} />
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Total Pembacaan</span>
                  <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {formatCount(totalViews())}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">Akumulasi tayangan</span>
                </div>
              </button>

              <button
                type="button"
                class="flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-subtle)] sm:border-l lg:border-l-0 border-[var(--border-subtle)]"
                onClick={() =>
                  props.onSelectNav(
                    canManagePagesAndTags(props.currentUser.role) ? 'tags' : 'posts',
                  )
                }
              >
                <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                  <TagsIcon size={20} />
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Kategori Aktif</span>
                  <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {props.store.tags().length}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">
                    Topik konten terpasang
                  </span>
                </div>
              </button>

              <button
                type="button"
                class="flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-subtle)] sm:col-span-2 lg:col-span-1"
                onClick={() => props.onSelectNav('pages')}
              >
                <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                  <PagesIcon size={20} />
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Halaman Aktif</span>
                  <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {props.store.pages().length}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">
                    {props.store.tags().length} kategori aktif
                  </span>
                </div>
              </button>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section class={`${cardSurfaceClass} space-y-4`} aria-label="Postingan terbaru">
                <div class="flex items-center justify-between gap-3">
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Postingan Terbaru
                  </h2>
                  <button
                    type="button"
                    class={textLinkBtnClass}
                    onClick={() => props.onSelectPostsSub('all')}
                  >
                    Lihat semua
                  </button>
                </div>

                <Show
                  when={props.store.posts().length > 0}
                  fallback={
                    <EmptyState
                      variant="posts"
                      compact
                      title="Belum ada postingan"
                      description="Mulai tulis artikel pertama Anda untuk ditampilkan di sini."
                      actionLabel="Tulis postingan baru"
                      onAction={openNewPostModal}
                    />
                  }
                >
                  <div class="flex flex-col gap-3">
                    <For each={props.store.posts().slice(0, 4)}>
                      {(post) => (
                        <div class={itemRowClass}>
                          <div class="min-w-0 flex-1 space-y-1.5">
                            <strong class="block text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                              {post.title}
                            </strong>
                            <div class="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                              <span class={tagPillClass}>{post.tag}</span>
                              <span
                                class={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeToneClass(
                                  post.status === 'Published'
                                    ? 'success'
                                    : post.status === 'Scheduled'
                                      ? 'brand'
                                      : 'neutral',
                                )}`}
                              >
                                {postStatusLabel(post.status)}
                              </span>
                              <span>•</span>
                              <span>{post.updatedAt}</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </For>
                  </div>
                </Show>
              </section>

              <section class={`${cardSurfaceClass} space-y-4`} aria-label="Kategori populer">
                <div class="flex items-center justify-between gap-3">
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Kategori Populer
                  </h2>
                  <Show when={canManagePagesAndTags(props.currentUser.role)}>
                    <button
                      type="button"
                      class={textLinkBtnClass}
                      onClick={() => props.onSelectNav('tags')}
                    >
                      Kelola kategori
                    </button>
                  </Show>
                </div>

                <Show
                  when={props.store.tags().length > 0}
                  fallback={
                    <EmptyState
                      variant="tags"
                      compact
                      title="Belum ada kategori"
                      description="Tambahkan kategori agar artikel blog tersusun rapi."
                      actionLabel={
                        canManagePagesAndTags(props.currentUser.role)
                          ? 'Tambah kategori baru'
                          : undefined
                      }
                      onAction={openNewTagModal}
                    />
                  }
                >
                  <div class="flex flex-col gap-3">
                    <For
                      each={[...props.store.tags()]
                        .sort((a, b) => {
                          const countA = props.store
                            .posts()
                            .filter((p) => p.tag.toLowerCase() === a.name.toLowerCase()).length;
                          const countB = props.store
                            .posts()
                            .filter((p) => p.tag.toLowerCase() === b.name.toLowerCase()).length;
                          return countB - countA;
                        })
                        .slice(0, 4)}
                    >
                      {(tag) => {
                        const count = () =>
                          props.store
                            .posts()
                            .filter((p) => p.tag.toLowerCase() === tag.name.toLowerCase()).length;
                        return (
                          <div class={itemRowClass}>
                            <div class="min-w-0 flex-1 space-y-1">
                              <div class="flex items-center gap-2">
                                <span
                                  class="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ background: tag.color }}
                                />
                                <strong class="block text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                                  {tag.name}
                                </strong>
                              </div>
                              <p class="text-xs text-[var(--text-secondary)] truncate">
                                {tag.description}
                              </p>
                            </div>
                            <span class={tagPillClass}>{count()} artikel</span>
                          </div>
                        );
                      }}
                    </For>
                  </div>
                </Show>
              </section>
            </div>
          </div>
        </Match>

        {/* 2. LIHAT SITUS */}
        <Match when={props.activeNav === 'view-site'}>
          <section
            class="flex-1 flex flex-col min-h-[580px] rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] overflow-hidden"
            aria-label="Pratinjau Situs Publik"
          >
            {/* Preview Browser Toolbar */}
            <div class="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
              {/* URL Pill */}
              <div class="flex items-center gap-2 min-w-0 flex-1 max-w-xl h-9 px-3 rounded-[var(--radius-control)] border border-[var(--border-input)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]">
                <span
                  class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                  aria-hidden="true"
                />
                <GlobeIcon size={14} class="text-[var(--text-muted)] shrink-0" />
                <span class="text-xs font-medium text-[var(--text-secondary)] truncate select-all">
                  {LIVE_SITE_URL}
                </span>
              </div>

              {/* Viewport & Actions */}
              <div class="flex items-center gap-2 shrink-0">
                <div
                  class="hidden sm:inline-flex items-center gap-0.5 h-9 p-0.5 rounded-[var(--radius-control)] border border-[var(--border-input)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]"
                  role="group"
                  aria-label="Ukuran layar pratinjau"
                >
                  <button
                    type="button"
                    class={`inline-flex items-center justify-center w-[30px] h-[30px] aspect-square shrink-0 rounded-[calc(var(--radius-control)-2px)] transition-colors cursor-pointer ${
                      siteViewport() === 'desktop'
                        ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                    aria-label="Tampilan desktop"
                    aria-pressed={siteViewport() === 'desktop'}
                    data-tooltip="Tampilan desktop"
                    onClick={() => setSiteViewport('desktop')}
                  >
                    <MonitorIcon size={15} />
                  </button>
                  <button
                    type="button"
                    class={`inline-flex items-center justify-center w-[30px] h-[30px] aspect-square shrink-0 rounded-[calc(var(--radius-control)-2px)] transition-colors cursor-pointer ${
                      siteViewport() === 'tablet'
                        ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                    aria-label="Tampilan tablet"
                    aria-pressed={siteViewport() === 'tablet'}
                    data-tooltip="Tampilan tablet"
                    onClick={() => setSiteViewport('tablet')}
                  >
                    <TabletIcon size={15} />
                  </button>
                  <button
                    type="button"
                    class={`inline-flex items-center justify-center w-[30px] h-[30px] aspect-square shrink-0 rounded-[calc(var(--radius-control)-2px)] transition-colors cursor-pointer ${
                      siteViewport() === 'mobile'
                        ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                    aria-label="Tampilan ponsel"
                    aria-pressed={siteViewport() === 'mobile'}
                    data-tooltip="Tampilan ponsel"
                    onClick={() => setSiteViewport('mobile')}
                  >
                    <SmartphoneIcon size={15} />
                  </button>
                </div>

                <button
                  type="button"
                  class="btn-icon-square"
                  aria-label="Muat ulang situs"
                  data-tooltip="Muat ulang situs"
                  onClick={reloadLiveSite}
                >
                  <RefreshIcon size={15} class={siteLoading() ? 'animate-spin' : ''} />
                </button>

                <a
                  href={LIVE_SITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  class="btn-icon-square"
                  aria-label="Buka di tab baru"
                  data-tooltip="Buka di tab baru"
                >
                  <ExternalLinkIcon size={15} />
                </a>
              </div>
            </div>

            {/* Live Embedded Website Canvas */}
            <div class="relative flex-1 flex justify-center bg-[var(--canvas-bg)] overflow-hidden">
              <Show when={siteLoading()}>
                <div class="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 bg-[var(--canvas-bg)]/80 backdrop-blur-[2px]">
                  <span class="w-6 h-6 rounded-full border-2 border-[var(--border-strong)] border-t-[var(--brand-primary)] animate-spin" />
                  <span class="text-xs font-medium text-[var(--text-secondary)]">
                    Memuat situs...
                  </span>
                </div>
              </Show>

              <div
                class={`h-full transition-[width] duration-300 ease-out bg-white ${
                  siteViewport() === 'mobile'
                    ? 'w-[390px] max-w-full border-x border-[var(--border-subtle)] shadow-lg'
                    : siteViewport() === 'tablet'
                      ? 'w-[768px] max-w-full border-x border-[var(--border-subtle)] shadow-lg'
                      : 'w-full'
                }`}
              >
                <For each={[siteReloadKey()]}>
                  {() => (
                    <iframe
                      src={LIVE_SITE_URL}
                      title="Pratinjau Situs Publik"
                      class="w-full h-full border-0 block bg-white"
                      loading="eager"
                      referrerPolicy="no-referrer-when-downgrade"
                      onLoad={() => setSiteLoading(false)}
                    />
                  )}
                </For>
              </div>
            </div>
          </section>
        </Match>

        {/* 3. POSTINGAN */}
        <Match when={props.activeNav === 'posts'}>
          <div class="space-y-4">
            {/* Submenu Status Postingan (di atas pembungkus outline) */}
            <nav
              class="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto overflow-y-hidden"
              aria-label="Submenu status postingan"
            >
              <For
                each={[
                  {
                    id: 'all' as PostsSubId,
                    label: 'Semua',
                    count: () => props.store.posts().length,
                  },
                  {
                    id: 'drafts' as PostsSubId,
                    label: 'Draf',
                    count: draftPostsCount,
                  },
                  {
                    id: 'scheduled' as PostsSubId,
                    label: 'Dijadwalkan',
                    count: scheduledPostsCount,
                  },
                  {
                    id: 'published' as PostsSubId,
                    label: 'Terbit',
                    count: () => publishedPosts().length,
                  },
                ]}
              >
                {(tab) => {
                  const isActive = () => props.activePostsSub === tab.id;
                  return (
                    <button
                      type="button"
                      aria-current={isActive() ? 'page' : undefined}
                      class={`relative inline-flex items-center gap-2 px-3.5 py-2.5 text-[13.5px] whitespace-nowrap transition-colors cursor-pointer ${
                        isActive()
                          ? 'text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)]'
                      }`}
                      onClick={() => props.onSelectPostsSub(tab.id)}
                    >
                      <span>{tab.label}</span>
                      <span
                        class={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums ${
                          isActive()
                            ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {tab.count()}
                      </span>
                      <Show when={isActive()}>
                        <span
                          class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[var(--brand-primary)]"
                          aria-hidden="true"
                        />
                      </Show>
                    </button>
                  );
                }}
              </For>
            </nav>

            <section class={`${cardSurfaceClass} space-y-4`} aria-label="Daftar Postingan">
              <Show when={props.store.syncError()}>
                {(errMsg) => (
                  <div
                    role="alert"
                    class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-red-200 dark:border-red-500/35 bg-red-50/90 dark:bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
                  >
                    <span>{errMsg()}</span>
                    <button
                      type="button"
                      class="px-2.5 py-1 rounded-[var(--radius-compact)] border border-red-300 dark:border-red-500/40 bg-white/80 dark:bg-transparent text-xs font-semibold hover:bg-red-100/80 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
                      onClick={() => void props.store.syncPostsFromServer()}
                    >
                      Coba lagi
                    </button>
                  </div>
                )}
              </Show>

              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div class="relative flex-1 min-w-[200px] max-w-md">
                  <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] inline-flex">
                    <SearchIcon size={16} />
                  </span>
                  <input
                    type="search"
                    class="domain-input !pl-9"
                    placeholder="Cari judul, kategori, atau ringkasan postingan..."
                    value={postQuery()}
                    onInput={(e) => setPostQuery(e.currentTarget.value)}
                  />
                </div>

                <div class="w-full sm:w-[200px] shrink-0">
                  <SelectDropdown<string>
                    ariaLabel="Filter berdasarkan kategori"
                    value={postTagFilter()}
                    options={postTagFilterOptions()}
                    onChange={setPostTagFilter}
                  />
                </div>
              </div>

            <Show
              when={filteredPosts().length > 0}
              fallback={
                <EmptyState
                  variant={postQuery().trim() || postTagFilter() !== 'ALL' ? 'search' : 'posts'}
                  title={
                    postQuery().trim() || postTagFilter() !== 'ALL'
                      ? 'Postingan tidak ditemukan'
                      : props.activePostsSub === 'drafts'
                        ? 'Belum ada draf postingan'
                        : props.activePostsSub === 'scheduled'
                          ? 'Belum ada postingan terjadwal'
                          : 'Belum ada postingan untuk dikelola'
                  }
                  description={
                    postTagFilter() !== 'ALL' && !postQuery().trim()
                      ? `Belum ada postingan pada kategori "${postTagFilter()}".`
                      : postQuery().trim() || postTagFilter() !== 'ALL'
                        ? 'Tidak ada artikel yang cocok dengan filter dan kata kunci pencarian Anda.'
                        : props.activePostsSub === 'drafts'
                          ? 'Mulai tulis ide artikel Anda dan simpan sebagai draf kapan saja.'
                          : props.activePostsSub === 'scheduled'
                            ? 'Atur jadwal terbit agar artikel dipublikasikan secara otomatis.'
                            : 'Tulis dan publikasikan artikel pertama Anda untuk mulai mengisi blog.'
                  }
                  actionLabel={
                    postQuery().trim() || postTagFilter() !== 'ALL'
                      ? 'Reset filter'
                      : props.activePostsSub === 'scheduled'
                        ? 'Jadwalkan postingan'
                        : 'Tulis postingan baru'
                  }
                  onAction={() => {
                    if (postQuery().trim() || postTagFilter() !== 'ALL') {
                      setPostQuery('');
                      setPostTagFilter('ALL');
                    } else {
                      openNewPostModal();
                    }
                  }}
                />
              }
            >
              <div class="flex flex-col gap-3">
                <For each={paginatedPosts()}>
                  {(post) => (
                    <article class={itemRowClass}>
                      <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex flex-wrap items-center gap-2">
                          <h3 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                            {post.title}
                          </h3>
                          <span class={tagPillClass}>{post.tag}</span>
                        </div>
                        <p class="text-[12.5px] text-[var(--text-secondary)]">{post.excerpt}</p>
                        <div class="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span>{post.author}</span>
                          <span>•</span>
                          <span>{formatCount(post.views)} pembaca</span>
                          <span>•</span>
                          <span>
                            {post.status === 'Scheduled' && post.scheduledAt
                              ? `Terbit ${post.scheduledAt}`
                              : `Diperbarui ${post.updatedAt}`}
                          </span>
                        </div>
                      </div>

                      <div class="flex items-center gap-2 shrink-0">
                        <Show
                          when={canEditPost(post)}
                          fallback={
                            <span
                              class={`inline-flex items-center px-2.5 py-1 rounded-full text-[11.5px] font-semibold ${badgeToneClass(
                                post.status === 'Published'
                                  ? 'success'
                                  : post.status === 'Scheduled'
                                    ? 'brand'
                                    : 'neutral',
                              )}`}
                            >
                              {postStatusLabel(post.status)}
                            </span>
                          }
                        >
                          <SelectDropdown<PostStatus>
                            variant="pill"
                            ariaLabel={`Status postingan ${post.title}`}
                            value={post.status}
                            options={POST_STATUS_OPTIONS}
                            onChange={(nextStatus) =>
                              void props.store
                                .updatePost(post.id, { status: nextStatus })
                                .catch(() => {})
                            }
                          />
                          <ActionMenu
                            ariaLabel={`Opsi aksi postingan ${post.title}`}
                            items={[
                              {
                                label: 'Edit postingan',
                                icon: () => <EditIcon size={15} />,
                                onClick: () => openEditPostModal(post),
                              },
                              {
                                label:
                                  post.status === 'Published'
                                    ? 'Pindahkan ke draf'
                                    : 'Terbitkan sekarang',
                                icon: () => <CheckIcon size={15} />,
                                onClick: () =>
                                  void props.store
                                    .updatePost(post.id, {
                                      status: post.status === 'Published' ? 'Draft' : 'Published',
                                    })
                                    .catch(() => {}),
                              },
                              {
                                label: 'Pindahkan ke sampah',
                                icon: () => <TrashIcon size={15} />,
                                danger: true,
                                dividerBefore: true,
                                onClick: () =>
                                  setPendingDelete({
                                    title: 'Pindahkan postingan ke sampah?',
                                    description: () => (
                                      <>
                                        Postingan{' '}
                                        <strong class="font-semibold text-[var(--text-primary)] break-words">
                                          {post.title}
                                        </strong>{' '}
                                        akan dipindahkan ke Tempat Sampah dan masih dapat dipulihkan.
                                      </>
                                    ),
                                    confirmLabel: 'Pindahkan',
                                    onConfirm: () => props.store.deletePost(post.id),
                                  }),
                              },
                            ]}
                          />
                        </Show>
                      </div>
                    </article>
                  )}
                </For>
              </div>

              <Pagination
                page={postsPage()}
                pageSize={postsPageSize()}
                totalItems={filteredPosts().length}
                itemLabel="postingan"
                onPageChange={setPostsPage}
                onPageSizeChange={(size) => {
                  setPostsPageSize(size);
                  setPostsPage(1);
                }}
              />
            </Show>
            </section>
          </div>
        </Match>

        {/* 4. PAGES */}
        <Match when={props.activeNav === 'pages'}>
          <section class={`${cardSurfaceClass} space-y-4`} aria-label="Daftar Pages">
            <Show when={props.store.pagesSyncError()}>
              {(errMsg) => (
                <div
                  role="alert"
                  class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-red-200 dark:border-red-500/35 bg-red-50/90 dark:bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
                >
                  <span>{errMsg()}</span>
                  <button
                    type="button"
                    class="px-2.5 py-1 rounded-[var(--radius-compact)] border border-red-300 dark:border-red-500/40 bg-white/80 dark:bg-transparent text-xs font-semibold hover:bg-red-100/80 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
                    onClick={() => void props.store.syncPagesFromServer()}
                  >
                    Coba lagi
                  </button>
                </div>
              )}
            </Show>

            <div class="relative max-w-md">
              <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] inline-flex">
                <SearchIcon size={16} />
              </span>
              <input
                type="search"
                class="domain-input !pl-9"
                placeholder="Cari judul atau slug halaman..."
                value={pagesQuery()}
                onInput={(e) => setPagesQuery(e.currentTarget.value)}
              />
            </div>

            <Show
              when={filteredPages().length > 0}
              fallback={
                <EmptyState
                  variant={pagesQuery().trim() ? 'search' : 'pages'}
                  title={pagesQuery().trim() ? 'Halaman tidak ditemukan' : 'Belum ada halaman statis'}
                  description={
                    pagesQuery().trim()
                      ? 'Coba kata kunci lain untuk menemukan halaman yang Anda cari.'
                      : 'Buat halaman seperti Tentang, Kontak, atau Kebijakan untuk melengkapi situs Anda.'
                  }
                  actionLabel={pagesQuery().trim() ? 'Reset pencarian' : 'Buat halaman baru'}
                  onAction={() => {
                    if (pagesQuery().trim()) {
                      setPagesQuery('');
                    } else {
                      openNewPageModal();
                    }
                  }}
                />
              }
            >
              <div class="flex flex-col gap-3">
                <For each={paginatedPages()}>
                  {(page) => (
                    <article class={itemRowClass}>
                      <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex flex-wrap items-center gap-2">
                          <h3 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                            {page.title}
                          </h3>
                          <span class={tagPillClass}>{page.slug}</span>
                        </div>
                        <p class="text-xs text-[var(--text-muted)]">
                          Terakhir diperbarui: {page.updatedAt}
                        </p>
                      </div>

                      <div class="flex items-center gap-2 shrink-0">
                        <SelectDropdown<PageStatus>
                          variant="pill"
                          ariaLabel={`Status halaman ${page.title}`}
                          value={page.status}
                          options={PAGE_STATUS_OPTIONS}
                          onChange={(next) => props.store.updatePage(page.id, { status: next })}
                        />
                        <ActionMenu
                          ariaLabel={`Opsi aksi halaman ${page.title}`}
                          items={[
                            {
                              label: 'Edit halaman',
                              icon: () => <EditIcon size={15} />,
                              onClick: () => openEditPageModal(page),
                            },
                            {
                              label:
                                page.status === 'Published'
                                  ? 'Jadikan draf'
                                  : 'Terbitkan halaman',
                              icon: () => <CheckIcon size={15} />,
                              onClick: () =>
                                props.store.updatePage(page.id, {
                                  status: page.status === 'Published' ? 'Draft' : 'Published',
                                }),
                            },
                            {
                              label: 'Pindahkan ke sampah',
                              icon: () => <TrashIcon size={15} />,
                              danger: true,
                              dividerBefore: true,
                              onClick: () =>
                                setPendingDelete({
                                  title: 'Pindahkan halaman ke sampah?',
                                  description: () => (
                                    <>
                                      Halaman{' '}
                                      <strong class="font-semibold text-[var(--text-primary)] break-words">
                                        {page.title}
                                      </strong>{' '}
                                      akan dipindahkan ke Tempat Sampah dan masih dapat dipulihkan.
                                    </>
                                  ),
                                  confirmLabel: 'Pindahkan',
                                  onConfirm: () => props.store.deletePage(page.id),
                                }),
                            },
                          ]}
                        />
                      </div>
                    </article>
                  )}
                </For>
              </div>

              <Pagination
                page={pagesPage()}
                pageSize={pagesPageSize()}
                totalItems={filteredPages().length}
                itemLabel="halaman"
                onPageChange={setPagesPage}
                onPageSizeChange={(size) => {
                  setPagesPageSize(size);
                  setPagesPage(1);
                }}
              />
            </Show>
          </section>
        </Match>

        {/* 5. TAGS */}
        <Match when={props.activeNav === 'tags'}>
          <Show
            when={canManagePagesAndTags(props.currentUser.role)}
            fallback={
              <section class={cardSurfaceClass}>
                <p class="text-sm text-[var(--text-secondary)]">
                  Anda tidak memiliki izin untuk mengakses halaman manajemen kategori.
                </p>
              </section>
            }
          >
            <Show when={props.store.tagsSyncError()}>
              {(errMsg) => (
                <div
                  role="alert"
                  class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-red-200 dark:border-red-500/35 bg-red-50/90 dark:bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
                >
                  <span>{errMsg()}</span>
                  <button
                    type="button"
                    class="px-2.5 py-1 rounded-[var(--radius-compact)] border border-red-300 dark:border-red-500/40 bg-white/80 dark:bg-transparent text-xs font-semibold hover:bg-red-100/80 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
                    onClick={() => void props.store.syncTagsFromServer()}
                  >
                    Coba lagi
                  </button>
                </div>
              )}
            </Show>

            <div class="relative max-w-md">
              <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] inline-flex">
                <SearchIcon size={16} />
              </span>
              <input
                type="search"
                class="domain-input !pl-9"
                placeholder="Cari nama, slug, atau deskripsi kategori..."
                value={tagsQuery()}
                onInput={(e) => setTagsQuery(e.currentTarget.value)}
              />
            </div>

            <Show
              when={filteredTags().length > 0}
              fallback={
                <section class={cardSurfaceClass} aria-label="Kategori kosong">
                  <EmptyState
                    variant={tagsQuery().trim() ? 'search' : 'tags'}
                    title={
                      tagsQuery().trim()
                        ? 'Kategori tidak ditemukan'
                        : 'Belum ada kategori untuk dikelola'
                    }
                    description={
                      tagsQuery().trim()
                        ? 'Coba kata kunci lain untuk menemukan kategori yang Anda cari.'
                        : 'Tambahkan kategori untuk mengelompokkan artikel dan memudahkan pembaca menjelajah topik.'
                    }
                    actionLabel={tagsQuery().trim() ? 'Reset pencarian' : 'Tambah kategori baru'}
                    onAction={() => {
                      if (tagsQuery().trim()) {
                        setTagsQuery('');
                      } else {
                        openNewTagModal();
                      }
                    }}
                  />
                </section>
              }
            >
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <For each={paginatedTags()}>
                  {(tag) => {
                    const count = () =>
                      props.store
                        .posts()
                        .filter((p) => p.tag.toLowerCase() === tag.name.toLowerCase()).length;
                    const openTagPosts = () => {
                      setPostQuery('');
                      setPostTagFilter(tag.name);
                      props.onSelectPostsSub('all');
                    };
                    const requestDeleteTag = () => {
                      const affected = count();
                      const remaining = props.store.tags().filter((t) => t.id !== tag.id);
                      const fallbackName = remaining[0]?.name || 'Umum';
                      setPendingDelete({
                        title: 'Pindahkan kategori ke sampah?',
                        description: () => (
                          <>
                            Kategori{' '}
                            <strong class="font-semibold text-[var(--text-primary)] break-words">
                              {tag.name}
                            </strong>{' '}
                            akan dipindahkan ke Tempat Sampah dan masih dapat dipulihkan.
                          </>
                        ),
                        warningText:
                          affected > 0
                            ? `Digunakan oleh ${affected} postingan dan akan dipindahkan otomatis ke "${fallbackName}".`
                            : undefined,
                        confirmLabel: 'Pindahkan',
                        onConfirm: () => props.store.deleteTag(tag.id),
                      });
                    };
                    return (
                      <article class="flex flex-col gap-3 p-5 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-white)]">
                        <div class="flex items-center justify-between gap-2">
                          <div class="inline-flex items-center gap-2">
                            <span
                              class="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ background: tag.color }}
                            />
                            <span class={tagPillClass}>/{tag.slug}</span>
                          </div>
                          <span
                            class={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeToneClass('neutral')}`}
                          >
                            {count()} postingan
                          </span>
                        </div>

                        <div class="space-y-1">
                          <h3 class="text-[15px] font-semibold text-[var(--text-primary)]">
                            {tag.name}
                          </h3>
                          <p class="text-[12.5px] text-[var(--text-secondary)]">
                            {tag.description}
                          </p>
                        </div>

                        <div class="mt-auto pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            class={textLinkBtnClass}
                            onClick={openTagPosts}
                          >
                            Lihat postingan
                          </button>
                          <ActionMenu
                            ariaLabel={`Opsi aksi kategori ${tag.name}`}
                            items={[
                              {
                                label: 'Lihat postingan',
                                icon: () => <EyeIcon size={15} />,
                                onClick: openTagPosts,
                              },
                              {
                                label: 'Edit kategori',
                                icon: () => <EditIcon size={15} />,
                                onClick: () => openEditTagModal(tag),
                              },
                              {
                                label: 'Pindahkan ke sampah',
                                icon: () => <TrashIcon size={15} />,
                                danger: true,
                                dividerBefore: true,
                                onClick: requestDeleteTag,
                              },
                            ]}
                          />
                        </div>
                      </article>
                    );
                  }}
                </For>
              </div>

              <div class="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-white)] px-5 pb-4 pt-1">
                <Pagination
                  page={tagsPage()}
                  pageSize={tagsPageSize()}
                  totalItems={filteredTags().length}
                  itemLabel="kategori"
                  pageSizeOptions={[12, 24, 48]}
                  onPageChange={setTagsPage}
                  onPageSizeChange={(size) => {
                    setTagsPageSize(size);
                    setTagsPage(1);
                  }}
                />
              </div>
            </Show>
          </Show>
        </Match>

        {/* 6. PENGGUNA */}
        <Match when={props.activeNav === 'users'}>
          <Show
            when={canManageUsers(props.currentUser.role)}
            fallback={
              <section class={cardSurfaceClass}>
                <p class="text-sm text-[var(--text-secondary)]">
                  Anda tidak memiliki izin untuk mengakses halaman manajemen pengguna.
                </p>
              </section>
            }
          >
            <UsersView
              currentUser={props.currentUser}
              csrfToken={props.csrfToken}
              createTrigger={createUserTrigger()}
              onCurrentUserUpdated={props.onCurrentUserUpdated}
            />
          </Show>
        </Match>

        {/* 7. GALERI */}
        <Match when={props.activeNav === 'gallery'}>
          <GalleryView userRole={props.currentUser.role} />
        </Match>

        {/* 8. TEMPAT SAMPAH */}
        <Match when={props.activeNav === 'trash'}>
          <TrashView
            onPostRestored={() => void props.store.syncPostsFromServer()}
            onPageRestored={() => void props.store.syncPagesFromServer()}
            onTagRestored={() => void props.store.syncTagsFromServer()}
          />
        </Match>
      </Switch>

      {/* MODAL: BUAT / EDIT HALAMAN */}
      <Show when={pageModalOpen()}>
        <div class="modal-backdrop" onClick={() => setPageModalOpen(false)}>
          <div
            class="modal-card modal-card-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="page-modal-heading"
            onClick={(e) => e.stopPropagation()}
          >
            <div class="modal-header">
              <h2 id="page-modal-heading" class="modal-title">
                {editingPageId() ? 'Edit Halaman' : 'Buat Halaman Baru'}
              </h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal halaman"
                onClick={() => setPageModalOpen(false)}
              >
                <CloseIcon size={17} />
              </button>
            </div>
            <form class="flex flex-col gap-4" onSubmit={handleSavePage} novalidate>
              <div class="form-field">
                <label for="page-modal-title">
                  Judul Halaman <span aria-hidden="true" class="text-red-500">*</span>
                </label>
                <input
                  id="page-modal-title"
                  name="pageTitle"
                  type="text"
                  class="domain-input"
                  required
                  placeholder="Contoh: Sponsor & Iklan"
                  value={pageTitle()}
                  aria-invalid={pageTitleError() ? 'true' : 'false'}
                  aria-describedby={pageTitleError() ? 'page-modal-title-error' : undefined}
                  onInput={(e) => {
                    setPageTitle(e.currentTarget.value);
                    if (pageTitleError()) setPageTitleError(null);
                  }}
                  onBlur={() => {
                    if (pageTitle().trim()) {
                      setPageTitleError(
                        validateRequiredText(pageTitle(), 'Judul halaman', {
                          minLength: 2,
                          maxLength: 120,
                        }),
                      );
                    }
                  }}
                />
                <FieldError id="page-modal-title-error" message={pageTitleError()} />
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="form-field">
                  <label for="page-modal-slug">Alamat URL</label>
                  <input
                    id="page-modal-slug"
                    name="pageSlug"
                    type="text"
                    class="domain-input"
                    autocapitalize="none"
                    autocorrect="off"
                    spellcheck={false}
                    placeholder="/sponsor"
                    value={pageSlug()}
                    aria-invalid={pageSlugError() ? 'true' : 'false'}
                    aria-describedby={pageSlugError() ? 'page-modal-slug-error' : undefined}
                    onInput={(e) => {
                      setPageSlug(e.currentTarget.value);
                      if (pageSlugError()) setPageSlugError(null);
                    }}
                    onBlur={() => {
                      if (pageSlug().trim()) {
                        setPageSlugError(
                          validateSlug(pageSlug().toLowerCase(), {
                            allowLeadingSlash: true,
                            label: 'Alamat URL',
                          }),
                        );
                      }
                    }}
                  />
                  <FieldError id="page-modal-slug-error" message={pageSlugError()} />
                </div>
                <div class="form-field">
                  <span>Status</span>
                  <SelectDropdown<PageStatus>
                    ariaLabel="Status Halaman"
                    value={pageStatus()}
                    options={PAGE_STATUS_OPTIONS}
                    onChange={setPageStatus}
                  />
                </div>
              </div>
              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setPageModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  Simpan Halaman
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      {/* MODAL: TAMBAH / EDIT KATEGORI */}
      <Show when={tagModalOpen()}>
        <div
          class="modal-backdrop"
          onClick={() => {
            if (!savingTag()) setTagModalOpen(false);
          }}
        >
          <div
            class="modal-card modal-card-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tag-modal-heading"
            onClick={(e) => e.stopPropagation()}
          >
            <div class="modal-header">
              <h2 id="tag-modal-heading" class="modal-title">
                {editingTagId() ? 'Edit Kategori' : 'Tambah Kategori Baru'}
              </h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal kategori"
                disabled={savingTag()}
                onClick={() => setTagModalOpen(false)}
              >
                <CloseIcon size={17} />
              </button>
            </div>

            <form
              class="flex flex-col gap-4"
              onSubmit={(e) => void handleSaveTag(e)}
              novalidate
            >
              {/* Pratinjau Kategori */}
              <div class="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div class="flex items-center gap-2 min-w-0">
                  <span
                    class="w-2.5 h-2.5 rounded-full shrink-0 transition-colors"
                    style={{ background: tagColor() }}
                    aria-hidden="true"
                  />
                  <span class="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                    {tagName().trim() || 'Pratinjau Kategori'}
                  </span>
                </div>
                <span class={`${tagPillClass} shrink-0 font-mono text-[11.5px]`}>
                  /{tagSlug().trim() || slugifyTag(tagName()) || 'slug-kategori'}
                </span>
              </div>

              {/* Nama & Alamat URL */}
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div class="form-field">
                  <label for="tag-modal-name">
                    Nama Kategori <span aria-hidden="true" class="text-red-500">*</span>
                  </label>
                  <input
                    id="tag-modal-name"
                    name="tagName"
                    type="text"
                    class="domain-input"
                    required
                    placeholder="Contoh: Studi Kasus"
                    value={tagName()}
                    aria-invalid={tagNameError() ? 'true' : 'false'}
                    aria-describedby={tagNameError() ? 'tag-modal-name-error' : undefined}
                    onInput={(e) => {
                      const val = e.currentTarget.value;
                      setTagName(val);
                      if (!tagSlugTouched()) {
                        setTagSlug(slugifyTag(val));
                        if (tagSlugError()) setTagSlugError(null);
                      }
                      if (tagNameError()) setTagNameError(null);
                    }}
                    onBlur={() => {
                      if (tagName().trim()) {
                        setTagNameError(
                          validateRequiredText(tagName(), 'Nama kategori', {
                            minLength: 2,
                            maxLength: 60,
                          }),
                        );
                      }
                    }}
                  />
                  <FieldError id="tag-modal-name-error" message={tagNameError()} />
                </div>

                <div class="form-field">
                  <label for="tag-modal-slug">Alamat URL</label>
                  <div class="relative flex items-center">
                    <span
                      class="pointer-events-none absolute left-3 text-[13px] font-mono text-[var(--text-muted)] select-none"
                      aria-hidden="true"
                    >
                      /
                    </span>
                    <input
                      id="tag-modal-slug"
                      name="tagSlug"
                      type="text"
                      class="domain-input !pl-6 font-mono text-[12.5px]"
                      autocapitalize="none"
                      autocorrect="off"
                      spellcheck={false}
                      placeholder="studi-kasus"
                      value={tagSlug()}
                      aria-invalid={tagSlugError() ? 'true' : 'false'}
                      aria-describedby={tagSlugError() ? 'tag-modal-slug-error' : undefined}
                      onInput={(e) => {
                        setTagSlugTouched(true);
                        setTagSlug(e.currentTarget.value);
                        if (tagSlugError()) setTagSlugError(null);
                      }}
                      onBlur={() => {
                        if (tagSlug().trim()) {
                          setTagSlugError(
                            validateSlug(tagSlug().toLowerCase(), {
                              allowLeadingSlash: false,
                              label: 'Alamat URL',
                            }),
                          );
                        }
                      }}
                    />
                  </div>
                  <FieldError id="tag-modal-slug-error" message={tagSlugError()} />
                </div>
              </div>

              {/* Deskripsi */}
              <div class="form-field">
                <div class="flex items-center justify-between gap-2">
                  <label for="tag-modal-desc">Deskripsi</label>
                  <span
                    class={`text-[11px] font-medium tabular-nums ${
                      tagDescription().trim().length > 240
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {tagDescription().trim().length}/240
                  </span>
                </div>
                <textarea
                  id="tag-modal-desc"
                  name="tagDescription"
                  rows={3}
                  class="feedback-textarea !min-h-[80px]"
                  placeholder="Jelaskan topik artikel yang termasuk dalam kategori ini..."
                  value={tagDescription()}
                  aria-invalid={tagDescError() ? 'true' : 'false'}
                  aria-describedby={tagDescError() ? 'tag-modal-desc-error' : undefined}
                  onInput={(e) => {
                    setTagDescription(e.currentTarget.value);
                    if (tagDescError()) setTagDescError(null);
                  }}
                />
                <FieldError id="tag-modal-desc-error" message={tagDescError()} />
              </div>

              {/* Warna Aksen */}
              <div class="form-field">
                <span>Warna Aksen</span>
                <div class="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                  <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Pilihan warna kategori">
                    <For each={TAG_COLOR_PRESETS}>
                      {(preset) => {
                        const isSelected = () =>
                          tagColor().toLowerCase() === preset.hex.toLowerCase();
                        return (
                          <button
                            type="button"
                            class={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-transform cursor-pointer hover:scale-110 ${
                              isSelected()
                                ? 'ring-2 ring-offset-2 ring-[var(--text-primary)] ring-offset-[var(--surface-elevated)] scale-105'
                                : 'ring-1 ring-black/10 dark:ring-white/15'
                            }`}
                            style={{ background: preset.hex }}
                            aria-label={`Pilih warna ${preset.label}`}
                            aria-pressed={isSelected()}
                            onClick={() => setTagColor(preset.hex)}
                          >
                            <Show when={isSelected()}>
                              <CheckIcon size={13} class="text-white drop-shadow-xs" />
                            </Show>
                          </button>
                        );
                      }}
                    </For>
                  </div>

                  <label
                    for="tag-modal-color"
                    class="inline-flex items-center gap-2 h-8 px-2.5 rounded-[var(--radius-control)] border border-[var(--border-input)] bg-[var(--surface-input)] text-xs font-mono text-[var(--text-secondary)] cursor-pointer hover:border-[var(--border-strong)] focus-within:ring-2 focus-within:ring-[var(--brand-primary)]/40 transition-colors"
                  >
                    <span
                      class="w-3.5 h-3.5 rounded-full border border-black/10 dark:border-white/15 shrink-0"
                      style={{ background: tagColor() }}
                      aria-hidden="true"
                    />
                    <span>{tagColor().toUpperCase()}</span>
                    <span class="visually-hidden">Pilih warna aksen kustom</span>
                    <input
                      id="tag-modal-color"
                      name="tagColor"
                      type="color"
                      value={tagColor()}
                      onInput={(e) => setTagColor(e.currentTarget.value)}
                      class="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  disabled={savingTag()}
                  onClick={() => setTagModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary" disabled={savingTag()}>
                  {savingTag()
                    ? 'Menyimpan...'
                    : editingTagId()
                      ? 'Simpan Perubahan'
                      : 'Simpan Kategori'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      <ConfirmModal
        open={Boolean(pendingDelete())}
        title={pendingDelete()?.title}
        description={pendingDelete()?.description()}
        confirmLabel={pendingDelete()?.confirmLabel}
        warningText={pendingDelete()?.warningText}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          pendingDelete()?.onConfirm();
          setPendingDelete(null);
        }}
      />
      </div>
    </Show>
  );
};
