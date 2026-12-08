import { jsPDF } from 'jspdf';
import {
  formatCurrencyId,
  getOrderServiceLines,
  type OrderItem,
  type OrderPaymentStatus,
  type OrderProjectStatus,
  type ServiceItem,
} from '../data/dashboardStore';
import {
  appSettings,
  resolvePaymentInstruction,
  type InvoiceSettings,
} from '../data/settingsStore';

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

function paymentStatusLabel(status: OrderPaymentStatus): string {
  if (status === 'Paid') return 'LUNAS';
  if (status === 'DP') return 'DP DITERIMA';
  return 'MENUNGGU PEMBAYARAN';
}

function projectStatusLabel(status: OrderProjectStatus): string {
  if (status === 'InProgress') return 'Sedang Dikerjakan';
  if (status === 'Revision') return 'Tahap Revisi';
  if (status === 'Completed') return 'Proyek Selesai';
  if (status === 'Cancelled') return 'Dibatalkan';
  return 'Menunggu Kickoff';
}

function parseDeliverables(raw?: string): string[] {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) return [];
  return trimmed
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function buildInvoiceFilename(order: OrderItem): string {
  const clientPart = (order.clientCompany || order.clientName || 'Klien')
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  const invPart = (order.invoiceNumber || 'INVOICE').replace(/[\\/:*?"<>|]+/g, '-');
  return clientPart ? `${invPart} - ${clientPart}` : invPart;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function resolveAbsoluteUrl(rawUrl: string): string {
  if (!rawUrl || typeof window === 'undefined') return rawUrl;
  try {
    return new URL(rawUrl, window.location.href).href;
  } catch {
    return rawUrl;
  }
}

function buildInvoicePrintHtml(
  order: OrderItem,
  services: ServiceItem[],
  logoUrl: string,
  invoiceSettings: InvoiceSettings,
): string {
  const docTitle = buildInvoiceFilename(order);
  const lines = getOrderServiceLines(order);
  const linesSubtotal = lines.reduce(
    (sum, item) => sum + Math.max(1, item.qty) * item.unitPrice,
    0,
  );
  const adjustment = order.totalAmount - linesSubtotal;
  const showUnitBreakdown = lines.length > 1 || lines.some((l) => l.qty > 1);
  const balance = Math.max(0, order.totalAmount - order.paidAmount);
  const paidPercent =
    order.totalAmount <= 0
      ? order.paymentStatus === 'Paid'
        ? 100
        : 0
      : Math.min(100, Math.max(0, Math.round((order.paidAmount / order.totalAmount) * 100)));
  const statusLabel = paymentStatusLabel(order.paymentStatus);
  const bankInfo = resolvePaymentInstruction(order.paymentMethod, invoiceSettings);
  const absLogo = resolveAbsoluteUrl(logoUrl);

  const serviceById = new Map<string, ServiceItem>();
  for (const svc of services) {
    serviceById.set(svc.id, svc);
  }

  const rowsHtml = lines
    .map((line) => {
      const linkedSvc = line.serviceId ? serviceById.get(line.serviceId) : undefined;
      const categoryLabel = line.category || linkedSvc?.category || 'Produk / Jasa';
      const deliverables = parseDeliverables(linkedSvc?.deliverables);
      const qty = Math.max(1, line.qty || 1);
      const subtotal = qty * line.unitPrice;

      const deliverablesHtml =
        deliverables.length > 0
          ? `<ul class="deliv-list">${deliverables
              .map((d) => `<li><span class="dash">&mdash;</span><span>${escapeHtml(d)}</span></li>`)
              .join('')}</ul>`
          : '';

      const middleCols = showUnitBreakdown
        ? `<td class="td-center td-num">${qty}</td>
           <td class="td-right td-muted td-num">${escapeHtml(formatCurrencyId(line.unitPrice))}</td>`
        : `<td class="td-terms">
             <div class="term-strong">Maks. ${order.revisionLimit}x revisi</div>
             <div class="term-muted">${escapeHtml(projectStatusLabel(order.projectStatus))}</div>
             ${linkedSvc?.estimatedDays ? `<div class="term-muted">Est. ${linkedSvc.estimatedDays} hari kerja</div>` : ''}
           </td>`;

      return `<tr>
        <td class="td-desc">
          <div class="item-cat">${escapeHtml(categoryLabel)}</div>
          <div class="item-name">${escapeHtml(line.name)}</div>
          ${line.notes ? `<p class="item-note">${escapeHtml(line.notes)}</p>` : ''}
          ${!showUnitBreakdown && order.brief ? `<p class="item-brief">${escapeHtml(order.brief)}</p>` : ''}
          ${deliverablesHtml}
        </td>
        ${middleCols}
        <td class="td-right td-total td-num">${escapeHtml(formatCurrencyId(subtotal))}</td>
      </tr>`;
    })
    .join('');

  const multiBriefHtml = showUnitBreakdown
    ? `<div class="brief-box">
        <div class="brief-left">
          <div class="meta-label">Catatan &amp; Ketentuan Proyek</div>
          <p class="brief-text">${escapeHtml(order.brief || 'Cakupan produk / jasa sesuai rincian item di atas.')}</p>
        </div>
        <div class="brief-right">
          <div class="term-strong">Maks. ${order.revisionLimit}x revisi</div>
          <div class="term-muted">${escapeHtml(projectStatusLabel(order.projectStatus))}</div>
        </div>
      </div>`
    : '';

  const adjustmentRowsHtml =
    adjustment !== 0
      ? `<div class="sum-row">
           <span>Subtotal Produk / Jasa</span>
           <span class="sum-val">${escapeHtml(formatCurrencyId(linesSubtotal))}</span>
         </div>
         <div class="sum-row">
           <span>${adjustment < 0 ? 'Diskon Paket' : 'Penyesuaian'}</span>
           <span class="sum-val ${adjustment < 0 ? 'text-emerald' : ''}">${adjustment < 0 ? '- ' : '+ '}${escapeHtml(formatCurrencyId(Math.abs(adjustment)))}</span>
         </div>`
      : '';

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(docTitle)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f3f4f8;
      color: #18181b;
      -webkit-font-smoothing: antialiased;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .print-bar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 24px;
      background: #ffffff;
      border-bottom: 1px solid #e4e4e7;
    }
    .print-bar-title {
      font-size: 13.5px;
      font-weight: 600;
      color: #18181b;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .print-bar-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      height: 38px;
      padding: 0 16px;
      border-radius: 10px;
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      border: 1px solid transparent;
    }
    .btn-secondary { background: #ffffff; color: #18181b; border-color: #d4d4d8; }
    .btn-secondary:hover { background: #f4f4f5; }
    .btn-primary { background: #673de6; color: #ffffff; }
    .btn-primary:hover { background: #5b32d6; }
    .sheet-wrap { max-width: 820px; margin: 24px auto 40px; padding: 0 16px; }
    .invoice-paper {
      background: #ffffff;
      border: 1px solid #e4e4e7;
      border-radius: 12px;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
      padding: 36px 40px;
    }
    .masthead { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; margin-bottom: 28px; }
    .brand-row { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; }
    .brand-logo { width: 36px; height: 36px; border-radius: 8px; object-fit: contain; flex-shrink: 0; }
    .brand-name { font-size: 17px; font-weight: 700; letter-spacing: -0.02em; color: #09090b; line-height: 1.2; }
    .brand-tagline { font-size: 11.5px; font-weight: 500; color: #71717a; margin-top: 2px; }
    .brand-meta { font-size: 11.5px; line-height: 1.6; color: #71717a; }
    .doc-right { text-align: right; flex-shrink: 0; }
    .doc-title { font-size: 32px; font-weight: 700; letter-spacing: -0.04em; line-height: 1; color: #09090b; margin-bottom: 10px; }
    .status-stamp {
      display: inline-flex;
      padding: 4px 10px;
      border-radius: 6px;
      border: 1px solid #d4d4d8;
      color: #3f3f46;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      padding: 22px 0;
      border-top: 1px solid #e4e4e7;
      border-bottom: 1px solid #e4e4e7;
      margin-bottom: 28px;
    }
    .meta-label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.14em; color: #a1a1aa; margin-bottom: 4px; }
    .client-main { font-size: 15px; font-weight: 700; color: #09090b; line-height: 1.35; }
    .client-sub { font-size: 13px; font-weight: 500; color: #3f3f46; margin-top: 2px; }
    .client-contact { font-size: 12px; color: #71717a; line-height: 1.55; margin-top: 4px; }
    .po-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      margin-top: 8px;
      padding: 2px 8px;
      border-radius: 5px;
      background: #f4f4f5;
      border: 1px solid #e4e4e7;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      font-weight: 600;
      color: #27272a;
    }
    .po-badge-label { font-family: inherit; font-weight: 500; color: #71717a; }
    .ref-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px 20px;
      border-left: 1px solid #e4e4e7;
      padding-left: 24px;
    }
    .ref-val { font-size: 13px; font-weight: 500; color: #27272a; }
    .ref-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-weight: 700; color: #09090b; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    thead tr { border-bottom: 2px solid #09090b; }
    th {
      padding: 0 12px 11px 0;
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: #71717a;
      text-align: left;
      white-space: nowrap;
    }
    th.th-center { text-align: center; padding: 0 10px 11px; }
    th.th-right { text-align: right; padding: 0 0 11px 12px; }
    tbody tr { border-bottom: 1px solid #e4e4e7; break-inside: avoid; page-break-inside: avoid; }
    td { padding: 15px 12px 15px 0; vertical-align: top; }
    .td-center { text-align: center; padding: 15px 10px; font-size: 13px; font-weight: 500; color: #3f3f46; }
    .td-right { text-align: right; padding: 15px 0 15px 12px; white-space: nowrap; }
    .td-num { font-variant-numeric: tabular-nums; }
    .td-muted { font-size: 13px; color: #52525b; }
    .td-total { font-size: 14.5px; font-weight: 700; color: #09090b; }
    .td-terms { padding: 15px 12px; font-size: 12px; white-space: nowrap; line-height: 1.55; }
    .term-strong { font-weight: 600; color: #27272a; }
    .term-muted { color: #71717a; }
    .item-cat { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #6d28d9; margin-bottom: 2px; }
    .item-name { font-size: 14.5px; font-weight: 700; color: #09090b; line-height: 1.35; }
    .item-note, .item-brief { font-size: 12px; color: #52525b; line-height: 1.55; margin: 6px 0 0; white-space: pre-line; }
    .deliv-list { display: flex; flex-wrap: wrap; gap: 4px 12px; list-style: none; padding: 0; margin: 8px 0 0; font-size: 11.5px; color: #71717a; }
    .deliv-list li { display: inline-flex; align-items: center; gap: 4px; }
    .deliv-list .dash { color: #d4d4d8; }
    .brief-box {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding: 12px 16px;
      border-radius: 8px;
      background: #fafafa;
      border: 1px solid #e4e4e7;
      margin-bottom: 24px;
    }
    .brief-left { flex: 1; min-width: 0; }
    .brief-text { margin: 4px 0 0; font-size: 12px; line-height: 1.55; color: #3f3f46; white-space: pre-line; }
    .brief-right { text-align: right; flex-shrink: 0; font-size: 11.5px; line-height: 1.55; }
    .pay-summary {
      display: grid;
      grid-template-columns: 7fr 5fr;
      gap: 24px;
      align-items: start;
      margin: 24px 0 28px;
    }
    .pay-box {
      border-radius: 12px;
      border: 1px solid #e4e4e7;
      background: #fafafa;
      padding: 18px 20px;
    }
    .pay-channel { font-size: 12.5px; font-weight: 600; color: #18181b; margin-top: 8px; }
    .pay-account { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 14px; font-weight: 700; letter-spacing: 0.02em; color: #09090b; margin-top: 3px; }
    .pay-holder { font-size: 12.5px; color: #52525b; margin-top: 2px; }
    .pay-notes {
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid #e4e4e7;
      font-size: 11.5px;
      line-height: 1.55;
      color: #71717a;
    }
    .pay-notes p { margin: 0 0 4px; }
    .pay-notes p:last-child { margin-bottom: 0; }
    .pay-notes strong { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: #27272a; }
    .sum-list { display: flex; flex-direction: column; gap: 8px; font-size: 13px; color: #52525b; }
    .sum-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .sum-val { font-weight: 600; color: #18181b; font-variant-numeric: tabular-nums; }
    .text-emerald { color: #047857 !important; }
    .sum-pct { font-size: 11px; color: #a1a1aa; }
    .progress-track { height: 6px; width: 100%; border-radius: 999px; background: #f4f4f5; overflow: hidden; margin: 12px 0; }
    .progress-fill { height: 100%; border-radius: 999px; background: ${balance === 0 ? '#059669' : '#18181b'}; width: ${paidPercent}%; }
    .balance-row {
      padding-top: 12px;
      border-top: 2px solid #09090b;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    .balance-label { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #71717a; }
    .balance-terms { font-size: 11px; color: #a1a1aa; margin-top: 2px; }
    .balance-val { font-size: 21px; font-weight: 700; letter-spacing: -0.02em; color: #09090b; font-variant-numeric: tabular-nums; }
    .inv-footer {
      padding-top: 22px;
      border-top: 1px solid #e4e4e7;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 24px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .footer-note { font-size: 12.5px; font-weight: 500; color: #3f3f46; margin: 0 0 4px; max-width: 380px; line-height: 1.5; }
    .footer-legal { font-size: 11px; color: #a1a1aa; margin: 0; }
    .signer { text-align: right; flex-shrink: 0; }
    .signer-svg { width: 110px; height: 32px; color: #27272a; margin-bottom: 4px; }
    .signer-name { font-size: 12.5px; font-weight: 700; color: #18181b; }
    .signer-title { font-size: 11px; color: #71717a; margin-top: 2px; }
    @media (max-width: 640px) {
      .invoice-paper { padding: 24px 20px; }
      .masthead, .inv-footer { flex-direction: column; align-items: flex-start; }
      .doc-right, .signer { text-align: left; }
      .meta-grid, .pay-summary { grid-template-columns: 1fr; }
      .ref-grid { border-left: none; padding-left: 0; border-top: 1px solid #e4e4e7; padding-top: 16px; }
    }
    @media print {
      html, body { background: #ffffff !important; }
      .no-print { display: none !important; }
      .sheet-wrap { max-width: 100%; margin: 0; padding: 0; }
      .invoice-paper { border: none; border-radius: 0; box-shadow: none; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="print-bar no-print">
    <div class="print-bar-title">Cetak Invoice &middot; ${escapeHtml(docTitle)}</div>
    <div class="print-bar-actions">
      <button type="button" class="btn btn-secondary" onclick="window.close()">Tutup</button>
      <button type="button" class="btn btn-primary" onclick="window.print()">Cetak Invoice</button>
    </div>
  </div>
  <main class="sheet-wrap">
    <article class="invoice-paper">
      <header class="masthead">
        <div>
          <div class="brand-row">
            ${absLogo ? `<img src="${escapeHtml(absLogo)}" alt="${escapeHtml(invoiceSettings.studioName)}" class="brand-logo" />` : ''}
            <div>
              <div class="brand-name">${escapeHtml(invoiceSettings.studioName)}</div>
              ${invoiceSettings.studioTagline ? `<div class="brand-tagline">${escapeHtml(invoiceSettings.studioTagline)}</div>` : ''}
            </div>
          </div>
          <div class="brand-meta">
            ${invoiceSettings.studioAddress ? `<div>${escapeHtml(invoiceSettings.studioAddress)}</div>` : ''}
            ${invoiceSettings.studioContact ? `<div>${escapeHtml(invoiceSettings.studioContact)}</div>` : ''}
          </div>
        </div>
        <div class="doc-right">
          <div class="doc-title">INVOICE</div>
          <span class="status-stamp">${escapeHtml(statusLabel)}</span>
        </div>
      </header>

      <section class="meta-grid">
        <div>
          <div class="meta-label">Ditagihkan Kepada</div>
          <div class="client-main">${escapeHtml(order.clientCompany || order.clientName)}</div>
          ${order.clientCompany ? `<div class="client-sub">Attn. ${escapeHtml(order.clientName)}</div>` : ''}
          <div class="client-contact">
            ${order.clientEmail ? `<div>${escapeHtml(order.clientEmail)}</div>` : ''}
            ${order.clientWhatsapp ? `<div>WA: ${escapeHtml(order.clientWhatsapp)}</div>` : ''}
          </div>
          ${order.poNumber ? `<div class="po-badge"><span class="po-badge-label">PO Klien:</span><span>${escapeHtml(order.poNumber)}</span></div>` : ''}
        </div>
        <div class="ref-grid">
          <div>
            <div class="meta-label">No. Invoice</div>
            <div class="ref-val ref-mono">${escapeHtml(order.invoiceNumber)}</div>
          </div>
          <div>
            <div class="meta-label">Tanggal Terbit</div>
            <div class="ref-val">${escapeHtml(formatDateId(order.createdAt))}</div>
          </div>
          <div>
            <div class="meta-label">Target Tenggat</div>
            <div class="ref-val">${escapeHtml(formatDateId(order.deadline))}</div>
          </div>
          <div>
            <div class="meta-label">Skema Pembayaran</div>
            <div class="ref-val">${escapeHtml(order.paymentTerms)}</div>
          </div>
        </div>
      </section>

      <section>
        <table>
          <thead>
            <tr>
              <th>Produk / Jasa &amp; Ruang Lingkup</th>
              ${
                showUnitBreakdown
                  ? '<th class="th-center">Qty</th><th class="th-right">Tarif</th>'
                  : '<th>Ketentuan</th>'
              }
              <th class="th-right">Investasi</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${multiBriefHtml}
      </section>

      <section class="pay-summary">
        <div class="pay-box">
          <div class="meta-label">Instruksi Pembayaran &middot; ${escapeHtml(order.paymentMethod)}</div>
          <div class="pay-channel">${escapeHtml(bankInfo.channel)}</div>
          <div class="pay-account">${escapeHtml(bankInfo.account)}</div>
          <div class="pay-holder">a.n. ${escapeHtml(bankInfo.holder)}</div>
          <div class="pay-notes">
            <p>Mohon cantumkan referensi <strong>${escapeHtml(order.invoiceNumber)}</strong> pada berita transfer untuk mempercepat konfirmasi.</p>
            ${invoiceSettings.transferNote ? `<p>${escapeHtml(invoiceSettings.transferNote)}</p>` : ''}
          </div>
        </div>

        <div>
          <div class="sum-list">
            ${adjustmentRowsHtml}
            <div class="sum-row">
              <span>Total Investasi</span>
              <span class="sum-val">${escapeHtml(formatCurrencyId(order.totalAmount))}</span>
            </div>
            <div class="sum-row">
              <span>Pembayaran Masuk <span class="sum-pct">(${paidPercent}%)</span></span>
              <span class="sum-val text-emerald">${order.paidAmount > 0 ? `- ${escapeHtml(formatCurrencyId(order.paidAmount))}` : escapeHtml(formatCurrencyId(0))}</span>
            </div>
          </div>
          <div class="progress-track"><div class="progress-fill"></div></div>
          <div class="balance-row">
            <div>
              <div class="balance-label">${balance === 0 ? 'Status Pelunasan' : 'Sisa Tagihan'}</div>
              <div class="balance-terms">${escapeHtml(order.paymentTerms)}</div>
            </div>
            <div class="balance-val">${escapeHtml(formatCurrencyId(balance))}</div>
          </div>
        </div>
      </section>

      <footer class="inv-footer">
        <div>
          ${invoiceSettings.footerNote ? `<p class="footer-note">${escapeHtml(invoiceSettings.footerNote)}</p>` : ''}
          <p class="footer-legal">Invoice ini diterbitkan secara elektronik dan sah tanpa tanda tangan basah.</p>
        </div>
        <div class="signer">
          <svg viewBox="0 0 140 36" class="signer-svg" fill="none" aria-hidden="true">
            <path d="M8 26 C 18 8, 28 6, 30 20 C 32 30, 44 12, 54 14 C 60 15, 58 25, 68 22 C 78 19, 86 9, 94 17 C 100 23, 112 18, 132 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <div class="signer-name">${escapeHtml(invoiceSettings.signerName || invoiceSettings.studioName)}</div>
          ${invoiceSettings.signerTitle ? `<div class="signer-title">${escapeHtml(invoiceSettings.signerTitle)}</div>` : ''}
        </div>
      </footer>
    </article>
  </main>
  <script>
    (function () {
      var printed = false;
      function triggerPrint() {
        if (printed) return;
        printed = true;
        try {
          window.focus();
          window.print();
        } catch (e) {}
      }
      function waitAndPrint() {
        var fontsReady = (document.fonts && document.fonts.ready)
          ? document.fonts.ready.catch(function () {})
          : Promise.resolve();
        Promise.resolve(fontsReady).then(function () {
          setTimeout(triggerPrint, 120);
        });
      }
      if (document.readyState === 'complete') {
        waitAndPrint();
      } else {
        window.addEventListener('load', waitAndPrint, { once: true });
      }
      setTimeout(triggerPrint, 1600);
    })();
  </script>
</body>
</html>`;
}

/**
 * Langsung membuka tab baru berisi lembar invoice A4 siap cetak dan
 * otomatis memicu dialog cetak bawaan browser (tanpa modal perantara).
 * Jika pop-up diblokir browser, otomatis fallback ke iframe A4 terisolasi
 * sehingga dialog cetak bawaan browser tetap langsung terbuka tanpa error.
 */
export function openInvoicePrintTab(
  order: OrderItem,
  services: ServiceItem[] = [],
  logoUrl = '',
  invoiceSettings: InvoiceSettings = appSettings().invoice,
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;

  const html = buildInvoicePrintHtml(order, services, logoUrl, invoiceSettings);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  // 1. Coba buka langsung di tab baru memakai Blob URL (aman untuk Safari/Chrome/Firefox)
  const printWin = window.open(blobUrl, '_blank');
  if (printWin) {
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    return true;
  }

  // 2. Fallback otomatis bila pop-up diblokir: muat di iframe A4 offscreen
  //    (dimensi nyata 210mm x 297mm, opacity penuh) agar dialog cetak bawaan tetap muncul
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '210mm';
  iframe.style.height = '297mm';
  iframe.style.border = '0';
  iframe.style.pointerEvents = 'none';

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
    URL.revokeObjectURL(blobUrl);
  };

  iframe.addEventListener(
    'load',
    () => {
      try {
        iframe.contentWindow?.addEventListener('afterprint', cleanup, { once: true });
      } catch {
        // ignore cross-context listener errors
      }
    },
    { once: true },
  );

  iframe.src = blobUrl;
  document.body.appendChild(iframe);
  window.setTimeout(cleanup, 60000);
  return true;
}

async function rasterizeLogoToPng(logoUrl: string): Promise<string | null> {
  if (!logoUrl || typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };

    const timer = window.setTimeout(() => finish(null), 1200);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.width = 128;
    img.height = 128;

    img.onload = () => {
      try {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        finish(canvas.toDataURL('image/png'));
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = logoUrl;
  });
}

function triggerPdfBlobDownload(doc: jsPDF, filename: string): void {
  try {
    const pdfBlob = doc.output('blob');
    const blobUrl = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
  } catch {
    doc.save(filename);
  }
}

/**
 * Buat & unduh langsung file PDF A4 vektor (teks tajam & bisa diseleksi)
 * mengikuti gaya editorial agensi kreatif sesuai Pengaturan Invoice aktif.
 */
export async function downloadInvoicePdf(
  order: OrderItem,
  services: ServiceItem[] = [],
  logoUrl = '',
  invoiceSettings: InvoiceSettings = appSettings().invoice,
): Promise<string> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const marginX = 16;
  const contentW = pageW - marginX * 2;
  const bottomLimit = pageH - 18;
  let y = 18;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 18;
    }
  };

  const lines = getOrderServiceLines(order);
  const linesSubtotal = lines.reduce(
    (sum, item) => sum + Math.max(1, item.qty) * item.unitPrice,
    0,
  );
  const adjustment = order.totalAmount - linesSubtotal;
  const showUnitBreakdown = lines.length > 1 || lines.some((l) => l.qty > 1);
  const balance = Math.max(0, order.totalAmount - order.paidAmount);
  const paidPercent =
    order.totalAmount <= 0
      ? order.paymentStatus === 'Paid'
        ? 100
        : 0
      : Math.min(100, Math.max(0, Math.round((order.paidAmount / order.totalAmount) * 100)));
  const statusLabel = paymentStatusLabel(order.paymentStatus);
  const bankInfo = resolvePaymentInstruction(order.paymentMethod, invoiceSettings);

  const serviceById = new Map<string, ServiceItem>();
  for (const svc of services) {
    serviceById.set(svc.id, svc);
  }

  // 1. MASTHEAD (tanpa warna latar di header)
  const logoData = await rasterizeLogoToPng(logoUrl);
  let brandTextX = marginX;
  if (logoData) {
    doc.addImage(logoData, 'PNG', marginX, y - 1, 10, 10);
    brandTextX = marginX + 13;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(9, 9, 11);
  doc.text(invoiceSettings.studioName || 'Rolab Creative Studio', brandTextX, y + 3.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  if (invoiceSettings.studioTagline) {
    doc.text(invoiceSettings.studioTagline, brandTextX, y + 8);
  }

  doc.setFontSize(8);
  if (invoiceSettings.studioAddress) {
    doc.text(invoiceSettings.studioAddress, marginX, y + 14.5);
  }
  if (invoiceSettings.studioContact) {
    doc.text(invoiceSettings.studioContact, marginX, y + 18.8);
  }

  // Kanan: Judul INVOICE & Stempel Monokrom
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(23);
  doc.setTextColor(9, 9, 11);
  doc.text('INVOICE', pageW - marginX, y + 5.5, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  const stampW = doc.getTextWidth(statusLabel) + 7;
  const stampH = 6;
  const stampX = pageW - marginX - stampW;
  const stampY = y + 9.5;
  doc.setDrawColor(212, 212, 216);
  doc.setLineWidth(0.3);
  doc.roundedRect(stampX, stampY, stampW, stampH, 1.4, 1.4, 'S');
  doc.setTextColor(63, 63, 70);
  doc.text(statusLabel, stampX + stampW / 2, stampY + 4.1, { align: 'center' });

  y += 25;

  // Garis pemisah atas metadata
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageW - marginX, y);
  y += 6.5;

  // 2. GRID METADATA KLIEN & DOKUMEN
  const metaStartY = y;
  const leftColW = contentW * 0.54;
  const rightColX = marginX + leftColW + 8;
  const rightColW = contentW - leftColW - 8;

  // Kiri: Ditagihkan kepada
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(161, 161, 170);
  doc.text('DITAGIHKAN KEPADA', marginX, y);
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(9, 9, 11);
  const clientNameLines = doc.splitTextToSize(order.clientName || '—', leftColW) as string[];
  doc.text(clientNameLines, marginX, y);
  y += clientNameLines.length * 4.8;

  if (order.clientCompany) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(82, 82, 91);
    const compLines = doc.splitTextToSize(order.clientCompany, leftColW) as string[];
    doc.text(compLines, marginX, y);
    y += compLines.length * 4.3;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(113, 113, 122);
  if (order.clientEmail) {
    doc.text(order.clientEmail, marginX, y + 1);
    y += 4.2;
  }
  if (order.clientWhatsapp) {
    doc.text(`WhatsApp: ${order.clientWhatsapp}`, marginX, y + 1);
    y += 4.2;
  }
  const leftEndY = y;

  // Kanan: Referensi Dokumen (2x2 grid)
  const subColW = (rightColW - 4) / 2;
  const drawMetaCell = (
    x: number,
    cy: number,
    label: string,
    val: string,
    mono = false,
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(161, 161, 170);
    doc.text(label, x, cy);
    doc.setFont(mono ? 'courier' : 'helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(24, 24, 27);
    const wrapped = doc.splitTextToSize(val || '—', subColW) as string[];
    doc.text(wrapped, x, cy + 4.3);
    return cy + 4.3 + wrapped.length * 4;
  };

  let rY = metaStartY;
  const rRow1Left = drawMetaCell(rightColX, rY, 'NOMOR INVOICE', order.invoiceNumber, true);
  const rRow1Right = drawMetaCell(
    rightColX + subColW + 4,
    rY,
    order.poNumber ? 'REFERENSI PO' : 'TERMIN',
    order.poNumber || order.paymentTerms,
    Boolean(order.poNumber),
  );
  rY = Math.max(rRow1Left, rRow1Right) + 2;

  const rRow2Left = drawMetaCell(rightColX, rY, 'TANGGAL TERBIT', order.createdAt || '—');
  const rRow2Right = drawMetaCell(
    rightColX + subColW + 4,
    rY,
    'JATUH TEMPO',
    formatDateId(order.deadline),
  );
  rY = Math.max(rRow2Left, rRow2Right);

  if (order.poNumber) {
    rY += 2;
    rY = drawMetaCell(rightColX, rY, 'TERMIN PEMBAYARAN', order.paymentTerms);
  }

  y = Math.max(leftEndY, rY) + 5;
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageW - marginX, y);
  y += 9;

  // 3. TABEL PRODUK / JASA & RUANG LINGKUP
  const drawTableHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(113, 113, 122);
    doc.text('PRODUK / JASA & RUANG LINGKUP', marginX, y);
    if (showUnitBreakdown) {
      doc.text('QTY', marginX + contentW * 0.57, y, { align: 'center' });
      doc.text('TARIF', marginX + contentW * 0.77, y, { align: 'right' });
    } else {
      doc.text('KETENTUAN', marginX + contentW * 0.56, y);
    }
    doc.text('INVESTASI', pageW - marginX, y, { align: 'right' });

    y += 2.5;
    doc.setDrawColor(9, 9, 11);
    doc.setLineWidth(0.55);
    doc.line(marginX, y, pageW - marginX, y);
    y += 5.5;
  };

  drawTableHeader();

  const descColW = showUnitBreakdown ? contentW * 0.5 : contentW * 0.52;

  lines.forEach((line, idx) => {
    const linkedSvc = line.serviceId ? serviceById.get(line.serviceId) : undefined;
    const categoryLabel = (
      line.category ||
      linkedSvc?.category ||
      'Produk / Jasa'
    ).toUpperCase();
    const deliverables = parseDeliverables(linkedSvc?.deliverables);
    const qty = Math.max(1, line.qty || 1);
    const subtotal = qty * line.unitPrice;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    const titleWrapped = doc.splitTextToSize(line.name, descColW) as string[];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const notesWrapped = line.notes
      ? (doc.splitTextToSize(line.notes, descColW) as string[])
      : [];
    const briefWrapped =
      !showUnitBreakdown && order.brief
        ? (doc.splitTextToSize(order.brief, descColW) as string[])
        : [];
    const delivText = deliverables.length > 0 ? deliverables.map((d) => `— ${d}`).join('   ') : '';
    const delivWrapped = delivText
      ? (doc.splitTextToSize(delivText, descColW) as string[])
      : [];

    const rowHeight =
      4 +
      titleWrapped.length * 4.8 +
      (notesWrapped.length ? notesWrapped.length * 4 + 1.5 : 0) +
      (briefWrapped.length ? briefWrapped.length * 4 + 2 : 0) +
      (delivWrapped.length ? delivWrapped.length * 3.8 + 2 : 0) +
      6;

    if (y + rowHeight > bottomLimit) {
      doc.addPage();
      y = 18;
      drawTableHeader();
    }

    const rowTopY = y;

    // Kategori
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(109, 40, 217);
    doc.text(categoryLabel, marginX, y);
    y += 4.3;

    // Nama Produk / Jasa
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(9, 9, 11);
    doc.text(titleWrapped, marginX, y);
    y += titleWrapped.length * 4.6;

    // Catatan item
    if (notesWrapped.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(82, 82, 91);
      doc.text(notesWrapped, marginX, y + 1);
      y += notesWrapped.length * 4 + 1.5;
    }

    // Brief (single item)
    if (briefWrapped.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(82, 82, 91);
      doc.text(briefWrapped, marginX, y + 1.5);
      y += briefWrapped.length * 4 + 2;
    }

    // Deliverables
    if (delivWrapped.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(113, 113, 122);
      doc.text(delivWrapped, marginX, y + 1.5);
      y += delivWrapped.length * 3.7 + 2;
    }

    // Kolom kanan
    if (showUnitBreakdown) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(63, 63, 70);
      doc.text(String(qty), marginX + contentW * 0.57, rowTopY + 4.3, { align: 'center' });
      doc.text(formatCurrencyId(line.unitPrice), marginX + contentW * 0.77, rowTopY + 4.3, {
        align: 'right',
      });
    } else {
      const termX = marginX + contentW * 0.56;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(39, 39, 42);
      doc.text(`Maks. ${order.revisionLimit}x revisi`, termX, rowTopY + 4.3);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(113, 113, 122);
      doc.text(projectStatusLabel(order.projectStatus), termX, rowTopY + 8.5);
      if (linkedSvc?.estimatedDays) {
        doc.text(`Est. ${linkedSvc.estimatedDays} hari kerja`, termX, rowTopY + 12.7);
      }
      y = Math.max(y, rowTopY + 14.5);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(9, 9, 11);
    doc.text(formatCurrencyId(subtotal), pageW - marginX, rowTopY + 4.3, { align: 'right' });

    y += 3.5;
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.25);
    doc.line(marginX, y, pageW - marginX, y);
    if (idx < lines.length - 1) {
      y += 5;
    } else {
      y += 6;
    }
  });

  // Catatan Brief & Ketentuan Proyek (multi-item)
  if (showUnitBreakdown) {
    const briefText = order.brief || 'Cakupan produk / jasa sesuai rincian item di atas.';
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const briefWrapped = doc.splitTextToSize(briefText, contentW * 0.68) as string[];
    const boxH = Math.max(15, 9 + briefWrapped.length * 4);
    ensureSpace(boxH + 6);

    doc.setFillColor(250, 250, 250);
    doc.setDrawColor(228, 228, 231);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, y, contentW, boxH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(161, 161, 170);
    doc.text('CATATAN & KETENTUAN PROYEK', marginX + 4, y + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.3);
    doc.setTextColor(63, 63, 70);
    doc.text(briefWrapped, marginX + 4, y + 9.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(39, 39, 42);
    doc.text(`Maks. ${order.revisionLimit}x revisi`, pageW - marginX - 4, y + 6, {
      align: 'right',
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(projectStatusLabel(order.projectStatus), pageW - marginX - 4, y + 10.2, {
      align: 'right',
    });

    y += boxH + 7;
  }

  // 4. INSTRUKSI PEMBAYARAN & RINGKASAN INVESTASI
  ensureSpace(58);
  const payStartY = y;
  const payBoxW = contentW * 0.55;
  const payBoxH = 44;

  // Kiri: Kotak Instruksi Pembayaran
  doc.setFillColor(250, 250, 250);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, payStartY, payBoxW, payBoxH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `INSTRUKSI PEMBAYARAN · ${order.paymentMethod.toUpperCase()}`,
    marginX + 4.5,
    payStartY + 6,
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(24, 24, 27);
  doc.text(bankInfo.channel, marginX + 4.5, payStartY + 12.2);

  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(9, 9, 11);
  doc.text(bankInfo.account, marginX + 4.5, payStartY + 17.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text(`a.n. ${bankInfo.holder}`, marginX + 4.5, payStartY + 22);

  doc.setDrawColor(228, 228, 231);
  doc.line(marginX + 4.5, payStartY + 25.5, marginX + payBoxW - 4.5, payStartY + 25.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  const transferText = invoiceSettings.transferNote
    ? `Cantumkan referensi ${order.invoiceNumber} pada berita transfer. ${invoiceSettings.transferNote}`
    : `Cantumkan referensi ${order.invoiceNumber} pada berita transfer untuk mempercepat konfirmasi.`;
  const transferNote = doc.splitTextToSize(transferText, payBoxW - 9) as string[];
  doc.text(transferNote, marginX + 4.5, payStartY + 30);

  // Kanan: Ringkasan Finansial
  const sumX = marginX + payBoxW + 8;
  const sumW = contentW - payBoxW - 8;
  let sY = payStartY + 4;

  const drawSummaryRow = (
    label: string,
    val: string,
    valColor: [number, number, number] = [24, 24, 27],
    boldVal = true,
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(82, 82, 91);
    doc.text(label, sumX, sY);
    doc.setFont('helvetica', boldVal ? 'bold' : 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(valColor[0], valColor[1], valColor[2]);
    doc.text(val, pageW - marginX, sY, { align: 'right' });
    sY += 6;
  };

  if (adjustment !== 0) {
    drawSummaryRow('Subtotal Produk / Jasa', formatCurrencyId(linesSubtotal), [39, 39, 42], false);
    drawSummaryRow(
      adjustment < 0 ? 'Diskon Paket' : 'Penyesuaian',
      `${adjustment < 0 ? '- ' : '+ '}${formatCurrencyId(Math.abs(adjustment))}`,
      adjustment < 0 ? [4, 120, 87] : [39, 39, 42],
      false,
    );
  }

  drawSummaryRow('Total Investasi', formatCurrencyId(order.totalAmount), [9, 9, 11], true);
  drawSummaryRow(
    `Sudah Dibayar (${paidPercent}%)`,
    order.paidAmount > 0 ? `- ${formatCurrencyId(order.paidAmount)}` : formatCurrencyId(0),
    [4, 120, 87],
    true,
  );

  // Progress bar pembayaran
  doc.setFillColor(244, 244, 245);
  doc.roundedRect(sumX, sY - 2, sumW, 2, 1, 1, 'F');
  if (paidPercent > 0) {
    if (balance === 0) {
      doc.setFillColor(5, 150, 105);
    } else {
      doc.setFillColor(24, 24, 27);
    }
    doc.roundedRect(sumX, sY - 2, Math.max(2, (sumW * paidPercent) / 100), 2, 1, 1, 'F');
  }
  sY += 5.5;

  // Sisa Tagihan
  doc.setDrawColor(9, 9, 11);
  doc.setLineWidth(0.55);
  doc.line(sumX, sY, pageW - marginX, sY);
  sY += 6;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text(balance === 0 ? 'STATUS PELUNASAN' : 'SISA TAGIHAN', sumX, sY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(161, 161, 170);
  doc.text(order.paymentTerms, sumX, sY + 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(9, 9, 11);
  doc.text(formatCurrencyId(balance), pageW - marginX, sY + 2.5, { align: 'right' });

  y = Math.max(payStartY + payBoxH, sY + 6) + 12;

  // 5. FOOTER & OTORISASI
  ensureSpace(26);
  doc.setDrawColor(228, 228, 231);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageW - marginX, y);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(63, 63, 70);
  const thanksText =
    invoiceSettings.footerNote ||
    `Terima kasih atas kolaborasi kreatif Anda bersama ${invoiceSettings.studioName || 'kami'}.`;
  const thanksLines = doc.splitTextToSize(thanksText, contentW * 0.56) as string[];
  doc.text(thanksLines, marginX, y);

  doc.setFontSize(7.5);
  doc.setTextColor(161, 161, 170);
  doc.text(
    'Invoice ini diterbitkan secara elektronik dan sah tanpa tanda tangan basah.',
    marginX,
    y + thanksLines.length * 4 + 1.5,
  );

  // Kanan: Otorisasi
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(24, 24, 27);
  doc.text(
    invoiceSettings.signerName || invoiceSettings.studioName || 'Rolab Creative Studio',
    pageW - marginX,
    y + 3,
    { align: 'right' },
  );

  if (invoiceSettings.signerTitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(invoiceSettings.signerTitle, pageW - marginX, y + 7.5, { align: 'right' });
  }

  const filename = `${buildInvoiceFilename(order)}.pdf`;
  triggerPdfBlobDownload(doc, filename);
  return filename;
}
