import { createSignal } from 'solid-js';
import type { OrderItem } from './dashboardStore';

export interface InvoiceSettings {
  studioName: string;
  studioTagline: string;
  studioAddress: string;
  studioContact: string;
  invoicePrefix: string;
  bankChannel: string;
  bankAccount: string;
  bankHolder: string;
  qrisChannel: string;
  qrisAccount: string;
  qrisHolder: string;
  ewalletChannel: string;
  ewalletAccount: string;
  ewalletHolder: string;
  transferNote: string;
  footerNote: string;
  signerName: string;
  signerTitle: string;
}

export interface CloudflareBackupSettings {
  accountId: string;
  databaseName: string;
  databaseId: string;
  includeTrashInBackup: boolean;
  backupNote: string;
  lastBackupAt: string | null;
}

export interface CloudinarySettingsView {
  cloudName: string;
  apiKey: string;
  folder: string;
  hasApiSecret: boolean;
  apiSecretHint: string;
  configuredViaEnv: boolean;
  includeManifestInBackup: boolean;
  lastBackupAt: string | null;
}

export interface AppSettings {
  invoice: InvoiceSettings;
  cloudflare: CloudflareBackupSettings;
  cloudinary: CloudinarySettingsView;
}

export interface SettingsDatabaseStats {
  posts: number;
  services: number;
  orders: number;
  tags: number;
  mediaTotal: number;
  mediaCloudinary: number;
  mediaLocal: number;
  trashTotal: number;
}

export interface SettingsResponsePayload {
  settings: AppSettings;
  stats: SettingsDatabaseStats;
  runtime: {
    mode: string;
    cloudinaryActive: boolean;
  };
}

export const DEFAULT_INVOICE_SETTINGS: InvoiceSettings = {
  studioName: 'Rolab Creative Studio',
  studioTagline: 'Digital Product · Brand Identity · Web Engineering',
  studioAddress: 'Jl. Kemang Raya No. 48, Jakarta Selatan 12730',
  studioContact: 'hello@rolab.studio · rolab.studio · +62 812-8800-4412',
  invoicePrefix: 'INV',
  bankChannel: 'Bank Central Asia (BCA)',
  bankAccount: '8830 4129 00',
  bankHolder: 'PT Rolab Kreatif Nusantara',
  qrisChannel: 'QRIS Nasional (All E-Wallet & Mobile Banking)',
  qrisAccount: 'NMID ID10260048291088',
  qrisHolder: 'Rolab Creative Studio',
  ewalletChannel: 'GoPay / OVO / DANA',
  ewalletAccount: '0812-8800-4412',
  ewalletHolder: 'Rolab Creative Studio',
  transferNote:
    'Hak penggunaan penuh & file sumber final diserahkan setelah pelunasan 100%.',
  footerNote:
    'Terima kasih atas kolaborasi kreatif Anda bersama Rolab Creative Studio.',
  signerName: 'Rolab Creative Studio',
  signerTitle: 'Account & Finance Director',
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  invoice: DEFAULT_INVOICE_SETTINGS,
  cloudflare: {
    accountId: '',
    databaseName: 'mydashboard-db',
    databaseId: '',
    includeTrashInBackup: true,
    backupNote: 'Backup rutin sebelum migrasi skema atau rilis produksi.',
    lastBackupAt: null,
  },
  cloudinary: {
    cloudName: '',
    apiKey: '',
    folder: 'mydashboard',
    hasApiSecret: false,
    apiSecretHint: '',
    configuredViaEnv: false,
    includeManifestInBackup: true,
    lastBackupAt: null,
  },
};

const [appSettingsSignal, setAppSettingsSignal] = createSignal<AppSettings>(DEFAULT_APP_SETTINGS);
const [settingsStatsSignal, setSettingsStatsSignal] = createSignal<SettingsDatabaseStats>({
  posts: 0,
  services: 0,
  orders: 0,
  tags: 0,
  mediaTotal: 0,
  mediaCloudinary: 0,
  mediaLocal: 0,
  trashTotal: 0,
});
const [settingsRuntimeSignal, setSettingsRuntimeSignal] = createSignal<{
  mode: string;
  cloudinaryActive: boolean;
}>({
  mode: 'node-local',
  cloudinaryActive: false,
});

export const appSettings = appSettingsSignal;
export const settingsStats = settingsStatsSignal;
export const settingsRuntime = settingsRuntimeSignal;

export function applySettingsPayload(payload: SettingsResponsePayload): void {
  if (payload?.settings) {
    setAppSettingsSignal({
      invoice: { ...DEFAULT_INVOICE_SETTINGS, ...payload.settings.invoice },
      cloudflare: { ...DEFAULT_APP_SETTINGS.cloudflare, ...payload.settings.cloudflare },
      cloudinary: { ...DEFAULT_APP_SETTINGS.cloudinary, ...payload.settings.cloudinary },
    });
  }
  if (payload?.stats) {
    setSettingsStatsSignal(payload.stats);
  }
  if (payload?.runtime) {
    setSettingsRuntimeSignal(payload.runtime);
  }
}

export function resolvePaymentInstruction(
  method: OrderItem['paymentMethod'],
  invoice: InvoiceSettings = appSettingsSignal().invoice,
): {
  channel: string;
  account: string;
  holder: string;
} {
  if (method === 'QRIS') {
    return {
      channel: invoice.qrisChannel || DEFAULT_INVOICE_SETTINGS.qrisChannel,
      account: invoice.qrisAccount || DEFAULT_INVOICE_SETTINGS.qrisAccount,
      holder: invoice.qrisHolder || DEFAULT_INVOICE_SETTINGS.qrisHolder,
    };
  }
  if (method === 'E-Wallet') {
    return {
      channel: invoice.ewalletChannel || DEFAULT_INVOICE_SETTINGS.ewalletChannel,
      account: invoice.ewalletAccount || DEFAULT_INVOICE_SETTINGS.ewalletAccount,
      holder: invoice.ewalletHolder || DEFAULT_INVOICE_SETTINGS.ewalletHolder,
    };
  }
  return {
    channel: invoice.bankChannel || DEFAULT_INVOICE_SETTINGS.bankChannel,
    account: invoice.bankAccount || DEFAULT_INVOICE_SETTINGS.bankAccount,
    holder: invoice.bankHolder || DEFAULT_INVOICE_SETTINGS.bankHolder,
  };
}
