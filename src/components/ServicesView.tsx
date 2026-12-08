import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  type Component,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import {
  formatCurrencyId,
  formatThousandsId,
  handleThousandsInput,
  parseCurrencyInputId,
  type DashboardStore,
  type ServiceCategory,
  type ServiceItem,
} from '../data/dashboardStore';
import { ActionMenu } from './ActionMenu';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import { FieldError } from './FieldError';
import {
  CheckIcon,
  CloseIcon,
  EditIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from './Icons';
import { Pagination } from './Pagination';
import { SelectDropdown } from './SelectDropdown';
import { focusFirstInvalidField, validateRequiredText } from '../utils/formValidation';

interface ServicesViewProps {
  store: DashboardStore;
  createTrigger: number;
  onCreateOrderFromService: (serviceId: string) => void;
}

type CategoryFilter = 'ALL' | ServiceCategory;

const CATEGORY_OPTIONS: { value: ServiceCategory; label: string }[] = [
  { value: 'Website', label: 'Website' },
  { value: 'Desain UI/UX', label: 'Desain UI/UX' },
  { value: 'Branding', label: 'Branding' },
  { value: 'Maintenance', label: 'Maintenance' },
];

export const ServicesView: Component<ServicesViewProps> = (props) => {
  const [searchQuery, setSearchQuery] = createSignal('');
  const [categoryFilter, setCategoryFilter] = createSignal<CategoryFilter>('ALL');
  const [page, setPage] = createSignal(1);
  const [pageSize, setPageSize] = createSignal(12);

  // Modal state
  const [modalOpen, setModalOpen] = createSignal(false);
  const [editingService, setEditingService] = createSignal<ServiceItem | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [name, setName] = createSignal('');
  const [category, setCategory] = createSignal<ServiceCategory>('Website');
  const [price, setPrice] = createSignal(formatThousandsId(3500000));
  const [estimatedDays, setEstimatedDays] = createSignal('7');
  const [revisionLimit, setRevisionLimit] = createSignal('2');
  const [deliverables, setDeliverables] = createSignal('');
  const [description, setDescription] = createSignal('');
  const [active, setActive] = createSignal(true);
  const [nameError, setNameError] = createSignal<string | null>(null);

  const [pendingTrashService, setPendingTrashService] = createSignal<ServiceItem | null>(null);

  const openCreateModal = () => {
    setEditingService(null);
    setName('');
    setCategory('Website');
    setPrice(formatThousandsId(3500000));
    setEstimatedDays('7');
    setRevisionLimit('2');
    setDeliverables('');
    setDescription('');
    setActive(true);
    setNameError(null);
    setModalOpen(true);
  };

  const openEditModal = (svc: ServiceItem) => {
    setEditingService(svc);
    setName(svc.name);
    setCategory(svc.category);
    setPrice(formatThousandsId(svc.price));
    setEstimatedDays(String(svc.estimatedDays));
    setRevisionLimit(String(svc.revisionLimit));
    setDeliverables(svc.deliverables);
    setDescription(svc.description);
    setActive(svc.active);
    setNameError(null);
    setModalOpen(true);
  };

  let lastTrigger = props.createTrigger;
  createEffect(() => {
    const t = props.createTrigger;
    if (t > lastTrigger) {
      lastTrigger = t;
      openCreateModal();
    }
  });

  const filteredServices = createMemo(() => {
    const cat = categoryFilter();
    const q = searchQuery().trim().toLowerCase();
    return props.store.services().filter((s) => {
      if (cat !== 'ALL' && s.category !== cat) return false;
      if (q && !`${s.name} ${s.category} ${s.deliverables} ${s.description}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  });

  createEffect(() => {
    categoryFilter();
    searchQuery();
    setPage(1);
  });

  const paginatedServices = createMemo(() => {
    const list = filteredServices();
    const size = pageSize();
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const current = Math.min(page(), totalPages);
    const start = (current - 1) * size;
    return list.slice(start, start + size);
  });

  const handleSaveService = async (e: Event) => {
    e.preventDefault();
    const err = validateRequiredText(name(), 'Nama produk / jasa', { minLength: 2, maxLength: 120 });
    setNameError(err);
    if (focusFirstInvalidField([['service-modal-name', err]])) {
      return;
    }

    const payload = {
      name: name().trim(),
      category: category(),
      price: parseCurrencyInputId(price()),
      estimatedDays: Math.min(365, Math.max(1, Math.round(Number(estimatedDays()) || 7))),
      revisionLimit: Math.min(20, Math.max(0, Math.round(Number(revisionLimit()) || 0))),
      deliverables: deliverables().trim(),
      description: description().trim(),
      active: active(),
    };

    setSaving(true);
    try {
      const existing = editingService();
      if (existing) {
        await props.store.updateService(existing.id, payload);
      } else {
        await props.store.addService(payload);
      }
      setModalOpen(false);
    } catch {
      // handled by store
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="space-y-4">
      <Show when={props.store.servicesSyncError()}>
        {(errMsg) => (
          <div
            role="alert"
            class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-red-200 dark:border-red-500/35 bg-red-50/90 dark:bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
          >
            <span>{errMsg()}</span>
            <button
              type="button"
              class="px-2.5 py-1 rounded-[var(--radius-compact)] border border-red-300 dark:border-red-500/40 bg-white/80 dark:bg-transparent text-xs font-semibold hover:bg-red-100/80 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
              onClick={() => void props.store.syncServicesFromServer()}
            >
              Coba lagi
            </button>
          </div>
        )}
      </Show>

      {/* Toolbar Pencarian & Filter Kategori */}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div class="relative flex-1 min-w-[200px] max-w-md">
          <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] inline-flex">
            <SearchIcon size={16} />
          </span>
          <input
            type="search"
            class="domain-input !pl-9"
            placeholder="Cari produk / jasa, output, atau deskripsi..."
            value={searchQuery()}
            onInput={(e) => setSearchQuery(e.currentTarget.value)}
          />
        </div>

        <div class="w-full sm:w-52 shrink-0">
          <SelectDropdown<CategoryFilter>
            ariaLabel="Filter kategori produk / jasa"
            value={categoryFilter()}
            options={[
              { value: 'ALL', label: 'Semua Kategori' },
              ...CATEGORY_OPTIONS,
            ]}
            onChange={setCategoryFilter}
          />
        </div>
      </div>

      <Show
        when={filteredServices().length > 0}
        fallback={
          <section class="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5">
            <EmptyState
              variant={searchQuery().trim() || categoryFilter() !== 'ALL' ? 'search' : 'services'}
              title={
                searchQuery().trim() || categoryFilter() !== 'ALL'
                  ? 'Produk / jasa tidak ditemukan'
                  : 'Belum ada produk / jasa'
              }
              description={
                searchQuery().trim() || categoryFilter() !== 'ALL'
                  ? 'Coba ubah kategori atau kata kunci pencarian.'
                  : 'Tambahkan daftar produk / jasa agar pembuatan pesanan & invoice lebih cepat.'
              }
              actionLabel={
                searchQuery().trim() || categoryFilter() !== 'ALL'
                  ? 'Reset filter'
                  : 'Tambah produk / jasa'
              }
              onAction={() => {
                if (searchQuery().trim() || categoryFilter() !== 'ALL') {
                  setSearchQuery('');
                  setCategoryFilter('ALL');
                } else {
                  openCreateModal();
                }
              }}
            />
          </section>
        }
      >
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <For each={paginatedServices()}>
            {(svc) => {
              const orderCount = () =>
                props.store.orders().filter((o) => o.serviceId === svc.id).length;

              return (
                <article class="flex flex-col gap-3 p-5 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
                  <div class="flex items-center justify-between gap-2">
                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300">
                      {svc.category}
                    </span>
                    <div class="flex items-center gap-1.5">
                      <span
                        class={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                          svc.active
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-gray-100 text-gray-600 dark:bg-[#27272a] dark:text-zinc-300'
                        }`}
                      >
                        {svc.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                        {orderCount()} pesanan
                      </span>
                    </div>
                  </div>

                  <div class="space-y-1">
                    <h3 class="text-[15.5px] font-semibold text-[var(--text-primary)] leading-snug">
                      {svc.name}
                    </h3>
                    <div class="flex flex-wrap items-baseline gap-2">
                      <strong class="text-[18px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                        {formatCurrencyId(svc.price)}
                      </strong>
                      <span class="text-[12px] text-[var(--text-muted)]">
                        · Est. {svc.estimatedDays} hari · Maks. {svc.revisionLimit}x revisi
                      </span>
                    </div>
                  </div>

                  <p class="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
                    {svc.description}
                  </p>

                  <Show when={svc.deliverables}>
                    <div class="rounded-[var(--radius-compact)] bg-[var(--surface-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
                      <span class="font-semibold text-[var(--text-primary)]">Output: </span>
                      {svc.deliverables}
                    </div>
                  </Show>

                  <div class="mt-auto pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      class="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[var(--radius-compact)] text-xs font-semibold text-[var(--brand-primary)] hover:bg-[var(--brand-soft)] cursor-pointer transition-colors"
                      onClick={() => props.onCreateOrderFromService(svc.id)}
                    >
                      <PlusIcon size={14} />
                      <span>Buat pesanan</span>
                    </button>
                    <ActionMenu
                      ariaLabel={`Opsi aksi produk / jasa ${svc.name}`}
                      items={[
                        {
                          label: 'Edit produk / jasa',
                          icon: () => <EditIcon size={15} />,
                          onClick: () => openEditModal(svc),
                        },
                        {
                          label: svc.active ? 'Nonaktifkan produk / jasa' : 'Aktifkan produk / jasa',
                          icon: () => <CheckIcon size={15} />,
                          onClick: () =>
                            void props.store.updateService(svc.id, { active: !svc.active }),
                        },
                        {
                          label: 'Pindahkan ke sampah',
                          icon: () => <TrashIcon size={15} />,
                          danger: true,
                          dividerBefore: true,
                          onClick: () => setPendingTrashService(svc),
                        },
                      ]}
                    />
                  </div>
                </article>
              );
            }}
          </For>
        </div>

        <div class="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 pb-4 pt-1">
          <Pagination
            page={page()}
            pageSize={pageSize()}
            totalItems={filteredServices().length}
            itemLabel="produk / jasa"
            pageSizeOptions={[12, 24, 48]}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </div>
      </Show>

      {/* MODAL: TAMBAH / EDIT PRODUK / JASA */}
      <Show when={modalOpen()}>
        <Portal>
          <div
            class="modal-backdrop"
            onClick={() => {
              if (!saving()) setModalOpen(false);
            }}
          >
            <div
              class="modal-card modal-card-wide max-h-[90vh] overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="service-modal-heading"
              onClick={(e) => e.stopPropagation()}
            >
              <div class="modal-header">
                <h2 id="service-modal-heading" class="modal-title">
                  {editingService() ? 'Edit Produk / Jasa' : 'Tambah Produk / Jasa Baru'}
                </h2>
                <button
                  type="button"
                  class="modal-close"
                  aria-label="Tutup modal produk / jasa"
                  onClick={() => {
                    if (!saving()) setModalOpen(false);
                  }}
                >
                  <CloseIcon size={17} />
                </button>
              </div>

              <form class="flex flex-col gap-4" onSubmit={handleSaveService} novalidate>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div class="form-field">
                    <label for="service-modal-name">
                      Nama Produk / Jasa <span aria-hidden="true" class="text-red-500">*</span>
                    </label>
                    <input
                      id="service-modal-name"
                      type="text"
                      class="domain-input"
                      required
                      placeholder="Contoh: Landing Page Bisnis Konversi Tinggi"
                      value={name()}
                      aria-invalid={nameError() ? 'true' : 'false'}
                      aria-describedby={nameError() ? 'service-modal-name-error' : undefined}
                      onInput={(e) => {
                        setName(e.currentTarget.value);
                        if (nameError()) setNameError(null);
                      }}
                    />
                    <FieldError id="service-modal-name-error" message={nameError()} />
                  </div>
                  <div class="form-field">
                    <span>Kategori</span>
                    <SelectDropdown<ServiceCategory>
                      ariaLabel="Kategori produk / jasa"
                      value={category()}
                      options={CATEGORY_OPTIONS}
                      onChange={setCategory}
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-[1fr_120px_120px] gap-3.5">
                  <div class="form-field">
                    <label for="service-modal-price">Harga Mulai</label>
                    <div class="relative">
                      <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12.5px] font-medium text-[var(--text-muted)] select-none">
                        Rp
                      </span>
                      <input
                        id="service-modal-price"
                        type="text"
                        inputMode="numeric"
                        autocomplete="off"
                        placeholder="0"
                        class="domain-input !pl-9 tabular-nums"
                        value={price()}
                        onInput={(e) => handleThousandsInput(e.currentTarget, setPrice)}
                      />
                    </div>
                  </div>
                  <div class="form-field">
                    <label for="service-modal-days">Estimasi (Hari)</label>
                    <input
                      id="service-modal-days"
                      type="number"
                      min="1"
                      max="365"
                      class="domain-input tabular-nums"
                      value={estimatedDays()}
                      onInput={(e) => setEstimatedDays(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <label for="service-modal-revisions">Batas Revisi</label>
                    <input
                      id="service-modal-revisions"
                      type="number"
                      min="0"
                      max="20"
                      class="domain-input tabular-nums"
                      value={revisionLimit()}
                      onInput={(e) => setRevisionLimit(e.currentTarget.value)}
                    />
                  </div>
                </div>

                <div class="form-field">
                  <label for="service-modal-deliverables">Daftar Output / Deliverables</label>
                  <input
                    id="service-modal-deliverables"
                    type="text"
                    class="domain-input"
                    placeholder="Contoh: Desain responsif, SEO dasar, integrasi WhatsApp, deploy Cloudflare"
                    value={deliverables()}
                    onInput={(e) => setDeliverables(e.currentTarget.value)}
                  />
                </div>

                <div class="form-field">
                  <label for="service-modal-desc">Deskripsi Produk / Jasa</label>
                  <textarea
                    id="service-modal-desc"
                    rows={3}
                    class="feedback-textarea !min-h-[88px] leading-relaxed"
                    placeholder="Jelaskan untuk siapa produk / jasa ini cocok dan manfaat utamanya..."
                    value={description()}
                    onInput={(e) => setDescription(e.currentTarget.value)}
                  />
                </div>

                <label class="inline-flex items-center gap-2.5 text-[13px] text-[var(--text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    class="w-4 h-4 accent-[var(--brand-primary)] rounded"
                    checked={active()}
                    onChange={(e) => setActive(e.currentTarget.checked)}
                  />
                  <span>Tampilkan sebagai produk / jasa aktif di katalog</span>
                </label>

                <div class="modal-actions">
                  <button
                    type="button"
                    class="subview-back-btn"
                    disabled={saving()}
                    onClick={() => setModalOpen(false)}
                  >
                    Batal
                  </button>
                  <button type="submit" class="btn-primary" disabled={saving()}>
                    {saving() ? 'Menyimpan...' : 'Simpan Produk / Jasa'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </Portal>
      </Show>

      {/* KONFIRMASI PINDAH KE SAMPAH */}
      <ConfirmModal
        open={Boolean(pendingTrashService())}
        title="Pindahkan produk / jasa ke sampah?"
        description={
          <>
            Produk / jasa{' '}
            <strong class="font-semibold text-[var(--text-primary)] break-words">
              {pendingTrashService()?.name ?? ''}
            </strong>{' '}
            akan dipindahkan ke Tempat Sampah dan masih dapat dipulihkan.
          </>
        }
        confirmLabel="Pindahkan"
        onConfirm={() => {
          const target = pendingTrashService();
          if (target) props.store.deleteService(target.id);
          setPendingTrashService(null);
        }}
        onCancel={() => setPendingTrashService(null)}
      />
    </div>
  );
};
