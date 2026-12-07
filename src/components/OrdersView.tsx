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
  type DashboardStore,
  type OrderItem,
  type OrderPaymentStatus,
  type OrderProjectStatus,
} from '../data/dashboardStore';
import { ActionMenu } from './ActionMenu';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import {
  BillingCardIcon,
  CloseIcon,
  CoinIcon,
  EditIcon,
  ExternalLinkIcon,
  MessageCircleIcon,
  OrdersIcon,
  PlusIcon,
  PrinterIcon,
  SearchIcon,
  TrashIcon,
} from './Icons';
import { Pagination } from './Pagination';
import { SelectDropdown } from './SelectDropdown';

interface OrdersViewProps {
  store: DashboardStore;
  onCreateOrder: () => void;
  onEditOrder: (order: OrderItem) => void;
}

type OrderFilterTab = 'ALL' | OrderProjectStatus;
type PaymentFilter = 'ALL' | OrderPaymentStatus;

const PROJECT_STATUS_OPTIONS: {
  value: OrderProjectStatus;
  label: string;
  tone: 'neutral' | 'brand' | 'warn' | 'success' | 'danger';
}[] = [
  { value: 'Pending', label: 'Menunggu', tone: 'neutral' },
  { value: 'InProgress', label: 'Dikerjakan', tone: 'brand' },
  { value: 'Revision', label: 'Revisi', tone: 'warn' },
  { value: 'Completed', label: 'Selesai', tone: 'success' },
  { value: 'Cancelled', label: 'Dibatalkan', tone: 'danger' },
];

const PAYMENT_STATUS_OPTIONS: {
  value: OrderPaymentStatus;
  label: string;
  tone: 'danger' | 'warn' | 'success';
}[] = [
  { value: 'Unpaid', label: 'Belum Bayar', tone: 'danger' },
  { value: 'DP', label: 'DP Masuk', tone: 'warn' },
  { value: 'Paid', label: 'Lunas', tone: 'success' },
];

function paymentStatusLabel(status: OrderPaymentStatus): string {
  if (status === 'Paid') return 'Lunas';
  if (status === 'DP') return 'DP Masuk';
  return 'Belum Bayar';
}

function projectStatusLabel(status: OrderProjectStatus): string {
  if (status === 'InProgress') return 'Dikerjakan';
  if (status === 'Revision') return 'Revisi';
  if (status === 'Completed') return 'Selesai';
  if (status === 'Cancelled') return 'Dibatalkan';
  return 'Menunggu';
}

function formatDeadline(isoDate: string): string {
  if (!isoDate) return 'Belum ditentukan';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

function buildWhatsappUrl(order: OrderItem): string {
  const digits = order.clientWhatsapp.replace(/\D+/g, '');
  if (!digits) return '';
  const remaining = Math.max(0, order.totalAmount - order.paidAmount);
  const poPart = order.poNumber ? ` (PO: ${order.poNumber})` : '';
  const balancePart =
    remaining > 0
      ? ` Sisa tagihan saat ini ${formatCurrencyId(remaining)}.`
      : ' Pembayaran telah lunas, terima kasih.';
  const text = `Halo ${order.clientName}, kami dari Rolab Studio ingin menginformasikan progres pesanan ${order.invoiceNumber}${poPart} untuk layanan "${order.serviceName}" (Status: ${projectStatusLabel(order.projectStatus)}).${balancePart}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export const OrdersView: Component<OrdersViewProps> = (props) => {
  const [statusTab, setStatusTab] = createSignal<OrderFilterTab>('ALL');
  const [paymentFilter, setPaymentFilter] = createSignal<PaymentFilter>('ALL');
  const [searchQuery, setSearchQuery] = createSignal('');
  const [page, setPage] = createSignal(1);
  const [pageSize, setPageSize] = createSignal(10);

  // Invoice Preview Modal & Delete Confirm
  const [invoiceOrder, setInvoiceOrder] = createSignal<OrderItem | null>(null);
  const [pendingTrashOrder, setPendingTrashOrder] = createSignal<OrderItem | null>(null);

  const counts = createMemo(() => {
    const all = props.store.orders();
    return {
      ALL: all.length,
      Pending: all.filter((o) => o.projectStatus === 'Pending').length,
      InProgress: all.filter((o) => o.projectStatus === 'InProgress').length,
      Revision: all.filter((o) => o.projectStatus === 'Revision').length,
      Completed: all.filter((o) => o.projectStatus === 'Completed').length,
      Cancelled: all.filter((o) => o.projectStatus === 'Cancelled').length,
    };
  });

  const financialSummary = createMemo(() => {
    let totalRevenue = 0;
    let totalReceivable = 0;
    let activeProjects = 0;
    for (const o of props.store.orders()) {
      if (o.projectStatus !== 'Cancelled') {
        totalRevenue += o.paidAmount;
        totalReceivable += Math.max(0, o.totalAmount - o.paidAmount);
      }
      if (o.projectStatus === 'Pending' || o.projectStatus === 'InProgress' || o.projectStatus === 'Revision') {
        activeProjects += 1;
      }
    }
    return { totalRevenue, totalReceivable, activeProjects };
  });

  const filteredOrders = createMemo(() => {
    const tab = statusTab();
    const pay = paymentFilter();
    const q = searchQuery().trim().toLowerCase();
    return props.store.orders().filter((o) => {
      if (tab !== 'ALL' && o.projectStatus !== tab) return false;
      if (pay !== 'ALL' && o.paymentStatus !== pay) return false;
      if (q) {
        const hay = `${o.invoiceNumber} ${o.poNumber} ${o.clientName} ${o.clientCompany} ${o.serviceName} ${o.clientEmail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  createEffect(() => {
    statusTab();
    paymentFilter();
    searchQuery();
    setPage(1);
  });

  const paginatedOrders = createMemo(() => {
    const list = filteredOrders();
    const size = pageSize();
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const current = Math.min(page(), totalPages);
    const start = (current - 1) * size;
    return list.slice(start, start + size);
  });

  const hasActiveFilter = createMemo(
    () => Boolean(searchQuery().trim()) || statusTab() !== 'ALL' || paymentFilter() !== 'ALL',
  );

  const resetAllFilters = () => {
    setSearchQuery('');
    setStatusTab('ALL');
    setPaymentFilter('ALL');
  };

  return (
    <div class="space-y-5">
      {/* Ringkasan Finansial (posisi & gaya seragam dengan kartu KPI Dasbor) */}
      <div class="grid grid-cols-1 sm:grid-cols-3 overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
        <button
          type="button"
          class={`flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-hover)] cursor-pointer ${
            statusTab() === 'ALL' && paymentFilter() === 'Paid'
              ? 'bg-[var(--surface-hover)]'
              : ''
          }`}
          onClick={() => {
            if (statusTab() === 'ALL' && paymentFilter() === 'Paid') {
              setPaymentFilter('ALL');
            } else {
              setStatusTab('ALL');
              setPaymentFilter('Paid');
            }
          }}
        >
          <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] dark:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0">
            <CoinIcon size={20} class="w-5 h-5 shrink-0" />
          </span>
          <div class="flex flex-col gap-1 min-w-0 max-w-full">
            <span class="text-xs font-medium text-[var(--text-muted)]">Pemasukan Diterima</span>
            <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums truncate">
              {formatCurrencyId(financialSummary().totalRevenue)}
            </strong>
            <span class="text-xs text-[var(--text-secondary)]">
              Akumulasi DP &amp; pelunasan masuk
            </span>
          </div>
        </button>

        <button
          type="button"
          class={`flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-hover)] cursor-pointer ${
            statusTab() === 'ALL' && paymentFilter() === 'DP'
              ? 'bg-[var(--surface-hover)]'
              : ''
          }`}
          onClick={() => {
            if (statusTab() === 'ALL' && paymentFilter() === 'DP') {
              setPaymentFilter('ALL');
            } else {
              setStatusTab('ALL');
              setPaymentFilter('DP');
            }
          }}
        >
          <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] dark:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0">
            <BillingCardIcon size={20} class="w-5 h-5 shrink-0" />
          </span>
          <div class="flex flex-col gap-1 min-w-0 max-w-full">
            <span class="text-xs font-medium text-[var(--text-muted)]">Sisa Tagihan (Piutang)</span>
            <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums truncate">
              {formatCurrencyId(financialSummary().totalReceivable)}
            </strong>
            <span class="text-xs text-[var(--text-secondary)]">
              Menunggu pelunasan &amp; tempo PO
            </span>
          </div>
        </button>

        <button
          type="button"
          class={`flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-hover)] cursor-pointer ${
            statusTab() === 'InProgress' && paymentFilter() === 'ALL'
              ? 'bg-[var(--surface-hover)]'
              : ''
          }`}
          onClick={() => {
            if (statusTab() === 'InProgress' && paymentFilter() === 'ALL') {
              setStatusTab('ALL');
            } else {
              setPaymentFilter('ALL');
              setStatusTab('InProgress');
            }
          }}
        >
          <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] dark:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0">
            <OrdersIcon size={20} class="w-5 h-5 shrink-0" />
          </span>
          <div class="flex flex-col gap-1 min-w-0 max-w-full">
            <span class="text-xs font-medium text-[var(--text-muted)]">Proyek Berjalan</span>
            <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums truncate">
              {financialSummary().activeProjects} proyek
            </strong>
            <span class="text-xs text-[var(--text-secondary)]">
              {counts().InProgress} dikerjakan · {counts().Revision} revisi
            </span>
          </div>
        </button>
      </div>

      {/* Grup Tab Status + Kartu Daftar Transaksi (seragam dengan Postingan & Tempat Sampah) */}
      <div class="space-y-4">
        <nav
          class="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto overflow-y-hidden"
          aria-label="Filter status proyek pesanan"
        >
          <For
            each={[
              { id: 'ALL' as OrderFilterTab, label: 'Semua', count: () => counts().ALL },
              { id: 'Pending' as OrderFilterTab, label: 'Menunggu', count: () => counts().Pending },
              { id: 'InProgress' as OrderFilterTab, label: 'Dikerjakan', count: () => counts().InProgress },
              { id: 'Revision' as OrderFilterTab, label: 'Revisi', count: () => counts().Revision },
              { id: 'Completed' as OrderFilterTab, label: 'Selesai', count: () => counts().Completed },
              { id: 'Cancelled' as OrderFilterTab, label: 'Dibatalkan', count: () => counts().Cancelled },
            ]}
          >
            {(tab) => {
              const isActive = () => statusTab() === tab.id;
              return (
                <button
                  type="button"
                  aria-current={isActive() ? 'page' : undefined}
                  class={`relative inline-flex items-center gap-2 px-3.5 py-2.5 text-[13.5px] whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    isActive()
                      ? 'text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)]'
                  }`}
                  onClick={(e) => {
                    setStatusTab(tab.id);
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

        {/* Daftar Pesanan & Transaksi */}
        <section
          class="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-4"
          aria-label="Daftar Pesanan dan Transaksi"
        >
          <Show when={props.store.ordersSyncError()}>
            {(errMsg) => (
              <div
                role="alert"
                class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-red-200 dark:border-red-500/35 bg-red-50/90 dark:bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-700 dark:text-red-300"
              >
                <span>{errMsg()}</span>
                <button
                  type="button"
                  class="px-2.5 py-1 rounded-[var(--radius-compact)] border border-red-300 dark:border-red-500/40 bg-white/80 dark:bg-transparent text-xs font-semibold hover:bg-red-100/80 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
                  onClick={() => void props.store.syncOrdersFromServer()}
                >
                  Coba lagi
                </button>
              </div>
            )}
          </Show>

          {/* Toolbar Pencarian & Filter Pembayaran */}
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div class="relative flex-1 min-w-[200px] max-w-md">
              <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] inline-flex">
                <SearchIcon size={16} />
              </span>
              <input
                type="search"
                class="domain-input !pl-9"
                placeholder="Cari invoice, nomor PO, klien, atau layanan..."
                value={searchQuery()}
                onInput={(e) => setSearchQuery(e.currentTarget.value)}
              />
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <Show when={hasActiveFilter()}>
                <button
                  type="button"
                  class="subview-back-btn !h-[var(--control-h)] !px-3 !text-[12.5px] !font-medium"
                  onClick={resetAllFilters}
                >
                  Reset
                </button>
              </Show>
              <div class="flex-1 sm:flex-none sm:w-[200px]">
                <SelectDropdown<PaymentFilter>
                  ariaLabel="Filter status pembayaran"
                  value={paymentFilter()}
                  options={[
                    { value: 'ALL', label: 'Semua Pembayaran' },
                    { value: 'Unpaid', label: 'Belum Bayar' },
                    { value: 'DP', label: 'DP Masuk' },
                    { value: 'Paid', label: 'Lunas' },
                  ]}
                  onChange={setPaymentFilter}
                />
              </div>
            </div>
          </div>

          <Show
            when={filteredOrders().length > 0}
            fallback={
              <EmptyState
                variant={hasActiveFilter() ? 'search' : 'orders'}
                title={hasActiveFilter() ? 'Pesanan tidak ditemukan' : 'Belum ada pesanan jasa'}
                description={
                  hasActiveFilter()
                    ? 'Coba ubah filter status proyek, status bayar, atau kata kunci pencarian.'
                    : 'Catat pesanan klien pertama Anda lengkap dengan DP, nomor PO, batas revisi, dan invoice cetak.'
                }
                actionLabel={hasActiveFilter() ? 'Reset filter' : 'Buat pesanan baru'}
                onAction={() => {
                  if (hasActiveFilter()) {
                    resetAllFilters();
                  } else {
                    props.onCreateOrder();
                  }
                }}
              />
            }
          >
            <div class="space-y-2.5">
              {/* Label Kolom Desktop (sejajar presisi dengan setiap baris pesanan) */}
              <div
                class="hidden lg:flex items-center justify-between gap-4 px-4 pt-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] select-none"
                aria-hidden="true"
              >
                <span class="flex-1 min-w-0">Pesanan &amp; Klien</span>
                <div class="flex items-center gap-3 shrink-0">
                  <span class="w-[148px] text-right">Nominal</span>
                  <span class="w-[124px] text-right">Proyek</span>
                  <span class="w-[124px] text-right">Pembayaran</span>
                  <span class="w-8" />
                </div>
              </div>

              <div class="flex flex-col gap-2.5">
                <For each={paginatedOrders()}>
                  {(order) => {
                    const remaining = () => Math.max(0, order.totalAmount - order.paidAmount);
                    const waUrl = () => buildWhatsappUrl(order);

                    return (
                      <article class="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 lg:gap-4 p-4 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] border border-transparent hover:border-[var(--border-subtle)] transition-colors">
                        {/* Kolom 1: Layanan, Invoice/PO, Klien & Meta */}
                        <div class="min-w-0 flex-1 space-y-1">
                          <div class="flex flex-wrap items-center gap-2 min-w-0">
                            <span class="font-mono text-[11.5px] font-semibold px-2 py-0.5 rounded-[var(--radius-compact)] bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] shrink-0">
                              {order.invoiceNumber}
                            </span>
                            <h3 class="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                              {order.serviceName}
                            </h3>
                            <Show when={order.poNumber}>
                              <span class="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300 shrink-0">
                                PO {order.poNumber}
                              </span>
                            </Show>
                          </div>

                          <p class="text-[12.5px] text-[var(--text-secondary)] truncate">
                            <span class="font-medium text-[var(--text-primary)]">
                              {order.clientName}
                            </span>
                            <Show when={order.clientCompany}>
                              <span> · {order.clientCompany}</span>
                            </Show>
                          </p>

                          <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[var(--text-muted)]">
                            <span>Tenggat {formatDeadline(order.deadline)}</span>
                            <span>•</span>
                            <span>
                              Revisi {order.revisionUsed}/{order.revisionLimit}
                            </span>
                            <span>•</span>
                            <span>
                              {order.paymentTerms} · {order.paymentMethod}
                            </span>
                            <Show when={order.previewUrl}>
                              <span>•</span>
                              <a
                                href={order.previewUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                class="inline-flex items-center gap-1 text-[var(--brand-primary)] hover:underline font-medium"
                              >
                                <span>Pratinjau</span>
                                <ExternalLinkIcon size={12} />
                              </a>
                            </Show>
                          </div>
                        </div>

                        {/* Kolom 2-5: Nominal, Status Proyek, Status Pembayaran & Aksi */}
                        <div class="flex flex-wrap lg:flex-nowrap items-center justify-between lg:justify-end gap-3 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-[var(--border-subtle)]">
                          <div class="text-left lg:text-right lg:w-[148px] shrink-0">
                            <div class="text-[14px] font-bold text-[var(--text-primary)] tabular-nums">
                              {formatCurrencyId(order.totalAmount)}
                            </div>
                            <Show
                              when={order.projectStatus !== 'Cancelled'}
                              fallback={
                                <div class="text-[11.5px] text-[var(--text-muted)]">
                                  Dibatalkan
                                </div>
                              }
                            >
                              <Show
                                when={remaining() > 0}
                                fallback={
                                  <div class="text-[11.5px] font-medium text-emerald-600 dark:text-emerald-400">
                                    Terbayar penuh
                                  </div>
                                }
                              >
                                <Show
                                  when={order.paidAmount > 0}
                                  fallback={
                                    <div class="text-[11.5px] font-medium text-red-600 dark:text-red-400">
                                      Belum dibayar
                                    </div>
                                  }
                                >
                                  <div class="text-[11.5px] font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                                    Sisa {formatCurrencyId(remaining())}
                                  </div>
                                </Show>
                              </Show>
                            </Show>
                          </div>

                          <div class="flex items-center gap-2 lg:gap-3 shrink-0">
                            <div class="lg:w-[124px] flex lg:justify-end">
                              <SelectDropdown<OrderProjectStatus>
                                variant="pill"
                                ariaLabel={`Status proyek ${order.invoiceNumber}`}
                                value={order.projectStatus}
                                options={PROJECT_STATUS_OPTIONS}
                                onChange={(next) =>
                                  void props.store.updateOrder(order.id, { projectStatus: next })
                                }
                              />
                            </div>
                            <div class="lg:w-[124px] flex lg:justify-end">
                              <SelectDropdown<OrderPaymentStatus>
                                variant="pill"
                                ariaLabel={`Status pembayaran ${order.invoiceNumber}`}
                                value={order.paymentStatus}
                                options={PAYMENT_STATUS_OPTIONS}
                                onChange={(next) =>
                                  void props.store.updateOrder(order.id, { paymentStatus: next })
                                }
                              />
                            </div>
                            <ActionMenu
                              ariaLabel={`Opsi aksi pesanan ${order.invoiceNumber}`}
                              items={[
                                {
                                  label: 'Pratinjau & Cetak Invoice',
                                  icon: () => <PrinterIcon size={15} />,
                                  onClick: () => setInvoiceOrder(order),
                                },
                                {
                                  label: 'Edit pesanan',
                                  icon: () => <EditIcon size={15} />,
                                  onClick: () => props.onEditOrder(order),
                                },
                                ...(order.revisionUsed < order.revisionLimit &&
                                order.projectStatus !== 'Completed' &&
                                order.projectStatus !== 'Cancelled'
                                  ? [
                                      {
                                        label: `Catat revisi (${order.revisionUsed + 1}/${order.revisionLimit})`,
                                        icon: () => <PlusIcon size={15} />,
                                        onClick: () =>
                                          void props.store.updateOrder(order.id, {
                                            revisionUsed: order.revisionUsed + 1,
                                            projectStatus: 'Revision',
                                          }),
                                      },
                                    ]
                                  : []),
                                ...(waUrl()
                                  ? [
                                      {
                                        label: 'Hubungi via WhatsApp',
                                        icon: () => <MessageCircleIcon size={15} />,
                                        onClick: () =>
                                          window.open(waUrl(), '_blank', 'noopener,noreferrer'),
                                      },
                                    ]
                                  : []),
                                {
                                  label: 'Pindahkan ke sampah',
                                  icon: () => <TrashIcon size={15} />,
                                  danger: true,
                                  dividerBefore: true,
                                  onClick: () => setPendingTrashOrder(order),
                                },
                              ]}
                            />
                          </div>
                        </div>
                      </article>
                    );
                  }}
                </For>
              </div>
            </div>

            <Pagination
              page={page()}
              pageSize={pageSize()}
              totalItems={filteredOrders().length}
              itemLabel="pesanan"
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </Show>
        </section>
      </div>

      {/* MODAL: PRATINJAU & CETAK INVOICE PDF */}
      <Show when={invoiceOrder()}>
        {(orderAccessor) => {
          const ord = () => orderAccessor();
          const balance = () => Math.max(0, ord().totalAmount - ord().paidAmount);
          return (
            <Portal>
              <div
                class="modal-backdrop invoice-print-backdrop"
                onClick={() => setInvoiceOrder(null)}
              >
                <div
                  class="modal-card modal-card-wide max-h-[92vh] overflow-y-auto invoice-print-sheet"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="invoice-modal-heading"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div class="modal-header no-print">
                    <h2 id="invoice-modal-heading" class="modal-title">
                      Pratinjau Invoice · {ord().invoiceNumber}
                    </h2>
                    <button
                      type="button"
                      class="modal-close"
                      aria-label="Tutup pratinjau invoice"
                      onClick={() => setInvoiceOrder(null)}
                    >
                      <CloseIcon size={17} />
                    </button>
                  </div>

                  {/* Lembar Invoice Siap Cetak */}
                  <div class="rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-6 invoice-paper">
                    <div class="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
                      <div>
                        <div class="text-[18px] font-bold tracking-tight text-[var(--text-primary)]">
                          Rolab Creative Studio
                        </div>
                        <p class="text-[12px] text-[var(--text-muted)] mt-0.5">
                          Jasa Pengembangan Website, UI/UX & Identitas Digital
                        </p>
                      </div>
                      <div class="text-left sm:text-right">
                        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          INVOICE TAGIHAN
                        </div>
                        <div class="font-mono text-[16px] font-bold text-[var(--text-primary)]">
                          {ord().invoiceNumber}
                        </div>
                        <Show when={ord().poNumber}>
                          <div class="font-mono text-[12px] text-[var(--text-secondary)] mt-0.5">
                            No. PO Klien: <strong>{ord().poNumber}</strong>
                          </div>
                        </Show>
                      </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                      <div class="space-y-1">
                        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Ditagihkan Kepada
                        </div>
                        <div class="font-semibold text-[var(--text-primary)]">
                          {ord().clientName}
                        </div>
                        <Show when={ord().clientCompany}>
                          <div class="text-[var(--text-secondary)]">{ord().clientCompany}</div>
                        </Show>
                        <Show when={ord().clientEmail}>
                          <div class="text-[12px] text-[var(--text-muted)]">{ord().clientEmail}</div>
                        </Show>
                      </div>
                      <div class="space-y-1 sm:text-right">
                        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Detail Transaksi
                        </div>
                        <div class="text-[var(--text-secondary)]">
                          Tanggal terbit: <strong class="text-[var(--text-primary)]">{ord().createdAt}</strong>
                        </div>
                        <div class="text-[var(--text-secondary)]">
                          Target tenggat:{' '}
                          <strong class="text-[var(--text-primary)]">{formatDeadline(ord().deadline)}</strong>
                        </div>
                        <div class="text-[var(--text-secondary)]">
                          Skema: <strong class="text-[var(--text-primary)]">{ord().paymentTerms}</strong> ·{' '}
                          {ord().paymentMethod}
                        </div>
                      </div>
                    </div>

                    <div class="overflow-x-auto">
                      <table class="w-full text-left border-collapse text-[13px]">
                        <thead>
                          <tr class="border-y border-[var(--border-subtle)] text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                            <th class="py-2.5 pr-4">Deskripsi Layanan</th>
                            <th class="py-2.5 px-3 text-center">Revisi</th>
                            <th class="py-2.5 pl-4 text-right">Nominal</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr class="border-b border-[var(--border-subtle)]">
                            <td class="py-3.5 pr-4 align-top">
                              <div class="font-semibold text-[var(--text-primary)]">
                                {ord().serviceName}
                              </div>
                              <Show when={ord().brief}>
                                <p class="text-[12px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                                  {ord().brief}
                                </p>
                              </Show>
                            </td>
                            <td class="py-3.5 px-3 text-center align-top text-[var(--text-secondary)] whitespace-nowrap">
                              Maks. {ord().revisionLimit}x
                            </td>
                            <td class="py-3.5 pl-4 text-right align-top font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                              {formatCurrencyId(ord().totalAmount)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                      <div class="space-y-1">
                        <span
                          class={`inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold ${
                            ord().paymentStatus === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : ord().paymentStatus === 'DP'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                                : 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                          }`}
                        >
                          Status: {paymentStatusLabel(ord().paymentStatus)}
                        </span>
                        <p class="text-[11.5px] text-[var(--text-muted)]">
                          Harap cantumkan nomor invoice <strong>{ord().invoiceNumber}</strong> pada
                          berita transfer.
                        </p>
                      </div>

                      <div class="w-full sm:w-64 space-y-1.5 text-[13px]">
                        <div class="flex justify-between text-[var(--text-secondary)]">
                          <span>Total Tagihan</span>
                          <span class="tabular-nums font-medium">
                            {formatCurrencyId(ord().totalAmount)}
                          </span>
                        </div>
                        <div class="flex justify-between text-[var(--text-secondary)]">
                          <span>Sudah Dibayar (DP / Cicilan)</span>
                          <span class="tabular-nums font-medium text-emerald-600 dark:text-emerald-400">
                            - {formatCurrencyId(ord().paidAmount)}
                          </span>
                        </div>
                        <div class="flex justify-between pt-2 border-t border-[var(--border-subtle)] text-[14.5px] font-bold text-[var(--text-primary)]">
                          <span>Sisa Tagihan</span>
                          <span class="tabular-nums">{formatCurrencyId(balance())}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div class="modal-actions no-print">
                    <button
                      type="button"
                      class="subview-back-btn"
                      onClick={() => setInvoiceOrder(null)}
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      class="btn-primary"
                      onClick={() => window.print()}
                    >
                      <PrinterIcon size={15} />
                      <span>Cetak / Simpan PDF</span>
                    </button>
                  </div>
                </div>
              </div>
            </Portal>
          );
        }}
      </Show>

      {/* KONFIRMASI PINDAH KE SAMPAH */}
      <ConfirmModal
        open={Boolean(pendingTrashOrder())}
        title="Pindahkan pesanan ke sampah?"
        description={
          <>
            Pesanan{' '}
            <strong class="font-semibold text-[var(--text-primary)] break-words">
              {pendingTrashOrder()?.invoiceNumber} ({pendingTrashOrder()?.clientName})
            </strong>{' '}
            akan dipindahkan ke Tempat Sampah dan masih dapat dipulihkan.
          </>
        }
        confirmLabel="Pindahkan"
        onConfirm={() => {
          const target = pendingTrashOrder();
          if (target) props.store.deleteOrder(target.id);
          setPendingTrashOrder(null);
        }}
        onCancel={() => setPendingTrashOrder(null)}
      />
    </div>
  );
};
