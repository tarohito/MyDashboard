import {
  Show,
  createMemo,
  createSignal,
  onCleanup,
  type Component,
} from 'solid-js';
import {
  formatCurrencyId,
  formatThousandsId,
  handleThousandsInput,
  parseCurrencyInputId,
  type OrderItem,
  type OrderPaymentMethod,
  type OrderPaymentStatus,
  type OrderPaymentTerms,
  type OrderProjectStatus,
  type ServiceItem,
} from '../data/dashboardStore';
import { focusFirstInvalidField, validateRequiredText } from '../utils/formValidation';
import { ConfirmModal } from './ConfirmModal';
import { FieldError } from './FieldError';
import { DockPanelIcon } from './Icons';
import { SelectDropdown } from './SelectDropdown';

export type OrderEditorPayload = Omit<
  OrderItem,
  'id' | 'invoiceNumber' | 'createdAt' | 'updatedAt' | 'updatedAtIso'
>;

interface OrderEditorProps {
  initialOrder?: OrderItem | null;
  preselectedServiceId?: string | null;
  services: ServiceItem[];
  onRegisterLeaveGuard?: (fn: ((proceed: () => void) => boolean) | null) => void;
  onSave: (
    payload: OrderEditorPayload,
    existingId?: string | null,
  ) => Promise<boolean> | boolean | void;
  onCancel: () => void;
}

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

function defaultDeadline(daysFromNow = 14): string {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function projectStatusHint(status: OrderProjectStatus): string {
  if (status === 'InProgress') {
    return 'Proyek aktif dalam tahap desain atau pengembangan sesuai brief klien.';
  }
  if (status === 'Revision') {
    return 'Menunggu atau mengerjakan penyesuaian berdasarkan masukan klien.';
  }
  if (status === 'Completed') {
    return 'Hasil akhir telah diserahkan ke klien dan proyek dinyatakan rampung.';
  }
  if (status === 'Cancelled') {
    return 'Transaksi tidak dilanjutkan dan dikecualikan dari total piutang aktif.';
  }
  return 'Pesanan baru tercatat, menunggu DP masuk, PO klien, atau finalisasi brief.';
}

export const OrderEditor: Component<OrderEditorProps> = (props) => {
  const initial = props.initialOrder;
  const presetSvc = !initial
    ? (props.preselectedServiceId
        ? props.services.find((s) => s.id === props.preselectedServiceId)
        : props.services.find((s) => s.active) || props.services[0])
    : undefined;

  const [serviceId, setServiceId] = createSignal(initial?.serviceId ?? presetSvc?.id ?? '');
  const [serviceName, setServiceName] = createSignal(initial?.serviceName ?? presetSvc?.name ?? '');
  const [clientName, setClientName] = createSignal(initial?.clientName ?? '');
  const [clientCompany, setClientCompany] = createSignal(initial?.clientCompany ?? '');
  const [poNumber, setPoNumber] = createSignal(initial?.poNumber ?? '');
  const [clientEmail, setClientEmail] = createSignal(initial?.clientEmail ?? '');
  const [clientWhatsapp, setClientWhatsapp] = createSignal(initial?.clientWhatsapp ?? '');
  const [totalAmount, setTotalAmount] = createSignal(
    formatThousandsId(initial?.totalAmount ?? presetSvc?.price ?? 3500000),
  );
  const [paidAmount, setPaidAmount] = createSignal(formatThousandsId(initial?.paidAmount ?? 0));
  const [paymentTerms, setPaymentTerms] = createSignal<OrderPaymentTerms>(
    initial?.paymentTerms ?? 'DP 50%',
  );
  const [paymentMethod, setPaymentMethod] = createSignal<OrderPaymentMethod>(
    initial?.paymentMethod ?? 'Transfer Bank',
  );
  const [projectStatus, setProjectStatus] = createSignal<OrderProjectStatus>(
    initial?.projectStatus ?? 'Pending',
  );
  const [revisionUsed, setRevisionUsed] = createSignal(String(initial?.revisionUsed ?? 0));
  const [revisionLimit, setRevisionLimit] = createSignal(
    String(initial?.revisionLimit ?? presetSvc?.revisionLimit ?? 2),
  );
  const [deadline, setDeadline] = createSignal(
    initial?.deadline ?? defaultDeadline(presetSvc?.estimatedDays ?? 14),
  );
  const [previewUrl, setPreviewUrl] = createSignal(initial?.previewUrl ?? '');
  const [brief, setBrief] = createSignal(initial?.brief ?? '');

  const [sidebarOpen, setSidebarOpen] = createSignal(true);
  const [submitting, setSubmitting] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [clientNameError, setClientNameError] = createSignal<string | null>(null);
  const [serviceNameError, setServiceNameError] = createSignal<string | null>(null);

  // Unsaved-changes tracking & leave guard
  const buildSnapshot = () =>
    JSON.stringify({
      serviceId: serviceId(),
      serviceName: serviceName(),
      clientName: clientName(),
      clientCompany: clientCompany(),
      poNumber: poNumber(),
      clientEmail: clientEmail(),
      clientWhatsapp: clientWhatsapp(),
      totalAmount: totalAmount(),
      paidAmount: paidAmount(),
      paymentTerms: paymentTerms(),
      paymentMethod: paymentMethod(),
      projectStatus: projectStatus(),
      revisionUsed: revisionUsed(),
      revisionLimit: revisionLimit(),
      deadline: deadline(),
      previewUrl: previewUrl(),
      brief: brief(),
    });

  const initialSnapshot = buildSnapshot();
  const isDirty = createMemo(() => buildSnapshot() !== initialSnapshot);

  const [leaveConfirmOpen, setLeaveConfirmOpen] = createSignal(false);
  let pendingLeaveProceed: (() => void) | null = null;

  const requestLeave = (proceed: () => void): boolean => {
    if (!isDirty() || submitting()) {
      return false;
    }
    pendingLeaveProceed = proceed;
    setLeaveConfirmOpen(true);
    return true;
  };

  props.onRegisterLeaveGuard?.(requestLeave);
  onCleanup(() => {
    props.onRegisterLeaveGuard?.(null);
  });

  const handleRequestExit = () => {
    if (!requestLeave(props.onCancel)) {
      props.onCancel();
    }
  };

  const serviceSelectOptions = createMemo(() => [
    { value: '', label: 'Custom / Tanpa paket katalog', description: 'Tentukan nama layanan dan harga secara manual.' },
    ...props.services.map((s) => ({
      value: s.id,
      label: s.name,
      description: `${s.category} · ${formatCurrencyId(s.price)} · Est. ${s.estimatedDays} hari`,
    })),
  ]);

  const handleSelectCatalogService = (nextSvcId: string) => {
    setServiceId(nextSvcId);
    const found = props.services.find((s) => s.id === nextSvcId);
    if (found) {
      setServiceName(found.name);
      setTotalAmount(formatThousandsId(found.price));
      setRevisionLimit(String(found.revisionLimit));
      if (!initial) {
        setDeadline(defaultDeadline(found.estimatedDays));
      }
      setServiceNameError(null);
    }
  };

  const selectedCatalogService = createMemo(() =>
    props.services.find((s) => s.id === serviceId()) ?? null,
  );

  const numericTotal = createMemo(() => parseCurrencyInputId(totalAmount()));
  const numericPaid = createMemo(() =>
    Math.max(0, Math.min(numericTotal(), parseCurrencyInputId(paidAmount()))),
  );
  const remainingBalance = createMemo(() => Math.max(0, numericTotal() - numericPaid()));
  const halfAmount = createMemo(() => Math.round(numericTotal() * 0.5));
  const computedPaymentStatus = createMemo<OrderPaymentStatus>(() => {
    const t = numericTotal();
    const p = numericPaid();
    if (t > 0 && p >= t) return 'Paid';
    if (p > 0) return 'DP';
    return 'Unpaid';
  });

  const statusHint = createMemo(() => projectStatusHint(projectStatus()));

  const handleSubmit = async (e?: Event) => {
    e?.preventDefault();
    if (submitting()) return;

    const cErr = validateRequiredText(clientName(), 'Nama klien', { minLength: 2, maxLength: 100 });
    const sErr = validateRequiredText(serviceName(), 'Nama layanan / proyek', {
      minLength: 2,
      maxLength: 140,
    });
    setClientNameError(cErr);
    setServiceNameError(sErr);

    if (
      focusFirstInvalidField([
        ['editor-order-service-name', sErr],
        ['editor-order-client-name', cErr],
      ])
    ) {
      return;
    }

    const revLimit = Math.min(20, Math.max(0, Math.round(Number(revisionLimit()) || 0)));
    const revUsed = Math.min(revLimit, Math.max(0, Math.round(Number(revisionUsed()) || 0)));

    const payload: OrderEditorPayload = {
      serviceId: serviceId() || undefined,
      serviceName: serviceName().trim(),
      clientName: clientName().trim(),
      clientCompany: clientCompany().trim(),
      poNumber: poNumber().trim(),
      clientEmail: clientEmail().trim(),
      clientWhatsapp: clientWhatsapp().trim(),
      totalAmount: numericTotal(),
      paidAmount: numericPaid(),
      paymentStatus: computedPaymentStatus(),
      paymentTerms: paymentTerms(),
      paymentMethod: paymentMethod(),
      projectStatus: projectStatus(),
      revisionUsed: revUsed,
      revisionLimit: revLimit,
      deadline: deadline().trim(),
      previewUrl: previewUrl().trim(),
      brief: brief().trim(),
    };

    setSubmitting(true);
    setSaveError(null);
    try {
      const ok = await props.onSave(payload, initial?.id ?? null);
      if (ok === false) {
        setSaveError('Gagal menyimpan pesanan. Periksa koneksi lalu coba lagi.');
      }
    } catch {
      setSaveError('Terjadi kesalahan saat menyimpan pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div class="flex flex-col flex-1 min-h-0 h-full overflow-hidden bg-[var(--canvas-bg)]">
      {/* Top Editor Header Bar (seragam dengan PostEditor) */}
      <header class="shrink-0 h-14 px-4 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 min-w-0">
          <button
            type="button"
            class="w-9 h-9 aspect-square shrink-0 rounded-[var(--radius-control)] text-[var(--text-secondary)] inline-flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)] active:translate-y-[1px]"
            aria-label="Kembali ke daftar pesanan"
            data-tooltip="Kembali ke daftar pesanan"
            onClick={handleRequestExit}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M19 12H5" />
              <path d="m12 19-7-7 7-7" />
            </svg>
          </button>

          <nav class="flex items-center gap-1.5 text-[13.5px] min-w-0" aria-label="Navigasi halaman">
            <button
              type="button"
              class="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              onClick={handleRequestExit}
            >
              Pesanan
            </button>
            <span class="text-[var(--text-muted)]">/</span>
            <span class="font-semibold text-[var(--text-primary)] truncate max-w-[200px] sm:max-w-[360px] md:max-w-[480px]">
              {initial
                ? `${initial.invoiceNumber}${clientName().trim() ? ` · ${clientName().trim()}` : ''}`
                : clientName().trim() || 'Pesanan baru'}
            </span>
          </nav>
        </div>

        <div class="flex items-center gap-2.5 shrink-0">
          <Show when={isDirty()}>
            <span
              class="hidden sm:inline-flex items-center gap-1.5 text-[12px] text-[var(--text-muted)] select-none"
              aria-live="polite"
            >
              <span class="w-1.5 h-1.5 rounded-full bg-amber-500" />
              <span>Belum disimpan</span>
            </span>
          </Show>

          <button
            type="button"
            class="btn-primary"
            disabled={submitting()}
            onClick={() => void handleSubmit()}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
            <span>
              {submitting()
                ? 'Menyimpan...'
                : initial
                  ? 'Simpan Perubahan'
                  : 'Simpan Pesanan'}
            </span>
          </button>

          <button
            type="button"
            class={`btn-icon-square ${
              sidebarOpen()
                ? '!bg-[var(--brand-soft)] !border-[var(--brand-primary)]/35 !text-[var(--brand-primary)] dark:!text-violet-300'
                : ''
            }`}
            aria-label={sidebarOpen() ? 'Sembunyikan panel tagihan' : 'Tampilkan panel tagihan'}
            data-tooltip={sidebarOpen() ? 'Sembunyikan panel tagihan' : 'Tampilkan panel tagihan'}
            onClick={() => setSidebarOpen((v) => !v)}
          >
            <DockPanelIcon size={17} />
          </button>
        </div>
      </header>

      <Show when={saveError()}>
        {(errMsg) => (
          <div
            role="alert"
            class="shrink-0 px-4 sm:px-6 py-2.5 bg-red-50 dark:bg-red-500/10 border-b border-red-200 dark:border-red-500/30 flex items-center justify-between gap-3 text-[13px] text-red-700 dark:text-red-300"
          >
            <span>{errMsg()}</span>
            <button
              type="button"
              class="shrink-0 text-xs font-semibold underline hover:opacity-80 cursor-pointer"
              onClick={() => setSaveError(null)}
            >
              Tutup
            </button>
          </div>
        )}
      </Show>

      {/* Main Split Editor Body */}
      <div class="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Form Canvas */}
        <form
          class="flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 pb-20 sm:pb-12"
          onSubmit={(e) => void handleSubmit(e)}
          novalidate
        >
          <div class="max-w-3xl mx-auto pt-6 space-y-5">
            {/* Bagian 1: Layanan & Paket Jasa */}
            <section class="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                  Layanan &amp; Paket Jasa
                </h2>
                <Show when={selectedCatalogService()}>
                  {(svc) => (
                    <span class="text-[11.5px] font-medium text-[var(--text-muted)] tabular-nums">
                      {svc().category} · {formatCurrencyId(svc().price)} · Est. {svc().estimatedDays} hari
                    </span>
                  )}
                </Show>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div class="form-field">
                  <span>Paket Katalog</span>
                  <SelectDropdown<string>
                    ariaLabel="Pilih paket layanan dari katalog"
                    value={serviceId()}
                    options={serviceSelectOptions()}
                    onChange={handleSelectCatalogService}
                  />
                </div>
                <div class="form-field">
                  <label for="editor-order-service-name">
                    Nama Layanan / Proyek <span aria-hidden="true" class="text-red-500">*</span>
                  </label>
                  <input
                    id="editor-order-service-name"
                    type="text"
                    class="domain-input"
                    required
                    placeholder="Contoh: Website Company Profile Profesional"
                    value={serviceName()}
                    aria-invalid={serviceNameError() ? 'true' : 'false'}
                    aria-describedby={
                      serviceNameError() ? 'editor-order-service-name-error' : undefined
                    }
                    onInput={(e) => {
                      setServiceName(e.currentTarget.value);
                      if (serviceNameError()) setServiceNameError(null);
                    }}
                  />
                  <FieldError id="editor-order-service-name-error" message={serviceNameError()} />
                </div>
              </div>
            </section>

            {/* Bagian 2: Informasi Klien & PO */}
            <section class="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
              <div class="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                  Informasi Klien
                </h2>
                <span class="text-[11.5px] text-[var(--text-muted)]">
                  Nomor PO otomatis tercetak di Invoice
                </span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div class="form-field">
                  <label for="editor-order-client-name">
                    Nama Klien <span aria-hidden="true" class="text-red-500">*</span>
                  </label>
                  <input
                    id="editor-order-client-name"
                    type="text"
                    class="domain-input"
                    required
                    placeholder="Contoh: Rendra Prakarsa"
                    value={clientName()}
                    aria-invalid={clientNameError() ? 'true' : 'false'}
                    aria-describedby={
                      clientNameError() ? 'editor-order-client-name-error' : undefined
                    }
                    onInput={(e) => {
                      setClientName(e.currentTarget.value);
                      if (clientNameError()) setClientNameError(null);
                    }}
                  />
                  <FieldError id="editor-order-client-name-error" message={clientNameError()} />
                </div>

                <div class="form-field">
                  <label for="editor-order-company" class="flex items-baseline gap-1.5">
                    <span>Perusahaan / Brand</span>
                    <span class="text-[11px] font-normal text-[var(--text-muted)]">opsional</span>
                  </label>
                  <input
                    id="editor-order-company"
                    type="text"
                    class="domain-input"
                    placeholder="Contoh: PT Nusantara Logistik Digital"
                    value={clientCompany()}
                    onInput={(e) => setClientCompany(e.currentTarget.value)}
                  />
                </div>

                <div class="form-field">
                  <label for="editor-order-email">Email Klien</label>
                  <input
                    id="editor-order-email"
                    type="email"
                    class="domain-input"
                    placeholder="klien@perusahaan.co.id"
                    value={clientEmail()}
                    onInput={(e) => setClientEmail(e.currentTarget.value)}
                  />
                </div>

                <div class="form-field">
                  <label for="editor-order-wa">No. WhatsApp</label>
                  <input
                    id="editor-order-wa"
                    type="tel"
                    class="domain-input"
                    placeholder="0812xxxx atau 62812xxxx"
                    value={clientWhatsapp()}
                    onInput={(e) => setClientWhatsapp(e.currentTarget.value)}
                  />
                </div>

                <div class="form-field sm:col-span-2">
                  <label for="editor-order-po" class="flex items-baseline gap-1.5">
                    <span>Nomor PO Klien</span>
                    <span class="text-[11px] font-normal text-[var(--text-muted)]">opsional</span>
                  </label>
                  <input
                    id="editor-order-po"
                    type="text"
                    class="domain-input font-mono text-[13px]"
                    placeholder="PO/2026/045"
                    value={poNumber()}
                    onInput={(e) => setPoNumber(e.currentTarget.value)}
                  />
                </div>
              </div>
            </section>

            {/* Bagian 3: Brief & Ruang Lingkup */}
            <section class="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 sm:p-6 space-y-4">
              <div class="pb-3 border-b border-[var(--border-subtle)]">
                <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                  Brief &amp; Ruang Lingkup
                </h2>
              </div>

              <div class="form-field">
                <label for="editor-order-brief">Catatan Brief &amp; Kesepakatan</label>
                <textarea
                  id="editor-order-brief"
                  rows={5}
                  class="feedback-textarea !min-h-[132px] leading-relaxed"
                  placeholder="Tuliskan detail ruang lingkup proyek, daftar halaman, integrasi, atau catatan revisi..."
                  value={brief()}
                  onInput={(e) => setBrief(e.currentTarget.value)}
                />
              </div>

              <div class="form-field">
                <label for="editor-order-preview" class="flex items-baseline gap-1.5">
                  <span>Tautan Figma / Staging</span>
                  <span class="text-[11px] font-normal text-[var(--text-muted)]">opsional</span>
                </label>
                <input
                  id="editor-order-preview"
                  type="url"
                  class="domain-input"
                  placeholder="https://staging.studio.id/proyek-klien"
                  value={previewUrl()}
                  onInput={(e) => setPreviewUrl(e.currentTarget.value)}
                />
              </div>
            </section>
          </div>
        </form>

        {/* Right Collapsible Inspector Sidebar (seragam dengan PostEditor) */}
        <aside
          aria-label="Pengaturan status dan tagihan pesanan"
          class={`shrink-0 bg-[var(--surface-card)] border-t lg:border-t-0 border-[var(--border-subtle)] overflow-hidden transition-[width,max-height,opacity,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            sidebarOpen()
              ? 'w-full lg:w-[320px] max-h-[60vh] lg:max-h-none opacity-100 lg:border-l'
              : 'w-full lg:w-0 max-h-0 lg:max-h-none opacity-0 pointer-events-none lg:border-l-0 border-t-0'
          }`}
        >
          <div
            class={`w-full lg:w-[320px] h-full overflow-y-auto pb-20 lg:pb-8 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              sidebarOpen() ? 'translate-x-0' : 'lg:translate-x-4'
            }`}
          >
            {/* Section 1: Ringkasan & Tagihan Live (selalu terlihat di atas) */}
            <div class="p-5 border-b border-[var(--border-subtle)] space-y-4">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">
                  Tagihan &amp; Pembayaran
                </h2>
                <span
                  class={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    computedPaymentStatus() === 'Paid'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : computedPaymentStatus() === 'DP'
                        ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                        : 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                  }`}
                >
                  {computedPaymentStatus() === 'Paid'
                    ? 'Lunas'
                    : computedPaymentStatus() === 'DP'
                      ? 'DP Masuk'
                      : 'Belum Bayar'}
                </span>
              </div>

              {/* Ringkasan Nominal Live */}
              <div class="rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5 space-y-2 text-[12.5px]">
                <div class="flex items-baseline justify-between gap-2">
                  <span class="text-[11.5px] font-medium text-[var(--text-muted)]">Sisa Tagihan</span>
                  <strong class="text-[17px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {formatCurrencyId(remainingBalance())}
                  </strong>
                </div>
                <div class="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                  <div class="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                    <span>Total Harga</span>
                    <span class="font-medium text-[var(--text-primary)] tabular-nums">
                      {formatCurrencyId(numericTotal())}
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                    <span>Sudah Dibayar</span>
                    <span class="font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatCurrencyId(numericPaid())}
                    </span>
                  </div>
                </div>
              </div>

              <div class="space-y-3">
                <div class="form-field">
                  <label for="editor-order-total">Total Harga</label>
                  <div class="relative">
                    <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12.5px] font-medium text-[var(--text-muted)] select-none">
                      Rp
                    </span>
                    <input
                      id="editor-order-total"
                      type="text"
                      inputMode="numeric"
                      autocomplete="off"
                      placeholder="0"
                      class="domain-input !pl-9 tabular-nums"
                      value={totalAmount()}
                      onInput={(e) => handleThousandsInput(e.currentTarget, setTotalAmount)}
                    />
                  </div>
                </div>

                <div class="form-field">
                  <div class="flex items-center justify-between gap-1.5">
                    <label for="editor-order-paid">Sudah Dibayar</label>
                    <div class="flex items-center gap-1">
                      <button
                        type="button"
                        class={`px-1.5 py-0.5 rounded-[var(--radius-badge)] border text-[10.5px] font-semibold cursor-pointer transition-colors ${
                          numericPaid() === 0
                            ? 'bg-[var(--brand-soft)] border-[var(--brand-primary)]/35 text-[var(--brand-primary)] dark:text-violet-300'
                            : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)]'
                        }`}
                        onClick={() => setPaidAmount('0')}
                      >
                        0%
                      </button>
                      <button
                        type="button"
                        class={`px-1.5 py-0.5 rounded-[var(--radius-badge)] border text-[10.5px] font-semibold cursor-pointer transition-colors ${
                          numericTotal() > 0 && numericPaid() === halfAmount()
                            ? 'bg-[var(--brand-soft)] border-[var(--brand-primary)]/35 text-[var(--brand-primary)] dark:text-violet-300'
                            : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)]'
                        }`}
                        onClick={() => setPaidAmount(formatThousandsId(halfAmount()))}
                      >
                        50%
                      </button>
                      <button
                        type="button"
                        class={`px-1.5 py-0.5 rounded-[var(--radius-badge)] border text-[10.5px] font-semibold cursor-pointer transition-colors ${
                          numericTotal() > 0 && numericPaid() === numericTotal()
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/35 dark:text-emerald-300'
                            : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)]'
                        }`}
                        onClick={() => setPaidAmount(formatThousandsId(numericTotal()))}
                      >
                        Lunas
                      </button>
                    </div>
                  </div>
                  <div class="relative">
                    <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12.5px] font-medium text-[var(--text-muted)] select-none">
                      Rp
                    </span>
                    <input
                      id="editor-order-paid"
                      type="text"
                      inputMode="numeric"
                      autocomplete="off"
                      placeholder="0"
                      class="domain-input !pl-9 tabular-nums"
                      value={paidAmount()}
                      onInput={(e) => handleThousandsInput(e.currentTarget, setPaidAmount)}
                    />
                  </div>
                </div>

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
              </div>
            </div>

            {/* Section 2: Status Proyek, Tenggat & Revisi */}
            <div class="p-5 space-y-3.5">
              <h2 class="text-[14px] font-semibold text-[var(--text-primary)]">
                Progres &amp; Tenggat
              </h2>

              <div class="space-y-3">
                <div class="form-field">
                  <span>Status Proyek</span>
                  <SelectDropdown<OrderProjectStatus>
                    ariaLabel="Tahap pengerjaan proyek"
                    value={projectStatus()}
                    options={PROJECT_STATUS_OPTIONS}
                    onChange={setProjectStatus}
                  />
                  <div class="flex items-start gap-2 pt-1 text-[11.5px] font-normal text-[var(--text-muted)] leading-snug">
                    <span
                      class={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                        projectStatus() === 'Completed'
                          ? 'bg-emerald-500'
                          : projectStatus() === 'InProgress'
                            ? 'bg-[var(--brand-primary)]'
                            : projectStatus() === 'Revision'
                              ? 'bg-amber-500'
                              : projectStatus() === 'Cancelled'
                                ? 'bg-red-500'
                                : 'border border-dashed border-[var(--text-muted)]'
                      }`}
                    />
                    <span>{statusHint()}</span>
                  </div>
                </div>

                <div class="form-field">
                  <label for="editor-order-deadline">Target Tenggat</label>
                  <input
                    id="editor-order-deadline"
                    type="date"
                    class="domain-input"
                    value={deadline()}
                    onInput={(e) => setDeadline(e.currentTarget.value)}
                  />
                </div>

                <div class="grid grid-cols-2 gap-3">
                  <div class="form-field">
                    <label for="editor-order-rev-used">Revisi Dipakai</label>
                    <input
                      id="editor-order-rev-used"
                      type="number"
                      min="0"
                      max="20"
                      class="domain-input tabular-nums"
                      value={revisionUsed()}
                      onInput={(e) => setRevisionUsed(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <label for="editor-order-rev-limit">Maks. Revisi</label>
                    <input
                      id="editor-order-rev-limit"
                      type="number"
                      min="0"
                      max="20"
                      class="domain-input tabular-nums"
                      value={revisionLimit()}
                      onInput={(e) => setRevisionLimit(e.currentTarget.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Unsaved changes confirm modal */}
      <ConfirmModal
        open={leaveConfirmOpen()}
        title="Tinggalkan halaman pesanan?"
        description="Perubahan pesanan yang belum disimpan akan hilang jika Anda keluar sekarang."
        confirmLabel="Tinggalkan"
        onConfirm={() => {
          setLeaveConfirmOpen(false);
          const fn = pendingLeaveProceed;
          pendingLeaveProceed = null;
          fn?.();
        }}
        onCancel={() => {
          setLeaveConfirmOpen(false);
          pendingLeaveProceed = null;
        }}
      />
    </div>
  );
};
