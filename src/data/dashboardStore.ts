import { createSignal } from 'solid-js';
import { ApiError, getErrorMessage } from '../services/apiError';
import {
  createOrderApi,
  createPostApi,
  createServiceApi,
  createTagApi,
  deleteOrderApi,
  deletePostApi,
  deleteServiceApi,
  deleteTagApi,
  fetchOrdersApi,
  fetchPostsApi,
  fetchServicesApi,
  fetchTagsApi,
  updateOrderApi,
  updatePostApi,
  updateServiceApi,
  updateTagApi,
} from '../services/cmsClient';
import { notifyError, notifySuccess } from './errorStore';

export type PostStatus = 'Draft' | 'Scheduled' | 'Published';
export type ServiceCategory = 'Website' | 'Desain UI/UX' | 'Branding' | 'Maintenance';
export type OrderProjectStatus = 'Pending' | 'InProgress' | 'Revision' | 'Completed' | 'Cancelled';
export type OrderPaymentStatus = 'Unpaid' | 'DP' | 'Paid';
export type OrderPaymentTerms = 'DP 50%' | 'Lunas di Awal' | 'Tempo NET 14' | 'Tempo NET 30';
export type OrderPaymentMethod = 'Transfer Bank' | 'QRIS' | 'E-Wallet';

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

export interface ServiceItem {
  id: string;
  name: string;
  category: ServiceCategory;
  price: number;
  estimatedDays: number;
  revisionLimit: number;
  deliverables: string;
  description: string;
  active: boolean;
  updatedAt: string;
  updatedAtIso?: string;
}

export interface OrderServiceLine {
  id: string;
  serviceId?: string;
  name: string;
  category?: string;
  qty: number;
  unitPrice: number;
  notes?: string;
}

export interface OrderItem {
  id: string;
  invoiceNumber: string;
  poNumber: string;
  clientName: string;
  clientCompany: string;
  clientEmail: string;
  clientWhatsapp: string;
  serviceId?: string;
  serviceName: string;
  items?: OrderServiceLine[];
  brief: string;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: OrderPaymentStatus;
  paymentTerms: OrderPaymentTerms;
  paymentMethod: OrderPaymentMethod;
  projectStatus: OrderProjectStatus;
  revisionUsed: number;
  revisionLimit: number;
  previewUrl: string;
  deadline: string;
  createdAt: string;
  updatedAt: string;
  updatedAtIso?: string;
}

export function getOrderServiceLines(order: Pick<OrderItem, 'serviceId' | 'serviceName' | 'totalAmount' | 'items'>): OrderServiceLine[] {
  if (Array.isArray(order.items) && order.items.length > 0) {
    return order.items;
  }
  return [
    {
      id: 'item-1',
      serviceId: order.serviceId,
      name: order.serviceName,
      qty: 1,
      unitPrice: order.totalAmount,
    },
  ];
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

export function formatCurrencyId(value: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatThousandsId(value: string | number): string {
  const digits = String(value).replace(/\D+/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseCurrencyInputId(value: string): number {
  const digits = value.replace(/\D+/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
}

export function handleThousandsInput(
  el: HTMLInputElement,
  setter: (formatted: string) => void,
): void {
  const raw = el.value;
  const caret = el.selectionStart ?? raw.length;
  const digitsBeforeCaret = raw.slice(0, caret).replace(/\D+/g, '').length;
  const formatted = formatThousandsId(raw);

  el.value = formatted;
  setter(formatted);

  if (document.activeElement === el) {
    let nextPos = 0;
    let seenDigits = 0;
    while (nextPos < formatted.length && seenDigits < digitsBeforeCaret) {
      if (/\d/.test(formatted[nextPos])) seenDigits += 1;
      nextPos += 1;
    }
    el.setSelectionRange(nextPos, nextPos);
  }
}

export function createDashboardStore() {
  const [posts, setPosts] = createSignal<PostItem[]>([]);
  const [orders, setOrders] = createSignal<OrderItem[]>([]);
  const [services, setServices] = createSignal<ServiceItem[]>([]);
  const [tags, setTags] = createSignal<TagItem[]>([]);

  const [syncError, setSyncError] = createSignal<string | null>(null);
  const [ordersSyncError, setOrdersSyncError] = createSignal<string | null>(null);
  const [servicesSyncError, setServicesSyncError] = createSignal<string | null>(null);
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
    input: Omit<PostItem, 'id' | 'views' | 'updatedAt' | 'author' | 'featuredImage' | 'featuredImageAlt'> & {
      author?: string;
      featuredImage?: string | null;
      featuredImageAlt?: string | null;
    },
    options: { silent?: boolean } = {},
  ): Promise<PostItem> => {
    const tempId = `post-${Date.now()}`;
    const optimistic: PostItem = {
      ...input,
      featuredImage: input.featuredImage ?? undefined,
      featuredImageAlt: input.featuredImageAlt ?? undefined,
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
    patch: Partial<Omit<PostItem, 'featuredImage' | 'featuredImageAlt'>> & {
      featuredImage?: string | null;
      featuredImageAlt?: string | null;
    },
    options: { silent?: boolean } = {},
  ): Promise<PostItem | null> => {
    const previousSnapshot = posts();
    const existing = previousSnapshot.find((p) => p.id === id);
    if (!existing) return null;

    setPosts((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              ...patch,
              featuredImage:
                patch.featuredImage === null
                  ? undefined
                  : patch.featuredImage !== undefined
                    ? patch.featuredImage
                    : p.featuredImage,
              featuredImageAlt:
                patch.featuredImageAlt === null
                  ? undefined
                  : patch.featuredImageAlt !== undefined
                    ? patch.featuredImageAlt
                    : p.featuredImageAlt,
              updatedAt: 'Baru saja',
            }
          : p,
      ),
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

  const deletePost = async (id: string): Promise<boolean> => {
    const previousSnapshot = posts();
    const target = previousSnapshot.find((p) => p.id === id);
    setPosts((prev) => prev.filter((p) => p.id !== id));
    try {
      await deletePostApi(id);
      notifySuccess(
        target
          ? `Postingan "${target.title}" dipindahkan ke Tempat Sampah.`
          : 'Postingan dipindahkan ke Tempat Sampah.',
        { title: 'Dipindahkan ke Sampah' },
      );
      return true;
    } catch (err) {
      setPosts(previousSnapshot);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memindahkan Postingan' });
      }
      return false;
    }
  };

  // --- Services Catalog Store ---
  const syncServicesFromServer = async () => {
    setServicesSyncError(null);
    try {
      const remoteServices = await fetchServicesApi();
      setServices(remoteServices);
    } catch (err) {
      const message = getErrorMessage(err, 'Gagal menyinkronkan katalog produk / jasa.');
      setServicesSyncError(message);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memuat Produk / Jasa' });
      }
    }
  };

  const addService = async (
    input: Omit<ServiceItem, 'id' | 'updatedAt' | 'updatedAtIso'>,
  ): Promise<ServiceItem> => {
    const tempId = `svc-${Date.now()}`;
    const optimistic: ServiceItem = { ...input, id: tempId, updatedAt: 'Baru saja' };
    setServices((prev) => [optimistic, ...prev]);

    try {
      const saved = await createServiceApi(input);
      setServices((prev) => prev.map((s) => (s.id === tempId ? saved : s)));
      notifySuccess(`Produk / jasa "${saved.name}" berhasil ditambahkan.`, {
        title: 'Produk / Jasa Disimpan',
      });
      return saved;
    } catch (err) {
      setServices((prev) => prev.filter((s) => s.id !== tempId));
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Menyimpan Produk / Jasa' });
      }
      throw err;
    }
  };

  const updateService = async (
    id: string,
    patch: Partial<Omit<ServiceItem, 'id' | 'updatedAt' | 'updatedAtIso'>>,
  ): Promise<ServiceItem | null> => {
    const prevSnapshot = services();
    const existing = prevSnapshot.find((s) => s.id === id);
    if (!existing) return null;

    setServices((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: 'Baru saja' } : s)),
    );

    try {
      const saved = await updateServiceApi(id, patch);
      setServices((prev) => prev.map((s) => (s.id === id ? saved : s)));
      notifySuccess(`Perubahan produk / jasa "${saved.name}" berhasil disimpan.`, {
        title: 'Produk / Jasa Diperbarui',
      });
      return saved;
    } catch (err) {
      setServices(prevSnapshot);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memperbarui Produk / Jasa' });
      }
      throw err;
    }
  };

  const deleteService = async (id: string): Promise<boolean> => {
    const prevSnapshot = services();
    const existing = prevSnapshot.find((s) => s.id === id);
    if (!existing) return false;

    setServices((prev) => prev.filter((s) => s.id !== id));

    try {
      await deleteServiceApi(id);
      notifySuccess(`Produk / jasa "${existing.name}" dipindahkan ke Tempat Sampah.`, {
        title: 'Dipindahkan ke Sampah',
      });
      return true;
    } catch (err) {
      setServices(prevSnapshot);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memindahkan Produk / Jasa' });
      }
      return false;
    }
  };

  // --- Client Orders & Transactions Store ---
  const syncOrdersFromServer = async () => {
    setOrdersSyncError(null);
    try {
      const remoteOrders = await fetchOrdersApi();
      setOrders(remoteOrders);
    } catch (err) {
      const message = getErrorMessage(err, 'Gagal menyinkronkan daftar pesanan.');
      setOrdersSyncError(message);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memuat Pesanan' });
      }
    }
  };

  const addOrder = async (
    input: Omit<OrderItem, 'id' | 'invoiceNumber' | 'createdAt' | 'updatedAt' | 'updatedAtIso'>,
  ): Promise<OrderItem> => {
    const tempId = `ord-${Date.now()}`;
    const optimistic: OrderItem = {
      ...input,
      id: tempId,
      invoiceNumber: 'INV-BARU',
      createdAt: 'Baru saja',
      updatedAt: 'Baru saja',
    };
    setOrders((prev) => [optimistic, ...prev]);

    try {
      const saved = await createOrderApi(input);
      setOrders((prev) => prev.map((o) => (o.id === tempId ? saved : o)));
      notifySuccess(`Pesanan ${saved.invoiceNumber} untuk ${saved.clientName} berhasil dibuat.`, {
        title: 'Pesanan Disimpan',
      });
      return saved;
    } catch (err) {
      setOrders((prev) => prev.filter((o) => o.id !== tempId));
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Menyimpan Pesanan' });
      }
      throw err;
    }
  };

  const updateOrder = async (
    id: string,
    patch: Partial<Omit<OrderItem, 'id' | 'invoiceNumber' | 'createdAt' | 'updatedAt' | 'updatedAtIso'>>,
  ): Promise<OrderItem | null> => {
    const prevSnapshot = orders();
    const existing = prevSnapshot.find((o) => o.id === id);
    if (!existing) return null;

    setOrders((prev) =>
      prev.map((o) => (o.id === id ? { ...o, ...patch, updatedAt: 'Baru saja' } : o)),
    );

    try {
      const saved = await updateOrderApi(id, patch);
      setOrders((prev) => prev.map((o) => (o.id === id ? saved : o)));
      notifySuccess(`Pesanan ${saved.invoiceNumber} berhasil diperbarui.`, {
        title: 'Pesanan Diperbarui',
      });
      return saved;
    } catch (err) {
      setOrders(prevSnapshot);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memperbarui Pesanan' });
      }
      throw err;
    }
  };

  const deleteOrder = async (id: string): Promise<boolean> => {
    const prevSnapshot = orders();
    const existing = prevSnapshot.find((o) => o.id === id);
    if (!existing) return false;

    setOrders((prev) => prev.filter((o) => o.id !== id));

    try {
      await deleteOrderApi(id);
      notifySuccess(
        `Pesanan ${existing.invoiceNumber} (${existing.clientName}) dipindahkan ke Tempat Sampah.`,
        { title: 'Dipindahkan ke Sampah' },
      );
      return true;
    } catch (err) {
      setOrders(prevSnapshot);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memindahkan Pesanan' });
      }
      return false;
    }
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

  const deleteTag = async (id: string): Promise<boolean> => {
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

    try {
      const res = await deleteTagApi(id);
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
      return true;
    } catch (err) {
      setTags(prevTags);
      setPosts(prevPosts);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Memindahkan Kategori' });
      }
      return false;
    }
  };

  return {
    posts,
    orders,
    services,
    tags,
    syncError,
    ordersSyncError,
    servicesSyncError,
    tagsSyncError,
    syncPostsFromServer,
    syncOrdersFromServer,
    syncServicesFromServer,
    syncTagsFromServer,
    addPost,
    updatePost,
    deletePost,
    addOrder,
    updateOrder,
    deleteOrder,
    addService,
    updateService,
    deleteService,
    addTag,
    updateTag,
    deleteTag,
  };
}

export type DashboardStore = ReturnType<typeof createDashboardStore>;
