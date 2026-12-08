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

function fallbackCurrentTabPrint(docTitle: string): void {
  const prevTitle = document.title;
  let restored = false;

  const restoreTitle = () => {
    if (restored) return;
    restored = true;
    document.title = prevTitle;
  };

  document.title = docTitle;
  window.addEventListener('afterprint', restoreTitle, { once: true });
  try {
    window.print();
  } finally {
    window.setTimeout(restoreTitle, 1500);
  }
}

/**
 * Buka lembar invoice A4 di tab baru secara sinkron (menjaga user gesture)
 * lalu otomatis menampilkan dialog cetak bawaan browser setelah CSS, gambar, dan font siap.
 */
export function printInvoiceElement(
  paperEl: HTMLElement | undefined,
  order: OrderItem,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const docTitle = buildInvoiceFilename(order);
  if (!paperEl) {
    fallbackCurrentTabPrint(docTitle);
    return;
  }

  // Buka tab baru secara sinkron di dalam event klik agar tidak diblokir popup blocker
  const printWin = window.open('', '_blank');
  if (!printWin) {
    fallbackCurrentTabPrint(docTitle);
    return;
  }

  const clonedPaper = paperEl.cloneNode(true) as HTMLElement;
  clonedPaper.querySelectorAll('img').forEach((img) => {
    const rawSrc = img.getAttribute('src');
    if (rawSrc) {
      try {
        img.setAttribute('src', new URL(rawSrc, window.location.href).href);
      } catch {
        // Biarkan src asli bila sudah data URL
      }
    }
  });

  const styleTags = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((node) => {
      if (node.tagName === 'LINK') {
        const href = node.getAttribute('href');
        if (!href) return '';
        try {
          const absHref = new URL(href, window.location.href).href;
          return `<link rel="stylesheet" href="${escapeHtml(absHref)}" />`;
        } catch {
          return '';
        }
      }
      return `<style>${node.textContent ?? ''}</style>`;
    })
    .join('\n');

  const html = `<!doctype html>
<html lang="id" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(docTitle)}</title>
  ${styleTags}
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      min-height: 100vh !important;
      height: auto !important;
      overflow: auto !important;
      background: #f3f4f8 !important;
      color: #18181b !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .print-tab-bar {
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
    .print-tab-title {
      font-size: 13.5px;
      font-weight: 600;
      color: #18181b;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .print-tab-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .print-tab-wrap {
      max-width: 820px;
      margin: 24px auto 40px;
      padding: 0 16px;
    }
    .print-tab-wrap .invoice-paper {
      width: 100%;
      background: #ffffff !important;
      color: #18181b !important;
    }
    @media print {
      html, body {
        background: #ffffff !important;
        min-height: 0 !important;
        overflow: visible !important;
      }
      .no-print,
      .print-tab-bar {
        display: none !important;
      }
      .print-tab-wrap {
        max-width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      .print-tab-wrap .invoice-paper {
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        overflow: visible !important;
      }
      tr, footer {
        break-inside: avoid;
        page-break-inside: avoid;
      }
    }
  </style>
</head>
<body>
  <div class="print-tab-bar no-print">
    <div class="print-tab-title">Cetak Invoice &middot; ${escapeHtml(docTitle)}</div>
    <div class="print-tab-actions">
      <button type="button" class="subview-back-btn" onclick="window.close()">Tutup</button>
      <button type="button" class="btn-primary" onclick="window.print()">Cetak Invoice</button>
    </div>
  </div>
  <main class="print-tab-wrap">
    ${clonedPaper.outerHTML}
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

  try {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  } catch {
    try {
      printWin.close();
    } catch {
      // ignore
    }
    fallbackCurrentTabPrint(docTitle);
  }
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
