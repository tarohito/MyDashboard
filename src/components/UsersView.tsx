import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type Component,
} from 'solid-js';
import { Portal } from 'solid-js/web';
import { notifyError, notifySuccess } from '../data/errorStore';
import { ApiError, getErrorMessage } from '../services/apiError';
import {
  createUserAccount,
  deleteUserAccount,
  fetchUsers,
  roleLabel,
  updateUserAccount,
  type AuthUser,
  type ManagedUser,
  type UserRole,
} from '../services/authClient';
import {
  focusFirstInvalidField,
  validateEmail,
  validatePassword,
  validateRequiredText,
} from '../utils/formValidation';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import { ConfirmModal } from './ConfirmModal';
import { EmptyState } from './EmptyState';
import { FieldError } from './FieldError';
import { CloseIcon, EditIcon, MailIcon, SearchIcon, TrashIcon } from './Icons';
import { InfoTooltip } from './InfoTooltip';
import { Pagination } from './Pagination';
import { SelectDropdown } from './SelectDropdown';

interface UsersViewProps {
  currentUser: AuthUser;
  csrfToken: string;
  createTrigger: number;
  onCurrentUserUpdated: (user: AuthUser) => void;
}

const ALL_ROLE_OPTIONS: {
  value: UserRole;
  label: string;
  description: string;
  tone: 'brand' | 'success' | 'neutral';
}[] = [
  {
    value: 'Author',
    label: 'Penulis',
    description: 'Tulis dan terbitkan postingan sendiri',
    tone: 'neutral',
  },
  {
    value: 'Editor',
    label: 'Editor',
    description: 'Kelola semua postingan, halaman, kategori, dan media',
    tone: 'brand',
  },
  {
    value: 'Admin',
    label: 'Admin',
    description: 'Kelola semua konten dan akun anggota tim',
    tone: 'success',
  },
  {
    value: 'Owner',
    label: 'Pemilik',
    description: 'Akses penuh sistem, tim, dan pengaturan',
    tone: 'brand',
  },
];

const ADMIN_ROLE_OPTIONS = ALL_ROLE_OPTIONS.filter((r) => r.value !== 'Owner');

function roleBadgeClass(role: UserRole): string {
  if (role === 'Owner') {
    return 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300';
  }
  if (role === 'Admin') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
  }
  if (role === 'Editor') {
    return 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300';
  }
  return 'bg-gray-100 text-gray-600 dark:bg-[#27272a] dark:text-zinc-300';
}

function formatDateId(ts: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ts));
  } catch {
    return '-';
  }
}

const filterChipClass = (active: boolean) =>
  `h-9 px-3.5 rounded-[var(--radius-control)] text-[13px] font-medium border cursor-pointer transition-colors ${
    active
      ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300 border-[var(--brand-primary)]/35 font-semibold'
      : 'bg-[var(--surface-card)] text-[var(--text-secondary)] border-[var(--border-input)] hover:bg-[var(--menu-item-hover)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
  }`;

export const UsersView: Component<UsersViewProps> = (props) => {
  const [users, setUsers] = createSignal<ManagedUser[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [errorMsg, setErrorMsg] = createSignal('');
  const [noticeMsg, setNoticeMsg] = createSignal('');
  const [query, setQuery] = createSignal('');
  const [roleFilter, setRoleFilter] = createSignal<'ALL' | UserRole>('ALL');

  // Create / Edit User Modal state
  const [modalOpen, setModalOpen] = createSignal(false);
  const [editingUser, setEditingUser] = createSignal<ManagedUser | null>(null);
  const [formName, setFormName] = createSignal('');
  const [formEmail, setFormEmail] = createSignal('');
  const [formRole, setFormRole] = createSignal<UserRole>('Author');
  const [formPassword, setFormPassword] = createSignal('');
  const [formError, setFormError] = createSignal('');
  const [nameError, setNameError] = createSignal<string | null>(null);
  const [emailError, setEmailError] = createSignal<string | null>(null);
  const [passwordError, setPasswordError] = createSignal<string | null>(null);
  const [saving, setSaving] = createSignal(false);

  const isOwner = () => props.currentUser.role === 'Owner';
  const assignableRoleOptions = () => (isOwner() ? ALL_ROLE_OPTIONS : ADMIN_ROLE_OPTIONS);

  const loadUsers = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetchUsers();
      setUsers(res.users);
    } catch (err) {
      const msg = getErrorMessage(err, 'Gagal memuat daftar pengguna.');
      setErrorMsg(msg);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(msg, { title: 'Gagal Memuat Pengguna' });
      }
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadUsers();
  });

  createEffect(() => {
    if (!modalOpen()) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving()) {
        setModalOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    onCleanup(() => document.removeEventListener('keydown', onKeyDown));
  });

  const clearModalFieldErrors = () => {
    setFormError('');
    setNameError(null);
    setEmailError(null);
    setPasswordError(null);
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setFormName('');
    setFormEmail('');
    setFormRole('Author');
    setFormPassword('');
    clearModalFieldErrors();
    setModalOpen(true);
  };

  const openEditModal = (user: ManagedUser) => {
    setEditingUser(user);
    setFormName(user.name);
    setFormEmail(user.email);
    setFormRole(user.role);
    setFormPassword('');
    clearModalFieldErrors();
    setModalOpen(true);
  };

  let lastTrigger = props.createTrigger;
  createEffect(() => {
    const trigger = props.createTrigger;
    if (trigger > lastTrigger) {
      lastTrigger = trigger;
      openCreateModal();
    }
  });

  const showNotice = (msg: string) => {
    setNoticeMsg(msg);
    notifySuccess(msg, { title: 'Berhasil' });
    window.setTimeout(() => {
      if (noticeMsg() === msg) setNoticeMsg('');
    }, 3500);
  };

  const [page, setPage] = createSignal(1);
  const [pageSize, setPageSize] = createSignal(10);

  const filteredUsers = createMemo(() => {
    const q = query().trim().toLowerCase();
    return users().filter((u) => {
      if (roleFilter() !== 'ALL' && u.role !== roleFilter()) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        roleLabel(u.role).toLowerCase().includes(q)
      );
    });
  });

  createEffect(() => {
    query();
    roleFilter();
    setPage(1);
  });

  const paginatedUsers = createMemo(() => {
    const list = filteredUsers();
    const size = pageSize();
    const totalPages = Math.max(1, Math.ceil(list.length / size));
    const current = Math.min(page(), totalPages);
    const start = (current - 1) * size;
    return list.slice(start, start + size);
  });

  const canModifyTarget = (target: ManagedUser) => {
    if (isOwner()) return true;
    return target.role !== 'Owner';
  };

  const handleInlineRoleChange = async (target: ManagedUser, nextRole: UserRole) => {
    if (target.role === nextRole) return;
    setErrorMsg('');
    try {
      const res = await updateUserAccount(target.id, { role: nextRole }, props.csrfToken);
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      if (target.id === props.currentUser.id) {
        props.onCurrentUserUpdated(res.user);
      }
      showNotice(`Peran ${res.user.name} diperbarui menjadi ${roleLabel(res.user.role)}.`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Gagal mengubah peran pengguna.');
      setErrorMsg(msg);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(msg, { title: 'Gagal Mengubah Peran' });
      }
    }
  };

  const [pendingDeleteUser, setPendingDeleteUser] = createSignal<ManagedUser | null>(null);
  const [deletingUser, setDeletingUser] = createSignal(false);

  const confirmDeleteUser = async () => {
    const target = pendingDeleteUser();
    if (!target || deletingUser()) return;
    setErrorMsg('');
    setDeletingUser(true);
    try {
      await deleteUserAccount(target.id, props.csrfToken);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      setPendingDeleteUser(null);
      showNotice(`Akun ${target.name} telah dihapus.`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Gagal menghapus pengguna.');
      setPendingDeleteUser(null);
      setErrorMsg(msg);
      if (!(err instanceof ApiError && err.isUnauthorized)) {
        notifyError(msg, { title: 'Gagal Menghapus Pengguna' });
      }
    } finally {
      setDeletingUser(false);
    }
  };

  const handleSubmitModal = async (e: Event) => {
    e.preventDefault();
    setFormError('');
    const currentEdit = editingUser();

    const nErr = validateRequiredText(formName(), 'Nama lengkap', { minLength: 2, maxLength: 80 });
    const eErr = currentEdit ? null : validateEmail(formEmail());
    const pErr = validatePassword(formPassword(), {
      required: !currentEdit,
      minLength: 8,
    });

    setNameError(nErr);
    setEmailError(eErr);
    setPasswordError(pErr);

    if (
      focusFirstInvalidField([
        ['user-form-name', nErr],
        ['user-form-email', eErr],
        ['user-form-password', pErr],
      ])
    ) {
      return;
    }

    setSaving(true);
    try {
      if (currentEdit) {
        const payload: { name?: string; role?: UserRole; password?: string } = {
          name: formName().trim(),
          role: formRole(),
        };
        if (formPassword().trim()) {
          payload.password = formPassword();
        }
        const res = await updateUserAccount(currentEdit.id, payload, props.csrfToken);
        setUsers((prev) => prev.map((u) => (u.id === currentEdit.id ? res.user : u)));
        if (currentEdit.id === props.currentUser.id) {
          props.onCurrentUserUpdated(res.user);
        }
        setModalOpen(false);
        showNotice(`Data pengguna ${res.user.name} berhasil diperbarui.`);
      } else {
        const res = await createUserAccount(
          {
            name: formName().trim(),
            email: formEmail().trim(),
            role: formRole(),
            password: formPassword(),
          },
          props.csrfToken,
        );
        setUsers((prev) => [...prev, res.user]);
        setModalOpen(false);
        showNotice(`Akun baru untuk ${res.user.name} berhasil ditambahkan.`);
      }
    } catch (err) {
      setFormError(getErrorMessage(err, 'Gagal menyimpan data pengguna.'));
    } finally {
      setSaving(false);
    }
  };

  const buildMenuItems = (user: ManagedUser): ActionMenuItem[] => {
    const items: ActionMenuItem[] = [];
    if (canModifyTarget(user)) {
      items.push({
        label: 'Edit pengguna',
        icon: () => <EditIcon size={15} />,
        onClick: () => openEditModal(user),
      });
    }
    items.push({
      label: 'Salin email',
      icon: () => <MailIcon size={15} />,
      onClick: () => {
        navigator.clipboard?.writeText(user.email).catch(() => {});
        showNotice(`Email ${user.email} disalin.`);
      },
    });
    if (user.id !== props.currentUser.id && canModifyTarget(user)) {
      items.push({
        label: 'Hapus pengguna',
        icon: () => <TrashIcon size={15} />,
        danger: true,
        dividerBefore: true,
        onClick: () => setPendingDeleteUser(user),
      });
    }
    return items;
  };

  return (
    <section
      class="bg-[var(--surface-card)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5 space-y-4"
      aria-label="Manajemen Pengguna"
    >
      <Show when={errorMsg()}>
        <div
          class="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-[var(--radius-control)] border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 text-xs font-medium text-red-700 dark:text-red-300"
          role="alert"
        >
          <span>{errorMsg()}</span>
          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              class="px-2.5 py-1 rounded-[var(--radius-compact)] border border-red-300 dark:border-red-500/40 bg-white/80 dark:bg-transparent text-xs font-semibold hover:bg-red-100/80 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
              onClick={() => void loadUsers()}
            >
              Coba lagi
            </button>
            <button
              type="button"
              class="text-xs font-semibold underline hover:opacity-80 cursor-pointer"
              onClick={() => setErrorMsg('')}
            >
              Tutup
            </button>
          </div>
        </div>
      </Show>

      <Show when={noticeMsg()}>
        <div
          class="px-3.5 py-2.5 rounded-[var(--radius-control)] border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-xs font-medium text-emerald-700 dark:text-emerald-300"
          role="status"
        >
          {noticeMsg()}
        </div>
      </Show>

      {/* Search & Role Filters */}
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="relative flex-1 min-w-[220px] max-w-md">
          <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] inline-flex">
            <SearchIcon size={16} />
          </span>
          <input
            type="search"
            class="domain-input !pl-9"
            placeholder="Cari nama atau email pengguna..."
            value={query()}
            onInput={(e) => setQuery(e.currentTarget.value)}
          />
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <For
            each={[
              { id: 'ALL' as const, label: 'Semua' },
              { id: 'Owner' as const, label: 'Pemilik' },
              { id: 'Admin' as const, label: 'Admin' },
              { id: 'Editor' as const, label: 'Editor' },
              { id: 'Author' as const, label: 'Penulis' },
            ]}
          >
            {(chip) => (
              <button
                type="button"
                class={filterChipClass(roleFilter() === chip.id)}
                onClick={() => setRoleFilter(chip.id)}
              >
                {chip.label}
              </button>
            )}
          </For>
        </div>
      </div>

      {/* Users Table */}
      <Show
        when={!loading()}
        fallback={
          <div class="py-10 text-center text-sm text-[var(--text-muted)]">
            Memuat daftar pengguna...
          </div>
        }
      >
        <Show
          when={filteredUsers().length > 0}
          fallback={
            <EmptyState
              variant={query().trim() || roleFilter() !== 'ALL' ? 'search' : 'users'}
              title={
                query().trim() || roleFilter() !== 'ALL'
                  ? 'Pengguna tidak ditemukan'
                  : 'Belum ada pengguna tim'
              }
              description={
                query().trim() || roleFilter() !== 'ALL'
                  ? 'Tidak ada akun yang cocok dengan filter peran atau kata kunci pencarian.'
                  : 'Tambahkan anggota tim dengan peran Admin, Editor, atau Penulis untuk berkolaborasi.'
              }
              actionLabel={
                query().trim() || roleFilter() !== 'ALL' ? 'Reset filter' : 'Tambah pengguna baru'
              }
              onAction={() => {
                if (query().trim() || roleFilter() !== 'ALL') {
                  setQuery('');
                  setRoleFilter('ALL');
                } else {
                  openCreateModal();
                }
              }}
            />
          }
        >
          <div class="overflow-x-auto rounded-[var(--radius-panel)] border border-[var(--border-subtle)]">
            <table class="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr class="bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th class="px-4 py-3">Pengguna</th>
                  <th class="px-4 py-3">Peran</th>
                  <th class="px-4 py-3">2FA</th>
                  <th class="px-4 py-3">Sesi Aktif</th>
                  <th class="px-4 py-3">Bergabung</th>
                  <th class="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--border-subtle)]">
                <For each={paginatedUsers()}>
                  {(user) => {
                    const isSelf = () => user.id === props.currentUser.id;
                    const editable = () => canModifyTarget(user);
                    return (
                      <tr class="hover:bg-[var(--surface-hover)] transition-colors">
                        <td class="px-4 py-3">
                          <div class="flex items-center gap-2">
                            <strong class="font-semibold text-[var(--text-primary)]">
                              {user.name}
                            </strong>
                            <Show when={isSelf()}>
                              <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300">
                                Anda
                              </span>
                            </Show>
                          </div>
                          <span class="text-xs text-[var(--text-muted)]">{user.email}</span>
                        </td>

                        <td class="px-4 py-3">
                          <Show
                            when={editable()}
                            fallback={
                              <span
                                class={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${roleBadgeClass(user.role)}`}
                              >
                                {roleLabel(user.role)}
                              </span>
                            }
                          >
                            <SelectDropdown<UserRole>
                              variant="pill"
                              ariaLabel={`Ubah peran ${user.name}`}
                              value={user.role}
                              options={assignableRoleOptions()}
                              onChange={(nextRole) => void handleInlineRoleChange(user, nextRole)}
                            />
                          </Show>
                        </td>

                        <td class="px-4 py-3">
                          <span
                            class={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${
                              user.totpEnabled
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'bg-gray-100 text-gray-600 dark:bg-[#27272a] dark:text-zinc-300'
                            }`}
                          >
                            {user.totpEnabled ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>

                        <td class="px-4 py-3 text-[var(--text-secondary)]">
                          {user.activeSessionsCount} sesi
                        </td>

                        <td class="px-4 py-3 text-[var(--text-secondary)]">
                          {formatDateId(user.createdAt)}
                        </td>

                        <td class="px-4 py-3 text-right">
                          <ActionMenu
                            ariaLabel={`Opsi aksi pengguna ${user.name}`}
                            items={buildMenuItems(user)}
                          />
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </table>
          </div>

          <Pagination
            page={page()}
            pageSize={pageSize()}
            totalItems={filteredUsers().length}
            itemLabel="pengguna"
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </Show>
      </Show>

      {/* Modal Tambah / Edit Pengguna */}
      <Show when={modalOpen()}>
        <Portal>
          <div
            class="modal-backdrop"
            onClick={() => {
              if (!saving()) setModalOpen(false);
            }}
          >
            <div
              class="modal-card modal-card-wide"
              role="dialog"
              aria-modal="true"
              aria-labelledby="user-modal-heading"
              onClick={(e) => e.stopPropagation()}
            >
              <div class="modal-header">
                <h2 id="user-modal-heading" class="modal-title">
                  {editingUser() ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
                </h2>
                <button
                  type="button"
                  class="modal-close"
                  aria-label="Tutup modal pengguna"
                  disabled={saving()}
                  onClick={() => {
                    if (!saving()) setModalOpen(false);
                  }}
                >
                  <CloseIcon size={18} />
                </button>
              </div>

              <form class="space-y-4" onSubmit={handleSubmitModal} novalidate>
                <Show when={formError()}>
                  <div
                    class="px-3 py-2 rounded-[var(--radius-control)] border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 text-xs font-medium text-red-700 dark:text-red-300"
                    role="alert"
                  >
                    {formError()}
                  </div>
                </Show>

                <div class="space-y-1.5">
                  <label
                    for="user-form-name"
                    class="inline-block w-fit cursor-pointer text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Nama Lengkap <span aria-hidden="true" class="text-red-500">*</span>
                  </label>
                  <input
                    id="user-form-name"
                    name="name"
                    type="text"
                    autocomplete="name"
                    class="domain-input"
                    placeholder="Contoh: Nadia Pratama"
                    value={formName()}
                    aria-invalid={nameError() ? 'true' : 'false'}
                    aria-describedby={nameError() ? 'user-form-name-error' : undefined}
                    onInput={(e) => {
                      setFormName(e.currentTarget.value);
                      if (nameError()) setNameError(null);
                      if (formError()) setFormError('');
                    }}
                    onBlur={() => {
                      if (formName().trim()) {
                        setNameError(
                          validateRequiredText(formName(), 'Nama lengkap', {
                            minLength: 2,
                            maxLength: 80,
                          }),
                        );
                      }
                    }}
                    required
                  />
                  <FieldError id="user-form-name-error" message={nameError()} />
                </div>

                <div class="space-y-1.5">
                  <label
                    for="user-form-email"
                    class="inline-block w-fit cursor-pointer text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Email <span aria-hidden="true" class="text-red-500">*</span>
                  </label>
                  <input
                    id="user-form-email"
                    name="email"
                    type="email"
                    autocomplete="email"
                    autocapitalize="none"
                    autocorrect="off"
                    spellcheck={false}
                    class="domain-input"
                    placeholder="nadia@publikasi.id"
                    value={formEmail()}
                    disabled={Boolean(editingUser())}
                    aria-invalid={emailError() ? 'true' : 'false'}
                    aria-describedby={emailError() ? 'user-form-email-error' : undefined}
                    onInput={(e) => {
                      setFormEmail(e.currentTarget.value);
                      if (emailError()) setEmailError(null);
                      if (formError()) setFormError('');
                    }}
                    onBlur={() => {
                      if (!editingUser() && formEmail().trim()) {
                        setEmailError(validateEmail(formEmail()));
                      }
                    }}
                    required
                  />
                  <FieldError id="user-form-email-error" message={emailError()} />
                </div>

                <div class="space-y-1.5">
                  <div class="flex items-center gap-1">
                    <span class="text-xs font-semibold text-[var(--text-secondary)]">
                      Peran Akses
                    </span>
                    <InfoTooltip
                      label="Informasi peran akses"
                      text="Menentukan hak akses anggota tim terhadap artikel, halaman, kategori, media, dan manajemen pengguna."
                    />
                  </div>
                  <SelectDropdown<UserRole>
                    ariaLabel="Pilih peran pengguna"
                    value={formRole()}
                    options={assignableRoleOptions()}
                    onChange={setFormRole}
                  />
                </div>

                <div class="space-y-1.5">
                  <label
                    for="user-form-password"
                    class="inline-block w-fit cursor-pointer text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {editingUser() ? (
                      'Kata Sandi Baru (Opsional)'
                    ) : (
                      <>
                        Kata Sandi Awal <span aria-hidden="true" class="text-red-500">*</span>
                      </>
                    )}
                  </label>
                  <input
                    id="user-form-password"
                    name="password"
                    type="password"
                    autocomplete="new-password"
                    class="domain-input"
                    placeholder={
                      editingUser()
                        ? 'Kosongkan jika tidak ingin mengubah sandi'
                        : 'Minimal 8 karakter'
                    }
                    value={formPassword()}
                    aria-invalid={passwordError() ? 'true' : 'false'}
                    aria-describedby={passwordError() ? 'user-form-password-error' : undefined}
                    onInput={(e) => {
                      setFormPassword(e.currentTarget.value);
                      if (passwordError()) setPasswordError(null);
                      if (formError()) setFormError('');
                    }}
                    onBlur={() => {
                      if (formPassword()) {
                        setPasswordError(
                          validatePassword(formPassword(), {
                            required: !editingUser(),
                            minLength: 8,
                          }),
                        );
                      }
                    }}
                    required={!editingUser()}
                  />
                  <FieldError id="user-form-password-error" message={passwordError()} />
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
                    {saving()
                      ? 'Menyimpan...'
                      : editingUser()
                        ? 'Simpan Perubahan'
                        : 'Tambah Pengguna'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </Portal>
      </Show>

      <ConfirmModal
        open={Boolean(pendingDeleteUser())}
        title="Hapus pengguna?"
        description={
          <>
            Akun{' '}
            <strong class="font-semibold text-[var(--text-primary)] break-words">
              {pendingDeleteUser()?.name ?? ''}
            </strong>{' '}
            akan dihapus permanen beserta akses loginnya.
          </>
        }
        confirmLabel="Hapus"
        busyLabel="Menghapus..."
        busy={deletingUser()}
        onCancel={() => setPendingDeleteUser(null)}
        onConfirm={confirmDeleteUser}
      />
    </section>
  );
};
