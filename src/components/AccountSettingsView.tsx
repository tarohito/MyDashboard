import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  onMount,
  type Component,
  type JSX,
} from 'solid-js';
import { notifyError, notifySuccess } from '../data/errorStore';
import { ApiError, getErrorMessage } from '../services/apiError';
import {
  canManageUsers,
  fetchActiveSessions,
  logoutAllSessions,
  revokeSessionById,
  roleLabel,
  updateOwnProfile,
  type ActiveSessionInfo,
  type AuthUser,
} from '../services/authClient';
import {
  focusFirstInvalidField,
  validateEmail,
  validateRequiredText,
  validateSshPublicKey,
} from '../utils/formValidation';
import { FieldError } from './FieldError';
import {
  ActivityUserIcon,
  BellIcon,
  EditIcon,
  KeyIcon,
  MembersIcon,
  PlusIcon,
  ShieldLockIcon,
  SparkleAgentIcon,
  TrashIcon,
  UserIcon,
} from './Icons';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import { InfoTooltip } from './InfoTooltip';

export type AccountSubId =
  | 'info'
  | 'sharing'
  | 'security'
  | 'activity'
  | 'notifications'
  | 'ai-memory'
  | 'ssh';

interface AccountSettingsViewProps {
  user: AuthUser;
  csrfToken: string;
  activeTab: AccountSubId;
  onSelectTab: (tab: AccountSubId) => void;
  onOpenUsers: () => void;
  onOpenSecurityModal: () => void;
  onCurrentUserUpdated?: (user: AuthUser) => void;
  onLoggedOut: () => void;
}

interface ProfileDetails {
  name: string;
  address: string;
  phone: string;
  company: string;
  currency: string;
  recoveryEmail: string;
}

interface NotifPrefs {
  postUpdates: boolean;
  securityAlerts: boolean;
  weeklyDigest: boolean;
}

interface SshKeyItem {
  id: string;
  label: string;
  fingerprint: string;
  addedAt: string;
}

const ACCOUNT_MENU_ITEMS: {
  id: AccountSubId;
  label: string;
  icon: () => JSX.Element;
}[] = [
  { id: 'info', label: 'Informasi Akun', icon: () => <UserIcon size={18} /> },
  { id: 'sharing', label: 'Berbagi akun', icon: () => <MembersIcon size={18} /> },
  { id: 'security', label: 'Keamanan', icon: () => <ShieldLockIcon size={18} /> },
  { id: 'activity', label: 'Aktivitas Akun', icon: () => <ActivityUserIcon size={18} /> },
  { id: 'notifications', label: 'Pengaturan Notifikasi', icon: () => <BellIcon size={18} /> },
  { id: 'ai-memory', label: 'Memori AI', icon: () => <SparkleAgentIcon size={18} /> },
  { id: 'ssh', label: 'SSH key', icon: () => <KeyIcon size={18} /> },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

function loadList<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function formatSessionTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '-';
  }
}

export const AccountSettingsView: Component<AccountSettingsViewProps> = (props) => {
  const storagePrefix = () => `rolab_account_${props.user.id}`;

  const [profile, setProfile] = createSignal<ProfileDetails>(
    loadJson<ProfileDetails>(`${storagePrefix()}_profile`, {
      name: props.user.name,
      address: 'ID',
      phone: '',
      company: '',
      currency: 'IDR',
      recoveryEmail: '',
    }),
  );

  // Keep profile name synced with backend user name
  createEffect(() => {
    const serverName = props.user.name;
    if (serverName && profile().name !== serverName && editingField() !== 'name') {
      setProfile((prev) => ({ ...prev, name: serverName }));
    }
  });

  const [editingField, setEditingField] = createSignal<keyof ProfileDetails | null>(null);
  const [draftValue, setDraftValue] = createSignal('');
  const [savingProfile, setSavingProfile] = createSignal(false);

  const [notifPrefs, setNotifPrefs] = createSignal<NotifPrefs>(
    loadJson<NotifPrefs>(`${storagePrefix()}_notif`, {
      postUpdates: true,
      securityAlerts: true,
      weeklyDigest: false,
    }),
  );

  const [aiMemory, setAiMemory] = createSignal(
    localStorage.getItem(`${storagePrefix()}_ai_memory`) ||
      'Gunakan bahasa Indonesia yang ringkas, profesional, dan mudah dipahami pembaca blog.',
  );
  const [aiSavedNotice, setAiSavedNotice] = createSignal(false);

  const [sshKeys, setSshKeys] = createSignal<SshKeyItem[]>(
    loadList<SshKeyItem>(`${storagePrefix()}_ssh`, []),
  );
  const [sshLabel, setSshLabel] = createSignal('');
  const [sshPublicKey, setSshPublicKey] = createSignal('');
  const [sshLabelError, setSshLabelError] = createSignal<string | null>(null);
  const [sshKeyError, setSshKeyError] = createSignal<string | null>(null);
  const [aiMemoryError, setAiMemoryError] = createSignal<string | null>(null);
  const [draftError, setDraftError] = createSignal<string | null>(null);
  const [pendingDeleteSsh, setPendingDeleteSsh] = createSignal<SshKeyItem | null>(null);

  const [sessions, setSessions] = createSignal<ActiveSessionInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = createSignal(false);
  const [sessionsError, setSessionsError] = createSignal<string | null>(null);

  const refreshSessions = async () => {
    setLoadingSessions(true);
    setSessionsError(null);
    try {
      const res = await fetchActiveSessions();
      setSessions(res.sessions);
    } catch (err) {
      const msg = getErrorMessage(err, 'Gagal memuat daftar sesi aktif.');
      setSessionsError(msg);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(msg, { title: 'Gagal Memuat Sesi' });
      }
    } finally {
      setLoadingSessions(false);
    }
  };

  onMount(() => {
    void refreshSessions();
  });

  createEffect(() => {
    if (props.activeTab === 'security' || props.activeTab === 'activity') {
      void refreshSessions();
    }
  });

  const saveProfile = (next: ProfileDetails) => {
    setProfile(next);
    try {
      localStorage.setItem(`${storagePrefix()}_profile`, JSON.stringify(next));
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan Profil Lokal' });
    }
  };

  const startEdit = (field: keyof ProfileDetails) => {
    setEditingField(field);
    setDraftValue(profile()[field]);
    setDraftError(null);
  };

  const commitEdit = async (field: keyof ProfileDetails, label: string) => {
    if (savingProfile()) return;
    const trimmed = draftValue().trim();
    if (field === 'name') {
      const err = validateRequiredText(trimmed, label, { minLength: 2, maxLength: 80 });
      if (err) {
        setDraftError(err);
        return;
      }
    } else if (field === 'recoveryEmail' && trimmed) {
      const err = validateEmail(trimmed);
      if (err) {
        setDraftError(err);
        return;
      }
    } else if (trimmed.length > 120) {
      setDraftError(`${label} maksimal 120 karakter.`);
      return;
    }

    setDraftError(null);
    if (field === 'name') {
      setSavingProfile(true);
      try {
        const res = await updateOwnProfile({ name: trimmed }, props.csrfToken);
        props.onCurrentUserUpdated?.(res.user);
        saveProfile({ ...profile(), name: res.user.name });
        setEditingField(null);
        notifySuccess(`${label} berhasil diperbarui.`, { title: 'Profil Disimpan' });
      } catch (err) {
        const msg = getErrorMessage(err, `Gagal memperbarui ${label.toLowerCase()}.`);
        setDraftError(msg);
        if (!(err instanceof ApiError && err.isUnauthorized)) {
          notifyError(msg, { title: 'Gagal Menyimpan Profil' });
        }
      } finally {
        setSavingProfile(false);
      }
      return;
    }

    saveProfile({ ...profile(), [field]: trimmed });
    setEditingField(null);
    notifySuccess(`${label} berhasil diperbarui.`, { title: 'Profil Disimpan' });
  };

  const toggleNotif = (key: keyof NotifPrefs) => {
    const next = { ...notifPrefs(), [key]: !notifPrefs()[key] };
    setNotifPrefs(next);
    try {
      localStorage.setItem(`${storagePrefix()}_notif`, JSON.stringify(next));
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan Preferensi' });
    }
  };

  const saveAiMemory = (e: Event) => {
    e.preventDefault();
    if (aiMemory().length > 2000) {
      setAiMemoryError('Catatan Memori AI maksimal 2.000 karakter.');
      focusFirstInvalidField([['account-ai-memory', 'invalid']]);
      return;
    }
    setAiMemoryError(null);
    try {
      localStorage.setItem(`${storagePrefix()}_ai_memory`, aiMemory());
      setAiSavedNotice(true);
      notifySuccess('Preferensi Memori AI berhasil disimpan.', { title: 'Tersimpan' });
      window.setTimeout(() => setAiSavedNotice(false), 2500);
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan Memori AI' });
    }
  };

  const addSshKey = (e: Event) => {
    e.preventDefault();
    const label = sshLabel().trim();
    const key = sshPublicKey().trim();

    let labelErr = validateRequiredText(label, 'Label kunci', {
      minLength: 2,
      maxLength: 60,
    });
    const keyErr = validateSshPublicKey(key);

    if (
      !labelErr &&
      sshKeys().some((item) => item.label.toLowerCase() === label.toLowerCase())
    ) {
      labelErr = `Label kunci "${label}" sudah digunakan.`;
    }

    setSshLabelError(labelErr);
    setSshKeyError(keyErr);

    if (
      focusFirstInvalidField([
        ['ssh-key-label', labelErr],
        ['ssh-public-key', keyErr],
      ])
    ) {
      return;
    }

    const shortFp =
      key.length > 36 ? `${key.slice(0, 22)}...${key.slice(-12)}` : key;
    const next: SshKeyItem[] = [
      {
        id: `ssh-${Date.now()}`,
        label,
        fingerprint: shortFp,
        addedAt: 'Baru saja',
      },
      ...sshKeys(),
    ];
    setSshKeys(next);
    try {
      localStorage.setItem(`${storagePrefix()}_ssh`, JSON.stringify(next));
      notifySuccess(`SSH key "${label}" berhasil ditambahkan.`, { title: 'SSH Key Disimpan' });
    } catch (err) {
      notifyError(err, { title: 'Gagal Menyimpan Kunci SSH' });
    }
    setSshLabel('');
    setSshPublicKey('');
    setSshLabelError(null);
    setSshKeyError(null);
  };

  const removeSshKey = (id: string) => {
    const target = sshKeys().find((k) => k.id === id);
    const next = sshKeys().filter((k) => k.id !== id);
    setSshKeys(next);
    try {
      localStorage.setItem(`${storagePrefix()}_ssh`, JSON.stringify(next));
      notifySuccess(
        target ? `SSH key "${target.label}" berhasil dihapus.` : 'SSH key berhasil dihapus.',
        { title: 'SSH Key Dihapus' },
      );
    } catch (err) {
      notifyError(err, { title: 'Gagal Menghapus Kunci SSH' });
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const res = await revokeSessionById(sessionId, props.csrfToken);
      if (res.revokedCurrent) {
        props.onLoggedOut();
      } else {
        await refreshSessions();
        notifySuccess('Sesi perangkat berhasil dicabut.', { title: 'Sesi Dicabut' });
      }
    } catch (err) {
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Mencabut Sesi' });
      }
    }
  };

  const handleLogoutAll = async () => {
    try {
      await logoutAllSessions(props.csrfToken);
      props.onLoggedOut();
    } catch (err) {
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(err, { title: 'Gagal Keluar Semua Perangkat' });
      }
    }
  };

  const renderEditableRow = (opts: {
    field: keyof ProfileDetails;
    label: string;
    placeholder: string;
    tooltip?: string;
    readOnly?: boolean;
  }) => {
    const isEditing = () => editingField() === opts.field;
    const displayVal = () => profile()[opts.field] || '-';
    const inputId = `profile-edit-${opts.field}`;
    const errId = `${inputId}-error`;

    return (
      <div class="grid grid-cols-1 sm:grid-cols-[200px_1fr_auto] items-center gap-2 sm:gap-4 px-5 py-4">
        <div class="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary)]">
          <span>{opts.label}</span>
          <Show when={opts.tooltip}>
            <InfoTooltip text={opts.tooltip!} />
          </Show>
        </div>

        <Show
          when={isEditing()}
          fallback={
            <div class="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
              {displayVal()}
            </div>
          }
        >
          <form
            class="space-y-1"
            novalidate
            onSubmit={(e) => {
              e.preventDefault();
              void commitEdit(opts.field, opts.label);
            }}
          >
            <div class="flex items-center gap-2">
              <label for={inputId} class="visually-hidden">
                {opts.label}
              </label>
              <input
                id={inputId}
                type="text"
                class="domain-input !h-9 flex-1"
                placeholder={opts.placeholder}
                value={draftValue()}
                disabled={savingProfile()}
                aria-invalid={draftError() ? 'true' : 'false'}
                aria-describedby={draftError() ? errId : undefined}
                onInput={(e) => {
                  setDraftValue(e.currentTarget.value);
                  if (draftError()) setDraftError(null);
                }}
                autofocus
              />
              <button type="submit" class="btn-primary" disabled={savingProfile()}>
                {savingProfile() ? 'Menyimpan...' : 'Simpan'}
              </button>
              <button
                type="button"
                class="subview-back-btn"
                disabled={savingProfile()}
                onClick={() => {
                  setDraftError(null);
                  setEditingField(null);
                }}
              >
                Batal
              </button>
            </div>
            <FieldError id={errId} message={draftError()} />
          </form>
        </Show>

        <div class="flex justify-end">
          <Show when={!opts.readOnly && !isEditing()}>
            <button
              type="button"
              class="icon-action-btn"
              aria-label={`Edit ${opts.label}`}
              data-tooltip={`Edit ${opts.label}`}
              onClick={() => startEdit(opts.field)}
            >
              <EditIcon size={15} />
            </button>
          </Show>
        </div>
      </div>
    );
  };

  return (
    <div class="flex flex-col md:flex-row flex-1 min-h-0 overflow-hidden bg-[var(--canvas-bg)]">
      {/* Secondary "Profil" Sidebar */}
      <aside
        class="w-full md:w-[228px] shrink-0 bg-[var(--sidebar-bg)] border-b md:border-b-0 md:border-r border-[var(--border-subtle)] px-2.5 py-3.5 md:overflow-y-auto select-none"
        aria-label="Menu Profil"
      >
        <div class="px-3 pb-2.5 text-[13px] font-semibold text-[var(--text-primary)]">
          Profil
        </div>
        <nav class="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
          <For each={ACCOUNT_MENU_ITEMS}>
            {(item) => {
              const isActive = () => props.activeTab === item.id;
              return (
                <button
                  type="button"
                  class={`group shrink-0 md:w-full flex items-center gap-[11px] px-3 py-[9px] rounded-[var(--radius-control)] border-0 text-left text-[13.5px] cursor-pointer transition-all duration-150 ${
                    isActive()
                      ? 'bg-[var(--nav-active-bg)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-active-nav)]'
                      : 'bg-transparent text-[var(--menu-item-text)] font-medium hover:bg-[var(--menu-item-hover)] hover:text-[var(--text-primary)]'
                  }`}
                  onClick={() => props.onSelectTab(item.id)}
                >
                  <span
                    class={`inline-flex items-center justify-center w-[22px] h-[22px] shrink-0 ${
                      isActive()
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--menu-item-icon)] group-hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.icon()}
                  </span>
                  <span class="truncate">{item.label}</span>
                </button>
              );
            }}
          </For>
        </nav>
      </aside>

      {/* Account Content Pane */}
      <div class="flex-1 min-w-0 overflow-y-auto px-4 py-6 sm:px-8 md:px-10 pb-20 md:pb-10">
        <div class="max-w-4xl space-y-5">
          <Switch>
            {/* 1. INFORMASI AKUN */}
            <Match when={props.activeTab === 'info'}>
              <h1 class="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
                Informasi Akun
              </h1>

              {/* Card: Informasi pribadi */}
              <section class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] overflow-hidden">
                <div class="flex items-center gap-2.5 px-5 py-4 border-b border-[var(--border-subtle)]">
                  <UserIcon size={18} class="text-[var(--text-primary)]" />
                  <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                    Informasi pribadi
                  </h2>
                </div>

                <div class="divide-y divide-[var(--border-subtle)]">
                  <div class="px-5 py-3.5 text-[12.5px] text-[var(--text-secondary)]">
                    Detail berikut akan disertakan dalam profil akun dan catatan transaksi Anda
                  </div>

                  {renderEditableRow({
                    field: 'name',
                    label: 'Nama',
                    placeholder: 'Nama lengkap',
                  })}
                  {renderEditableRow({
                    field: 'address',
                    label: 'Alamat',
                    placeholder: 'Negara atau alamat domisili',
                  })}
                  {renderEditableRow({
                    field: 'phone',
                    label: 'Nomor telepon',
                    placeholder: '+62 812 xxxx xxxx',
                    tooltip: 'Digunakan untuk pemulihan akun dan verifikasi kontak penting.',
                  })}
                  {renderEditableRow({
                    field: 'company',
                    label: 'Perusahaan',
                    placeholder: 'Nama studio atau organisasi',
                  })}
                  {renderEditableRow({
                    field: 'currency',
                    label: 'Mata uang akun',
                    placeholder: 'IDR',
                    tooltip: 'Mata uang bawaan untuk laporan dan catatan transaksi akun Anda.',
                    readOnly: true,
                  })}
                </div>
              </section>

              {/* Card: Pengaturan akun */}
              <section class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] overflow-hidden">
                <div class="flex items-center gap-2.5 px-5 py-4 border-b border-[var(--border-subtle)]">
                  <UserIcon size={18} class="text-[var(--text-primary)]" />
                  <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                    Pengaturan akun
                  </h2>
                </div>

                <div class="divide-y divide-[var(--border-subtle)]">
                  <div class="grid grid-cols-1 sm:grid-cols-[200px_1fr_auto] items-center gap-2 sm:gap-4 px-5 py-4">
                    <span class="text-[13px] font-medium text-[var(--text-secondary)]">Email</span>
                    <span class="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {props.user.email}
                    </span>
                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300">
                      {roleLabel(props.user.role)}
                    </span>
                  </div>

                  {renderEditableRow({
                    field: 'recoveryEmail',
                    label: 'Email pemulihan',
                    placeholder: 'cadangan@email.com',
                  })}
                </div>
              </section>
            </Match>

            {/* 2. BERBAGI AKUN */}
            <Match when={props.activeTab === 'sharing'}>
              <h1 class="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
                Berbagi akun
              </h1>

              <section class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="space-y-1">
                    <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                      Akses Ruang Kerja Tim
                    </h2>
                    <p class="text-[13px] text-[var(--text-secondary)]">
                      Kelola siapa saja yang dapat masuk dan bekerja sama di ruang kerja CMS ini.
                    </p>
                  </div>
                  <Show when={canManageUsers(props.user.role)}>
                    <button type="button" class="btn-primary" onClick={props.onOpenUsers}>
                      Kelola Pengguna Tim
                    </button>
                  </Show>
                </div>

                <div class="p-4 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-3">
                  <div class="space-y-0.5">
                    <div class="text-[13.5px] font-semibold text-[var(--text-primary)]">
                      Peran Anda saat ini: {roleLabel(props.user.role)}
                    </div>
                    <div class="text-xs text-[var(--text-secondary)]">
                      {canManageUsers(props.user.role)
                        ? 'Anda dapat menambahkan akun baru, mengubah peran (Admin, Editor, Penulis), dan mencabut akses tim.'
                        : 'Hubungi Pemilik atau Admin jika Anda membutuhkan peningkatan hak akses.'}
                    </div>
                  </div>
                </div>
              </section>
            </Match>

            {/* 3. KEAMANAN */}
            <Match when={props.activeTab === 'security'}>
              <h1 class="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
                Keamanan
              </h1>

              <section class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="space-y-1">
                    <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                      Autentikasi Dua Faktor (2FA)
                    </h2>
                    <p class="text-[13px] text-[var(--text-secondary)]">
                      Status saat ini:{' '}
                      <strong class="text-[var(--text-primary)]">
                        {props.user.totpEnabled ? 'Aktif' : 'Belum diaktifkan'}
                      </strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    class="btn-primary"
                    onClick={props.onOpenSecurityModal}
                  >
                    Atur 2FA &amp; Keamanan
                  </button>
                </div>
              </section>

              <section class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="space-y-1">
                    <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                      Sesi Aktif
                    </h2>
                    <p class="text-[13px] text-[var(--text-secondary)]">
                      Daftar perangkat yang sedang masuk menggunakan akun Anda.
                    </p>
                  </div>
                  <button
                    type="button"
                    class="subview-back-btn"
                    onClick={() => void handleLogoutAll()}
                  >
                    Keluar dari semua perangkat
                  </button>
                </div>

                <Show when={sessionsError()}>
                  {(errMsg) => (
                    <div
                      role="alert"
                      class="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-red-200 dark:border-red-500/35 bg-red-50/90 dark:bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300"
                    >
                      <span>{errMsg()}</span>
                      <button
                        type="button"
                        class="px-2 py-1 rounded-[var(--radius-compact)] border border-red-300 dark:border-red-500/40 font-semibold hover:bg-red-100/80 dark:hover:bg-red-500/20 cursor-pointer"
                        onClick={() => void refreshSessions()}
                      >
                        Coba lagi
                      </button>
                    </div>
                  )}
                </Show>

                <Show
                  when={!loadingSessions()}
                  fallback={<p class="text-xs text-[var(--text-muted)]">Memuat sesi...</p>}
                >
                  <div class="space-y-2.5">
                    <For each={sessions()}>
                      {(ses) => (
                        <div class="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)]">
                          <div class="min-w-0 space-y-0.5">
                            <div class="flex items-center gap-2">
                              <strong class="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                                {ses.userAgent}
                              </strong>
                              <Show when={ses.isCurrent}>
                                <span class="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                                  Perangkat ini
                                </span>
                              </Show>
                            </div>
                            <div class="text-xs text-[var(--text-muted)]">
                              IP {ses.ip} • Aktif {formatSessionTime(ses.lastSeenAt)}
                            </div>
                          </div>
                          <button
                            type="button"
                            class="subview-back-btn"
                            onClick={() => void handleRevokeSession(ses.id)}
                          >
                            Cabut sesi
                          </button>
                        </div>
                      )}
                    </For>
                  </div>
                </Show>
              </section>
            </Match>

            {/* 4. AKTIVITAS AKUN */}
            <Match when={props.activeTab === 'activity'}>
              <h1 class="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
                Aktivitas Akun
              </h1>

              <section class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 space-y-3">
                <For
                  each={[
                    {
                      title: 'Masuk ke dasbor',
                      desc: `Akun ${props.user.email} aktif pada sesi saat ini (${sessions().length} sesi aktif).`,
                      time: 'Hari ini',
                    },
                    {
                      title: 'Status keamanan akun',
                      desc: props.user.totpEnabled
                        ? 'Verifikasi 2FA aktif melindungi proses masuk.'
                        : 'Disarankan mengaktifkan verifikasi 2FA di menu Keamanan.',
                      time: 'Terbaru',
                    },
                    {
                      title: 'Peran ruang kerja',
                      desc: `Terdaftar sebagai ${roleLabel(props.user.role)} pada publikasi.`,
                      time: 'Aktif',
                    },
                  ]}
                >
                  {(log) => (
                    <div class="flex items-start justify-between gap-4 p-3.5 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)]">
                      <div class="space-y-0.5">
                        <div class="text-[13.5px] font-semibold text-[var(--text-primary)]">
                          {log.title}
                        </div>
                        <div class="text-xs text-[var(--text-secondary)]">{log.desc}</div>
                      </div>
                      <span class="text-xs text-[var(--text-muted)] shrink-0">{log.time}</span>
                    </div>
                  )}
                </For>
              </section>
            </Match>

            {/* 5. PENGATURAN NOTIFIKASI */}
            <Match when={props.activeTab === 'notifications'}>
              <h1 class="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
                Pengaturan Notifikasi
              </h1>

              <section class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] divide-y divide-[var(--border-subtle)]">
                <For
                  each={[
                    {
                      key: 'postUpdates' as const,
                      title: 'Pembaruan artikel & jadwal terbit',
                      desc: 'Terima pemberitahuan saat postingan dijadwalkan atau diterbitkan.',
                    },
                    {
                      key: 'securityAlerts' as const,
                      title: 'Peringatan keamanan & login baru',
                      desc: 'Beri tahu setiap kali ada aktivitas masuk dari perangkat baru.',
                    },
                    {
                      key: 'weeklyDigest' as const,
                      title: 'Ringkasan performa mingguan',
                      desc: 'Kirim ringkasan artikel terpopuler dan statistik pembaca setiap pekan.',
                    },
                  ]}
                >
                  {(item) => {
                    const enabled = () => notifPrefs()[item.key];
                    return (
                      <div class="flex items-center justify-between gap-4 px-5 py-4">
                        <div class="space-y-0.5">
                          <div class="text-[13.5px] font-semibold text-[var(--text-primary)]">
                            {item.title}
                          </div>
                          <div class="text-xs text-[var(--text-secondary)]">{item.desc}</div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled()}
                          class={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                            enabled()
                              ? 'bg-[var(--brand-primary)]'
                              : 'bg-gray-300 dark:bg-slate-600'
                          }`}
                          onClick={() => toggleNotif(item.key)}
                        >
                          <span
                            class={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                              enabled() ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  }}
                </For>
              </section>
            </Match>

            {/* 6. MEMORI AI */}
            <Match when={props.activeTab === 'ai-memory'}>
              <h1 class="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
                Memori AI
              </h1>

              <section class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 space-y-4">
                <div class="space-y-1">
                  <h2 class="text-[15px] font-semibold text-[var(--text-primary)]">
                    Preferensi Gaya Penulisan &amp; Konteks
                  </h2>
                  <p class="text-[13px] text-[var(--text-secondary)]">
                    Simpan catatan singkat agar asisten penulisan selalu mengikuti gaya bahasa dan topik publikasi Anda.
                  </p>
                </div>

                <form class="space-y-3" onSubmit={saveAiMemory} novalidate>
                  <div class="space-y-1.5">
                    <label
                      for="account-ai-memory"
                      class="inline-block w-fit cursor-pointer text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Catatan Gaya Penulisan (maks. 2.000 karakter)
                    </label>
                    <textarea
                      id="account-ai-memory"
                      name="aiMemory"
                      rows={5}
                      class="w-full p-3.5 rounded-[var(--radius-control)] border border-[var(--border-input)] bg-[var(--surface-input)] text-[13.5px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
                      value={aiMemory()}
                      aria-invalid={aiMemoryError() ? 'true' : 'false'}
                      aria-describedby={aiMemoryError() ? 'account-ai-memory-error' : undefined}
                      onInput={(e) => {
                        setAiMemory(e.currentTarget.value);
                        if (aiMemoryError()) setAiMemoryError(null);
                      }}
                    />
                    <FieldError id="account-ai-memory-error" message={aiMemoryError()} />
                  </div>
                  <div class="flex items-center justify-between gap-3">
                    <Show when={aiSavedNotice()} fallback={<span />}>
                      <span
                        role="status"
                        class="text-xs font-medium text-emerald-600 dark:text-emerald-400"
                      >
                        Preferensi Memori AI berhasil disimpan.
                      </span>
                    </Show>
                    <button type="submit" class="btn-primary">
                      Simpan Memori
                    </button>
                  </div>
                </form>
              </section>
            </Match>

            {/* 7. SSH KEY */}
            <Match when={props.activeTab === 'ssh'}>
              <h1 class="text-[22px] font-semibold tracking-tight text-[var(--text-primary)]">
                SSH key
              </h1>

              <section class="rounded-[var(--radius-card)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] p-5 space-y-4">
                <form class="space-y-3" onSubmit={addSshKey} novalidate>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="space-y-1.5">
                      <label
                        for="ssh-key-label"
                        class="inline-block w-fit cursor-pointer text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Label Kunci <span aria-hidden="true" class="text-red-500">*</span>
                      </label>
                      <input
                        id="ssh-key-label"
                        name="sshLabel"
                        type="text"
                        class="domain-input"
                        placeholder="Label kunci (mis. MacBook Kerja)"
                        value={sshLabel()}
                        aria-invalid={sshLabelError() ? 'true' : 'false'}
                        aria-describedby={sshLabelError() ? 'ssh-key-label-error' : undefined}
                        onInput={(e) => {
                          setSshLabel(e.currentTarget.value);
                          if (sshLabelError()) setSshLabelError(null);
                        }}
                        onBlur={() => {
                          if (sshLabel().trim()) {
                            setSshLabelError(
                              validateRequiredText(sshLabel(), 'Label kunci', {
                                minLength: 2,
                                maxLength: 60,
                              }),
                            );
                          }
                        }}
                        required
                      />
                      <FieldError id="ssh-key-label-error" message={sshLabelError()} />
                    </div>
                    <div class="space-y-1.5">
                      <label
                        for="ssh-public-key"
                        class="inline-block w-fit cursor-pointer text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Kunci Publik SSH <span aria-hidden="true" class="text-red-500">*</span>
                      </label>
                      <input
                        id="ssh-public-key"
                        name="sshPublicKey"
                        type="text"
                        class="domain-input"
                        autocapitalize="none"
                        autocorrect="off"
                        spellcheck={false}
                        placeholder="ssh-ed25519 AAAA..."
                        value={sshPublicKey()}
                        aria-invalid={sshKeyError() ? 'true' : 'false'}
                        aria-describedby={sshKeyError() ? 'ssh-public-key-error' : undefined}
                        onInput={(e) => {
                          setSshPublicKey(e.currentTarget.value);
                          if (sshKeyError()) setSshKeyError(null);
                        }}
                        onBlur={() => {
                          if (sshPublicKey().trim()) {
                            setSshKeyError(validateSshPublicKey(sshPublicKey()));
                          }
                        }}
                        required
                      />
                      <FieldError id="ssh-public-key-error" message={sshKeyError()} />
                    </div>
                  </div>
                  <div class="flex justify-end">
                    <button type="submit" class="btn-primary">
                      <PlusIcon size={16} />
                      <span>Tambah SSH key</span>
                    </button>
                  </div>
                </form>

                <Show
                  when={sshKeys().length > 0}
                  fallback={
                    <EmptyState
                      variant="ssh"
                      compact
                      title="Belum ada SSH key tersimpan"
                      description="Tambahkan kunci publik SSH untuk akses aman ke repositori atau server publikasi Anda."
                    />
                  }
                >
                  <div class="space-y-2.5">
                    <For each={sshKeys()}>
                      {(item) => (
                        <div class="flex items-center justify-between gap-3 p-3.5 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)]">
                          <div class="min-w-0 space-y-0.5">
                            <div class="text-[13.5px] font-semibold text-[var(--text-primary)]">
                              {item.label}
                            </div>
                            <div class="text-xs font-mono text-[var(--text-muted)] truncate">
                              {item.fingerprint}
                            </div>
                          </div>
                          <button
                            type="button"
                            class="icon-action-btn"
                            aria-label="Hapus SSH key"
                            data-tooltip="Hapus SSH key"
                            onClick={() => setPendingDeleteSsh(item)}
                          >
                            <TrashIcon size={15} />
                          </button>
                        </div>
                      )}
                    </For>
                  </div>
                </Show>
              </section>
            </Match>
          </Switch>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingDeleteSsh())}
        title="Hapus SSH key?"
        description={
          <>
            Kunci SSH{' '}
            <strong class="font-semibold text-[var(--text-primary)] break-words">
              {pendingDeleteSsh()?.label ?? ''}
            </strong>{' '}
            akan dihapus permanen dan tidak dapat digunakan lagi.
          </>
        }
        confirmLabel="Hapus"
        onCancel={() => setPendingDeleteSsh(null)}
        onConfirm={() => {
          const item = pendingDeleteSsh();
          if (item) removeSshKey(item.id);
          setPendingDeleteSsh(null);
        }}
      />
    </div>
  );
};
