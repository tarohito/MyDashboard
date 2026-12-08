import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  onMount,
  type Component,
} from 'solid-js';
import {
  formatCurrencyId,
  type OrderItem,
  type PostItem,
  type ServiceItem,
  type TagItem,
} from '../data/dashboardStore';
import { notifyError, notifySuccess } from '../data/errorStore';
import { syncMediaLibrary, type MediaAsset } from '../data/mediaLibrary';
import { ApiError, getErrorMessage } from '../services/apiError';
import {
  emptyTrashApi,
  fetchTrashApi,
  permanentDeleteMediaApi,
  permanentDeleteOrderApi,
  permanentDeletePostApi,
  permanentDeleteServiceApi,
  permanentDeleteTagApi,
  restoreMediaApi,
  restoreOrderApi,
  restorePostApi,
  restoreServiceApi,
  restoreTagApi,
} from '../services/cmsClient';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import { OrdersIcon, PostsIcon, SearchIcon, ServicesIcon, TagsIcon, TrashIcon } from './Icons';
import { Pagination } from './Pagination';

interface TrashViewProps {
  onPostRestored: () => void;
  onOrderRestored: () => void;
  onServiceRestored: () => void;
  onTagRestored: () => void;
}

type TrashTab = 'all' | 'posts' | 'orders' | 'services' | 'tags' | 'media';

type TrashedEntry =
  | { kind: 'post'; id: string; title: string; subtitle: string; deletedAt?: string; post: PostItem }
  | { kind: 'order'; id: string; title: string; subtitle: string; deletedAt?: string; order: OrderItem }
  | { kind: 'service'; id: string; title: string; subtitle: string; deletedAt?: string; service: ServiceItem }
  | { kind: 'tag'; id: string; title: string; subtitle: string; deletedAt?: string; tag: TagItem }
  | { kind: 'media'; id: string; title: string; subtitle: string; deletedAt?: string; asset: MediaAsset };

function formatDeletedAt(iso?: string): string {
  if (!iso) return 'Baru saja';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Baru saja';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function entryKindLabel(kind: TrashedEntry['kind']): string {
  if (kind === 'post') return 'Postingan';
  if (kind === 'order') return 'Pesanan';
  if (kind === 'service') return 'Produk / Jasa';
  if (kind === 'tag') return 'Kategori';
  return 'Gambar';
}

export const TrashView: Component<TrashViewProps> = (props) => {
  const [trashedPosts, setTrashedPosts] = createSignal<(PostItem & { deletedAt?: string })[]>([]);
  const [trashedOrders, setTrashedOrders] = createSignal<(OrderItem & { deletedAt?: string })[]>([]);
  const [trashedServices, setTrashedServices] = createSignal<(ServiceItem & { deletedAt?: string })[]>([]);
  const [trashedTags, setTrashedTags] = createSignal<(TagItem & { deletedAt?: string })[]>([]);
  const [trashedMedia, setTrashedMedia] = createSignal<(MediaAsset & { deletedAt?: string })[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [activeTab, setActiveTab] = createSignal<TrashTab>('all');
  const [searchQuery, setSearchQuery] = createSignal('');
  const [page, setPage] = createSignal(1);
  const [pageSize, setPageSize] = createSignal(10);
  const [busyId, setBusyId] = createSignal<string | null>(null);
  const [pendingPermanent, setPendingPermanent] = createSignal<TrashedEntry | null>(null);
  const [emptyConfirmOpen, setEmptyConfirmOpen] = createSignal(false);
  const [emptying, setEmptying] = createSignal(false);

  const loadTrash = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTrashApi();
      setTrashedPosts(data.posts);
      setTrashedOrders(data.orders);
      setTrashedServices(data.services);
      setTrashedTags(data.tags);
      setTrashedMedia(data.media);
    } catch (err) {
      const msg = getErrorMessage(err, 'Gagal memuat tempat sampah.');
      setError(msg);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(msg, { title: 'Gagal Memuat Tempat Sampah' });
      }
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadTrash();
  });

  const allEntries = createMemo<TrashedEntry[]>(() => {
    const posts: TrashedEntry[] = trashedPosts().map((p) => ({
      kind: 'post',
      id: p.id,
      title: p.title,
      subtitle: `${p.tag} · ${p.author}`,
      deletedAt: p.deletedAt,
      post: p,
    }));
    const orders: TrashedEntry[] = trashedOrders().map((o) => ({
      kind: 'order',
      id: o.id,
      title: `${o.invoiceNumber} — ${o.clientName}`,
      subtitle: `${o.serviceName} · ${formatCurrencyId(o.totalAmount)}`,
      deletedAt: o.deletedAt,
      order: o,
    }));
    const services: TrashedEntry[] = trashedServices().map((s) => ({
      kind: 'service',
      id: s.id,
      title: s.name,
      subtitle: `${s.category} · ${formatCurrencyId(s.price)}`,
      deletedAt: s.deletedAt,
      service: s,
    }));
    const tags: TrashedEntry[] = trashedTags().map((t) => ({
      kind: 'tag',
      id: t.id,
      title: t.name,
      subtitle: `/${t.slug}`,
      deletedAt: t.deletedAt,
      tag: t,
    }));
    const media: TrashedEntry[] = trashedMedia().map((m) => ({
      kind: 'media',
      id: m.id,
      title: m.name,
      subtitle: `${m.type}${m.sizeLabel ? ` · ${m.sizeLabel}` : ''}`,
      deletedAt: m.deletedAt,
      asset: m,
    }));
    return [...posts, ...orders, ...services, ...tags, ...media].sort((a, b) =>
      String(b.deletedAt || '').localeCompare(String(a.deletedAt || '')),
    );
  });

  const filteredEntries = createMemo(() => {
    const tab = activeTab();
    const q = searchQuery().trim().toLowerCase();
    return allEntries().filter((entry) => {
      if (tab === 'posts' && entry.kind !== 'post') return false;
      if (tab === 'orders' && entry.kind !== 'order') return false;
      if (tab === 'services' && entry.kind !== 'service') return false;
      if (tab === 'tags' && entry.kind !== 'tag') return false;
      if (tab === 'media' && entry.kind !== 'media') return false;
      if (q && !`${entry.title} ${entry.subtitle}`.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  createEffect(() => {
    activeTab();
    searchQuery();
    setPage(1);
  });

  const paginatedEntries = createMemo(() => {
    const list = filteredEntries();
    const size = pageSize();
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const current = Math.min(page(), totalPages);
    const start = (current - 1) * size;
    return list.slice(start, start + size);
  });

  const handleRestore = async (entry: TrashedEntry) => {
    setBusyId(entry.id);
    setError(null);
    try {
      if (entry.kind === 'post') {
        await restorePostApi(entry.id);
        setTrashedPosts((prev) => prev.filter((p) => p.id !== entry.id));
        props.onPostRestored();
        notifySuccess(`Postingan "${entry.title}" berhasil dipulihkan.`, {
          title: 'Berhasil Dipulihkan',
        });
      } else if (entry.kind === 'order') {
        await restoreOrderApi(entry.id);
        setTrashedOrders((prev) => prev.filter((o) => o.id !== entry.id));
        props.onOrderRestored();
        notifySuccess(`Pesanan "${entry.title}" berhasil dipulihkan.`, {
          title: 'Berhasil Dipulihkan',
        });
      } else if (entry.kind === 'service') {
        await restoreServiceApi(entry.id);
        setTrashedServices((prev) => prev.filter((s) => s.id !== entry.id));
        props.onServiceRestored();
        notifySuccess(`Produk / jasa "${entry.title}" berhasil dipulihkan.`, {
          title: 'Berhasil Dipulihkan',
        });
      } else if (entry.kind === 'tag') {
        await restoreTagApi(entry.id);
        setTrashedTags((prev) => prev.filter((t) => t.id !== entry.id));
        props.onTagRestored();
        notifySuccess(`Kategori "${entry.title}" berhasil dipulihkan.`, {
          title: 'Berhasil Dipulihkan',
        });
      } else {
        await restoreMediaApi(entry.id);
        setTrashedMedia((prev) => prev.filter((m) => m.id !== entry.id));
        void syncMediaLibrary();
        notifySuccess(`Gambar "${entry.title}" berhasil dipulihkan.`, {
          title: 'Berhasil Dipulihkan',
        });
      }
    } catch (err) {
      const msg = getErrorMessage(err, 'Gagal memulihkan item.');
      setError(msg);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(msg, { title: 'Gagal Memulihkan' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async () => {
    const target = pendingPermanent();
    if (!target) return;
    setBusyId(target.id);
    setError(null);
    try {
      if (target.kind === 'post') {
        await permanentDeletePostApi(target.id);
        setTrashedPosts((prev) => prev.filter((p) => p.id !== target.id));
      } else if (target.kind === 'order') {
        await permanentDeleteOrderApi(target.id);
        setTrashedOrders((prev) => prev.filter((o) => o.id !== target.id));
      } else if (target.kind === 'service') {
        await permanentDeleteServiceApi(target.id);
        setTrashedServices((prev) => prev.filter((s) => s.id !== target.id));
      } else if (target.kind === 'tag') {
        await permanentDeleteTagApi(target.id);
        setTrashedTags((prev) => prev.filter((t) => t.id !== target.id));
      } else {
        await permanentDeleteMediaApi(target.id);
        setTrashedMedia((prev) => prev.filter((m) => m.id !== target.id));
      }
      setPendingPermanent(null);
      notifySuccess(`"${target.title}" berhasil dihapus secara permanen.`, {
        title: 'Dihapus Permanen',
      });
    } catch (err) {
      const msg = getErrorMessage(err, 'Gagal menghapus permanen.');
      setPendingPermanent(null);
      setError(msg);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(msg, { title: 'Gagal Menghapus Permanen' });
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleEmptyTrash = async () => {
    setEmptying(true);
    setError(null);
    try {
      await emptyTrashApi();
      setTrashedPosts([]);
      setTrashedOrders([]);
      setTrashedServices([]);
      setTrashedTags([]);
      setTrashedMedia([]);
      setEmptyConfirmOpen(false);
      notifySuccess('Semua item di Tempat Sampah berhasil dihapus permanen.', {
        title: 'Tempat Sampah Dikosongkan',
      });
    } catch (err) {
      const msg = getErrorMessage(err, 'Gagal mengosongkan tempat sampah.');
      setEmptyConfirmOpen(false);
      setError(msg);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(msg, { title: 'Gagal Mengosongkan Sampah' });
      }
    } finally {
      setEmptying(false);
    }
  };

  return (
    <div class="space-y-4">
      {/* Submenu Filter Tempat Sampah (di atas pembungkus outline, seragam dengan Postingan) */}
      <nav
        class="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto overflow-y-hidden"
        aria-label="Submenu tempat sampah"
      >
        <For
          each={[
            { id: 'all' as TrashTab, label: 'Semua', count: () => allEntries().length },
            { id: 'posts' as TrashTab, label: 'Postingan', count: () => trashedPosts().length },
            { id: 'orders' as TrashTab, label: 'Pesanan', count: () => trashedOrders().length },
            { id: 'services' as TrashTab, label: 'Produk / Jasa', count: () => trashedServices().length },
            { id: 'tags' as TrashTab, label: 'Kategori', count: () => trashedTags().length },
            { id: 'media' as TrashTab, label: 'Galeri', count: () => trashedMedia().length },
          ]}
        >
          {(tab) => {
            const isActive = () => activeTab() === tab.id;
            return (
              <button
                type="button"
                aria-current={isActive() ? 'page' : undefined}
                class={`relative inline-flex items-center gap-2 px-3.5 py-2.5 text-[13.5px] whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  isActive()
                    ? 'text-[var(--brand-primary)] dark:text-violet-300 font-semibold'
                    : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)]'
                }`}
                onClick={(e) => {
                  setActiveTab(tab.id);
                  e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                }}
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

      <section
        class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 space-y-4"
        aria-label="Daftar Tempat Sampah"
      >
        {/* Search & Empty Trash Bar */}
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="relative flex-1 min-w-[200px] max-w-md">
            <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] inline-flex">
              <SearchIcon size={16} />
            </span>
            <input
              type="search"
              class="domain-input !pl-9"
              placeholder="Cari item di tempat sampah..."
              value={searchQuery()}
              onInput={(e) => setSearchQuery(e.currentTarget.value)}
            />
          </div>

          <button
            type="button"
            class="btn-danger-soft shrink-0"
            disabled={allEntries().length === 0 || emptying()}
            onClick={() => setEmptyConfirmOpen(true)}
          >
            <TrashIcon size={15} />
            <span>Kosongkan sampah</span>
          </button>
        </div>

        <Show when={error()}>
          {(err) => (
            <div
              role="alert"
              class="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-control)] border border-red-200 dark:border-red-500/35 bg-red-50/90 dark:bg-red-500/15 text-[13px] text-red-700 dark:text-red-300"
            >
              <span>{err()}</span>
              <div class="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  class="px-2.5 py-1 rounded-[var(--radius-compact)] border border-red-300 dark:border-red-500/40 bg-white/80 dark:bg-transparent text-xs font-semibold hover:bg-red-100/80 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
                  onClick={() => void loadTrash()}
                >
                  Coba lagi
                </button>
                <button
                  type="button"
                  class="text-xs font-semibold underline hover:opacity-80 cursor-pointer"
                  onClick={() => setError(null)}
                >
                  Tutup
                </button>
              </div>
            </div>
          )}
        </Show>

        <Show
          when={!loading()}
          fallback={
            <div class="py-14 text-center text-[13px] text-[var(--text-muted)]">
              Memuat tempat sampah...
            </div>
          }
        >
          <Show
            when={filteredEntries().length > 0}
            fallback={
              <EmptyState
                variant={searchQuery() ? 'search' : 'posts'}
                title={searchQuery() ? 'Tidak ada item yang cocok' : 'Tempat sampah kosong'}
                description={
                  searchQuery()
                    ? 'Coba kata kunci lain untuk menemukan item di sampah.'
                    : 'Postingan, pesanan, produk / jasa, kategori, atau gambar yang dipindahkan ke sampah akan disimpan sementara di sini.'
                }
              />
            }
          >
            <div class="space-y-2">
              <For each={paginatedEntries()}>
                {(entry) => (
                  <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 p-3 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)]">
                    <div class="flex items-center gap-3 min-w-0 flex-1">
                      <Switch
                        fallback={
                          <span class="w-11 h-11 rounded-[var(--radius-compact)] bg-[var(--surface-card)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                            <PostsIcon size={18} />
                          </span>
                        }
                      >
                        <Match when={entry.kind === 'media'}>
                          <img
                            src={entry.kind === 'media' ? entry.asset.url : ''}
                            alt={entry.title}
                            loading="lazy"
                            decoding="async"
                            class="w-14 h-10 rounded-[var(--radius-compact)] object-cover shrink-0 bg-[var(--surface-card)]"
                          />
                        </Match>
                        <Match when={entry.kind === 'order'}>
                          <span class="w-11 h-11 rounded-[var(--radius-compact)] bg-[var(--surface-card)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                            <OrdersIcon size={18} />
                          </span>
                        </Match>
                        <Match when={entry.kind === 'service'}>
                          <span class="w-11 h-11 rounded-[var(--radius-compact)] bg-[var(--surface-card)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                            <ServicesIcon size={18} />
                          </span>
                        </Match>
                        <Match when={entry.kind === 'tag'}>
                          <span class="w-11 h-11 rounded-[var(--radius-compact)] bg-[var(--surface-card)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0 relative">
                            <TagsIcon size={17} />
                            <span
                              class="w-2 h-2 rounded-full absolute bottom-1.5 right-1.5"
                              style={{
                                background: entry.kind === 'tag' ? entry.tag.color : '#6366f1',
                              }}
                            />
                          </span>
                        </Match>
                      </Switch>

                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2 min-w-0">
                          <span class="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                            {entry.title}
                          </span>
                          <span class="px-1.5 py-0.5 rounded-[var(--radius-badge)] bg-[var(--surface-elevated)] text-[10.5px] font-semibold text-[var(--text-muted)] shrink-0">
                            {entryKindLabel(entry.kind)}
                          </span>
                        </div>
                        <div class="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
                          {entry.subtitle} · Dipindahkan {formatDeletedAt(entry.deletedAt)}
                        </div>
                      </div>
                    </div>

                    <div class="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        class="subview-back-btn"
                        disabled={busyId() === entry.id}
                        onClick={() => void handleRestore(entry)}
                      >
                        {busyId() === entry.id ? 'Memproses...' : 'Pulihkan'}
                      </button>
                      <button
                        type="button"
                        class="btn-danger-soft"
                        disabled={busyId() === entry.id}
                        onClick={() => setPendingPermanent(entry)}
                      >
                        Hapus permanen
                      </button>
                    </div>
                  </div>
                )}
              </For>
            </div>

            <Pagination
              page={page()}
              pageSize={pageSize()}
              totalItems={filteredEntries().length}
              itemLabel="item"
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </Show>
        </Show>
      </section>

      {/* Permanent Delete Single Item Modal */}
      <ConfirmModal
        open={Boolean(pendingPermanent())}
        title="Hapus permanen?"
        description={
          <>
            {pendingPermanent() ? entryKindLabel(pendingPermanent()!.kind) : 'Item'}{' '}
            <strong class="font-semibold text-[var(--text-primary)] break-words">
              {pendingPermanent()?.title ?? ''}
            </strong>{' '}
            akan dihapus permanen dan tidak dapat dipulihkan.
          </>
        }
        confirmLabel="Hapus Permanen"
        busyLabel="Menghapus..."
        busy={Boolean(busyId())}
        onConfirm={handlePermanentDelete}
        onCancel={() => setPendingPermanent(null)}
      />

      {/* Empty Trash Confirmation Modal */}
      <ConfirmModal
        open={emptyConfirmOpen()}
        title="Kosongkan tempat sampah?"
        description={
          <>
            Semua{' '}
            <strong class="font-semibold text-[var(--text-primary)]">
              {allEntries().length} item
            </strong>{' '}
            di Tempat Sampah akan dihapus permanen dan tidak dapat dipulihkan.
          </>
        }
        confirmLabel="Kosongkan"
        busyLabel="Mengosongkan..."
        busy={emptying()}
        onConfirm={handleEmptyTrash}
        onCancel={() => setEmptyConfirmOpen(false)}
      />
    </div>
  );
};
