import { createSignal } from 'solid-js';
import { ApiError, getErrorMessage } from '../services/apiError';
import {
  createPageApi,
  createPostApi,
  createTagApi,
  deletePageApi,
  deletePostApi,
  deleteTagApi,
  fetchPagesApi,
  fetchPostsApi,
  fetchTagsApi,
  updatePageApi,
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

export interface TagItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value);
}

export function createDashboardStore() {
  const [posts, setPosts] = createSignal<PostItem[]>([]);
  const [pages, setPages] = createSignal<PageItem[]>([]);
  const [tags, setTags] = createSignal<TagItem[]>([]);

  const [syncError, setSyncError] = createSignal<string | null>(null);
  const [pagesSyncError, setPagesSyncError] = createSignal<string | null>(null);
  const [tagsSyncError, setTagsSyncError] = createSignal<string | null>(null);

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
      const saved = await createPostApi({ ...input, author: optimistic.author });
      setPosts((prev) => prev.map((p) => (p.id === tempId ? saved : p)));
      if (!options.silent) {
        notifySuccess(`Postingan "${saved.title}" berhasil disimpan.`, {
          title: 'Postingan Disimpan',
        });
      }
      return saved;
    } catch (err) {
      setPosts((prev) => prev.filter((p) => p.id !== tempId));
      if (!options.silent && !(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Menyimpan Postingan' });
      }
      throw err;
    }
  };

  const updatePost = async (
    id: string,
    patch: Partial<PostItem>,
    options: { silent?: boolean } = {},
  ): Promise<PostItem | null> => {
    const previousSnapshot = posts();
    const existing = previousSnapshot.find((p) => p.id === id);
    if (!existing) return null;

    setPosts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: 'Baru saja' } : p)),
    );

    try {
      const saved = await updatePostApi(id, patch);
      setPosts((prev) => prev.map((p) => (p.id === id ? saved : p)));
      if (!options.silent) {
        notifySuccess(`Perubahan pada "${saved.title}" berhasil disimpan.`, {
          title: 'Postingan Diperbarui',
        });
      }
      return saved;
    } catch (err) {
      setPosts(previousSnapshot);
      if (!options.silent && !(err instanceof ApiError && err.isUnauthorized)) {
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

  const syncPagesFromServer = async () => {
    setPagesSyncError(null);
    try {
      const remotePages = await fetchPagesApi();
      setPages(remotePages);
    } catch (err) {
      const message = getErrorMessage(err, 'Gagal menyinkronkan daftar halaman.');
      setPagesSyncError(message);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memuat Halaman' });
      }
    }
  };

  const addPage = (input: Omit<PageItem, 'id' | 'updatedAt'>) => {
    const cleanSlug = input.slug.startsWith('/') ? input.slug : `/${input.slug}`;
    const tempId = `page-${Date.now()}`;
    const optimistic: PageItem = {
      ...input,
      slug: cleanSlug,
      id: tempId,
      updatedAt: 'Baru saja',
    };
    setPages((prev) => [optimistic, ...prev]);

    void createPageApi({ ...input, slug: cleanSlug })
      .then((saved) => {
        setPages((prev) => prev.map((p) => (p.id === tempId ? saved : p)));
        notifySuccess(`Halaman "${saved.title}" berhasil disimpan.`, {
          title: 'Halaman Disimpan',
        });
      })
      .catch((err) => {
        setPages((prev) => prev.filter((p) => p.id !== tempId));
        if (!(err instanceof ApiError && err.isUnauthorized)) {
          notifyError(err, { title: 'Gagal Menyimpan Halaman' });
        }
      });
  };

  const updatePage = (id: string, patch: Partial<PageItem>) => {
    const prevSnapshot = pages();
    const existing = prevSnapshot.find((p) => p.id === id);
    if (!existing) return;

    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: 'Baru saja' } : p)),
    );

    void updatePageApi(id, patch)
      .then((saved) => {
        setPages((prev) => prev.map((p) => (p.id === id ? saved : p)));
        notifySuccess(`Perubahan halaman "${saved.title}" berhasil disimpan.`, {
          title: 'Halaman Diperbarui',
        });
      })
      .catch((err) => {
        setPages(prevSnapshot);
        if (!(err instanceof ApiError && err.isUnauthorized)) {
          notifyError(err, { title: 'Gagal Memperbarui Halaman' });
        }
      });
  };

  const deletePage = (id: string) => {
    const prevSnapshot = pages();
    const existing = prevSnapshot.find((p) => p.id === id);
    if (!existing) return;

    setPages((prev) => prev.filter((p) => p.id !== id));

    void deletePageApi(id)
      .then(() => {
        notifySuccess(`Halaman "${existing.title}" dipindahkan ke Tempat Sampah.`, {
          title: 'Dipindahkan ke Sampah',
        });
      })
      .catch((err) => {
        setPages(prevSnapshot);
        if (!(err instanceof ApiError && err.isUnauthorized)) {
          notifyError(err, { title: 'Gagal Memindahkan Halaman' });
        }
      });
  };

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
      const { tag: saved, updatedPostsCount } = await updateTagApi(id, patch);
      setTags((prev) => prev.map((t) => (t.id === id ? saved : t)));
      const detail =
        updatedPostsCount > 0
          ? ` ${updatedPostsCount} postingan ikut diperbarui.`
          : '';
      notifySuccess(`Kategori "${saved.name}" berhasil diperbarui.${detail}`, {
        title: 'Kategori Diperbarui',
      });
      return saved;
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
    tags,
    syncError,
    pagesSyncError,
    tagsSyncError,
    syncPostsFromServer,
    syncPagesFromServer,
    syncTagsFromServer,
    addPost,
    updatePost,
    deletePost,
    addPage,
    updatePage,
    deletePage,
    addTag,
    updateTag,
    deleteTag,
  };
}

export type DashboardStore = ReturnType<typeof createDashboardStore>;
