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
  type OrderPaymentMethod,
  type OrderPaymentStatus,
  type OrderPaymentTerms,
  type OrderProjectStatus,
} from '../data/dashboardStore';
import { ActionMenu } from './ActionMenu';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import { FieldError } from './FieldError';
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
import { focusFirstInvalidField, validateRequiredText } from '../utils/formValidation';

interface OrdersViewProps {
  store: DashboardStore;
  createTrigger: number;
  preselectedServiceId?: string | null;
  onClearPreselectedService?: () => void;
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

const PAYMENT_TERMS_OPTIONS: { value: OrderPaymentTerms; label: string }[] = [
  { value: 'DP 50%', label: 'DP 50% + Pelunasan' },
  { value: 'Lunas di Awal', label: 'Lunas di Awal' },
  { value: 'Tempo NET 14', label: 'Tempo NET 14 (PO)' },
  { value: 'Tempo NET 30', label: 'Tempo NET 30 (PO)' },
];

const PAYMENT_METHOD_OPTIONS: { value: OrderPaymentMethod; label: string }[] = [
  { value: 'Transfer Bank', label: 'Transfer Bank' },
  { value: 'QRIS', label: 'QRIS' },
  { value: 'E-Wallet', label: 'E-Wallet' },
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

  // Modal Create/Edit Order state
  const [modalOpen, setModalOpen] = createSignal(false);
  const [editingOrder, setEditingOrder] = createSignal<OrderItem | null>(null);
  const [saving, setSaving] = createSignal(false);
  const [serviceId, setServiceId] = createSignal('');
  const [serviceName, setServiceName] = createSignal('');
  const [clientName, setClientName] = createSignal('');
  const [clientCompany, setClientCompany] = createSignal('');
  const [poNumber, setPoNumber] = createSignal('');
  const [clientEmail, setClientEmail] = createSignal('');
  const [clientWhatsapp, setClientWhatsapp] = createSignal('');
  const [totalAmount, setTotalAmount] = createSignal('0');
  const [paidAmount, setPaidAmount] = createSignal('0');
  const [paymentTerms, setPaymentTerms] = createSignal<OrderPaymentTerms>('DP 50%');
  const [paymentMethod, setPaymentMethod] = createSignal<OrderPaymentMethod>('Transfer Bank');
  const [projectStatus, setProjectStatus] = createSignal<OrderProjectStatus>('Pending');
  const [revisionUsed, setRevisionUsed] = createSignal('0');
  const [revisionLimit, setRevisionLimit] = createSignal('2');
  const [deadline, setDeadline] = createSignal('');
  const [previewUrl, setPreviewUrl] = createSignal('');
  const [brief, setBrief] = createSignal('');
  const [clientNameError, setClientNameError] = createSignal<string | null>(null);
  const [serviceNameError, setServiceNameError] = createSignal<string | null>(null);

  // Invoice Preview Modal & Delete Confirm
  const [invoiceOrder, setInvoiceOrder] = createSignal<OrderItem | null>(null);
  const [pendingTrashOrder, setPendingTrashOrder] = createSignal<OrderItem | null>(null);

  const defaultDeadline = (daysFromNow = 14) => {
    const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 10);
  };

  const openCreateModal = (presetServiceId?: string | null) => {
    const svc = presetServiceId
      ? props.store.services().find((s) => s.id === presetServiceId)
      : props.store.services().find((s) => s.active) || props.store.services()[0];

    setEditingOrder(null);
    setServiceId(svc?.id ?? '');
    setServiceName(svc?.name ?? '');
    setClientName('');
    setClientCompany('');
    setPoNumber('');
    setClientEmail('');
    setClientWhatsapp('');
    setTotalAmount(String(svc?.price ?? 3500000));
    setPaidAmount('0');
    setPaymentTerms('DP 50%');
    setPaymentMethod('Transfer Bank');
    setProjectStatus('Pending');
    setRevisionUsed('0');
    setRevisionLimit(String(svc?.revisionLimit ?? 2));
    setDeadline(defaultDeadline(svc?.estimatedDays ?? 14));
    setPreviewUrl('');
    setBrief('');
    setClientNameError(null);
    setServiceNameError(null);
    setModalOpen(true);
  };

  const openEditModal = (order: OrderItem) => {
    setEditingOrder(order);
    setServiceId(order.serviceId ?? '');
    setServiceName(order.serviceName);
    setClientName(order.clientName);
    setClientCompany(order.clientCompany);
    setPoNumber(order.poNumber);
    setClientEmail(order.clientEmail);
    setClientWhatsapp(order.clientWhatsapp);
    setTotalAmount(String(order.totalAmount));
    setPaidAmount(String(order.paidAmount));
    setPaymentTerms(order.paymentTerms);
    setPaymentMethod(order.paymentMethod);
    setProjectStatus(order.projectStatus);
    setRevisionUsed(String(order.revisionUsed));
    setRevisionLimit(String(order.revisionLimit));
    setDeadline(order.deadline);
    setPreviewUrl(order.previewUrl);
    setBrief(order.brief);
    setClientNameError(null);
    setServiceNameError(null);
    setModalOpen(true);
  };

  let lastTrigger = props.createTrigger;
  createEffect(() => {
    const t = props.createTrigger;
    if (t > lastTrigger) {
      lastTrigger = t;
      openCreateModal(props.preselectedServiceId);
      props.onClearPreselectedService?.();
    }
  });

  createEffect(() => {
    const preset = props.preselectedServiceId;
    if (preset) {
      openCreateModal(preset);
      props.onClearPreselectedService?.();
    }
  });

  const handleSelectCatalogService = (nextSvcId: string) => {
    setServiceId(nextSvcId);
    const found = props.store.services().find((s) => s.id === nextSvcId);
    if (found) {
      setServiceName(found.name);
      setTotalAmount(String(found.price));
      setRevisionLimit(String(found.revisionLimit));
      if (!editingOrder()) {
        setDeadline(defaultDeadline(found.estimatedDays));
      }
      setServiceNameError(null);
    }
  };

  const serviceSelectOptions = createMemo(() => [
    { value: '', label: 'Custom / Tanpa paket katalog' },
    ...props.store.services().map((s) => ({
      value: s.id,
      label: s.name,
      description: `${s.category} · ${formatCurrencyId(s.price)} · ${s.estimatedDays} hari`,
    })),
  ]);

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

  const handleSaveOrder = async (e: Event) => {
    e.preventDefault();
    const cErr = validateRequiredText(clientName(), 'Nama klien', { minLength: 2, maxLength: 100 });
    const sErr = validateRequiredText(serviceName(), 'Nama layanan jasa', { minLength: 2, maxLength: 140 });
    setClientNameError(cErr);
    setServiceNameError(sErr);

    if (
      focusFirstInvalidField([
        ['order-modal-client', cErr],
        ['order-modal-service-name', sErr],
      ])
    ) {
      return;
    }

    const total = Math.max(0, Math.round(Number(totalAmount()) || 0));
    const paid = Math.max(0, Math.min(total, Math.round(Number(paidAmount()) || 0)));
    const computedPayStatus: OrderPaymentStatus =
      total > 0 && paid >= total ? 'Paid' : paid > 0 ? 'DP' : 'Unpaid';
    const revLimit = Math.min(20, Math.max(0, Math.round(Number(revisionLimit()) || 0)));
    const revUsed = Math.min(revLimit, Math.max(0, Math.round(Number(revisionUsed()) || 0)));

    const payload = {
      serviceId: serviceId() || undefined,
      serviceName: serviceName().trim(),
      clientName: clientName().trim(),
      clientCompany: clientCompany().trim(),
      poNumber: poNumber().trim(),
      clientEmail: clientEmail().trim(),
      clientWhatsapp: clientWhatsapp().trim(),
      totalAmount: total,
      paidAmount: paid,
      paymentStatus: computedPayStatus,
      paymentTerms: paymentTerms(),
      paymentMethod: paymentMethod(),
      projectStatus: projectStatus(),
      revisionUsed: revUsed,
      revisionLimit: revLimit,
      deadline: deadline().trim(),
      previewUrl: previewUrl().trim(),
      brief: brief().trim(),
    };

    setSaving(true);
    try {
      const existing = editingOrder();
      if (existing) {
        await props.store.updateOrder(existing.id, payload);
      } else {
        await props.store.addOrder(payload);
      }
      setModalOpen(false);
    } catch {
      // store already handles rollback and toast
    } finally {
      setSaving(false);
    }
  };

  return (
    <div class="space-y-4">
      {/* Submenu Status Proyek (di atas pembungkus outline, seragam dengan Postingan & Tempat Sampah) */}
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

      {/* Ringkasan Finansial Ringkas (seragam dengan kartu KPI Dasbor) */}
      <div class="grid grid-cols-1 sm:grid-cols-3 overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
        <button
          type="button"
          class="flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-subtle)] cursor-pointer"
          onClick={() => {
            setStatusTab('ALL');
            setPaymentFilter('Paid');
          }}
        >
          <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
            <CoinIcon size={20} />
          </span>
          <div class="flex flex-col gap-1 min-w-0">
            <span class="text-xs font-medium text-[var(--text-muted)]">Pemasukan Diterima</span>
            <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
              {formatCurrencyId(financialSummary().totalRevenue)}
            </strong>
            <span class="text-xs text-[var(--text-secondary)]">
              Akumulasi DP & pelunasan masuk
            </span>
          </div>
        </button>

        <button
          type="button"
          class="flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-subtle)] cursor-pointer"
          onClick={() => {
            setStatusTab('ALL');
            setPaymentFilter('DP');
          }}
        >
          <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
            <BillingCardIcon size={20} />
          </span>
          <div class="flex flex-col gap-1 min-w-0">
            <span class="text-xs font-medium text-[var(--text-muted)]">Sisa Tagihan (Piutang)</span>
            <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
              {formatCurrencyId(financialSummary().totalReceivable)}
            </strong>
            <span class="text-xs text-[var(--text-secondary)]">
              Menunggu pelunasan & tempo PO
            </span>
          </div>
        </button>

        <button
          type="button"
          class="flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-subtle)] cursor-pointer"
          onClick={() => {
            setPaymentFilter('ALL');
            setStatusTab('InProgress');
          }}
        >
          <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
            <OrdersIcon size={20} />
          </span>
          <div class="flex flex-col gap-1 min-w-0">
            <span class="text-xs font-medium text-[var(--text-muted)]">Proyek Berjalan</span>
            <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
              {financialSummary().activeProjects} proyek
            </strong>
            <span class="text-xs text-[var(--text-secondary)]">
              {counts().InProgress} dikerjakan · {counts().Revision} revisi
            </span>
          </div>
        </button>
      </div>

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
          <div class="relative flex-1 min-w-[220px] max-w-md">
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

          <div class="w-full sm:w-52 shrink-0">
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

        <Show
          when={filteredOrders().length > 0}
          fallback={
            <EmptyState
              variant={searchQuery().trim() || statusTab() !== 'ALL' || paymentFilter() !== 'ALL' ? 'search' : 'orders'}
              title={
                searchQuery().trim() || statusTab() !== 'ALL' || paymentFilter() !== 'ALL'
                  ? 'Pesanan tidak ditemukan'
                  : 'Belum ada pesanan jasa'
              }
              description={
                searchQuery().trim() || statusTab() !== 'ALL' || paymentFilter() !== 'ALL'
                  ? 'Coba ubah filter status proyek, status bayar, atau kata kunci pencarian.'
                  : 'Catat pesanan klien pertama Anda lengkap dengan DP, nomor PO, batas revisi, dan invoice cetak.'
              }
              actionLabel={
                searchQuery().trim() || statusTab() !== 'ALL' || paymentFilter() !== 'ALL'
                  ? 'Reset filter'
                  : 'Buat pesanan baru'
              }
              onAction={() => {
                if (searchQuery().trim() || statusTab() !== 'ALL' || paymentFilter() !== 'ALL') {
                  setSearchQuery('');
                  setStatusTab('ALL');
                  setPaymentFilter('ALL');
                } else {
                  openCreateModal();
                }
              }}
            />
          }
        >
          <div class="flex flex-col gap-3">
            <For each={paginatedOrders()}>
              {(order) => {
                const remaining = () => Math.max(0, order.totalAmount - order.paidAmount);
                const waUrl = () => buildWhatsappUrl(order);

                return (
                  <article class="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-4 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] border border-transparent hover:border-[var(--border-subtle)] transition-colors">
                    {/* Info Klien, Invoice, PO & Proyek */}
                    <div class="min-w-0 flex-1 space-y-1.5">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="font-mono text-[12px] font-semibold px-2 py-0.5 rounded-[var(--radius-compact)] bg-[var(--surface-white)] border border-[var(--border-subtle)] text-[var(--text-primary)]">
                          {order.invoiceNumber}
                        </span>
                        <Show when={order.poNumber}>
                          <span class="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-[var(--radius-compact)] bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                            PO: {order.poNumber}
                          </span>
                        </Show>
                        <h3 class="text-[14.5px] font-semibold text-[var(--text-primary)] truncate">
                          {order.clientName}
                          <Show when={order.clientCompany}>
                            <span class="font-normal text-[var(--text-secondary)]">
                              {' '}
                              · {order.clientCompany}
                            </span>
                          </Show>
                        </h3>
                      </div>

                      <p class="text-[13px] font-medium text-[var(--text-primary)]">
                        {order.serviceName}
                      </p>

                      <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[var(--text-muted)]">
                        <span>Tenggat: {formatDeadline(order.deadline)}</span>
                        <span>•</span>
                        <span>
                          Revisi {order.revisionUsed}/{order.revisionLimit}
                        </span>
                        <span>•</span>
                        <span>
                          {order.paymentTerms} ({order.paymentMethod})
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

                    {/* Nominal & Status Controls */}
                    <div class="flex flex-wrap items-center justify-between xl:justify-end gap-3 shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 border-[var(--border-subtle)]">
                      <div class="text-left xl:text-right min-w-[148px]">
                        <div class="text-[14px] font-bold text-[var(--text-primary)] tabular-nums">
                          {formatCurrencyId(order.totalAmount)}
                        </div>
                        <Show
                          when={remaining() > 0 && order.projectStatus !== 'Cancelled'}
                          fallback={
                            <div class="text-[11.5px] text-emerald-600 dark:text-emerald-400 font-medium">
                              {order.projectStatus === 'Cancelled'
                                ? 'Transaksi dibatalkan'
                                : 'Terbayar penuh'}
                            </div>
                          }
                        >
                          <div class="text-[11.5px] text-[var(--text-muted)] tabular-nums">
                            Masuk {formatCurrencyId(order.paidAmount)} ·{' '}
                            <span class="text-amber-600 dark:text-amber-400 font-semibold">
                              Sisa {formatCurrencyId(remaining())}
                            </span>
                          </div>
                        </Show>
                      </div>

                      <div class="flex items-center gap-2 shrink-0">
                        <SelectDropdown<OrderProjectStatus>
                          variant="pill"
                          ariaLabel={`Status proyek ${order.invoiceNumber}`}
                          value={order.projectStatus}
                          options={PROJECT_STATUS_OPTIONS}
                          onChange={(next) =>
                            void props.store.updateOrder(order.id, { projectStatus: next })
                          }
                        />
                        <SelectDropdown<OrderPaymentStatus>
                          variant="pill"
                          ariaLabel={`Status pembayaran ${order.invoiceNumber}`}
                          value={order.paymentStatus}
                          options={PAYMENT_STATUS_OPTIONS}
                          onChange={(next) =>
                            void props.store.updateOrder(order.id, { paymentStatus: next })
                          }
                        />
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
                              onClick: () => openEditModal(order),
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

      {/* MODAL: BUAT / EDIT PESANAN */}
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
              aria-labelledby="order-modal-heading"
              onClick={(e) => e.stopPropagation()}
            >
              <div class="modal-header">
                <h2 id="order-modal-heading" class="modal-title">
                  {editingOrder()
                    ? `Edit Pesanan ${editingOrder()!.invoiceNumber}`
                    : 'Buat Pesanan Jasa Baru'}
                </h2>
                <button
                  type="button"
                  class="modal-close"
                  aria-label="Tutup modal pesanan"
                  onClick={() => {
                    if (!saving()) setModalOpen(false);
                  }}
                >
                  <CloseIcon size={17} />
                </button>
              </div>

              <form class="flex flex-col gap-4" onSubmit={handleSaveOrder} novalidate>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div class="form-field">
                    <span>Pilih dari Katalog Jasa</span>
                    <SelectDropdown<string>
                      ariaLabel="Pilih paket layanan dari katalog"
                      value={serviceId()}
                      options={serviceSelectOptions()}
                      onChange={handleSelectCatalogService}
                    />
                  </div>
                  <div class="form-field">
                    <label for="order-modal-service-name">
                      Nama Layanan / Proyek <span aria-hidden="true" class="text-red-500">*</span>
                    </label>
                    <input
                      id="order-modal-service-name"
                      type="text"
                      class="domain-input"
                      required
                      placeholder="Contoh: Website Company Profile"
                      value={serviceName()}
                      aria-invalid={serviceNameError() ? 'true' : 'false'}
                      aria-describedby={
                        serviceNameError() ? 'order-modal-service-name-error' : undefined
                      }
                      onInput={(e) => {
                        setServiceName(e.currentTarget.value);
                        if (serviceNameError()) setServiceNameError(null);
                      }}
                    />
                    <FieldError id="order-modal-service-name-error" message={serviceNameError()} />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div class="form-field">
                    <label for="order-modal-client">
                      Nama Klien <span aria-hidden="true" class="text-red-500">*</span>
                    </label>
                    <input
                      id="order-modal-client"
                      type="text"
                      class="domain-input"
                      required
                      placeholder="Contoh: Rendra Prakarsa"
                      value={clientName()}
                      aria-invalid={clientNameError() ? 'true' : 'false'}
                      aria-describedby={clientNameError() ? 'order-modal-client-error' : undefined}
                      onInput={(e) => {
                        setClientName(e.currentTarget.value);
                        if (clientNameError()) setClientNameError(null);
                      }}
                    />
                    <FieldError id="order-modal-client-error" message={clientNameError()} />
                  </div>
                  <div class="form-field">
                    <label for="order-modal-company">Perusahaan / Brand (Opsional)</label>
                    <input
                      id="order-modal-company"
                      type="text"
                      class="domain-input"
                      placeholder="Contoh: PT Nusantara Logistik Digital"
                      value={clientCompany()}
                      onInput={(e) => setClientCompany(e.currentTarget.value)}
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div class="form-field">
                    <label for="order-modal-po">Nomor PO Klien (Opsional)</label>
                    <input
                      id="order-modal-po"
                      type="text"
                      class="domain-input font-mono text-[13px]"
                      placeholder="PO/2026/045"
                      value={poNumber()}
                      onInput={(e) => setPoNumber(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <label for="order-modal-email">Email Klien</label>
                    <input
                      id="order-modal-email"
                      type="email"
                      class="domain-input"
                      placeholder="klien@perusahaan.co.id"
                      value={clientEmail()}
                      onInput={(e) => setClientEmail(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <label for="order-modal-wa">No. WhatsApp</label>
                    <input
                      id="order-modal-wa"
                      type="tel"
                      class="domain-input"
                      placeholder="0812xxxx atau 62812xxxx"
                      value={clientWhatsapp()}
                      onInput={(e) => setClientWhatsapp(e.currentTarget.value)}
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div class="form-field">
                    <label for="order-modal-total">Total Harga Proyek (Rp)</label>
                    <input
                      id="order-modal-total"
                      type="number"
                      min="0"
                      step="50000"
                      class="domain-input tabular-nums"
                      value={totalAmount()}
                      onInput={(e) => setTotalAmount(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <div class="flex items-center justify-between gap-2">
                      <label for="order-modal-paid">Sudah Dibayar (Rp)</label>
                      <div class="flex items-center gap-1">
                        <button
                          type="button"
                          class="px-1.5 py-0.5 rounded text-[10.5px] font-semibold bg-[var(--surface-subtle)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand-primary)] text-[var(--text-secondary)] cursor-pointer transition-colors"
                          onClick={() => {
                            const t = Math.max(0, Number(totalAmount()) || 0);
                            setPaidAmount(String(Math.round(t * 0.5)));
                          }}
                        >
                          DP 50%
                        </button>
                        <button
                          type="button"
                          class="px-1.5 py-0.5 rounded text-[10.5px] font-semibold bg-[var(--surface-subtle)] hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-500/15 dark:hover:text-emerald-300 text-[var(--text-secondary)] cursor-pointer transition-colors"
                          onClick={() => {
                            const t = Math.max(0, Number(totalAmount()) || 0);
                            setPaidAmount(String(t));
                          }}
                        >
                          Lunas
                        </button>
                      </div>
                    </div>
                    <input
                      id="order-modal-paid"
                      type="number"
                      min="0"
                      step="50000"
                      class="domain-input tabular-nums"
                      value={paidAmount()}
                      onInput={(e) => setPaidAmount(e.currentTarget.value)}
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div class="form-field">
                    <span>Skema Pembayaran</span>
                    <SelectDropdown<OrderPaymentTerms>
                      ariaLabel="Skema pembayaran"
                      value={paymentTerms()}
                      options={PAYMENT_TERMS_OPTIONS}
                      onChange={setPaymentTerms}
                    />
                  </div>
                  <div class="form-field">
                    <span>Metode Bayar</span>
                    <SelectDropdown<OrderPaymentMethod>
                      ariaLabel="Metode pembayaran"
                      value={paymentMethod()}
                      options={PAYMENT_METHOD_OPTIONS}
                      onChange={setPaymentMethod}
                    />
                  </div>
                  <div class="form-field">
                    <span>Status Proyek</span>
                    <SelectDropdown<OrderProjectStatus>
                      ariaLabel="Status proyek"
                      value={projectStatus()}
                      options={PROJECT_STATUS_OPTIONS}
                      onChange={setProjectStatus}
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div class="form-field">
                    <label for="order-modal-deadline">Target Tenggat</label>
                    <input
                      id="order-modal-deadline"
                      type="date"
                      class="domain-input"
                      value={deadline()}
                      onInput={(e) => setDeadline(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <label for="order-modal-rev-used">Revisi Terpakai</label>
                    <input
                      id="order-modal-rev-used"
                      type="number"
                      min="0"
                      max="20"
                      class="domain-input tabular-nums"
                      value={revisionUsed()}
                      onInput={(e) => setRevisionUsed(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <label for="order-modal-rev-limit">Batas Maks Revisi</label>
                    <input
                      id="order-modal-rev-limit"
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
                  <label for="order-modal-preview">Link Pratinjau / Figma / Staging (Opsional)</label>
                  <input
                    id="order-modal-preview"
                    type="url"
                    class="domain-input"
                    placeholder="https://staging.studio.id/proyek-klien"
                    value={previewUrl()}
                    onInput={(e) => setPreviewUrl(e.currentTarget.value)}
                  />
                </div>

                <div class="form-field">
                  <label for="order-modal-brief">Ringkasan Brief & Ruang Lingkup</label>
                  <textarea
                    id="order-modal-brief"
                    rows={3}
                    class="domain-input !h-auto py-2.5 resize-y"
                    placeholder="Catatan kebutuhan klien, halaman utama, integrasi, atau kesepakatan khusus..."
                    value={brief()}
                    onInput={(e) => setBrief(e.currentTarget.value)}
                  />
                </div>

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
                    {saving() ? 'Menyimpan...' : 'Simpan Pesanan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </Portal>
      </Show>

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
                  <div class="rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-white)] p-6 space-y-6 invoice-paper">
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
