import { For, Match, Show, Switch, createMemo, createSignal, onMount, type Component } from 'solid-js';
import type { PostItem, TagItem, TrashedPageItem } from '../data/dashboardStore';
import { notifySuccess } from '../data/errorStore';
import { syncMediaLibrary, type MediaAsset } from '../data/mediaLibrary';
import { getErrorMessage } from '../services/apiError';
import {
  emptyTrashApi,
  fetchTrashApi,
  permanentDeleteMediaApi,
  permanentDeletePostApi,
  permanentDeleteTagApi,
  restoreMediaApi,
  restorePostApi,
  restoreTagApi,
} from '../services/cmsClient';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import { PagesIcon, PostsIcon, SearchIcon, TagsIcon, TrashIcon } from './Icons';

interface TrashViewProps {
  trashedPages: TrashedPageItem[];
  onPostRestored: () => void;
  onTagRestored: () => void;
  onRestorePage: (id: string) => void;
  onPermanentDeletePage: (id: string) => void;
  onEmptyTrashedPages: () => void;
}

type TrashTab = 'all' | 'posts' | 'pages' | 'tags' | 'media';

type TrashedEntry =
  | { kind: 'post'; id: string; title: string; subtitle: string; deletedAt?: string; post: PostItem }
  | { kind: 'page'; id: string; title: string; subtitle: string; deletedAt?: string; page: TrashedPageItem }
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
  if (kind === 'page') return 'Halaman';
  if (kind === 'tag') return 'Kategori';
  return 'Gambar';
}

export const TrashView: Component<TrashViewProps> = (props) => {
  const [trashedPosts, setTrashedPosts] = createSignal<(PostItem & { deletedAt?: string })[]>([]);
  const [trashedTags, setTrashedTags] = createSignal<(TagItem & { deletedAt?: string })[]>([]);
  const [trashedMedia, setTrashedMedia] = createSignal<(MediaAsset & { deletedAt?: string })[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [activeTab, setActiveTab] = createSignal<TrashTab>('all');
  const [searchQuery, setSearchQuery] = createSignal('');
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
      setTrashedTags(data.tags);
      setTrashedMedia(data.media);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat tempat sampah.');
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
    const pages: TrashedEntry[] = props.trashedPages.map((pg) => ({
      kind: 'page',
      id: pg.id,
      title: pg.title,
      subtitle: `${pg.slug} · ${pg.status === 'Published' ? 'Terbit' : 'Draf'}`,
      deletedAt: pg.deletedAt,
      page: pg,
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
    return [...posts, ...pages, ...tags, ...media].sort((a, b) =>
      String(b.deletedAt || '').localeCompare(String(a.deletedAt || '')),
    );
  });

  const filteredEntries = createMemo(() => {
    const tab = activeTab();
    const q = searchQuery().trim().toLowerCase();
    return allEntries().filter((entry) => {
      if (tab === 'posts' && entry.kind !== 'post') return false;
      if (tab === 'pages' && entry.kind !== 'page') return false;
      if (tab === 'tags' && entry.kind !== 'tag') return false;
      if (tab === 'media' && entry.kind !== 'media') return false;
      if (q && !entry.title.toLowerCase().includes(q)) return false;
      return true;
    });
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
      } else if (entry.kind === 'page') {
        props.onRestorePage(entry.id);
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
      setError(getErrorMessage(err, 'Gagal memulihkan item.'));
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
      } else if (target.kind === 'page') {
        props.onPermanentDeletePage(target.id);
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
      setError(getErrorMessage(err, 'Gagal menghapus permanen.'));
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
      setTrashedTags([]);
      setTrashedMedia([]);
      props.onEmptyTrashedPages();
      setEmptyConfirmOpen(false);
      notifySuccess('Semua item di Tempat Sampah berhasil dihapus permanen.', {
        title: 'Tempat Sampah Dikosongkan',
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Gagal mengosongkan tempat sampah.'));
    } finally {
      setEmptying(false);
    }
  };

  return (
    <div class="space-y-4">
      <div class="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-[var(--radius-card)] p-4 sm:p-5 space-y-4">
        {/* Top Filter & Empty Trash Bar */}
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
            <div
              class="inline-flex flex-wrap items-center gap-0.5 p-[3px] rounded-[var(--radius-control)] bg-[var(--surface-subtle)]"
              role="tablist"
              aria-label="Filter tempat sampah"
            >
              {(
                [
                  { id: 'all', label: `Semua (${allEntries().length})` },
                  { id: 'posts', label: `Postingan (${trashedPosts().length})` },
                  { id: 'pages', label: `Halaman (${props.trashedPages.length})` },
                  { id: 'tags', label: `Kategori (${trashedTags().length})` },
                  { id: 'media', label: `Galeri (${trashedMedia().length})` },
                ] as const
              ).map((tab) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab() === tab.id}
                  class={`h-8 px-3 rounded-[var(--radius-compact)] text-[12.5px] font-medium transition-colors cursor-pointer ${
                    activeTab() === tab.id
                      ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <label class="search-box !max-w-[260px]">
              <SearchIcon size={15} class="text-[var(--text-muted)] shrink-0" />
              <input
                type="text"
                class="search-box-input"
                placeholder="Cari item di sampah..."
                value={searchQuery()}
                onInput={(e) => setSearchQuery(e.currentTarget.value)}
              />
            </label>
          </div>

          <button
            type="button"
            class="btn-danger-soft"
            disabled={allEntries().length === 0 || emptying()}
            onClick={() => setEmptyConfirmOpen(true)}
          >
            <TrashIcon size={15} />
            <span>Kosongkan sampah</span>
          </button>
        </div>

        <Show when={error()}>
          {(err) => (
            <div class="px-3.5 py-2.5 rounded-[var(--radius-control)] bg-red-50 dark:bg-red-500/15 text-[13px] text-red-700 dark:text-red-300">
              {err()}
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
                    : 'Postingan, halaman, kategori, atau gambar yang dipindahkan ke sampah akan disimpan sementara di sini.'
                }
              />
            }
          >
            <div class="space-y-2">
              <For each={filteredEntries()}>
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
                            class="w-14 h-10 rounded-[var(--radius-compact)] object-cover shrink-0 bg-[var(--surface-card)]"
                          />
                        </Match>
                        <Match when={entry.kind === 'page'}>
                          <span class="w-11 h-11 rounded-[var(--radius-compact)] bg-[var(--surface-card)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                            <PagesIcon size={18} />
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
                        class="subview-back-btn !h-8 !px-3 !text-[12.5px] disabled:opacity-50"
                        disabled={busyId() === entry.id}
                        onClick={() => void handleRestore(entry)}
                      >
                        {busyId() === entry.id ? 'Memproses...' : 'Pulihkan'}
                      </button>
                      <button
                        type="button"
                        class="btn-danger-soft !h-8 !px-3 !text-[12.5px]"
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
          </Show>
        </Show>
      </div>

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
