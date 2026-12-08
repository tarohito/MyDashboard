import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  type Component,
} from 'solid-js';
import rolabLogo from '../assets/logo.svg';
import {
  formatCurrencyId,
  getOrderServiceLines,
  type DashboardStore,
  type OrderItem,
  type OrderPaymentStatus,
  type OrderProjectStatus,
} from '../data/dashboardStore';
import { notifyError, notifySuccess } from '../data/errorStore';
import { appSettings } from '../data/settingsStore';
import { downloadInvoicePdf, openInvoicePrintTab } from '../utils/invoiceExport';
import { ActionMenu } from './ActionMenu';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import {
  BillingCardIcon,
  CoinIcon,
  DownloadIcon,
  EditIcon,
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
  const studio = appSettings().invoice.studioName || 'Rolab Creative Studio';
  const remaining = Math.max(0, order.totalAmount - order.paidAmount);
  const lines = getOrderServiceLines(order);
  const serviceSummary =
    lines.length > 1
      ? `"${lines[0].name}" (+${lines.length - 1} produk / jasa lainnya)`
      : `"${order.serviceName}"`;
  const poPart = order.poNumber ? ` (PO: ${order.poNumber})` : '';
  const balancePart =
    remaining > 0
      ? ` Sisa tagihan saat ini ${formatCurrencyId(remaining)}.`
      : ' Pembayaran telah lunas, terima kasih.';
  const text = `Halo ${order.clientName}, kami dari ${studio} ingin menginformasikan progres pesanan ${order.invoiceNumber}${poPart} untuk produk / jasa ${serviceSummary} (Status: ${projectStatusLabel(order.projectStatus)}).${balancePart}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export const OrdersView: Component<OrdersViewProps> = (props) => {
  const [statusTab, setStatusTab] = createSignal<OrderFilterTab>('ALL');
  const [paymentFilter, setPaymentFilter] = createSignal<PaymentFilter>('ALL');
  const [searchQuery, setSearchQuery] = createSignal('');
  const [page, setPage] = createSignal(1);
  const [pageSize, setPageSize] = createSignal(10);

  // Delete Confirm state
  const [pendingTrashOrder, setPendingTrashOrder] = createSignal<OrderItem | null>(null);
  const [deletingOrder, setDeletingOrder] = createSignal(false);

  const handleConfirmTrashOrder = async () => {
    const target = pendingTrashOrder();
    if (!target || deletingOrder()) return;
    setDeletingOrder(true);
    const ok = await props.store.deleteOrder(target.id);
    setDeletingOrder(false);
    if (ok) {
      setPendingTrashOrder(null);
    }
  };

  const handlePrintInvoice = (order: OrderItem) => {
    openInvoicePrintTab(
      order,
      props.store.services(),
      rolabLogo,
      appSettings().invoice,
    );
  };

  const handleSaveInvoicePdf = async (order: OrderItem) => {
    try {
      const filename = await downloadInvoicePdf(
        order,
        props.store.services(),
        rolabLogo,
        appSettings().invoice,
      );
      notifySuccess(`File "${filename}" berhasil diunduh.`, {
        title: 'PDF Invoice Tersimpan',
      });
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan PDF' });
    }
  };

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
        const itemsHay = getOrderServiceLines(o)
          .map((it) => `${it.name} ${it.notes ?? ''}`)
          .join(' ');
        const hay = `${o.invoiceNumber} ${o.poNumber} ${o.clientName} ${o.clientCompany} ${o.serviceName} ${itemsHay} ${o.clientEmail}`.toLowerCase();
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

  const buildOrderActions = (order: OrderItem) => {
    const waUrl = buildWhatsappUrl(order);
    return [
      {
        label: 'Cetak Invoice',
        icon: () => <PrinterIcon size={15} />,
        onClick: () => handlePrintInvoice(order),
      },
      {
        label: 'Simpan PDF',
        icon: () => <DownloadIcon size={15} />,
        onClick: () => void handleSaveInvoicePdf(order),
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
                void props.store
                  .updateOrder(order.id, {
                    revisionUsed: order.revisionUsed + 1,
                    projectStatus: 'Revision',
                  })
                  .catch(() => {}),
            },
          ]
        : []),
      ...(waUrl
        ? [
            {
              label: 'Hubungi via WhatsApp',
              icon: () => <MessageCircleIcon size={15} />,
              onClick: () => window.open(waUrl, '_blank', 'noopener,noreferrer'),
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
    ];
  };

  return (
    <div class="space-y-5">
      {/* Ringkasan Finansial (posisi & gaya seragam dengan kartu KPI Dasbor) */}
      <div class="grid grid-cols-1 sm:grid-cols-3 overflow-hidden rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
        <button
          type="button"
          class="relative flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-hover)] cursor-pointer"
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
          <Show when={statusTab() === 'ALL' && paymentFilter() === 'Paid'}>
            <span class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--brand-primary)]" aria-hidden="true" />
          </Show>
        </button>

        <button
          type="button"
          class="relative flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-hover)] cursor-pointer"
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
          <Show when={statusTab() === 'ALL' && paymentFilter() === 'DP'}>
            <span class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--brand-primary)]" aria-hidden="true" />
          </Show>
        </button>

        <button
          type="button"
          class="relative flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-hover)] cursor-pointer"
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
          <Show when={statusTab() === 'InProgress' && paymentFilter() === 'ALL'}>
            <span class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--brand-primary)]" aria-hidden="true" />
          </Show>
        </button>
      </div>

      {/* Grup Tab Status + Kartu Daftar Transaksi (seragam dengan Postingan & Pengguna) */}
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
                      ? 'text-[var(--brand-primary)] dark:text-violet-300 font-semibold'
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
          class="bg-[var(--surface-card)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-4"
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
                placeholder="Cari invoice, nomor PO, klien, atau produk / jasa..."
                value={searchQuery()}
                onInput={(e) => setSearchQuery(e.currentTarget.value)}
              />
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <Show when={hasActiveFilter()}>
                <button
                  type="button"
                  class="subview-back-btn"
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
                title={hasActiveFilter() ? 'Pesanan tidak ditemukan' : 'Belum ada pesanan produk / jasa'}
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
            {/* Tampilan Tabel Presisi untuk Tablet & Desktop (seragam dengan UsersView) */}
            <div class="hidden md:block overflow-x-auto rounded-[var(--radius-panel)] border border-[var(--border-subtle)]">
              <table class="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr class="bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th class="px-4 py-3">Pesanan</th>
                    <th class="px-4 py-3">Klien</th>
                    <th class="px-4 py-3 hidden xl:table-cell">Tenggat</th>
                    <th class="px-4 py-3 text-right">Nominal</th>
                    <th class="px-4 py-3">Proyek</th>
                    <th class="px-4 py-3">Pembayaran</th>
                    <th class="px-4 py-3 text-right w-12">Aksi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--border-subtle)]">
                  <For each={paginatedOrders()}>
                    {(order) => {
                      const remaining = () => Math.max(0, order.totalAmount - order.paidAmount);
                      const serviceLines = () => getOrderServiceLines(order);
                      const extraCount = () => Math.max(0, serviceLines().length - 1);

                      return (
                        <tr class="hover:bg-[var(--surface-hover)] transition-colors">
                          {/* Kolom 1: Produk / Jasa + Badge Multi-Item + Invoice + PO */}
                          <td class="px-4 py-3.5 align-middle max-w-[280px]">
                            <div
                              class="flex items-center gap-1.5 min-w-0"
                              title={serviceLines().map((l) => l.name).join(' · ')}
                            >
                              <span class="font-semibold text-[var(--text-primary)] truncate">
                                {serviceLines()[0]?.name || order.serviceName}
                              </span>
                              <Show when={extraCount() > 0}>
                                <span class="shrink-0 px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300 tabular-nums">
                                  +{extraCount()} produk / jasa
                                </span>
                              </Show>
                            </div>
                            <div class="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
                              <button
                                type="button"
                                class="font-mono font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)] hover:underline cursor-pointer transition-colors"
                                title="Cetak invoice"
                                onClick={() => handlePrintInvoice(order)}
                              >
                                {order.invoiceNumber}
                              </button>
                              <Show when={order.poNumber}>
                                <span aria-hidden="true">·</span>
                                <span class="font-mono text-[11px] font-medium text-[var(--brand-primary)] dark:text-violet-300 truncate">
                                  PO {order.poNumber}
                                </span>
                              </Show>
                            </div>
                          </td>

                          {/* Kolom 2: Klien & Perusahaan */}
                          <td class="px-4 py-3.5 align-middle max-w-[200px]">
                            <div class="font-medium text-[var(--text-primary)] truncate">
                              {order.clientName}
                            </div>
                            <div class="mt-0.5 text-[12px] text-[var(--text-muted)] truncate">
                              {order.clientCompany || order.clientEmail || 'Klien personal'}
                            </div>
                          </td>

                          {/* Kolom 3: Tenggat & Revisi (Desktop Lebar) */}
                          <td class="px-4 py-3.5 align-middle hidden xl:table-cell whitespace-nowrap">
                            <div class="text-[var(--text-primary)]">
                              {formatDeadline(order.deadline)}
                            </div>
                            <div class="mt-0.5 text-[12px] text-[var(--text-muted)]">
                              Revisi {order.revisionUsed}/{order.revisionLimit}
                            </div>
                          </td>

                          {/* Kolom 4: Nominal & Status Sisa */}
                          <td class="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                            <div class="font-semibold text-[var(--text-primary)] tabular-nums">
                              {formatCurrencyId(order.totalAmount)}
                            </div>
                            <Show
                              when={order.projectStatus !== 'Cancelled'}
                              fallback={
                                <div class="mt-0.5 text-[11.5px] text-[var(--text-muted)]">
                                  Dibatalkan
                                </div>
                              }
                            >
                              <Show
                                when={remaining() > 0}
                                fallback={
                                  <div class="mt-0.5 text-[11.5px] font-medium text-emerald-600 dark:text-emerald-400">
                                    Terbayar penuh
                                  </div>
                                }
                              >
                                <Show
                                  when={order.paidAmount > 0}
                                  fallback={
                                    <div class="mt-0.5 text-[11.5px] font-medium text-red-600 dark:text-red-400">
                                      Belum dibayar
                                    </div>
                                  }
                                >
                                  <div class="mt-0.5 text-[11.5px] font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                                    Sisa {formatCurrencyId(remaining())}
                                  </div>
                                </Show>
                              </Show>
                            </Show>
                          </td>

                          {/* Kolom 5: Status Proyek */}
                          <td class="px-4 py-3.5 align-middle whitespace-nowrap">
                            <SelectDropdown<OrderProjectStatus>
                              variant="pill"
                              ariaLabel={`Status proyek ${order.invoiceNumber}`}
                              value={order.projectStatus}
                              options={PROJECT_STATUS_OPTIONS}
                              onChange={(next) =>
                                void props.store
                                  .updateOrder(order.id, { projectStatus: next })
                                  .catch(() => {})
                              }
                            />
                          </td>

                          {/* Kolom 6: Status Pembayaran */}
                          <td class="px-4 py-3.5 align-middle whitespace-nowrap">
                            <SelectDropdown<OrderPaymentStatus>
                              variant="pill"
                              ariaLabel={`Status pembayaran ${order.invoiceNumber}`}
                              value={order.paymentStatus}
                              options={PAYMENT_STATUS_OPTIONS}
                              onChange={(next) =>
                                void props.store
                                  .updateOrder(order.id, { paymentStatus: next })
                                  .catch(() => {})
                              }
                            />
                          </td>

                          {/* Kolom 7: Menu Aksi */}
                          <td class="px-4 py-3.5 align-middle text-right">
                            <ActionMenu
                              ariaLabel={`Opsi aksi pesanan ${order.invoiceNumber}`}
                              items={buildOrderActions(order)}
                            />
                          </td>
                        </tr>
                      );
                    }}
                  </For>
                </tbody>
              </table>
            </div>

            {/* Tampilan Daftar Ringkas untuk Layar Ponsel */}
            <div class="md:hidden rounded-[var(--radius-panel)] border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              <For each={paginatedOrders()}>
                {(order) => {
                  const remaining = () => Math.max(0, order.totalAmount - order.paidAmount);
                  const serviceLines = () => getOrderServiceLines(order);
                  const extraCount = () => Math.max(0, serviceLines().length - 1);

                  return (
                    <article class="p-4 space-y-3 bg-[var(--surface-card)]">
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0 space-y-0.5">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <h3 class="text-[14px] font-semibold text-[var(--text-primary)] leading-snug">
                              {serviceLines()[0]?.name || order.serviceName}
                            </h3>
                            <Show when={extraCount() > 0}>
                              <span class="shrink-0 px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300 tabular-nums">
                                +{extraCount()} produk / jasa
                              </span>
                            </Show>
                          </div>
                          <div class="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
                            <button
                              type="button"
                              class="font-mono font-medium text-[var(--text-secondary)] hover:text-[var(--brand-primary)] underline-offset-2 hover:underline cursor-pointer"
                              onClick={() => handlePrintInvoice(order)}
                            >
                              {order.invoiceNumber}
                            </button>
                            <Show when={order.poNumber}>
                              <span>·</span>
                              <span class="font-mono text-[var(--brand-primary)] dark:text-violet-300">
                                PO {order.poNumber}
                              </span>
                            </Show>
                          </div>
                        </div>

                        <ActionMenu
                          ariaLabel={`Opsi aksi pesanan ${order.invoiceNumber}`}
                          items={buildOrderActions(order)}
                        />
                      </div>

                      <div class="flex items-center justify-between gap-3 text-[12.5px]">
                        <div class="min-w-0">
                          <div class="font-medium text-[var(--text-primary)] truncate">
                            {order.clientName}
                          </div>
                          <div class="text-[11.5px] text-[var(--text-muted)] truncate">
                            {order.clientCompany || `Tenggat ${formatDeadline(order.deadline)}`}
                          </div>
                        </div>
                        <div class="text-right shrink-0">
                          <div class="font-bold text-[var(--text-primary)] tabular-nums">
                            {formatCurrencyId(order.totalAmount)}
                          </div>
                          <div class="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {order.projectStatus === 'Cancelled'
                              ? 'Dibatalkan'
                              : remaining() === 0
                                ? 'Terbayar penuh'
                                : order.paidAmount > 0
                                  ? `Sisa ${formatCurrencyId(remaining())}`
                                  : 'Belum dibayar'}
                          </div>
                        </div>
                      </div>

                      <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                        <SelectDropdown<OrderProjectStatus>
                          variant="pill"
                          ariaLabel={`Status proyek ${order.invoiceNumber}`}
                          value={order.projectStatus}
                          options={PROJECT_STATUS_OPTIONS}
                          onChange={(next) =>
                            void props.store
                              .updateOrder(order.id, { projectStatus: next })
                              .catch(() => {})
                          }
                        />
                        <SelectDropdown<OrderPaymentStatus>
                          variant="pill"
                          ariaLabel={`Status pembayaran ${order.invoiceNumber}`}
                          value={order.paymentStatus}
                          options={PAYMENT_STATUS_OPTIONS}
                          onChange={(next) =>
                            void props.store
                              .updateOrder(order.id, { paymentStatus: next })
                              .catch(() => {})
                          }
                        />
                      </div>
                    </article>
                  );
                }}
              </For>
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
        busyLabel="Memindahkan..."
        busy={deletingOrder()}
        onConfirm={handleConfirmTrashOrder}
        onCancel={() => setPendingTrashOrder(null)}
      />
    </div>
  );
};
