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
  'bg-[var(--surface-card)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 sm:p-6';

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
  const [previewMethod, setPreviewMethod] = createSignal<OrderItem['paymentMethod']>('Transfer Bank');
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
    resolvePaymentInstruction(previewMethod(), draftInvoice()),
  );

  const sampleInvoiceNumber = createMemo(() => {
    const year = new Date().getFullYear();
    return `${draftInvoice().invoicePrefix}-${year}-001`;
  });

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
        label: 'Ekspor snapshot SQL langsung dari Cloudflare D1 Remote',
        cmd: `npx wrangler d1 export ${db} --remote --output=./${db}-remote-backup.sql`,
      },
      {
        key: 'restore',
        label: 'Impor file Dump SQL hasil unduhan ke Cloudflare D1 Remote',
        cmd: `npx wrangler d1 execute ${db} --remote --file=./${db}-d1-backup.sql`,
      },
      {
        key: 'schema',
        label: 'Terapkan skema tabel terbaru (termasuk app_settings)',
        cmd: `npx wrangler d1 execute ${db} --remote --file=./cloudflare/schema.sql`,
      },
    ];
  });

  const tabs: {
    id: SettingsTabId;
    label: string;
    icon: () => ReturnType<Component>;
    badge?: () => string;
  }[] = [
    {
      id: 'invoice',
      label: 'Invoice',
      icon: () => <BillingCardIcon size={16} />,
      badge: () => appSettings().invoice.invoicePrefix,
    },
    {
      id: 'cloudflare',
      label: 'Backup Cloudflare D1',
      icon: () => <DatabaseIcon size={16} />,
      badge: () =>
        String(
          settingsStats().posts +
            settingsStats().orders +
            settingsStats().services +
            settingsStats().tags,
        ),
    },
    {
      id: 'cloudinary',
      label: 'Cloudinary',
      icon: () => <CloudIcon size={16} />,
      badge: () => (settingsRuntime().cloudinaryActive ? 'Aktif' : 'Lokal'),
    },
  ];

  return (
    <div class="space-y-5">
      {/* Submenu Tab Bar (seragam dengan Pesanan & Tempat Sampah) */}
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
                <span class={isActive() ? 'text-[var(--brand-primary)]' : 'text-[var(--text-muted)]'}>
                  {tab.icon()}
                </span>
                <span>{tab.label}</span>
                <Show when={tab.badge}>
                  {(badgeFn) => (
                    <span
                      class={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums ${
                        isActive()
                          ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300'
                          : 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                      }`}
                    >
                      {badgeFn()()}
                    </span>
                  )}
                </Show>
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
            {/* Kolom Form Pengaturan Invoice */}
            <form
              class="xl:col-span-7 space-y-5"
              onSubmit={(e) => void handleSaveInvoice(e)}
              novalidate
            >
              {/* Identitas Studio & Penomoran */}
              <section class={`${cardClass} space-y-4`}>
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                      Identitas Studio &amp; Penomoran Invoice
                    </h2>
                    <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                      Ditampilkan pada kop surat, file cetak A4, dan PDF invoice klien.
                    </p>
                  </div>
                  <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-[11.5px] font-mono font-semibold text-[var(--text-secondary)]">
                    Contoh: {sampleInvoiceNumber()}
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
                    <label for="set-inv-address">Alamat Lengkap</label>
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
              </section>

              {/* Rekening & Instruksi Pembayaran */}
              <section class={`${cardClass} space-y-4`}>
                <div>
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Kanal &amp; Rekening Pembayaran
                  </h2>
                  <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    Otomatis menyesuaikan metode pembayaran yang dipilih pada setiap pesanan.
                  </p>
                </div>

                <div class="space-y-3">
                  {/* Transfer Bank */}
                  <div class={`${recessedClass} space-y-3`}>
                    <div class="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Transfer Bank
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    </div>
                  </div>

                  {/* QRIS */}
                  <div class={`${recessedClass} space-y-3`}>
                    <div class="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      QRIS
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    </div>
                  </div>

                  {/* E-Wallet */}
                  <div class={`${recessedClass} space-y-3`}>
                    <div class="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      E-Wallet
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    </div>
                  </div>
                </div>
              </section>

              {/* Catatan & Otorisasi */}
              <section class={`${cardClass} space-y-4`}>
                <div>
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Catatan &amp; Otorisasi Dokumen
                  </h2>
                  <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    Ketentuan serah terima, pesan penutup, dan identitas penandatangan invoice.
                  </p>
                </div>

                <div class="form-field">
                  <label for="set-inv-transfer-note">Catatan Ketentuan Transfer</label>
                  <textarea
                    id="set-inv-transfer-note"
                    rows={2}
                    class="domain-input !h-auto py-2.5 resize-y"
                    placeholder="Contoh: Hak penggunaan penuh & file sumber final diserahkan setelah pelunasan 100%."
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
                    placeholder="Contoh: Terima kasih atas kolaborasi kreatif Anda bersama kami."
                    value={footerNote()}
                    onInput={(e) => setFooterNote(e.currentTarget.value)}
                  />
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

                <div class="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    class="subview-back-btn"
                    disabled={savingInvoice()}
                    onClick={hydrateFormsFromStore}
                  >
                    Batal Perubahan
                  </button>
                  <button
                    type="submit"
                    class="btn-primary"
                    disabled={savingInvoice()}
                  >
                    <CheckIcon size={15} />
                    <span>{savingInvoice() ? 'Menyimpan...' : 'Simpan Pengaturan Invoice'}</span>
                  </button>
                </div>
              </section>
            </form>

            {/* Kolom Pratinjau Langsung Invoice */}
            <aside class="xl:col-span-5 xl:sticky xl:top-6 space-y-4">
              <section class={`${cardClass} space-y-4`}>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                      Pratinjau Langsung Invoice
                    </h2>
                    <p class="text-[12px] text-[var(--text-muted)]">
                      Perubahan langsung terlihat sebelum disimpan
                    </p>
                  </div>
                  <div class="inline-flex items-center gap-1 p-1 rounded-[var(--radius-control)] bg-[var(--surface-subtle)]">
                    <For
                      each={
                        [
                          { id: 'Transfer Bank', label: 'Bank' },
                          { id: 'QRIS', label: 'QRIS' },
                          { id: 'E-Wallet', label: 'E-Wallet' },
                        ] as { id: OrderItem['paymentMethod']; label: string }[]
                      }
                    >
                      {(item) => (
                        <button
                          type="button"
                          class={`px-2.5 py-1 rounded-[var(--radius-compact)] text-[11.5px] font-semibold transition-colors cursor-pointer ${
                            previewMethod() === item.id
                              ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                          onClick={() => setPreviewMethod(item.id)}
                        >
                          {item.label}
                        </button>
                      )}
                    </For>
                  </div>
                </div>

                {/* Lembar Mini A4 (berwarna putih → diberi border agar tetap tegas di tema terang) */}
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
                      Instruksi Pembayaran · {previewMethod()}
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
          <div class="space-y-5">
            {/* Ringkasan Tabel Database */}
            <section class={`${cardClass} space-y-4`}>
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Status &amp; Ringkasan Database Cloudflare D1
                  </h2>
                  <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    Backup terakhir:{' '}
                    <span class="font-medium text-[var(--text-primary)]">
                      {formatDateTimeId(appSettings().cloudflare.lastBackupAt)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  class="subview-back-btn"
                  disabled={loading()}
                  onClick={() => void refreshSettings(false)}
                >
                  <RefreshIcon size={14} class={loading() ? 'animate-spin' : ''} />
                  <span>Segarkan</span>
                </button>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <For
                  each={[
                    { label: 'Postingan', value: () => settingsStats().posts },
                    { label: 'Pesanan', value: () => settingsStats().orders },
                    { label: 'Produk / Jasa', value: () => settingsStats().services },
                    { label: 'Kategori', value: () => settingsStats().tags },
                    { label: 'Media Aktif', value: () => settingsStats().mediaTotal },
                    { label: 'Di Sampah', value: () => settingsStats().trashTotal },
                  ]}
                >
                  {(stat) => (
                    <div class="rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-3.5 py-3 flex flex-col gap-0.5">
                      <span class="text-[11.5px] font-medium text-[var(--text-muted)]">
                        {stat.label}
                      </span>
                      <strong class="text-[20px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                        {stat.value()}
                      </strong>
                    </div>
                  )}
                </For>
              </div>
            </section>

            {/* Aksi Backup & Pemulihan 1-Klik */}
            <section class={`${cardClass} space-y-4`}>
              <div>
                <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                  Ekspor Backup &amp; Pemulihan Database
                </h2>
                <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                  Unduh salinan penuh untuk arsip lokal, migrasi ke Cloudflare D1, atau pulihkan data secara instan.
                </p>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {/* 1. Unduh JSON */}
                <div class={`${recessedClass} flex flex-col justify-between gap-4`}>
                  <div class="space-y-1.5">
                    <div class="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[var(--text-primary)]">
                      <DownloadIcon size={16} class="text-[var(--brand-primary)]" />
                      <span>Backup Snapshot JSON</span>
                    </div>
                    <p class="text-[12px] text-[var(--text-secondary)] leading-relaxed m-0">
                      Menyimpan seluruh tabel postingan, pesanan, produk / jasa, kategori, media, dan pengaturan aman (tanpa API secret). Siap dipulihkan 1-klik.
                    </p>
                  </div>
                  <button
                    type="button"
                    class="btn-primary w-full justify-center"
                    disabled={exportingFormat() !== null}
                    onClick={() => void handleExportDatabase('json')}
                  >
                    <DownloadIcon size={15} />
                    <span>
                      {exportingFormat() === 'json' ? 'Menyiapkan JSON...' : 'Unduh Backup (.json)'}
                    </span>
                  </button>
                </div>

                {/* 2. Unduh SQL Cloudflare D1 */}
                <div class={`${recessedClass} flex flex-col justify-between gap-4`}>
                  <div class="space-y-1.5">
                    <div class="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[var(--text-primary)]">
                      <DatabaseIcon size={16} class="text-[var(--brand-primary)]" />
                      <span>Dump SQL Cloudflare D1</span>
                    </div>
                    <p class="text-[12px] text-[var(--text-secondary)] leading-relaxed m-0">
                      Menghasilkan skrip SQLite <code class="font-mono text-[11px]">INSERT OR REPLACE</code> yang kompatibel langsung dengan <code class="font-mono text-[11px]">wrangler d1 execute</code>.
                    </p>
                  </div>
                  <button
                    type="button"
                    class="subview-back-btn w-full justify-center !h-9"
                    disabled={exportingFormat() !== null}
                    onClick={() => void handleExportDatabase('sql')}
                  >
                    <DownloadIcon size={15} />
                    <span>
                      {exportingFormat() === 'sql' ? 'Membuat Dump SQL...' : 'Unduh Dump SQL (.sql)'}
                    </span>
                  </button>
                </div>

                {/* 3. Pulihkan JSON */}
                <div class={`${recessedClass} flex flex-col justify-between gap-4`}>
                  <div class="space-y-1.5">
                    <div class="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[var(--text-primary)]">
                      <UploadIcon size={16} class="text-[var(--brand-primary)]" />
                      <span>Pulihkan dari File JSON</span>
                    </div>
                    <p class="text-[12px] text-[var(--text-secondary)] leading-relaxed m-0">
                      Unggah file backup <code class="font-mono text-[11px]">.json</code> untuk mengembalikan seluruh data CMS. Kredensial rahasia lokal tetap dipertahankan.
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
                    class="subview-back-btn w-full justify-center !h-9"
                    disabled={restoring()}
                    onClick={() => restoreInputRef?.click()}
                  >
                    <UploadIcon size={15} />
                    <span>{restoring() ? 'Memulihkan...' : 'Pilih File Backup (.json)'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Konfigurasi Metadata Cloudflare D1 & Perintah Wrangler */}
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <form
                class={`xl:col-span-6 ${cardClass} space-y-4`}
                onSubmit={(e) => void handleSaveCloudflare(e)}
                novalidate
              >
                <div>
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Konfigurasi Target Cloudflare D1
                  </h2>
                  <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    Digunakan untuk menamai file ekspor dan membentuk perintah CLI Wrangler secara otomatis.
                  </p>
                </div>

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

                <label class="flex items-start gap-2.5 cursor-pointer select-none rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] p-3.5">
                  <input
                    type="checkbox"
                    class="mt-0.5 accent-[var(--brand-primary)] w-4 h-4 rounded cursor-pointer"
                    checked={cfIncludeTrash()}
                    onChange={(e) => setCfIncludeTrash(e.currentTarget.checked)}
                  />
                  <span class="text-[12.5px] leading-snug text-[var(--text-secondary)]">
                    <strong class="block font-semibold text-[var(--text-primary)]">
                      Sertakan item di Tempat Sampah saat ekspor backup
                    </strong>
                    Menjaga data soft-deleted ikut tersimpan agar tetap bisa dipulihkan pasca migrasi.
                  </span>
                </label>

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

                <div class="pt-3 border-t border-[var(--border-subtle)] flex justify-end">
                  <button
                    type="submit"
                    class="btn-primary"
                    disabled={savingCloudflare()}
                  >
                    <CheckIcon size={15} />
                    <span>
                      {savingCloudflare() ? 'Menyimpan...' : 'Simpan Pengaturan Cloudflare'}
                    </span>
                  </button>
                </div>
              </form>

              {/* Wrangler CLI Reference */}
              <section class={`xl:col-span-6 ${cardClass} space-y-4`}>
                <div>
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Perintah Wrangler CLI Siap Pakai
                  </h2>
                  <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    Jalankan dari terminal proyek untuk sinkronisasi langsung dengan Cloudflare D1 produksi.
                  </p>
                </div>

                <div class="space-y-3">
                  <For each={wranglerCommands()}>
                    {(item) => (
                      <div class={`${recessedClass} space-y-2`}>
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-[12px] font-medium text-[var(--text-secondary)]">
                            {item.label}
                          </span>
                          <button
                            type="button"
                            class="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-compact)] text-[11.5px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
                            onClick={() => void copyCommand(item.key, item.cmd)}
                          >
                            <Show
                              when={copiedKey() === item.key}
                              fallback={<CopyIcon size={13} />}
                            >
                              <CheckIcon size={13} class="text-emerald-600 dark:text-emerald-400" />
                            </Show>
                            <span>{copiedKey() === item.key ? 'Tersalin' : 'Salin'}</span>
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
          <div class="space-y-5">
            {/* Ringkasan Status Cloudinary */}
            <section class={`${cardClass} space-y-4`}>
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="space-y-1">
                  <div class="flex flex-wrap items-center gap-2.5">
                    <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                      Integrasi Penyimpanan Media Cloudinary
                    </h2>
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
                      {settingsRuntime().cloudinaryActive
                        ? 'Cloudinary Aktif'
                        : 'Fallback Penyimpanan Lokal'}
                    </span>
                    <Show when={appSettings().cloudinary.configuredViaEnv}>
                      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300">
                        Sumber: Environment (.env)
                      </span>
                    </Show>
                  </div>
                  <p class="text-[12.5px] text-[var(--text-secondary)] m-0">
                    Direct signed upload (SHA-1) dengan optimasi otomatis <code class="font-mono text-[11.5px]">f_auto, q_auto</code> di galeri &amp; editor.
                  </p>
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div class="rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-4 py-3.5 flex flex-col gap-0.5">
                  <span class="text-[11.5px] font-medium text-[var(--text-muted)]">
                    Aset di Cloudinary
                  </span>
                  <strong class="text-[22px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {settingsStats().mediaCloudinary}
                  </strong>
                  <span class="text-[11.5px] text-[var(--text-secondary)]">
                    Tersimpan di CDN res.cloudinary.com
                  </span>
                </div>

                <div class="rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-4 py-3.5 flex flex-col gap-0.5">
                  <span class="text-[11.5px] font-medium text-[var(--text-muted)]">
                    Aset Penyimpanan Lokal
                  </span>
                  <strong class="text-[22px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {settingsStats().mediaLocal}
                  </strong>
                  <span class="text-[11.5px] text-[var(--text-secondary)]">
                    Disajikan dari direktori server lokal
                  </span>
                </div>

                <div class="rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-4 py-3.5 flex flex-col gap-0.5">
                  <span class="text-[11.5px] font-medium text-[var(--text-muted)]">
                    Total Media Aktif
                  </span>
                  <strong class="text-[22px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {settingsStats().mediaTotal}
                  </strong>
                  <span class="text-[11.5px] text-[var(--text-secondary)]">
                    Backup manifest: {formatDateTimeId(appSettings().cloudinary.lastBackupAt)}
                  </span>
                </div>
              </div>
            </section>

            {/* Form Kredensial & Backup Manifest */}
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <form
                class={`xl:col-span-7 ${cardClass} space-y-4`}
                onSubmit={(e) => void handleSaveCloudinary(e)}
                novalidate
              >
                <div>
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Kredensial &amp; Folder Cloudinary
                  </h2>
                  <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    Ambil dari Cloudinary Console → Settings → API Keys. API Secret disimpan terenkripsi sisi server dan tidak pernah diekspor ke file backup.
                  </p>
                </div>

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
                  <Show when={appSettings().cloudinary.hasApiSecret && !appSettings().cloudinary.configuredViaEnv}>
                    <label class="mt-1.5 inline-flex items-center gap-2 text-[12px] text-[var(--text-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        class="accent-[var(--brand-primary)] w-3.5 h-3.5 cursor-pointer"
                        checked={clearSecretFlag()}
                        onChange={(e) => setClearSecretFlag(e.currentTarget.checked)}
                      />
                      <span>Hapus API Secret tersimpan (kembali ke mode lokal / .env)</span>
                    </label>
                  </Show>
                </div>

                <label class="flex items-start gap-2.5 cursor-pointer select-none rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] p-3.5">
                  <input
                    type="checkbox"
                    class="mt-0.5 accent-[var(--brand-primary)] w-4 h-4 rounded cursor-pointer"
                    checked={cloudIncludeManifest()}
                    onChange={(e) => setCloudIncludeManifest(e.currentTarget.checked)}
                  />
                  <span class="text-[12.5px] leading-snug text-[var(--text-secondary)]">
                    <strong class="block font-semibold text-[var(--text-primary)]">
                      Sertakan metadata folder Cloudinary di arsip backup
                    </strong>
                    Memudahkan pemulihan struktur folder media saat berpindah server atau Worker baru.
                  </span>
                </label>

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

                <div class="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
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
                    <span>
                      {savingCloudinary() ? 'Menyimpan...' : 'Simpan Pengaturan Cloudinary'}
                    </span>
                  </button>
                </div>
              </form>

              {/* Backup Manifest Media Cloudinary */}
              <section class={`xl:col-span-5 ${cardClass} space-y-4`}>
                <div>
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Backup Manifest Media Cloudinary
                  </h2>
                  <p class="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                    Ekspor inventaris lengkap URL CDN, <code class="font-mono text-[11.5px]">public_id</code>, dan metadata seluruh media untuk arsip atau migrasi antar akun Cloudinary.
                  </p>
                </div>

                <div class={`${recessedClass} space-y-2.5 text-[12.5px] text-[var(--text-secondary)]`}>
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-[var(--text-muted)]">Cloud Name aktif</span>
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
                    <span class="text-[var(--text-muted)]">Backup manifest terakhir</span>
                    <span class="font-medium text-[var(--text-primary)]">
                      {formatDateTimeId(appSettings().cloudinary.lastBackupAt)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  class="btn-primary w-full justify-center"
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

                <p class="text-[11.5px] text-[var(--text-muted)] leading-relaxed m-0">
                  Tip: Simpan manifest ini bersama file Backup Cloudflare D1 agar seluruh tautan gambar artikel dan aset galeri tetap terdokumentasi rapi.
                </p>
              </section>
            </div>
          </div>
        </Match>
      </Switch>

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
                <div class="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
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
