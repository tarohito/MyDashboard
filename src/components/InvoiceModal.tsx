import { For, Show, createMemo, onCleanup, onMount, type Component } from 'solid-js';
import { Portal } from 'solid-js/web';
import rolabLogo from '../assets/logo.svg';
import {
  formatCurrencyId,
  type OrderItem,
  type OrderPaymentStatus,
  type OrderProjectStatus,
  type ServiceItem,
} from '../data/dashboardStore';
import { CloseIcon, PrinterIcon } from './Icons';

interface InvoiceModalProps {
  order: OrderItem | null;
  service?: ServiceItem | null;
  onClose: () => void;
}

function formatDateId(value: string): string {
  if (!value) return '—';
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

function paymentStatusMeta(status: OrderPaymentStatus): {
  label: string;
  stampClass: string;
} {
  if (status === 'Paid') {
    return {
      label: 'LUNAS',
      stampClass: 'border-emerald-600/30 bg-emerald-50 text-emerald-800',
    };
  }
  if (status === 'DP') {
    return {
      label: 'DP DITERIMA',
      stampClass: 'border-amber-600/30 bg-amber-50 text-amber-800',
    };
  }
  return {
    label: 'MENUNGGU PEMBAYARAN',
    stampClass: 'border-red-600/30 bg-red-50 text-red-700',
  };
}

function projectStatusLabel(status: OrderProjectStatus): string {
  if (status === 'InProgress') return 'Sedang Dikerjakan';
  if (status === 'Revision') return 'Tahap Revisi';
  if (status === 'Completed') return 'Proyek Selesai';
  if (status === 'Cancelled') return 'Dibatalkan';
  return 'Menunggu Kickoff';
}

function paymentInstruction(method: OrderItem['paymentMethod']): {
  channel: string;
  account: string;
  holder: string;
} {
  if (method === 'QRIS') {
    return {
      channel: 'QRIS Nasional (All E-Wallet & Mobile Banking)',
      account: 'NMID ID10260048291088',
      holder: 'Rolab Creative Studio',
    };
  }
  if (method === 'E-Wallet') {
    return {
      channel: 'GoPay / OVO / DANA',
      account: '0812-8800-4412',
      holder: 'Rolab Creative Studio',
    };
  }
  return {
    channel: 'Bank Central Asia (BCA)',
    account: '8830 4129 00',
    holder: 'PT Rolab Kreatif Nusantara',
  };
}

export const InvoiceModal: Component<InvoiceModalProps> = (props) => {
  onMount(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && props.order) {
        props.onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    onCleanup(() => document.removeEventListener('keydown', handleKeyDown));
  });

  return (
    <Show when={props.order}>
      {(orderAccessor) => {
        const ord = () => orderAccessor();
        const balance = createMemo(() => Math.max(0, ord().totalAmount - ord().paidAmount));
        const paidPercent = createMemo(() => {
          const total = ord().totalAmount;
          if (total <= 0) return ord().paymentStatus === 'Paid' ? 100 : 0;
          return Math.min(100, Math.max(0, Math.round((ord().paidAmount / total) * 100)));
        });
        const statusMeta = createMemo(() => paymentStatusMeta(ord().paymentStatus));
        const bankInfo = createMemo(() => paymentInstruction(ord().paymentMethod));
        const deliverablesList = createMemo(() => {
          const raw = props.service?.deliverables?.trim() ?? '';
          if (!raw) return [];
          return raw
            .split(/[,;\n]+/)
            .map((s) => s.trim())
            .filter(Boolean);
        });

        return (
          <Portal>
            <div
              class="modal-backdrop invoice-print-backdrop"
              onClick={props.onClose}
            >
              <div
                class="modal-card modal-card-invoice max-h-[92vh] overflow-y-auto invoice-print-sheet"
                role="dialog"
                aria-modal="true"
                aria-labelledby="invoice-modal-heading"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Top Bar (tidak ikut tercetak) */}
                <div class="modal-header no-print">
                  <div class="min-w-0">
                    <h2 id="invoice-modal-heading" class="modal-title truncate">
                      Pratinjau Invoice · {ord().invoiceNumber}
                    </h2>
                    <p class="text-[12px] text-[var(--text-muted)] mt-0.5">
                      Format siap cetak A4 &amp; simpan sebagai PDF untuk klien
                    </p>
                  </div>
                  <button
                    type="button"
                    class="modal-close"
                    aria-label="Tutup pratinjau invoice"
                    onClick={props.onClose}
                  >
                    <CloseIcon size={17} />
                  </button>
                </div>

                {/* Lembar Kertas Invoice Agensi Kreatif (Selalu kertas putih editorial 1:1 dengan hasil cetak) */}
                <article class="invoice-paper rounded-[var(--radius-panel)] border border-zinc-200 bg-white text-zinc-900 shadow-sm overflow-hidden">
                  {/* Aksen Tipis Editorial di Sisi Atas */}
                  <div class="h-1.5 w-full bg-zinc-950" aria-hidden="true" />

                  <div class="p-7 sm:p-10 space-y-8">
                    {/* 1. Masthead Studio & Judul Dokumen */}
                    <header class="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
                      <div class="space-y-3">
                        <div class="flex items-center gap-3">
                          <img
                            src={rolabLogo}
                            alt="Rolab Creative Studio"
                            width={36}
                            height={36}
                            class="w-9 h-9 rounded-lg object-contain shrink-0"
                          />
                          <div>
                            <div class="text-[17px] font-bold tracking-[-0.02em] text-zinc-950 leading-tight">
                              Rolab Creative Studio
                            </div>
                            <div class="text-[11.5px] font-medium text-zinc-500">
                              Digital Product · Brand Identity · Web Engineering
                            </div>
                          </div>
                        </div>

                        <div class="text-[11.5px] leading-relaxed text-zinc-500 space-y-0.5">
                          <div>Jl. Kemang Raya No. 48, Jakarta Selatan 12730</div>
                          <div>hello@rolab.studio · rolab.studio · +62 812-8800-4412</div>
                        </div>
                      </div>

                      <div class="sm:text-right space-y-2.5 shrink-0">
                        <div class="text-[32px] font-bold tracking-[-0.04em] leading-none text-zinc-950">
                          INVOICE
                        </div>
                        <div class="flex sm:justify-end">
                          <span
                            class={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[10.5px] font-bold tracking-[0.08em] uppercase ${statusMeta().stampClass}`}
                          >
                            {statusMeta().label}
                          </span>
                        </div>
                      </div>
                    </header>

                    {/* 2. Grid Metadata Klien & Referensi Dokumen */}
                    <section
                      class="grid grid-cols-1 sm:grid-cols-12 gap-6 py-6 border-y border-zinc-200"
                      aria-label="Informasi klien dan dokumen"
                    >
                      {/* Kiri: Ditagihkan Kepada */}
                      <div class="sm:col-span-6 space-y-1.5">
                        <div class="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                          Ditagihkan Kepada
                        </div>
                        <div class="text-[15px] font-bold text-zinc-950 leading-snug">
                          {ord().clientCompany || ord().clientName}
                        </div>
                        <Show when={ord().clientCompany}>
                          <div class="text-[13px] font-medium text-zinc-700">
                            Attn. {ord().clientName}
                          </div>
                        </Show>
                        <div class="text-[12px] text-zinc-500 space-y-0.5 pt-0.5">
                          <Show when={ord().clientEmail}>
                            <div>{ord().clientEmail}</div>
                          </Show>
                          <Show when={ord().clientWhatsapp}>
                            <div>WA: {ord().clientWhatsapp}</div>
                          </Show>
                        </div>
                        <Show when={ord().poNumber}>
                          <div class="pt-1.5">
                            <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 font-mono text-[11px] font-semibold text-zinc-800">
                              <span class="text-zinc-500 font-sans font-medium">PO Klien:</span>
                              <span>{ord().poNumber}</span>
                            </span>
                          </div>
                        </Show>
                      </div>

                      {/* Kanan: Detail Referensi 2x2 */}
                      <div class="sm:col-span-6 grid grid-cols-2 gap-x-5 gap-y-4 sm:border-l sm:border-zinc-200 sm:pl-6">
                        <div>
                          <div class="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                            No. Invoice
                          </div>
                          <div class="font-mono text-[13px] font-bold text-zinc-950 mt-1">
                            {ord().invoiceNumber}
                          </div>
                        </div>

                        <div>
                          <div class="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                            Tanggal Terbit
                          </div>
                          <div class="text-[13px] font-medium text-zinc-800 mt-1">
                            {formatDateId(ord().createdAt)}
                          </div>
                        </div>

                        <div>
                          <div class="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                            Target Tenggat
                          </div>
                          <div class="text-[13px] font-medium text-zinc-800 mt-1">
                            {formatDateId(ord().deadline)}
                          </div>
                        </div>

                        <div>
                          <div class="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-400">
                            Skema Pembayaran
                          </div>
                          <div class="text-[13px] font-medium text-zinc-800 mt-1">
                            {ord().paymentTerms}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* 3. Tabel Ruang Lingkup Pekerjaan (Editorial Agency Layout) */}
                    <section aria-label="Rincian layanan dan ruang lingkup">
                      <table class="w-full text-left border-collapse">
                        <thead>
                          <tr class="border-b-2 border-zinc-950 text-[10.5px] font-bold uppercase tracking-[0.12em] text-zinc-500">
                            <th class="pb-3 pr-4">Layanan &amp; Ruang Lingkup Kerja</th>
                            <th class="pb-3 px-4 text-left whitespace-nowrap">Ketentuan</th>
                            <th class="pb-3 pl-4 text-right whitespace-nowrap">Investasi</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr class="border-b border-zinc-200">
                            <td class="py-5 pr-4 align-top">
                              <div class="text-[10.5px] font-bold uppercase tracking-[0.12em] text-violet-700 mb-1">
                                {props.service?.category ?? 'Layanan Kreatif'}
                              </div>
                              <div class="text-[15px] font-bold text-zinc-950 leading-snug">
                                {ord().serviceName}
                              </div>

                              <Show when={ord().brief}>
                                <p class="text-[12.5px] text-zinc-600 mt-2 leading-relaxed whitespace-pre-line">
                                  {ord().brief}
                                </p>
                              </Show>

                              <Show when={deliverablesList().length > 0}>
                                <div class="mt-3 pt-3 border-t border-zinc-100">
                                  <div class="text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-400 mb-1.5">
                                    Output &amp; Deliverables
                                  </div>
                                  <ul class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[12px] text-zinc-600 list-none p-0 m-0">
                                    <For each={deliverablesList()}>
                                      {(item) => (
                                        <li class="flex items-start gap-1.5">
                                          <span class="text-zinc-400 select-none">—</span>
                                          <span>{item}</span>
                                        </li>
                                      )}
                                    </For>
                                  </ul>
                                </div>
                              </Show>
                            </td>

                            <td class="py-5 px-4 align-top text-[12px] text-zinc-600 whitespace-nowrap space-y-1">
                              <div class="font-medium text-zinc-800">
                                Maks. {ord().revisionLimit}x revisi
                              </div>
                              <div class="text-zinc-500">{projectStatusLabel(ord().projectStatus)}</div>
                              <Show when={props.service?.estimatedDays}>
                                {(days) => (
                                  <div class="text-zinc-500">Est. {days()} hari kerja</div>
                                )}
                              </Show>
                            </td>

                            <td class="py-5 pl-4 align-top text-right text-[15px] font-bold text-zinc-950 tabular-nums whitespace-nowrap">
                              {formatCurrencyId(ord().totalAmount)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </section>

                    {/* 4. Instruksi Pembayaran & Ringkasan Investasi */}
                    <section
                      class="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start"
                      aria-label="Instruksi pembayaran dan ringkasan tagihan"
                    >
                      {/* Kiri: Rekening & Ketentuan Studio */}
                      <div class="sm:col-span-7 rounded-xl border border-zinc-200 bg-zinc-50/90 p-4 sm:p-5 space-y-3">
                        <div class="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                          Instruksi Pembayaran · {ord().paymentMethod}
                        </div>

                        <div class="space-y-1 text-[12.5px]">
                          <div class="font-semibold text-zinc-900">{bankInfo().channel}</div>
                          <div class="font-mono text-[14px] font-bold tracking-wide text-zinc-950">
                            {bankInfo().account}
                          </div>
                          <div class="text-zinc-600">a.n. {bankInfo().holder}</div>
                        </div>

                        <div class="pt-2.5 border-t border-zinc-200/80 text-[11.5px] leading-relaxed text-zinc-500 space-y-1">
                          <p class="m-0">
                            Mohon cantumkan referensi{' '}
                            <strong class="font-mono text-zinc-800">{ord().invoiceNumber}</strong>{' '}
                            pada berita transfer untuk mempercepat konfirmasi.
                          </p>
                          <p class="m-0">
                            Hak penggunaan penuh &amp; file sumber final diserahkan setelah pelunasan 100%.
                          </p>
                        </div>
                      </div>

                      {/* Kanan: Ringkasan Finansial Editorial */}
                      <div class="sm:col-span-5 space-y-3">
                        <div class="space-y-2 text-[13px]">
                          <div class="flex items-center justify-between gap-3 text-zinc-600">
                            <span>Total Investasi</span>
                            <span class="font-semibold text-zinc-900 tabular-nums">
                              {formatCurrencyId(ord().totalAmount)}
                            </span>
                          </div>

                          <div class="flex items-center justify-between gap-3 text-zinc-600">
                            <span>
                              Pembayaran Masuk{' '}
                              <span class="text-[11px] text-zinc-400">({paidPercent()}%)</span>
                            </span>
                            <span class="font-semibold text-emerald-700 tabular-nums">
                              {ord().paidAmount > 0 ? `- ${formatCurrencyId(ord().paidAmount)}` : formatCurrencyId(0)}
                            </span>
                          </div>
                        </div>

                        {/* Progress Bar Pembayaran */}
                        <div class="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                          <div
                            class={`h-full rounded-full transition-all ${
                              balance() === 0 ? 'bg-emerald-600' : 'bg-zinc-900'
                            }`}
                            style={{ width: `${paidPercent()}%` }}
                          />
                        </div>

                        <div class="pt-3 border-t-2 border-zinc-950 flex items-baseline justify-between gap-3">
                          <div>
                            <div class="text-[10.5px] font-bold uppercase tracking-[0.12em] text-zinc-500">
                              {balance() === 0 ? 'Status Pelunasan' : 'Sisa Tagihan'}
                            </div>
                            <div class="text-[11px] text-zinc-400 mt-0.5">
                              {ord().paymentTerms}
                            </div>
                          </div>
                          <div class="text-[21px] font-bold tracking-[-0.02em] text-zinc-950 tabular-nums">
                            {formatCurrencyId(balance())}
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* 5. Penutup & Otorisasi Studio */}
                    <footer class="pt-6 border-t border-zinc-200 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                      <div class="space-y-1 max-w-sm">
                        <p class="text-[12.5px] font-medium text-zinc-700 m-0">
                          Terima kasih atas kolaborasi kreatif Anda bersama Rolab Creative Studio.
                        </p>
                        <p class="text-[11px] text-zinc-400 m-0">
                          Invoice ini diterbitkan secara elektronik dan sah tanpa tanda tangan basah.
                        </p>
                      </div>

                      <div class="sm:text-right shrink-0 space-y-1">
                        <svg
                          viewBox="0 0 140 36"
                          class="w-28 h-8 sm:ml-auto text-zinc-800"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M8 26 C 18 8, 28 6, 30 20 C 32 30, 44 12, 54 14 C 60 15, 58 25, 68 22 C 78 19, 86 9, 94 17 C 100 23, 112 18, 132 14"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                          />
                        </svg>
                        <div class="text-[12.5px] font-bold text-zinc-900">
                          Rolab Creative Studio
                        </div>
                        <div class="text-[11px] text-zinc-500">
                          Account &amp; Finance Director
                        </div>
                      </div>
                    </footer>
                  </div>
                </article>

                {/* Tombol Aksi Modal (tidak ikut tercetak) */}
                <div class="modal-actions no-print">
                  <button
                    type="button"
                    class="subview-back-btn"
                    onClick={props.onClose}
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
  );
};
