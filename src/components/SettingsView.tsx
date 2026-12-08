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
  CheckIcon,
  CloudIcon,
  CopyIcon,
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
  counts: {
    posts: number;
    services: number;
    orders: number;
    tags: number;
    media: number;
  };
}

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return 'Belum pernah';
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

  // --- Invoice state ---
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

  // --- Cloudflare D1 state ---
  const [cfDatabaseName, setCfDatabaseName] = createSignal(appSettings().cloudflare.databaseName);
  const [cfAccountId, setCfAccountId] = createSignal(appSettings().cloudflare.accountId);
  const [cfDatabaseId, setCfDatabaseId] = createSignal(appSettings().cloudflare.databaseId);
  const [cfIncludeTrash, setCfIncludeTrash] = createSignal(
    appSettings().cloudflare.includeTrashInBackup,
  );
  const [savingCloudflare, setSavingCloudflare] = createSignal(false);
  const [exportingFormat, setExportingFormat] = createSignal<'json' | 'sql' | null>(null);
  const [pendingRestore, setPendingRestore] = createSignal<PendingRestorePayload | null>(null);
  const [restoring, setRestoring] = createSignal(false);
  const [copiedKey, setCopiedKey] = createSignal<string | null>(null);

  // --- Cloudinary state ---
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
      notifyError('Nama studio minimal 2 karakter.', { title: 'Validasi' });
      return;
    }

    setSavingInvoice(true);
    try {
      const res = await updateInvoiceSettingsApi(draftInvoice());
      applySettingsPayload(res);
      hydrateFormsFromStore();
      notifySuccess('Pengaturan invoice berhasil disimpan.', { title: 'Tersimpan' });
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan' });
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
        backupNote: appSettings().cloudflare.backupNote,
      });
      applySettingsPayload(res);
      hydrateFormsFromStore();
      notifySuccess('Pengaturan Cloudflare D1 berhasil disimpan.', { title: 'Tersimpan' });
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan' });
    } finally {
      setSavingCloudflare(false);
    }
  };

  const handleExportDatabase = async (format: 'json' | 'sql') => {
    if (exportingFormat()) return;
    setExportingFormat(format);
    try {
      const filename = await downloadDatabaseBackupApi(format, cfIncludeTrash());
      notifySuccess(`File "${filename}" berhasil diunduh.`, {
        title: format === 'sql' ? 'SQL Diunduh' : 'Backup Diunduh',
      });
      void refreshSettings(true);
    } catch (err) {
      notifyError(err, { title: 'Ekspor Gagal' });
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
        notifyError('Format file backup JSON tidak valid.', { title: 'File Tidak Valid' });
        return;
      }

      setPendingRestore({
        fileName: file.name,
        rawText: text,
        counts: {
          posts: parsed.posts.length,
          services: parsed.services.length,
          orders: parsed.orders.length,
          tags: parsed.tags.length,
          media: parsed.media.length,
        },
      });
    } catch {
      notifyError('File JSON tidak dapat dibaca.', { title: 'Gagal Membaca File' });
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
      notifySuccess(`Database dipulihkan dari "${target.fileName}".`, { title: 'Dipulihkan' });
    } catch (err) {
      notifyError(err, { title: 'Pemulihan Gagal' });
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
      notifySuccess('Pengaturan Cloudinary berhasil disimpan.', { title: 'Tersimpan' });
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan' });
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
      notifySuccess('Koneksi Cloudinary valid.', { title: 'Berhasil' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kredensial Cloudinary belum lengkap.';
      setCloudinaryTestResult({ ok: false, message: msg });
      notifyError(err, { title: 'Koneksi Gagal' });
    } finally {
      setTestingCloudinary(false);
    }
  };

  const handleExportCloudinaryManifest = async () => {
    if (exportingManifest()) return;
    setExportingManifest(true);
    try {
      const filename = await downloadCloudinaryManifestApi();
      notifySuccess(`File "${filename}" berhasil diunduh.`, { title: 'Manifest Diunduh' });
      void refreshSettings(true);
    } catch (err) {
      notifyError(err, { title: 'Unduh Gagal' });
    } finally {
      setExportingManifest(false);
    }
  };

  const copyCommand = async (key: string, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopiedKey(key);
      notifySuccess('Perintah disalin.', { title: 'Disalin' });
      window.setTimeout(() => {
        if (copiedKey() === key) setCopiedKey(null);
      }, 2200);
    } catch {
      notifyError('Gagal menyalin ke clipboard.', { title: 'Gagal' });
    }
  };

  const effectiveDbName = createMemo(() => cfDatabaseName().trim() || 'mydashboard-db');

  const wranglerCommands = createMemo(() => {
    const db = effectiveDbName();
    return [
      {
        key: 'export',
        label: 'Ekspor D1',
        cmd: `npx wrangler d1 export ${db} --remote --output=./${db}-backup.sql`,
      },
      {
        key: 'restore',
        label: 'Impor SQL',
        cmd: `npx wrangler d1 execute ${db} --remote --file=./${db}-d1-backup.sql`,
      },
      {
        key: 'schema',
        label: 'Migrasi Skema',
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
      label: 'Cloudflare D1',
      badge: () => String(totalDatabaseEntries()),
    },
    {
      id: 'cloudinary',
      label: 'Cloudinary',
      badge: () => (settingsRuntime().cloudinaryActive ? 'Aktif' : 'Lokal'),
    },
  ];

  const paymentChannelTabs: { id: OrderItem['paymentMethod']; label: string }[] = [
    { id: 'Transfer Bank', label: 'Bank' },
    { id: 'QRIS', label: 'QRIS' },
    { id: 'E-Wallet', label: 'E-Wallet' },
  ];

  return (
    <div class="space-y-4">
      <nav
        class="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto overflow-y-hidden"
        aria-label="Kategori pengaturan"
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
        {/* ================= TAB 1: INVOICE ================= */}
        <Match when={activeTab() === 'invoice'}>
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Form Invoice */}
            <form
              class={`lg:col-span-7 ${cardClass} space-y-5`}
              onSubmit={(e) => void handleSaveInvoice(e)}
              novalidate
            >
              {/* Identitas Studio */}
              <div class="space-y-3.5">
                <div class="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                  <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                    Identitas Studio
                  </h2>
                  <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[11.5px] font-mono font-semibold text-[var(--text-secondary)]">
                    {sampleInvoiceNumber()}
                  </span>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div class="form-field sm:col-span-2">
                    <label for="set-inv-studio">
                      Nama Studio <span class="text-red-500">*</span>
                    </label>
                    <input
                      id="set-inv-studio"
                      type="text"
                      class="domain-input"
                      placeholder="Rolab Creative Studio"
                      value={studioName()}
                      onInput={(e) => setStudioName(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <label for="set-inv-prefix">Prefix</label>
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
                  <label for="set-inv-tagline">Tagline</label>
                  <input
                    id="set-inv-tagline"
                    type="text"
                    class="domain-input"
                    placeholder="Digital Product · Brand Identity · Web Engineering"
                    value={studioTagline()}
                    onInput={(e) => setStudioTagline(e.currentTarget.value)}
                  />
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div class="form-field">
                    <label for="set-inv-address">Alamat</label>
                    <input
                      id="set-inv-address"
                      type="text"
                      class="domain-input"
                      placeholder="Jl. Kemang Raya No. 48, Jakarta"
                      value={studioAddress()}
                      onInput={(e) => setStudioAddress(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <label for="set-inv-contact">Kontak</label>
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

              {/* Pembayaran */}
              <div class="pt-4 border-t border-[var(--border-subtle)] space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <h3 class="text-[14px] font-semibold text-[var(--text-primary)]">
                    Rekening Pembayaran
                  </h3>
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

                <div class={`${recessedClass} grid grid-cols-1 sm:grid-cols-2 gap-3`}>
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
                      <div class="form-field sm:col-span-2">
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
                        <label for="set-qris-account">NMID</label>
                        <input
                          id="set-qris-account"
                          type="text"
                          class="domain-input font-mono"
                          placeholder="NMID ID102600..."
                          value={qrisAccount()}
                          onInput={(e) => setQrisAccount(e.currentTarget.value)}
                        />
                      </div>
                      <div class="form-field sm:col-span-2">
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
                        <label for="set-ew-account">Nomor Akun</label>
                        <input
                          id="set-ew-account"
                          type="text"
                          class="domain-input font-mono"
                          placeholder="0812-8800-4412"
                          value={ewalletAccount()}
                          onInput={(e) => setEwalletAccount(e.currentTarget.value)}
                        />
                      </div>
                      <div class="form-field sm:col-span-2">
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

              {/* Catatan & Otorisasi */}
              <div class="pt-4 border-t border-[var(--border-subtle)] space-y-3">
                <h3 class="text-[14px] font-semibold text-[var(--text-primary)]">
                  Catatan &amp; Penandatangan
                </h3>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div class="form-field">
                    <label for="set-inv-transfer-note">Catatan Transfer</label>
                    <textarea
                      id="set-inv-transfer-note"
                      rows={2}
                      class="domain-input !h-auto py-2 resize-y"
                      placeholder="Ketentuan pelunasan"
                      value={transferNote()}
                      onInput={(e) => setTransferNote(e.currentTarget.value)}
                    />
                  </div>
                  <div class="form-field">
                    <label for="set-inv-footer-note">Catatan Footer</label>
                    <textarea
                      id="set-inv-footer-note"
                      rows={2}
                      class="domain-input !h-auto py-2 resize-y"
                      placeholder="Pesan penutup invoice"
                      value={footerNote()}
                      onInput={(e) => setFooterNote(e.currentTarget.value)}
                    />
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div class="form-field">
                    <label for="set-inv-signer-name">Penandatangan</label>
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
                    <label for="set-inv-signer-title">Jabatan</label>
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

              <div class="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2.5">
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
                  <span>{savingInvoice() ? 'Menyimpan...' : 'Simpan'}</span>
                </button>
              </div>
            </form>

            {/* Pratinjau Invoice */}
            <aside class="lg:col-span-5 lg:sticky lg:top-6">
              <section class={`${cardClass} space-y-4`}>
                <div class="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                  <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                    Pratinjau
                  </h2>
                  <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300">
                    {paymentChannelTab()}
                  </span>
                </div>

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

                  <div class="rounded-lg border border-zinc-200 bg-zinc-50 p-3.5 space-y-2">
                    <div class="text-[9.5px] font-bold uppercase tracking-[0.12em] text-zinc-500">
                      {paymentChannelTab()}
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

                  <div class="pt-3 border-t border-zinc-200 flex items-end justify-between gap-4">
                    <p class="text-[10.5px] text-zinc-600 m-0 leading-relaxed max-w-[60%]">
                      {draftInvoice().footerNote || 'Terima kasih atas kerja sama Anda.'}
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

        {/* ================= TAB 2: CLOUDFLARE D1 ================= */}
        <Match when={activeTab() === 'cloudflare'}>
          <div class="space-y-5">
            {/* Backup & Pemulihan */}
            <section class={`${cardClass} space-y-4`}>
              <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                <div class="flex flex-wrap items-center gap-2.5">
                  <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                    Backup &amp; Pemulihan
                  </h2>
                  <span class="text-xs text-[var(--text-muted)]">
                    Terakhir: {formatDateTimeId(appSettings().cloudflare.lastBackupAt)}
                  </span>
                </div>
                <button
                  type="button"
                  class="btn-icon-square"
                  aria-label="Segarkan"
                  data-tooltip="Segarkan"
                  disabled={loading()}
                  onClick={() => void refreshSettings(false)}
                >
                  <RefreshIcon size={15} class={loading() ? 'animate-spin' : ''} />
                </button>
              </div>

              <div class="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                <For
                  each={[
                    { label: 'Postingan', value: () => settingsStats().posts },
                    { label: 'Pesanan', value: () => settingsStats().orders },
                    { label: 'Produk / Jasa', value: () => settingsStats().services },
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

              <div class="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  class="btn-primary"
                  disabled={exportingFormat() !== null}
                  onClick={() => void handleExportDatabase('json')}
                >
                  <DownloadIcon size={15} />
                  <span>
                    {exportingFormat() === 'json' ? 'Menyiapkan...' : 'Unduh Backup (.json)'}
                  </span>
                </button>

                <button
                  type="button"
                  class="subview-back-btn"
                  disabled={exportingFormat() !== null}
                  onClick={() => void handleExportDatabase('sql')}
                >
                  <DownloadIcon size={15} />
                  <span>
                    {exportingFormat() === 'sql' ? 'Menyiapkan...' : 'Unduh Dump SQL (.sql)'}
                  </span>
                </button>

                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  class="hidden"
                  onChange={(e) => void handlePickRestoreFile(e)}
                />
                <button
                  type="button"
                  class="subview-back-btn"
                  disabled={restoring()}
                  onClick={() => restoreInputRef?.click()}
                >
                  <UploadIcon size={15} />
                  <span>{restoring() ? 'Memulihkan...' : 'Pulihkan JSON'}</span>
                </button>
              </div>
            </section>

            {/* Target D1 & Wrangler CLI (2 Kolom Simetris) */}
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
              <form
                class={`${cardClass} flex flex-col justify-between gap-4`}
                onSubmit={(e) => void handleSaveCloudflare(e)}
                novalidate
              >
                <div class="space-y-3.5">
                  <div class="pb-3 border-b border-[var(--border-subtle)]">
                    <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                      Target Database
                    </h2>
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

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="form-field">
                      <label for="set-cf-account">Account ID</label>
                      <input
                        id="set-cf-account"
                        type="text"
                        class="domain-input font-mono text-[12.5px]"
                        placeholder="Opsional"
                        value={cfAccountId()}
                        onInput={(e) => setCfAccountId(e.currentTarget.value)}
                      />
                    </div>
                    <div class="form-field">
                      <label for="set-cf-dbid">Database ID</label>
                      <input
                        id="set-cf-dbid"
                        type="text"
                        class="domain-input font-mono text-[12.5px]"
                        placeholder="Opsional"
                        value={cfDatabaseId()}
                        onInput={(e) => setCfDatabaseId(e.currentTarget.value)}
                      />
                    </div>
                  </div>

                  <div class="flex items-center justify-between gap-4 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-4 py-3">
                    <span class="text-[13px] font-medium text-[var(--text-primary)]">
                      Sertakan Tempat Sampah saat backup
                    </span>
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
                </div>

                <div class="pt-4 border-t border-[var(--border-subtle)] flex justify-end">
                  <button
                    type="submit"
                    class="btn-primary"
                    disabled={savingCloudflare()}
                  >
                    <CheckIcon size={15} />
                    <span>{savingCloudflare() ? 'Menyimpan...' : 'Simpan'}</span>
                  </button>
                </div>
              </form>

              <section class={`${cardClass} space-y-3.5`}>
                <div class="pb-3 border-b border-[var(--border-subtle)]">
                  <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                    Wrangler CLI
                  </h2>
                </div>

                <div class="space-y-2.5">
                  <For each={wranglerCommands()}>
                    {(item) => (
                      <div class="rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-3.5 py-3 space-y-1.5">
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-xs font-semibold text-[var(--text-secondary)]">
                            {item.label}
                          </span>
                          <button
                            type="button"
                            class="icon-action-btn !w-7 !h-7"
                            aria-label={`Salin ${item.label}`}
                            data-tooltip={copiedKey() === item.key ? 'Tersalin' : 'Salin'}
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

        {/* ================= TAB 3: CLOUDINARY ================= */}
        <Match when={activeTab() === 'cloudinary'}>
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Form Kredensial */}
            <form
              class={`lg:col-span-7 ${cardClass} space-y-4`}
              onSubmit={(e) => void handleSaveCloudinary(e)}
              novalidate
            >
              <div class="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                  Kredensial Cloudinary
                </h2>
                <div class="flex items-center gap-1.5 shrink-0">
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

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="form-field">
                  <label for="set-cld-name">Cloud Name</label>
                  <input
                    id="set-cld-name"
                    type="text"
                    class="domain-input font-mono text-[13px]"
                    placeholder="dxyz123abc"
                    value={cloudName()}
                    onInput={(e) => setCloudName(e.currentTarget.value)}
                  />
                </div>
                <div class="form-field">
                  <label for="set-cld-folder">Folder</label>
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

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="form-field">
                  <label for="set-cld-key">API Key</label>
                  <input
                    id="set-cld-key"
                    type="text"
                    class="domain-input font-mono text-[13px]"
                    placeholder="123456789012345"
                    value={cloudApiKey()}
                    onInput={(e) => setCloudApiKey(e.currentTarget.value)}
                  />
                </div>

                <div class="form-field">
                  <div class="flex items-center justify-between gap-2">
                    <label for="set-cld-secret">API Secret</label>
                    <Show when={appSettings().cloudinary.hasApiSecret && !clearSecretFlag()}>
                      <span class="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        {appSettings().cloudinary.apiSecretHint}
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
                          ? 'Kosongkan jika tetap'
                          : 'Masukkan API Secret'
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
                      aria-label={showSecret() ? 'Sembunyikan' : 'Tampilkan'}
                      onClick={() => setShowSecret((prev) => !prev)}
                    >
                      <EyeIcon size={16} />
                    </button>
                  </div>
                </div>
              </div>

              <Show
                when={
                  appSettings().cloudinary.hasApiSecret &&
                  !appSettings().cloudinary.configuredViaEnv
                }
              >
                <button
                  type="button"
                  class="text-xs font-medium text-[var(--text-secondary)] hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                  onClick={() => setClearSecretFlag((prev) => !prev)}
                >
                  {clearSecretFlag()
                    ? '✓ API Secret akan dihapus saat disimpan'
                    : 'Hapus API Secret tersimpan'}
                </button>
              </Show>

              <div class="flex items-center justify-between gap-4 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-4 py-3">
                <span class="text-[13px] font-medium text-[var(--text-primary)]">
                  Sertakan metadata folder di backup
                </span>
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
                    class={`rounded-[var(--radius-control)] px-3.5 py-2.5 text-[12.5px] ${
                      res().ok
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                    }`}
                  >
                    {res().message}
                  </div>
                )}
              </Show>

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
                  <span>{savingCloudinary() ? 'Menyimpan...' : 'Simpan'}</span>
                </button>
              </div>
            </form>

            {/* Backup Manifest Media */}
            <section class={`lg:col-span-5 ${cardClass} space-y-4`}>
              <div class="pb-3 border-b border-[var(--border-subtle)]">
                <h2 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                  Backup Manifest Media
                </h2>
              </div>

              <div class={`${recessedClass} space-y-2.5 text-[12.5px]`}>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[var(--text-muted)]">Cloud Name</span>
                  <span class="font-mono font-semibold text-[var(--text-primary)]">
                    {appSettings().cloudinary.cloudName || '—'}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[var(--text-muted)]">Folder</span>
                  <span class="font-mono font-semibold text-[var(--text-primary)]">
                    /{appSettings().cloudinary.folder || 'mydashboard'}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[var(--text-muted)]">Cloudinary / Lokal</span>
                  <span class="font-semibold text-[var(--text-primary)] tabular-nums">
                    {settingsStats().mediaCloudinary} / {settingsStats().mediaLocal}
                  </span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[var(--text-muted)]">Terakhir backup</span>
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
                  {exportingManifest() ? 'Menyiapkan...' : 'Unduh Manifest (.json)'}
                </span>
              </button>
            </section>
          </div>
        </Match>
      </Switch>

      <ConfirmModal
        open={Boolean(pendingRestore())}
        title="Pulihkan database?"
        description={
          <Show when={pendingRestore()}>
            {(info) => (
              <div class="space-y-2">
                <p class="m-0">
                  File{' '}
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
        warningText="Unduh backup kondisi saat ini terlebih dahulu bila diperlukan."
        confirmLabel="Pulihkan"
        busyLabel="Memulihkan..."
        busy={restoring()}
        onConfirm={() => void confirmRestoreBackup()}
        onCancel={() => setPendingRestore(null)}
      />
    </div>
  );
};
