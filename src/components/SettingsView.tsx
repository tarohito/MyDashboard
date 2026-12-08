import {
  For,
  Match,
  Show,
  Switch,
  createMemo,
  createSignal,
  onMount,
  type Component,
} from 'solid-js';
import rolabLogo from '../assets/logo.svg';
import type { OrderItem } from '../data/dashboardStore';
import { notifyError, notifySuccess } from '../data/errorStore';
import {
  appSettings,
  applySettingsPayload,
  resolvePaymentInstruction,
  settingsRuntime,
  settingsStats,
  type InvoiceSettings,
} from '../data/settingsStore';
import {
  downloadCloudinaryManifestApi,
  downloadDatabaseBackupApi,
  fetchSettingsApi,
  restoreDatabaseBackupApi,
  testCloudinarySettingsApi,
  updateCloudflareSettingsApi,
  updateCloudinarySettingsApi,
  updateInvoiceSettingsApi,
} from '../services/cmsClient';
import { ConfirmModal } from './ConfirmModal';
import {
  BillingCardIcon,
  CheckIcon,
  CloudIcon,
  CopyIcon,
  DatabaseIcon,
  DownloadIcon,
  EyeIcon,
  RefreshIcon,
  UploadIcon,
} from './Icons';

interface SettingsViewProps {
  onRestored: () => Promise<void> | void;
}

type SettingsTabId = 'invoice' | 'cloudflare' | 'cloudinary';

interface PendingRestorePayload {
  fileName: string;
  rawText: string;
  exportedAt: string | null;
  counts: {
    posts: number;
    services: number;
    orders: number;
    tags: number;
    media: number;
  };
}

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return 'Belum pernah dibackup';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

const cardClass =
  'bg-[var(--surface-card)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5';

const recessedClass = 'rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] p-4';

export const SettingsView: Component<SettingsViewProps> = (props) => {
  const [activeTab, setActiveTab] = createSignal<SettingsTabId>('invoice');
  const [loading, setLoading] = createSignal(false);

  // --- Invoice form state ---
  const [studioName, setStudioName] = createSignal(appSettings().invoice.studioName);
  const [studioTagline, setStudioTagline] = createSignal(appSettings().invoice.studioTagline);
  const [studioAddress, setStudioAddress] = createSignal(appSettings().invoice.studioAddress);
  const [studioContact, setStudioContact] = createSignal(appSettings().invoice.studioContact);
  const [invoicePrefix, setInvoicePrefix] = createSignal(appSettings().invoice.invoicePrefix);
  const [bankChannel, setBankChannel] = createSignal(appSettings().invoice.bankChannel);
  const [bankAccount, setBankAccount] = createSignal(appSettings().invoice.bankAccount);
  const [bankHolder, setBankHolder] = createSignal(appSettings().invoice.bankHolder);
  const [qrisChannel, setQrisChannel] = createSignal(appSettings().invoice.qrisChannel);
  const [qrisAccount, setQrisAccount] = createSignal(appSettings().invoice.qrisAccount);
  const [qrisHolder, setQrisHolder] = createSignal(appSettings().invoice.qrisHolder);
  const [ewalletChannel, setEwalletChannel] = createSignal(appSettings().invoice.ewalletChannel);
  const [ewalletAccount, setEwalletAccount] = createSignal(appSettings().invoice.ewalletAccount);
  const [ewalletHolder, setEwalletHolder] = createSignal(appSettings().invoice.ewalletHolder);
  const [transferNote, setTransferNote] = createSignal(appSettings().invoice.transferNote);
  const [footerNote, setFooterNote] = createSignal(appSettings().invoice.footerNote);
  const [signerName, setSignerName] = createSignal(appSettings().invoice.signerName);
  const [signerTitle, setSignerTitle] = createSignal(appSettings().invoice.signerTitle);
  const [paymentChannelTab, setPaymentChannelTab] =
    createSignal<OrderItem['paymentMethod']>('Transfer Bank');
  const [savingInvoice, setSavingInvoice] = createSignal(false);

  // --- Cloudflare D1 form & backup state ---
  const [cfDatabaseName, setCfDatabaseName] = createSignal(appSettings().cloudflare.databaseName);
  const [cfAccountId, setCfAccountId] = createSignal(appSettings().cloudflare.accountId);
  const [cfDatabaseId, setCfDatabaseId] = createSignal(appSettings().cloudflare.databaseId);
  const [cfIncludeTrash, setCfIncludeTrash] = createSignal(
    appSettings().cloudflare.includeTrashInBackup,
  );
  const [cfBackupNote, setCfBackupNote] = createSignal(appSettings().cloudflare.backupNote);
  const [savingCloudflare, setSavingCloudflare] = createSignal(false);
  const [exportingFormat, setExportingFormat] = createSignal<'json' | 'sql' | null>(null);
  const [pendingRestore, setPendingRestore] = createSignal<PendingRestorePayload | null>(null);
  const [restoring, setRestoring] = createSignal(false);
  const [copiedKey, setCopiedKey] = createSignal<string | null>(null);

  // --- Cloudinary form & backup state ---
  const [cloudName, setCloudName] = createSignal(appSettings().cloudinary.cloudName);
  const [cloudApiKey, setCloudApiKey] = createSignal(appSettings().cloudinary.apiKey);
  const [cloudApiSecret, setCloudApiSecret] = createSignal('');
  const [clearSecretFlag, setClearSecretFlag] = createSignal(false);
  const [showSecret, setShowSecret] = createSignal(false);
  const [cloudFolder, setCloudFolder] = createSignal(appSettings().cloudinary.folder);
  const [cloudIncludeManifest, setCloudIncludeManifest] = createSignal(
    appSettings().cloudinary.includeManifestInBackup,
  );
  const [savingCloudinary, setSavingCloudinary] = createSignal(false);
  const [testingCloudinary, setTestingCloudinary] = createSignal(false);
  const [cloudinaryTestResult, setCloudinaryTestResult] = createSignal<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [exportingManifest, setExportingManifest] = createSignal(false);

  let restoreInputRef: HTMLInputElement | undefined;

  const hydrateFormsFromStore = () => {
    const s = appSettings();
    setStudioName(s.invoice.studioName);
    setStudioTagline(s.invoice.studioTagline);
    setStudioAddress(s.invoice.studioAddress);
    setStudioContact(s.invoice.studioContact);
    setInvoicePrefix(s.invoice.invoicePrefix);
    setBankChannel(s.invoice.bankChannel);
    setBankAccount(s.invoice.bankAccount);
    setBankHolder(s.invoice.bankHolder);
    setQrisChannel(s.invoice.qrisChannel);
    setQrisAccount(s.invoice.qrisAccount);
    setQrisHolder(s.invoice.qrisHolder);
    setEwalletChannel(s.invoice.ewalletChannel);
    setEwalletAccount(s.invoice.ewalletAccount);
    setEwalletHolder(s.invoice.ewalletHolder);
    setTransferNote(s.invoice.transferNote);
    setFooterNote(s.invoice.footerNote);
    setSignerName(s.invoice.signerName);
    setSignerTitle(s.invoice.signerTitle);

    setCfDatabaseName(s.cloudflare.databaseName);
    setCfAccountId(s.cloudflare.accountId);
    setCfDatabaseId(s.cloudflare.databaseId);
    setCfIncludeTrash(s.cloudflare.includeTrashInBackup);
    setCfBackupNote(s.cloudflare.backupNote);

    setCloudName(s.cloudinary.cloudName);
    setCloudApiKey(s.cloudinary.apiKey);
    setCloudApiSecret('');
    setClearSecretFlag(false);
    setCloudFolder(s.cloudinary.folder);
    setCloudIncludeManifest(s.cloudinary.includeManifestInBackup);
  };

  const refreshSettings = async (silent = false) => {
    setLoading(true);
    try {
      const payload = await fetchSettingsApi();
      applySettingsPayload(payload);
      hydrateFormsFromStore();
    } catch (err) {
      if (!silent) {
        notifyError(err, { title: 'Gagal Memuat Pengaturan' });
      }
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void refreshSettings(true);
  });

  const draftInvoice = createMemo<InvoiceSettings>(() => ({
    studioName: studioName().trim() || 'Nama Studio',
    studioTagline: studioTagline().trim(),
    studioAddress: studioAddress().trim(),
    studioContact: studioContact().trim(),
    invoicePrefix:
      invoicePrefix()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')
        .slice(0, 12) || 'INV',
    bankChannel: bankChannel().trim(),
    bankAccount: bankAccount().trim(),
    bankHolder: bankHolder().trim(),
    qrisChannel: qrisChannel().trim(),
    qrisAccount: qrisAccount().trim(),
    qrisHolder: qrisHolder().trim(),
    ewalletChannel: ewalletChannel().trim(),
    ewalletAccount: ewalletAccount().trim(),
    ewalletHolder: ewalletHolder().trim(),
    transferNote: transferNote().trim(),
    footerNote: footerNote().trim(),
    signerName: signerName().trim(),
    signerTitle: signerTitle().trim(),
  }));

  const previewBankInfo = createMemo(() =>
    resolvePaymentInstruction(paymentChannelTab(), draftInvoice()),
  );

  const sampleInvoiceNumber = createMemo(() => {
    const year = new Date().getFullYear();
    return `${draftInvoice().invoicePrefix}-${year}-001`;
  });

  const totalDatabaseEntries = createMemo(
    () =>
      settingsStats().posts +
      settingsStats().orders +
      settingsStats().services +
      settingsStats().tags +
      settingsStats().mediaTotal,
  );

  const handleSaveInvoice = async (e: Event) => {
    e.preventDefault();
    if (savingInvoice()) return;
    if (studioName().trim().length < 2) {
      notifyError('Nama studio / usaha minimal 2 karakter.', {
        title: 'Validasi Pengaturan Invoice',
      });
      return;
    }

    setSavingInvoice(true);
    try {
      const res = await updateInvoiceSettingsApi(draftInvoice());
      applySettingsPayload(res);
      hydrateFormsFromStore();
      notifySuccess(
        'Pengaturan invoice disimpan dan langsung diterapkan pada pratinjau, cetak, serta unduhan PDF.',
        { title: 'Pengaturan Invoice Disimpan' },
      );
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan Invoice' });
    } finally {
      setSavingInvoice(false);
    }
  };

  const handleSaveCloudflare = async (e: Event) => {
    e.preventDefault();
    if (savingCloudflare()) return;
    setSavingCloudflare(true);
    try {
      const res = await updateCloudflareSettingsApi({
        accountId: cfAccountId().trim(),
        databaseName: cfDatabaseName().trim() || 'mydashboard-db',
        databaseId: cfDatabaseId().trim(),
        includeTrashInBackup: cfIncludeTrash(),
        backupNote: cfBackupNote().trim(),
      });
      applySettingsPayload(res);
      hydrateFormsFromStore();
      notifySuccess('Metadata dan preferensi backup Cloudflare D1 berhasil disimpan.', {
        title: 'Pengaturan Cloudflare Disimpan',
      });
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan Pengaturan Cloudflare' });
    } finally {
      setSavingCloudflare(false);
    }
  };

  const handleExportDatabase = async (format: 'json' | 'sql') => {
    if (exportingFormat()) return;
    setExportingFormat(format);
    try {
      const filename = await downloadDatabaseBackupApi(format, cfIncludeTrash());
      notifySuccess(`File backup "${filename}" berhasil diunduh.`, {
        title: format === 'sql' ? 'Dump SQL D1 Diunduh' : 'Backup JSON Diunduh',
      });
      void refreshSettings(true);
    } catch (err) {
      notifyError(err, { title: 'Gagal Mengekspor Database' });
    } finally {
      setExportingFormat(null);
    }
  };

  const handlePickRestoreFile = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        exportedAt?: string;
        posts?: unknown[];
        services?: unknown[];
        orders?: unknown[];
        tags?: unknown[];
        media?: unknown[];
      };

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !Array.isArray(parsed.posts) ||
        !Array.isArray(parsed.services) ||
        !Array.isArray(parsed.orders) ||
        !Array.isArray(parsed.tags) ||
        !Array.isArray(parsed.media)
      ) {
        notifyError(
          'File tidak dikenali. Pilih file hasil "Unduh Backup JSON" dari MyDashboard.',
          { title: 'Format Backup Tidak Valid' },
        );
        return;
      }

      setPendingRestore({
        fileName: file.name,
        rawText: text,
        exportedAt: parsed.exportedAt ?? null,
        counts: {
          posts: parsed.posts.length,
          services: parsed.services.length,
          orders: parsed.orders.length,
          tags: parsed.tags.length,
          media: parsed.media.length,
        },
      });
    } catch {
      notifyError('File JSON tidak dapat dibaca atau rusak.', {
        title: 'Gagal Membaca File Backup',
      });
    }
  };

  const confirmRestoreBackup = async () => {
    const target = pendingRestore();
    if (!target || restoring()) return;
    setRestoring(true);
    try {
      const res = await restoreDatabaseBackupApi(target.rawText);
      applySettingsPayload(res);
      hydrateFormsFromStore();
      setPendingRestore(null);
      await props.onRestored();
      notifySuccess(
        `Database berhasil dipulihkan dari "${target.fileName}" dan seluruh data dasbor telah disinkronkan.`,
        { title: 'Pemulihan Database Selesai' },
      );
    } catch (err) {
      notifyError(err, { title: 'Gagal Memulihkan Database' });
    } finally {
      setRestoring(false);
    }
  };

  const handleSaveCloudinary = async (e: Event) => {
    e.preventDefault();
    if (savingCloudinary()) return;
    setSavingCloudinary(true);
    setCloudinaryTestResult(null);
    try {
      const res = await updateCloudinarySettingsApi({
        cloudName: cloudName().trim(),
        apiKey: cloudApiKey().trim(),
        apiSecret: cloudApiSecret().trim() || undefined,
        clearApiSecret: clearSecretFlag(),
        folder: cloudFolder().trim() || 'mydashboard',
        includeManifestInBackup: cloudIncludeManifest(),
      });
      applySettingsPayload(res);
      hydrateFormsFromStore();
      notifySuccess(
        res.runtime.cloudinaryActive
          ? 'Konfigurasi Cloudinary aktif dan langsung digunakan untuk unggahan media baru.'
          : 'Pengaturan Cloudinary disimpan. Unggahan menggunakan penyimpanan lokal hingga kredensial lengkap.',
        { title: 'Pengaturan Cloudinary Disimpan' },
      );
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan Cloudinary' });
    } finally {
      setSavingCloudinary(false);
    }
  };

  const handleTestCloudinary = async () => {
    if (testingCloudinary()) return;
    setTestingCloudinary(true);
    setCloudinaryTestResult(null);
    try {
      const res = await testCloudinarySettingsApi();
      setCloudinaryTestResult({ ok: true, message: res.message });
      notifySuccess(res.message, { title: 'Koneksi Cloudinary Valid' });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memvalidasi kredensial Cloudinary.';
      setCloudinaryTestResult({ ok: false, message: msg });
      notifyError(err, { title: 'Uji Koneksi Gagal' });
    } finally {
      setTestingCloudinary(false);
    }
  };

  const handleExportCloudinaryManifest = async () => {
    if (exportingManifest()) return;
    setExportingManifest(true);
    try {
      const filename = await downloadCloudinaryManifestApi();
      notifySuccess(`Manifest media "${filename}" berhasil diunduh.`, {
        title: 'Backup Manifest Cloudinary Tersimpan',
      });
      void refreshSettings(true);
    } catch (err) {
      notifyError(err, { title: 'Gagal Mengunduh Manifest Cloudinary' });
    } finally {
      setExportingManifest(false);
    }
  };

  const copyCommand = async (key: string, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedKey(key);
      notifySuccess('Perintah CLI berhasil disalin ke clipboard.', {
        title: 'Disalin',
      });
      window.setTimeout(() => {
        if (copiedKey() === key) setCopiedKey(null);
      }, 2200);
    } catch {
      notifyError('Tidak dapat mengakses clipboard browser.', {
        title: 'Gagal Menyalin',
      });
    }
  };

  const effectiveDbName = createMemo(() => cfDatabaseName().trim() || 'mydashboard-db');

  const wranglerCommands = createMemo(() => {
    const db = effectiveDbName();
    return [
      {
        key: 'export',
        label: 'Ekspor snapshot dari Cloudflare D1 Remote',
        cmd: `npx wrangler d1 export ${db} --remote --output=./${db}-remote-backup.sql`,
      },
      {
        key: 'restore',
        label: 'Impor Dump SQL ke Cloudflare D1 Remote',
        cmd: `npx wrangler d1 execute ${db} --remote --file=./${db}-d1-backup.sql`,
      },
      {
        key: 'schema',
        label: 'Terapkan skema tabel terbaru (app_settings)',
        cmd: `npx wrangler d1 execute ${db} --remote --file=./cloudflare/schema.sql`,
      },
    ];
  });

  const tabs: {
    id: SettingsTabId;
    label: string;
    badge: () => string;
  }[] = [
    {
      id: 'invoice',
      label: 'Invoice',
      badge: () => appSettings().invoice.invoicePrefix,
    },
    {
      id: 'cloudflare',
      label: 'Backup Cloudflare D1',
      badge: () => String(totalDatabaseEntries()),
    },
    {
      id: 'cloudinary',
      label: 'Cloudinary',
      badge: () => (settingsRuntime().cloudinaryActive ? 'Aktif' : 'Lokal'),
    },
  ];

  const paymentChannelTabs: { id: OrderItem['paymentMethod']; label: string }[] = [
    { id: 'Transfer Bank', label: 'Transfer Bank' },
    { id: 'QRIS', label: 'QRIS' },
    { id: 'E-Wallet', label: 'E-Wallet' },
  ];

  return (
    <div class="space-y-5">
      {/* Ringkasan Konfigurasi (seragam dengan strip KPI 3 kolom di Dasbor & Pesanan) */}
      <div class="grid grid-cols-1 sm:grid-cols-3 overflow-hidden rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)]">
        <button
          type="button"
          class="relative flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-hover)] cursor-pointer"
          onClick={() => setActiveTab('invoice')}
        >
          <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] dark:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0">
            <BillingCardIcon size={20} class="w-5 h-5 shrink-0" />
          </span>
          <div class="flex flex-col gap-1 min-w-0 max-w-full">
            <span class="text-xs font-medium text-[var(--text-muted)]">Identitas Invoice</span>
            <strong class="text-xl font-bold tracking-tight text-[var(--text-primary)] truncate">
              {appSettings().invoice.studioName}
            </strong>
            <span class="text-xs text-[var(--text-secondary)] truncate">
              Prefix {appSettings().invoice.invoicePrefix} · Bank, QRIS &amp; E-Wallet
            </span>
          </div>
          <Show when={activeTab() === 'invoice'}>
            <span
              class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--brand-primary)]"
              aria-hidden="true"
            />
          </Show>
        </button>

        <button
          type="button"
          class="relative flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-hover)] cursor-pointer"
          onClick={() => setActiveTab('cloudflare')}
        >
          <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] dark:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0">
            <DatabaseIcon size={20} class="w-5 h-5 shrink-0" />
          </span>
          <div class="flex flex-col gap-1 min-w-0 max-w-full">
            <span class="text-xs font-medium text-[var(--text-muted)]">Database Cloudflare D1</span>
            <strong class="text-xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums truncate">
              {totalDatabaseEntries()} entri aktif
            </strong>
            <span class="text-xs text-[var(--text-secondary)] truncate">
              {formatDateTimeId(appSettings().cloudflare.lastBackupAt)}
            </span>
          </div>
          <Show when={activeTab() === 'cloudflare'}>
            <span
              class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--brand-primary)]"
              aria-hidden="true"
            />
          </Show>
        </button>

        <button
          type="button"
          class="relative flex flex-col items-start justify-between text-left gap-3 p-5 transition-colors duration-150 hover:bg-[var(--surface-hover)] cursor-pointer"
          onClick={() => setActiveTab('cloudinary')}
        >
          <span class="w-10 h-10 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] dark:text-[var(--text-primary)] inline-flex items-center justify-center shrink-0">
            <CloudIcon size={20} class="w-5 h-5 shrink-0" />
          </span>
          <div class="flex flex-col gap-1 min-w-0 max-w-full">
            <span class="text-xs font-medium text-[var(--text-muted)]">Penyimpanan Cloudinary</span>
            <strong class="text-xl font-bold tracking-tight text-[var(--text-primary)] truncate">
              {settingsRuntime().cloudinaryActive ? 'Cloudinary Aktif' : 'Fallback Lokal'}
            </strong>
            <span class="text-xs text-[var(--text-secondary)] tabular-nums truncate">
              {settingsStats().mediaCloudinary} Cloudinary · {settingsStats().mediaLocal} lokal
            </span>
          </div>
          <Show when={activeTab() === 'cloudinary'}>
            <span
              class="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-[var(--brand-primary)]"
              aria-hidden="true"
            />
          </Show>
        </button>
      </div>

      {/* Grup Submenu Tab + Konten (seragam dengan Pesanan, Postingan & Tempat Sampah) */}
      <div class="space-y-4">
        <nav
          class="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto overflow-y-hidden"
          aria-label="Kategori pengaturan sistem"
        >
          <For each={tabs}>
            {(tab) => {
              const isActive = () => activeTab() === tab.id;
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
                    {tab.badge()}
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

        <Switch>
          {/* ================= TAB 1: PENGATURAN INVOICE ================= */}
          <Match when={activeTab() === 'invoice'}>
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Kartu Form Invoice Terpadu */}
              <form
                class={`xl:col-span-7 ${cardClass} space-y-5`}
                onSubmit={(e) => void handleSaveInvoice(e)}
                novalidate
              >
                {/* Bagian 1: Identitas Studio */}
                <div class="space-y-4">
                  <div class="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
                    <div>
                      <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                        Identitas Studio &amp; Penomoran
                      </h2>
                      <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                        Ditampilkan otomatis pada pratinjau, cetak A4, dan file PDF invoice klien.
                      </p>
                    </div>
                    <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[11.5px] font-mono font-semibold text-[var(--text-secondary)]">
                      {sampleInvoiceNumber()}
                    </span>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div class="form-field sm:col-span-2">
                      <label for="set-inv-studio">
                        Nama Studio / Usaha <span class="text-red-500">*</span>
                      </label>
                      <input
                        id="set-inv-studio"
                        type="text"
                        class="domain-input"
                        placeholder="Contoh: Rolab Creative Studio"
                        value={studioName()}
                        onInput={(e) => setStudioName(e.currentTarget.value)}
                      />
                    </div>
                    <div class="form-field">
                      <label for="set-inv-prefix">Prefix Nomor Invoice</label>
                      <input
                        id="set-inv-prefix"
                        type="text"
                        class="domain-input font-mono uppercase"
                        maxLength={12}
                        placeholder="INV"
                        value={invoicePrefix()}
                        onInput={(e) =>
                          setInvoicePrefix(
                            e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                          )
                        }
                      />
                    </div>
                  </div>

                  <div class="form-field">
                    <label for="set-inv-tagline">Tagline / Bidang Usaha</label>
                    <input
                      id="set-inv-tagline"
                      type="text"
                      class="domain-input"
                      placeholder="Contoh: Digital Product · Brand Identity · Web Engineering"
                      value={studioTagline()}
                      onInput={(e) => setStudioTagline(e.currentTarget.value)}
                    />
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div class="form-field">
                      <label for="set-inv-address">Alamat Studio</label>
                      <input
                        id="set-inv-address"
                        type="text"
                        class="domain-input"
                        placeholder="Jl. Kemang Raya No. 48, Jakarta Selatan"
                        value={studioAddress()}
                        onInput={(e) => setStudioAddress(e.currentTarget.value)}
                      />
                    </div>
                    <div class="form-field">
                      <label for="set-inv-contact">Kontak (Email · Web · WA)</label>
                      <input
                        id="set-inv-contact"
                        type="text"
                        class="domain-input"
                        placeholder="hello@studio.id · +62 812-xxxx-xxxx"
                        value={studioContact()}
                        onInput={(e) => setStudioContact(e.currentTarget.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* Bagian 2: Kanal Pembayaran dengan Segmented Switcher */}
                <div class="pt-5 border-t border-[var(--border-subtle)] space-y-3.5">
                  <div class="flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                      <h3 class="text-[14px] font-semibold text-[var(--text-primary)]">
                        Kanal &amp; Rekening Pembayaran
                      </h3>
                      <p class="text-[12px] text-[var(--text-secondary)] mt-0.5">
                        Pilih kanal untuk mengatur detail rekening yang tampil di invoice.
                      </p>
                    </div>
                    <div class="inline-flex items-center gap-1 p-1 rounded-[var(--radius-control)] bg-[var(--surface-subtle)]">
                      <For each={paymentChannelTabs}>
                        {(item) => (
                          <button
                            type="button"
                            class={`px-2.5 py-1 rounded-[var(--radius-compact)] text-[12px] font-semibold transition-colors cursor-pointer ${
                              paymentChannelTab() === item.id
                                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                            onClick={() => setPaymentChannelTab(item.id)}
                          >
                            {item.label}
                          </button>
                        )}
                      </For>
                    </div>
                  </div>

                  <div class={`${recessedClass} grid grid-cols-1 sm:grid-cols-3 gap-3`}>
                    <Switch>
                      <Match when={paymentChannelTab() === 'Transfer Bank'}>
                        <div class="form-field">
                          <label for="set-bank-channel">Nama Bank</label>
                          <input
                            id="set-bank-channel"
                            type="text"
                            class="domain-input"
                            placeholder="Bank Central Asia (BCA)"
                            value={bankChannel()}
                            onInput={(e) => setBankChannel(e.currentTarget.value)}
                          />
                        </div>
                        <div class="form-field">
                          <label for="set-bank-account">No. Rekening</label>
                          <input
                            id="set-bank-account"
                            type="text"
                            class="domain-input font-mono"
                            placeholder="8830 4129 00"
                            value={bankAccount()}
                            onInput={(e) => setBankAccount(e.currentTarget.value)}
                          />
                        </div>
                        <div class="form-field">
                          <label for="set-bank-holder">Atas Nama</label>
                          <input
                            id="set-bank-holder"
                            type="text"
                            class="domain-input"
                            placeholder="PT Rolab Kreatif Nusantara"
                            value={bankHolder()}
                            onInput={(e) => setBankHolder(e.currentTarget.value)}
                          />
                        </div>
                      </Match>

                      <Match when={paymentChannelTab() === 'QRIS'}>
                        <div class="form-field">
                          <label for="set-qris-channel">Label QRIS</label>
                          <input
                            id="set-qris-channel"
                            type="text"
                            class="domain-input"
                            placeholder="QRIS Nasional"
                            value={qrisChannel()}
                            onInput={(e) => setQrisChannel(e.currentTarget.value)}
                          />
                        </div>
                        <div class="form-field">
                          <label for="set-qris-account">NMID / ID Merchant</label>
                          <input
                            id="set-qris-account"
                            type="text"
                            class="domain-input font-mono"
                            placeholder="NMID ID102600..."
                            value={qrisAccount()}
                            onInput={(e) => setQrisAccount(e.currentTarget.value)}
                          />
                        </div>
                        <div class="form-field">
                          <label for="set-qris-holder">Nama Merchant</label>
                          <input
                            id="set-qris-holder"
                            type="text"
                            class="domain-input"
                            placeholder="Rolab Creative Studio"
                            value={qrisHolder()}
                            onInput={(e) => setQrisHolder(e.currentTarget.value)}
                          />
                        </div>
                      </Match>

                      <Match when={paymentChannelTab() === 'E-Wallet'}>
                        <div class="form-field">
                          <label for="set-ew-channel">Penyedia</label>
                          <input
                            id="set-ew-channel"
                            type="text"
                            class="domain-input"
                            placeholder="GoPay / OVO / DANA"
                            value={ewalletChannel()}
                            onInput={(e) => setEwalletChannel(e.currentTarget.value)}
                          />
                        </div>
                        <div class="form-field">
                          <label for="set-ew-account">Nomor E-Wallet</label>
                          <input
                            id="set-ew-account"
                            type="text"
                            class="domain-input font-mono"
                            placeholder="0812-8800-4412"
                            value={ewalletAccount()}
                            onInput={(e) => setEwalletAccount(e.currentTarget.value)}
                          />
                        </div>
                        <div class="form-field">
                          <label for="set-ew-holder">Atas Nama</label>
                          <input
                            id="set-ew-holder"
                            type="text"
                            class="domain-input"
                            placeholder="Rolab Creative Studio"
                            value={ewalletHolder()}
                            onInput={(e) => setEwalletHolder(e.currentTarget.value)}
                          />
                        </div>
                      </Match>
                    </Switch>
                  </div>
                </div>

                {/* Bagian 3: Catatan & Otorisasi */}
                <div class="pt-5 border-t border-[var(--border-subtle)] space-y-3.5">
                  <div>
                    <h3 class="text-[14px] font-semibold text-[var(--text-primary)]">
                      Catatan &amp; Otorisasi Dokumen
                    </h3>
                    <p class="text-[12px] text-[var(--text-secondary)] mt-0.5">
                      Ketentuan serah terima, catatan kaki, dan penandatangan di bagian bawah invoice.
                    </p>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div class="form-field">
                      <label for="set-inv-transfer-note">Catatan Ketentuan Transfer</label>
                      <textarea
                        id="set-inv-transfer-note"
                        rows={2}
                        class="domain-input !h-auto py-2.5 resize-y"
                        placeholder="Hak penggunaan penuh diserahkan setelah pelunasan 100%."
                        value={transferNote()}
                        onInput={(e) => setTransferNote(e.currentTarget.value)}
                      />
                    </div>
                    <div class="form-field">
                      <label for="set-inv-footer-note">Catatan Penutup (Footer)</label>
                      <textarea
                        id="set-inv-footer-note"
                        rows={2}
                        class="domain-input !h-auto py-2.5 resize-y"
                        placeholder="Terima kasih atas kolaborasi kreatif Anda bersama kami."
                        value={footerNote()}
                        onInput={(e) => setFooterNote(e.currentTarget.value)}
                      />
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div class="form-field">
                      <label for="set-inv-signer-name">Nama Penandatangan</label>
                      <input
                        id="set-inv-signer-name"
                        type="text"
                        class="domain-input"
                        placeholder="Rolab Creative Studio"
                        value={signerName()}
                        onInput={(e) => setSignerName(e.currentTarget.value)}
                      />
                    </div>
                    <div class="form-field">
                      <label for="set-inv-signer-title">Jabatan Penandatangan</label>
                      <input
                        id="set-inv-signer-title"
                        type="text"
                        class="domain-input"
                        placeholder="Account & Finance Director"
                        value={signerTitle()}
                        onInput={(e) => setSignerTitle(e.currentTarget.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* Footer Aksi */}
                <div class="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    class="subview-back-btn"
                    disabled={savingInvoice()}
                    onClick={hydrateFormsFromStore}
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    class="btn-primary"
                    disabled={savingInvoice()}
                  >
                    <CheckIcon size={15} />
                    <span>{savingInvoice() ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
                  </button>
                </div>
              </form>

              {/* Kartu Pratinjau Langsung Invoice */}
              <aside class="xl:col-span-5 xl:sticky xl:top-6">
                <section class={`${cardClass} space-y-4`}>
                  <div class="flex items-start justify-between gap-2 pb-3.5 border-b border-[var(--border-subtle)]">
                    <div>
                      <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                        Pratinjau Langsung
                      </h2>
                      <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                        Menampilkan kanal {paymentChannelTab()} secara real-time.
                      </p>
                    </div>
                    <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300 shrink-0">
                      A4
                    </span>
                  </div>

                  {/* Lembar Mini A4 (berwarna putih → diberi border tegas) */}
                  <div class="rounded-[var(--radius-panel)] border border-zinc-200 dark:border-zinc-700/60 bg-white text-zinc-900 p-5 space-y-5 shadow-xs">
                    <div class="flex items-start justify-between gap-3">
                      <div class="space-y-2 min-w-0">
                        <div class="flex items-center gap-2.5">
                          <img
                            src={rolabLogo}
                            alt={draftInvoice().studioName}
                            width={28}
                            height={28}
                            class="w-7 h-7 rounded-md object-contain shrink-0"
                          />
                          <div class="min-w-0">
                            <div class="text-[13.5px] font-bold text-zinc-950 truncate">
                              {draftInvoice().studioName}
                            </div>
                            <Show when={draftInvoice().studioTagline}>
                              <div class="text-[10px] text-zinc-500 truncate">
                                {draftInvoice().studioTagline}
                              </div>
                            </Show>
                          </div>
                        </div>
                        <div class="text-[10px] leading-relaxed text-zinc-500 space-y-0.5">
                          <Show when={draftInvoice().studioAddress}>
                            <div>{draftInvoice().studioAddress}</div>
                          </Show>
                          <Show when={draftInvoice().studioContact}>
                            <div>{draftInvoice().studioContact}</div>
                          </Show>
                        </div>
                      </div>

                      <div class="text-right shrink-0 space-y-1">
                        <div class="text-[18px] font-bold tracking-[-0.03em] text-zinc-950 leading-none">
                          INVOICE
                        </div>
                        <div class="font-mono text-[10.5px] font-semibold text-zinc-700">
                          {sampleInvoiceNumber()}
                        </div>
                      </div>
                    </div>

                    {/* Instruksi Pembayaran Mini */}
                    <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 space-y-2">
                      <div class="text-[9.5px] font-bold uppercase tracking-[0.12em] text-zinc-500">
                        Instruksi Pembayaran · {paymentChannelTab()}
                      </div>
                      <div class="space-y-0.5">
                        <div class="text-[11.5px] font-semibold text-zinc-900">
                          {previewBankInfo().channel}
                        </div>
                        <div class="font-mono text-[12.5px] font-bold text-zinc-950">
                          {previewBankInfo().account}
                        </div>
                        <div class="text-[11px] text-zinc-600">
                          a.n. {previewBankInfo().holder}
                        </div>
                      </div>
                      <Show when={draftInvoice().transferNote}>
                        <div class="pt-2 border-t border-zinc-200/80 text-[10px] leading-relaxed text-zinc-500">
                          {draftInvoice().transferNote}
                        </div>
                      </Show>
                    </div>

                    {/* Footer & Otorisasi Mini */}
                    <div class="pt-3 border-t border-zinc-200 flex items-end justify-between gap-4">
                      <p class="text-[10.5px] text-zinc-600 m-0 leading-relaxed max-w-[60%]">
                        {draftInvoice().footerNote ||
                          'Terima kasih atas kerja sama Anda bersama kami.'}
                      </p>
                      <div class="text-right shrink-0">
                        <div class="text-[11px] font-bold text-zinc-900">
                          {draftInvoice().signerName || draftInvoice().studioName}
                        </div>
                        <Show when={draftInvoice().signerTitle}>
                          <div class="text-[10px] text-zinc-500">
                            {draftInvoice().signerTitle}
                          </div>
                        </Show>
                      </div>
                    </div>
                  </div>
                </section>
              </aside>
            </div>
          </Match>

          {/* ================= TAB 2: BACKUP DATABASE CLOUDFLARE D1 ================= */}
          <Match when={activeTab() === 'cloudflare'}>
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Kiri: Konfigurasi Target & Ringkasan Tabel */}
              <form
                class={`xl:col-span-7 ${cardClass} space-y-5`}
                onSubmit={(e) => void handleSaveCloudflare(e)}
                novalidate
              >
                <div class="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
                  <div>
                    <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                      Konfigurasi Target Cloudflare D1
                    </h2>
                    <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                      Digunakan untuk penamaan arsip ekspor serta perintah Wrangler CLI otomatis.
                    </p>
                  </div>
                  <button
                    type="button"
                    class="btn-icon-square"
                    aria-label="Segarkan statistik database"
                    data-tooltip="Segarkan statistik database"
                    disabled={loading()}
                    onClick={() => void refreshSettings(false)}
                  >
                    <RefreshIcon size={15} class={loading() ? 'animate-spin' : ''} />
                  </button>
                </div>

                {/* Strip Statistik Tabel Ringkas */}
                <div class="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  <For
                    each={[
                      { label: 'Postingan', value: () => settingsStats().posts },
                      { label: 'Pesanan', value: () => settingsStats().orders },
                      { label: 'Produk/Jasa', value: () => settingsStats().services },
                      { label: 'Kategori', value: () => settingsStats().tags },
                      { label: 'Media', value: () => settingsStats().mediaTotal },
                      { label: 'Sampah', value: () => settingsStats().trashTotal },
                    ]}
                  >
                    {(stat) => (
                      <div class="rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-3 py-2.5 flex flex-col gap-0.5">
                        <span class="text-[11px] font-medium text-[var(--text-muted)] truncate">
                          {stat.label}
                        </span>
                        <strong class="text-[17px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                          {stat.value()}
                        </strong>
                      </div>
                    )}
                  </For>
                </div>

                {/* Input Metadata D1 */}
                <div class="space-y-3.5">
                  <div class="form-field">
                    <label for="set-cf-dbname">Nama Database D1</label>
                    <input
                      id="set-cf-dbname"
                      type="text"
                      class="domain-input font-mono text-[13px]"
                      placeholder="mydashboard-db"
                      value={cfDatabaseName()}
                      onInput={(e) => setCfDatabaseName(e.currentTarget.value)}
                    />
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div class="form-field">
                      <label for="set-cf-account">Cloudflare Account ID</label>
                      <input
                        id="set-cf-account"
                        type="text"
                        class="domain-input font-mono text-[12.5px]"
                        placeholder="Opsional, 32 karakter hex"
                        value={cfAccountId()}
                        onInput={(e) => setCfAccountId(e.currentTarget.value)}
                      />
                    </div>
                    <div class="form-field">
                      <label for="set-cf-dbid">D1 Database ID (UUID)</label>
                      <input
                        id="set-cf-dbid"
                        type="text"
                        class="domain-input font-mono text-[12.5px]"
                        placeholder="Opsional, dari wrangler.toml"
                        value={cfDatabaseId()}
                        onInput={(e) => setCfDatabaseId(e.currentTarget.value)}
                      />
                    </div>
                  </div>

                  {/* Toggle Switch (seragam dengan AccountSettingsView) */}
                  <div class="flex items-center justify-between gap-4 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-4 py-3.5">
                    <div class="space-y-0.5">
                      <div class="text-[13px] font-semibold text-[var(--text-primary)]">
                        Sertakan item di Tempat Sampah
                      </div>
                      <div class="text-xs text-[var(--text-secondary)]">
                        Menjaga data soft-deleted ikut tersimpan dalam file ekspor backup.
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cfIncludeTrash()}
                      class={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        cfIncludeTrash()
                          ? 'bg-[var(--brand-primary)]'
                          : 'bg-gray-300 dark:bg-zinc-700'
                      }`}
                      onClick={() => setCfIncludeTrash((prev) => !prev)}
                    >
                      <span
                        class={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          cfIncludeTrash() ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div class="form-field">
                    <label for="set-cf-note">Catatan Jadwal / SOP Backup</label>
                    <textarea
                      id="set-cf-note"
                      rows={2}
                      class="domain-input !h-auto py-2.5 resize-y"
                      placeholder="Contoh: Backup rutin mingguan sebelum deploy Worker."
                      value={cfBackupNote()}
                      onInput={(e) => setCfBackupNote(e.currentTarget.value)}
                    />
                  </div>
                </div>

                <div class="pt-4 border-t border-[var(--border-subtle)] flex justify-end">
                  <button
                    type="submit"
                    class="btn-primary"
                    disabled={savingCloudflare()}
                  >
                    <CheckIcon size={15} />
                    <span>{savingCloudflare() ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
                  </button>
                </div>
              </form>

              {/* Kanan: Aksi Backup / Restore & Wrangler CLI */}
              <div class="xl:col-span-5 space-y-5">
                <section class={`${cardClass} space-y-4`}>
                  <div class="pb-3.5 border-b border-[var(--border-subtle)]">
                    <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                      Ekspor &amp; Pemulihan Instan
                    </h2>
                    <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                      Unduh arsip database atau pulihkan seluruh data CMS dalam satu klik.
                    </p>
                  </div>

                  <div class="space-y-3">
                    {/* Snapshot JSON */}
                    <div class={`${recessedClass} space-y-3`}>
                      <div class="space-y-0.5">
                        <div class="text-[13.5px] font-semibold text-[var(--text-primary)]">
                          Backup Snapshot JSON
                        </div>
                        <p class="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                          Menyimpan seluruh tabel &amp; pengaturan aman (tanpa API secret). Siap dipulihkan kapan saja.
                        </p>
                      </div>
                      <button
                        type="button"
                        class="btn-primary w-full"
                        disabled={exportingFormat() !== null}
                        onClick={() => void handleExportDatabase('json')}
                      >
                        <DownloadIcon size={15} />
                        <span>
                          {exportingFormat() === 'json'
                            ? 'Menyiapkan JSON...'
                            : 'Unduh Backup (.json)'}
                        </span>
                      </button>
                    </div>

                    {/* Dump SQL Cloudflare D1 */}
                    <div class={`${recessedClass} space-y-3`}>
                      <div class="space-y-0.5">
                        <div class="text-[13.5px] font-semibold text-[var(--text-primary)]">
                          Dump SQL Cloudflare D1
                        </div>
                        <p class="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                          Skrip SQLite <code class="font-mono text-[11px]">INSERT OR REPLACE</code> siap dijalankan lewat <code class="font-mono text-[11px]">wrangler d1 execute</code>.
                        </p>
                      </div>
                      <button
                        type="button"
                        class="subview-back-btn w-full"
                        disabled={exportingFormat() !== null}
                        onClick={() => void handleExportDatabase('sql')}
                      >
                        <DownloadIcon size={15} />
                        <span>
                          {exportingFormat() === 'sql'
                            ? 'Membuat Dump SQL...'
                            : 'Unduh Dump SQL (.sql)'}
                        </span>
                      </button>
                    </div>

                    {/* Pulihkan dari JSON */}
                    <div class={`${recessedClass} space-y-3`}>
                      <div class="space-y-0.5">
                        <div class="text-[13.5px] font-semibold text-[var(--text-primary)]">
                          Pulihkan dari File JSON
                        </div>
                        <p class="text-xs text-[var(--text-secondary)] m-0 leading-relaxed">
                          Mengembalikan postingan, pesanan, produk / jasa, kategori, dan media dari arsip backup.
                        </p>
                      </div>
                      <input
                        ref={restoreInputRef}
                        type="file"
                        accept="application/json,.json"
                        class="hidden"
                        onChange={(e) => void handlePickRestoreFile(e)}
                      />
                      <button
                        type="button"
                        class="subview-back-btn w-full"
                        disabled={restoring()}
                        onClick={() => restoreInputRef?.click()}
                      >
                        <UploadIcon size={15} />
                        <span>{restoring() ? 'Memulihkan...' : 'Pilih File Backup (.json)'}</span>
                      </button>
                    </div>
                  </div>
                </section>

                {/* Perintah Wrangler CLI */}
                <section class={`${cardClass} space-y-4`}>
                  <div class="pb-3.5 border-b border-[var(--border-subtle)]">
                    <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                      Perintah Wrangler CLI
                    </h2>
                    <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                      Salin untuk sinkronisasi langsung dengan Cloudflare D1 produksi.
                    </p>
                  </div>

                  <div class="space-y-2.5">
                    <For each={wranglerCommands()}>
                      {(item) => (
                        <div class={`${recessedClass} space-y-2`}>
                          <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-medium text-[var(--text-secondary)]">
                              {item.label}
                            </span>
                            <button
                              type="button"
                              class="icon-action-btn !w-7 !h-7"
                              aria-label={`Salin perintah ${item.label}`}
                              data-tooltip={copiedKey() === item.key ? 'Tersalin' : 'Salin perintah'}
                              onClick={() => void copyCommand(item.key, item.cmd)}
                            >
                              <Show
                                when={copiedKey() === item.key}
                                fallback={<CopyIcon size={14} />}
                              >
                                <CheckIcon size={14} class="text-emerald-600 dark:text-emerald-400" />
                              </Show>
                            </button>
                          </div>
                          <pre class="m-0 font-mono text-[11.5px] leading-relaxed text-[var(--text-primary)] overflow-x-auto whitespace-pre-wrap break-all">
                            <code>{item.cmd}</code>
                          </pre>
                        </div>
                      )}
                    </For>
                  </div>
                </section>
              </div>
            </div>
          </Match>

          {/* ================= TAB 3: PENGATURAN & BACKUP CLOUDINARY ================= */}
          <Match when={activeTab() === 'cloudinary'}>
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Kiri: Form Kredensial Cloudinary */}
              <form
                class={`xl:col-span-7 ${cardClass} space-y-5`}
                onSubmit={(e) => void handleSaveCloudinary(e)}
                novalidate
              >
                <div class="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
                  <div>
                    <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                      Kredensial &amp; Folder Cloudinary
                    </h2>
                    <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                      Direct signed upload (SHA-1) dengan optimasi otomatis <code class="font-mono text-[11.5px]">f_auto, q_auto</code>.
                    </p>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span
                      class={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${
                        settingsRuntime().cloudinaryActive
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                      }`}
                    >
                      <span
                        class={`w-1.5 h-1.5 rounded-full ${
                          settingsRuntime().cloudinaryActive ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      {settingsRuntime().cloudinaryActive ? 'Aktif' : 'Lokal'}
                    </span>
                    <Show when={appSettings().cloudinary.configuredViaEnv}>
                      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300">
                        .env
                      </span>
                    </Show>
                  </div>
                </div>

                <div class="space-y-3.5">
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div class="form-field">
                      <label for="set-cld-name">Cloud Name</label>
                      <input
                        id="set-cld-name"
                        type="text"
                        class="domain-input font-mono text-[13px]"
                        placeholder="Contoh: dxyz123abc"
                        value={cloudName()}
                        onInput={(e) => setCloudName(e.currentTarget.value)}
                      />
                    </div>
                    <div class="form-field">
                      <label for="set-cld-folder">Folder Unggahan</label>
                      <input
                        id="set-cld-folder"
                        type="text"
                        class="domain-input font-mono text-[13px]"
                        placeholder="mydashboard"
                        value={cloudFolder()}
                        onInput={(e) => setCloudFolder(e.currentTarget.value)}
                      />
                    </div>
                  </div>

                  <div class="form-field">
                    <label for="set-cld-key">API Key</label>
                    <input
                      id="set-cld-key"
                      type="text"
                      class="domain-input font-mono text-[13px]"
                      placeholder="Contoh: 123456789012345"
                      value={cloudApiKey()}
                      onInput={(e) => setCloudApiKey(e.currentTarget.value)}
                    />
                  </div>

                  <div class="form-field">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <label for="set-cld-secret">API Secret</label>
                      <Show when={appSettings().cloudinary.hasApiSecret && !clearSecretFlag()}>
                        <span class="text-[11.5px] font-mono text-emerald-600 dark:text-emerald-400">
                          Tersimpan ({appSettings().cloudinary.apiSecretHint})
                        </span>
                      </Show>
                    </div>
                    <div class="relative flex items-center">
                      <input
                        id="set-cld-secret"
                        type={showSecret() ? 'text' : 'password'}
                        class="domain-input !pr-10 font-mono text-[13px]"
                        placeholder={
                          appSettings().cloudinary.hasApiSecret
                            ? 'Kosongkan untuk tetap memakai API Secret tersimpan'
                            : 'Masukkan API Secret Cloudinary'
                        }
                        value={cloudApiSecret()}
                        onInput={(e) => {
                          setCloudApiSecret(e.currentTarget.value);
                          if (e.currentTarget.value.trim()) setClearSecretFlag(false);
                        }}
                      />
                      <button
                        type="button"
                        class="absolute right-2.5 p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                        aria-label={showSecret() ? 'Sembunyikan API Secret' : 'Tampilkan API Secret'}
                        onClick={() => setShowSecret((prev) => !prev)}
                      >
                        <EyeIcon size={16} />
                      </button>
                    </div>
                    <Show
                      when={
                        appSettings().cloudinary.hasApiSecret &&
                        !appSettings().cloudinary.configuredViaEnv
                      }
                    >
                      <button
                        type="button"
                        class="mt-1.5 self-start text-xs font-medium text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                        onClick={() => setClearSecretFlag((prev) => !prev)}
                      >
                        {clearSecretFlag()
                          ? '✓ API Secret akan dihapus saat disimpan (klik untuk batal)'
                          : 'Hapus API Secret tersimpan'}
                      </button>
                    </Show>
                  </div>

                  {/* Toggle Switch (seragam dengan AccountSettingsView) */}
                  <div class="flex items-center justify-between gap-4 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-4 py-3.5">
                    <div class="space-y-0.5">
                      <div class="text-[13px] font-semibold text-[var(--text-primary)]">
                        Sertakan metadata folder di arsip backup
                      </div>
                      <div class="text-xs text-[var(--text-secondary)]">
                        Memudahkan pemulihan struktur folder media saat pindah server baru.
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={cloudIncludeManifest()}
                      class={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        cloudIncludeManifest()
                          ? 'bg-[var(--brand-primary)]'
                          : 'bg-gray-300 dark:bg-zinc-700'
                      }`}
                      onClick={() => setCloudIncludeManifest((prev) => !prev)}
                    >
                      <span
                        class={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                          cloudIncludeManifest() ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <Show when={cloudinaryTestResult()}>
                    {(res) => (
                      <div
                        role="status"
                        class={`rounded-[var(--radius-control)] px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
                          res().ok
                            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                        }`}
                      >
                        {res().message}
                      </div>
                    )}
                  </Show>
                </div>

                <div class="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
                  <button
                    type="button"
                    class="subview-back-btn"
                    disabled={testingCloudinary() || savingCloudinary()}
                    onClick={() => void handleTestCloudinary()}
                  >
                    <CloudIcon size={15} />
                    <span>{testingCloudinary() ? 'Menguji...' : 'Uji Koneksi'}</span>
                  </button>
                  <button
                    type="submit"
                    class="btn-primary"
                    disabled={savingCloudinary()}
                  >
                    <CheckIcon size={15} />
                    <span>{savingCloudinary() ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
                  </button>
                </div>
              </form>

              {/* Kanan: Backup Manifest Media Cloudinary */}
              <section class={`xl:col-span-5 ${cardClass} space-y-4`}>
                <div class="pb-3.5 border-b border-[var(--border-subtle)]">
                  <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                    Backup Manifest Media
                  </h2>
                  <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    Ekspor inventaris URL CDN, <code class="font-mono text-[11.5px]">public_id</code>, dan metadata aset media untuk audit atau migrasi akun.
                  </p>
                </div>

                <div class={`${recessedClass} space-y-2.5 text-[12.5px]`}>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[var(--text-muted)]">Cloud Name</span>
                    <span class="font-mono font-semibold text-[var(--text-primary)]">
                      {appSettings().cloudinary.cloudName || 'Belum diatur'}
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[var(--text-muted)]">Folder tujuan</span>
                    <span class="font-mono font-semibold text-[var(--text-primary)]">
                      /{appSettings().cloudinary.folder || 'mydashboard'}
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[var(--text-muted)]">Aset Cloudinary / Lokal</span>
                    <span class="font-semibold text-[var(--text-primary)] tabular-nums">
                      {settingsStats().mediaCloudinary} / {settingsStats().mediaLocal}
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[var(--text-muted)]">Backup terakhir</span>
                    <span class="font-medium text-[var(--text-primary)]">
                      {formatDateTimeId(appSettings().cloudinary.lastBackupAt)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  class="btn-primary w-full"
                  disabled={exportingManifest()}
                  onClick={() => void handleExportCloudinaryManifest()}
                >
                  <DownloadIcon size={15} />
                  <span>
                    {exportingManifest()
                      ? 'Menyiapkan Manifest...'
                      : 'Unduh Manifest Cloudinary (.json)'}
                  </span>
                </button>

                <p class="text-xs text-[var(--text-muted)] leading-relaxed m-0">
                  Simpan manifest media bersama arsip Backup Cloudflare D1 agar seluruh tautan gambar artikel dan galeri tetap terdokumentasi rapi.
                </p>
              </section>
            </div>
          </Match>
        </Switch>
      </div>

      {/* Modal Konfirmasi Pulihkan Database */}
      <ConfirmModal
        open={Boolean(pendingRestore())}
        title="Pulihkan database dari backup?"
        description={
          <Show when={pendingRestore()}>
            {(info) => (
              <div class="space-y-2">
                <p class="m-0">
                  Data dari file{' '}
                  <strong class="font-semibold text-[var(--text-primary)] break-all">
                    {info().fileName}
                  </strong>{' '}
                  akan menggantikan data CMS saat ini:
                </p>
                <div class="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                  {info().counts.posts} postingan · {info().counts.orders} pesanan ·{' '}
                  {info().counts.services} produk / jasa · {info().counts.tags} kategori ·{' '}
                  {info().counts.media} media
                </div>
              </div>
            )}
          </Show>
        }
        warningText="Disarankan mengunduh Backup JSON kondisi saat ini terlebih dahulu sebelum memulihkan."
        confirmLabel="Ya, Pulihkan Sekarang"
        busyLabel="Memulihkan Database..."
        busy={restoring()}
        onConfirm={() => void confirmRestoreBackup()}
        onCancel={() => setPendingRestore(null)}
      />
    </div>
  );
};
