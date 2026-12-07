import { createEffect, createSignal } from 'solid-js';
import { ApiError, getErrorMessage } from '../services/apiError';
import {
  createPostApi,
  createTagApi,
  deletePostApi,
  deleteTagApi,
  fetchPostsApi,
  fetchTagsApi,
  updatePostApi,
  updateTagApi,
} from '../services/cmsClient';
import { notifyError, notifySuccess } from './errorStore';

export type PostStatus = 'Draft' | 'Scheduled' | 'Published';
export type PageStatus = 'Published' | 'Draft';

export interface PostSeoMeta {
  metaTitle?: string;
  metaDescription?: string;
  focusKeyword?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
  tldr?: string;
}

export interface PostItem {
  id: string;
  title: string;
  slug?: string;
  content?: string;
  featuredImage?: string;
  featuredImageAlt?: string;
  excerpt: string;
  tag: string;
  status: PostStatus;
  author: string;
  authorId?: string;
  views: number;
  updatedAt: string;
  scheduledAt?: string;
  seo?: PostSeoMeta;
}

export interface PageItem {
  id: string;
  title: string;
  slug: string;
  status: PageStatus;
  updatedAt: string;
}

export interface TrashedPageItem extends PageItem {
  deletedAt: string;
}

export interface TagItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
}

const STORAGE_KEYS = {
  posts: 'ghostdash_v1_posts',
  pages: 'ghostdash_v1_pages',
  trashedPages: 'ghostdash_v1_trashed_pages',
  tags: 'ghostdash_v1_tags',
} as const;

const DEFAULT_POSTS: PostItem[] = [
  {
    id: 'post-1',
    title: 'Membangun Arsitektur Publikasi Modern yang Cepat dan Skalabel',
    excerpt: 'Strategi optimasi pembacaan konten, caching edge, dan distribusi artikel ke ribuan pembaca.',
    tag: 'Engineering',
    status: 'Published',
    author: 'Admin',
    views: 4820,
    updatedAt: '26 Nov 2026',
  },
  {
    id: 'post-2',
    title: 'Playbook Pertumbuhan Audiens & Konten Editorial untuk Kreator',
    excerpt: 'Cara merancang kalender konten, optimasi baca, dan menjaga retensi pembaca setia.',
    tag: 'Growth',
    status: 'Published',
    author: 'Admin',
    views: 3190,
    updatedAt: '24 Nov 2026',
  },
  {
    id: 'post-3',
    title: 'Edisi Khusus: Tren Desain Editorial & Tipografi 2027',
    excerpt: 'Rangkuman pola tata letak majalah digital dan sistem komponen UI untuk kenyamanan membaca.',
    tag: 'Design',
    status: 'Scheduled',
    author: 'Admin',
    views: 0,
    updatedAt: '25 Nov 2026',
    scheduledAt: '02 Des 2026 · 09:00',
  },
  {
    id: 'post-4',
    title: 'Catatan Rilis Infrastruktur & Peningkatan Performa API',
    excerpt: 'Ringkasan peningkatan latensi, enkripsi sesi, serta alur onboarding pengguna baru.',
    tag: 'Product',
    status: 'Draft',
    author: 'Admin',
    views: 0,
    updatedAt: '22 Nov 2026',
  },
  {
    id: 'post-5',
    title: 'Panduan Segmentasi Audiens dan Automasi Konten Mingguan',
    excerpt: 'Mengelompokkan pembaca berdasarkan tingkat keterlibatan dan topik favorit.',
    tag: 'Product',
    status: 'Published',
    author: 'Admin',
    views: 2640,
    updatedAt: '19 Nov 2026',
  },
];

const DEFAULT_PAGES: PageItem[] = [
  {
    id: 'page-1',
    title: 'Tentang Publikasi',
    slug: '/about',
    status: 'Published',
    updatedAt: '20 Nov 2026',
  },
  {
    id: 'page-2',
    title: 'Paket Membership & Manfaat',
    slug: '/membership',
    status: 'Published',
    updatedAt: '18 Nov 2026',
  },
  {
    id: 'page-3',
    title: 'Kebijakan Privasi & Ketentuan',
    slug: '/privacy',
    status: 'Published',
    updatedAt: '10 Nov 2026',
  },
  {
    id: 'page-4',
    title: 'Media Kit & Kolaborasi 2027',
    slug: '/media-kit',
    status: 'Draft',
    updatedAt: '25 Nov 2026',
  },
];

const DEFAULT_TAGS: TagItem[] = [
  {
    id: 'tag-1',
    name: 'Engineering',
    slug: 'engineering',
    description: 'Artikel teknis arsitektur sistem, API, dan performa web.',
    color: '#6366f1',
  },
  {
    id: 'tag-2',
    name: 'Growth',
    slug: 'growth',
    description: 'Strategi pertumbuhan pembaca, konversi paid member, dan retensi.',
    color: '#10b981',
  },
  {
    id: 'tag-3',
    name: 'Design',
    slug: 'design',
    description: 'Sistem desain antarmuka, tipografi editorial, dan riset UX.',
    color: '#f59e0b',
  },
  {
    id: 'tag-4',
    name: 'Newsletter',
    slug: 'newsletter',
    description: 'Edisi kurasi mingguan untuk pelanggan email.',
    color: '#ef4444',
  },
  {
    id: 'tag-5',
    name: 'Product',
    slug: 'product',
    description: 'Pembaruan fitur dan catatan rilis produk.',
    color: '#3b82f6',
  },
];

function loadInitial<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value);
}

export function createDashboardStore() {
  const [posts, setPosts] = createSignal<PostItem[]>(
    loadInitial(STORAGE_KEYS.posts, DEFAULT_POSTS),
  );
  const [pages, setPages] = createSignal<PageItem[]>(
    loadInitial(STORAGE_KEYS.pages, DEFAULT_PAGES),
  );
  const [trashedPages, setTrashedPages] = createSignal<TrashedPageItem[]>(
    loadInitial(STORAGE_KEYS.trashedPages, []),
  );
  const [tags, setTags] = createSignal<TagItem[]>(
    loadInitial(STORAGE_KEYS.tags, DEFAULT_TAGS),
  );

  const [syncError, setSyncError] = createSignal<string | null>(null);

  const persist = <T,>(key: string, value: T) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn(`[dashboardStore] Gagal menyimpan ${key} ke localStorage:`, err);
    }
  };

  createEffect(() => persist(STORAGE_KEYS.posts, posts()));
  createEffect(() => persist(STORAGE_KEYS.pages, pages()));
  createEffect(() => persist(STORAGE_KEYS.trashedPages, trashedPages()));
  createEffect(() => persist(STORAGE_KEYS.tags, tags()));

  const syncPostsFromServer = async () => {
    setSyncError(null);
    try {
      const remotePosts = await fetchPostsApi();
      setPosts(remotePosts);
    } catch (err) {
      const message = getErrorMessage(err, 'Gagal menyinkronkan daftar postingan.');
      setSyncError(message);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memuat Postingan' });
      }
    }
  };

  const addPost = async (
    input: Omit<PostItem, 'id' | 'views' | 'updatedAt' | 'author'> & { author?: string },
    options: { silent?: boolean } = {},
  ): Promise<PostItem> => {
    const tempId = `post-${Date.now()}`;
    const optimistic: PostItem = {
      ...input,
      id: tempId,
      author: input.author?.trim() || 'Admin',
      views: 0,
      updatedAt: 'Baru saja',
    };
    setPosts((prev) => [optimistic, ...prev]);

    try {
      const saved = await createPostApi({
        ...input,
        author: input.author?.trim() || 'Admin',
      });
      setPosts((prev) => prev.map((p) => (p.id === tempId ? saved : p)));
      if (!options.silent) {
        const msg =
          saved.status === 'Published'
            ? `Postingan "${saved.title}" berhasil diterbitkan.`
            : saved.status === 'Scheduled'
              ? `Postingan "${saved.title}" berhasil dijadwalkan.`
              : `Draf "${saved.title}" berhasil disimpan.`;
        notifySuccess(msg, { title: 'Postingan Disimpan' });
      }
      return saved;
    } catch (err) {
      // Roll back optimistic item when server rejects creation
      setPosts((prev) => prev.filter((p) => p.id !== tempId));
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Menyimpan Postingan' });
      }
      throw err;
    }
  };

  const updatePost = async (
    id: string,
    patch: Partial<PostItem>,
    options: { silent?: boolean } = {},
  ): Promise<PostItem> => {
    const previous = posts().find((p) => p.id === id);
    setPosts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: 'Baru saja' } : p)),
    );
    try {
      const saved = await updatePostApi(id, patch);
      setPosts((prev) => prev.map((p) => (p.id === id ? saved : p)));
      if (!options.silent) {
        const isStatusOnly =
          Object.keys(patch).length === 1 && patch.status !== undefined;
        notifySuccess(
          isStatusOnly
            ? `Status "${saved.title}" berhasil diperbarui.`
            : `Perubahan pada "${saved.title}" berhasil disimpan.`,
          { title: 'Berhasil Disimpan' },
        );
      }
      return saved;
    } catch (err) {
      if (previous) {
        setPosts((prev) => prev.map((p) => (p.id === id ? previous : p)));
      }
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memperbarui Postingan' });
      }
      throw err;
    }
  };

  const deletePost = (id: string) => {
    const previousSnapshot = posts();
    const target = previousSnapshot.find((p) => p.id === id);
    setPosts((prev) => prev.filter((p) => p.id !== id));
    void deletePostApi(id)
      .then(() => {
        notifySuccess(
          target
            ? `Postingan "${target.title}" dipindahkan ke Tempat Sampah.`
            : 'Postingan dipindahkan ke Tempat Sampah.',
          { title: 'Dipindahkan ke Sampah' },
        );
      })
      .catch((err) => {
        setPosts(previousSnapshot);
        if (!(err instanceof ApiError && err.isUnauthorized)) {
          notifyError(err, { title: 'Gagal Memindahkan Postingan' });
        }
      });
  };

  const addPage = (input: Omit<PageItem, 'id' | 'updatedAt'>) => {
    const cleanSlug = input.slug.startsWith('/') ? input.slug : `/${input.slug}`;
    setPages((prev) => [
      { ...input, slug: cleanSlug, id: `page-${Date.now()}`, updatedAt: 'Baru saja' },
      ...prev,
    ]);
    notifySuccess(`Halaman "${input.title}" berhasil disimpan.`, {
      title: 'Halaman Disimpan',
    });
  };

  const updatePage = (id: string, patch: Partial<PageItem>) => {
    const existing = pages().find((p) => p.id === id);
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: 'Baru saja' } : p)),
    );
    const label = patch.title ?? existing?.title;
    notifySuccess(
      label ? `Perubahan halaman "${label}" berhasil disimpan.` : 'Perubahan halaman berhasil disimpan.',
      { title: 'Halaman Diperbarui' },
    );
  };

  const deletePage = (id: string) => {
    const existing = pages().find((p) => p.id === id);
    if (!existing) return;
    setPages((prev) => prev.filter((p) => p.id !== id));
    setTrashedPages((prev) => [
      { ...existing, deletedAt: new Date().toISOString() },
      ...prev.filter((p) => p.id !== id),
    ]);
    notifySuccess(`Halaman "${existing.title}" dipindahkan ke Tempat Sampah.`, {
      title: 'Dipindahkan ke Sampah',
    });
  };

  const restorePage = (id: string) => {
    const target = trashedPages().find((p) => p.id === id);
    if (!target) return;
    const { deletedAt: _removed, ...restored } = target;
    setTrashedPages((prev) => prev.filter((p) => p.id !== id));
    setPages((prev) => [restored, ...prev.filter((p) => p.id !== id)]);
    notifySuccess(`Halaman "${restored.title}" berhasil dipulihkan.`, {
      title: 'Berhasil Dipulihkan',
    });
  };

  const permanentDeletePage = (id: string) => {
    setTrashedPages((prev) => prev.filter((p) => p.id !== id));
  };

  const emptyTrashedPages = () => {
    setTrashedPages([]);
  };

  const [tagsSyncError, setTagsSyncError] = createSignal<string | null>(null);

  const syncTagsFromServer = async () => {
    setTagsSyncError(null);
    try {
      const remoteTags = await fetchTagsApi();
      setTags(remoteTags);
    } catch (err) {
      const message = getErrorMessage(err, 'Gagal menyinkronkan daftar kategori.');
      setTagsSyncError(message);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memuat Kategori' });
      }
    }
  };

  const addTag = async (input: Omit<TagItem, 'id'>): Promise<TagItem> => {
    const tempId = `tag-${Date.now()}`;
    const optimistic: TagItem = { ...input, id: tempId };
    setTags((prev) => [optimistic, ...prev]);

    try {
      const saved = await createTagApi(input);
      setTags((prev) => prev.map((t) => (t.id === tempId ? saved : t)));
      notifySuccess(`Kategori "${saved.name}" berhasil ditambahkan.`, {
        title: 'Kategori Disimpan',
      });
      return saved;
    } catch (err) {
      setTags((prev) => prev.filter((t) => t.id !== tempId));
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Menyimpan Kategori' });
      }
      throw err;
    }
  };

  const updateTag = async (
    id: string,
    patch: Partial<Omit<TagItem, 'id'>>,
  ): Promise<TagItem> => {
    const prevTags = tags();
    const prevPosts = posts();
    const existing = prevTags.find((t) => t.id === id);

    if (existing) {
      setTags((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      if (patch.name && patch.name !== existing.name) {
        setPosts((prev) =>
          prev.map((p) =>
            p.tag.toLowerCase() === existing.name.toLowerCase()
              ? { ...p, tag: patch.name! }
              : p,
          ),
        );
      }
    }

    try {
      const res = await updateTagApi(id, patch);
      setTags((prev) => prev.map((t) => (t.id === id ? res.tag : t)));
      const suffix =
        res.updatedPostsCount > 0
          ? ` (${res.updatedPostsCount} postingan ikut diperbarui).`
          : '.';
      notifySuccess(`Kategori "${res.tag.name}" berhasil diperbarui${suffix}`, {
        title: 'Kategori Diperbarui',
      });
      return res.tag;
    } catch (err) {
      setTags(prevTags);
      setPosts(prevPosts);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memperbarui Kategori' });
      }
      throw err;
    }
  };

  const deleteTag = (id: string) => {
    const prevTags = tags();
    const prevPosts = posts();
    const existing = prevTags.find((t) => t.id === id);
    const remaining = prevTags.filter((t) => t.id !== id);
    const localFallback = remaining[0]?.name || 'Umum';

    setTags(remaining);
    if (existing) {
      setPosts((prev) =>
        prev.map((p) =>
          p.tag.toLowerCase() === existing.name.toLowerCase()
            ? { ...p, tag: localFallback }
            : p,
        ),
      );
    }

    void deleteTagApi(id)
      .then((res) => {
        if (existing && res.fallbackTag && res.fallbackTag !== localFallback) {
          setPosts((prev) =>
            prev.map((p) =>
              p.tag.toLowerCase() === localFallback.toLowerCase() &&
              prevPosts.some(
                (orig) =>
                  orig.id === p.id &&
                  orig.tag.toLowerCase() === existing.name.toLowerCase(),
              )
                ? { ...p, tag: res.fallbackTag }
                : p,
            ),
          );
        }
        const detail =
          res.reassignedPostsCount > 0
            ? ` ${res.reassignedPostsCount} postingan dipindahkan ke "${res.fallbackTag}".`
            : '';
        notifySuccess(
          existing
            ? `Kategori "${existing.name}" dipindahkan ke Tempat Sampah.${detail}`
            : `Kategori dipindahkan ke Tempat Sampah.${detail}`,
          { title: 'Dipindahkan ke Sampah' },
        );
      })
      .catch((err) => {
        setTags(prevTags);
        setPosts(prevPosts);
        if (!(err instanceof ApiError && err.isUnauthorized)) {
          notifyError(err, { title: 'Gagal Memindahkan Kategori' });
        }
      });
  };

  return {
    posts,
    pages,
    trashedPages,
    tags,
    syncError,
    tagsSyncError,
    syncPostsFromServer,
    syncTagsFromServer,
    addPost,
    updatePost,
    deletePost,
    addPage,
    updatePage,
    deletePage,
    restorePage,
    permanentDeletePage,
    emptyTrashedPages,
    addTag,
    updateTag,
    deleteTag,
  };
}

export type DashboardStore = ReturnType<typeof createDashboardStore>;
