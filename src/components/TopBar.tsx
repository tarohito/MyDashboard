import { For, Show, createMemo, createSignal, onCleanup, onMount, type Component } from 'solid-js';
import {
  BellIcon,
  BillingCardIcon,
  BrandLogoIcon,
  CoinIcon,
  LogoutIcon,
  MonitorIcon,
  MoonIcon,
  MoreVerticalIcon,
  OrdersIcon,
  ShieldLockIcon,
  SunIcon,
  ThemeContrastIcon,
  UserIcon,
} from './Icons';

import { formatCount } from '../data/dashboardStore';
import type { ThemePreference } from '../data/themeStore';
import type { AuthUser } from '../services/authClient';

interface TopBarProps {
  memberCount: number;
  user: AuthUser;
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  onQuickMembers: () => void;
  onQuickPosts: () => void;
  onNavigateHome: () => void;
  onOpenSecurity: () => void;
  onLogout: () => void;
}

interface NotificationItem {
  id: string;
  title: string;
  description: string;
  actionLabel: string;
  unread: boolean;
}

export const TopBar: Component<TopBarProps> = (props) => {
  const [notifications, setNotifications] = createSignal<NotificationItem[]>([
    {
      id: 'notif-1',
      title: 'Postingan terjadwal siap diterbitkan',
      description:
        'Edisi Khusus: Tren Desain Editorial & Tipografi 2027 dijadwalkan terbit 02 Des 2026.',
      actionLabel: 'Lihat Postingan',
      unread: true,
    },
  ]);

  const [openMenu, setOpenMenu] = createSignal<'notif' | 'profile' | null>(null);
  const [openCardMenuId, setOpenCardMenuId] = createSignal<string | null>(null);

  let dropdownAreaRef: HTMLDivElement | undefined;

  const unreadCount = createMemo(
    () => notifications().filter((n) => n.unread).length,
  );

  const toggleMenu = (target: 'notif' | 'profile') => {
    setOpenCardMenuId(null);
    setOpenMenu((prev) => (prev === target ? null : target));
  };

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    setOpenCardMenuId(null);
  };

  const markOneRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, unread: false } : n)),
    );
    setOpenCardMenuId(null);
  };

  const dismissOne = (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    setOpenCardMenuId(null);
  };

  onMount(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (!openMenu()) return;
      const target = e.target as Node | null;
      if (dropdownAreaRef && target && !dropdownAreaRef.contains(target)) {
        setOpenMenu(null);
        setOpenCardMenuId(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openMenu()) {
        setOpenMenu(null);
        setOpenCardMenuId(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    onCleanup(() => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    });
  });

  return (
    <header class="topbar">
      <div class="topbar-left">
        <button
          type="button"
          class="brand-logo-btn"
          aria-label="Dasbor"
          onClick={props.onNavigateHome}
        >
          <BrandLogoIcon size={28} />
        </button>

        <button
          type="button"
          class="referral-pill"
          aria-label="Lihat anggota aktif"
          onClick={props.onQuickMembers}
        >
          <span class="referral-coin-badge">
            <CoinIcon size={15} />
          </span>
          <span class="referral-pill-text">
            <span class="referral-pill-text-full">Anggota terverifikasi saat ini: </span>
            <strong>{formatCount(props.memberCount)} Anggota</strong>
          </span>
        </button>
      </div>

      <div class="topbar-right" ref={dropdownAreaRef}>
        <button
          type="button"
          class={`topbar-icon-btn ${openMenu() === 'notif' ? 'is-active' : ''}`}
          aria-label="Notifikasi"
          aria-expanded={openMenu() === 'notif'}
          onClick={() => toggleMenu('notif')}
        >
          <BellIcon />
          <Show when={unreadCount() > 0}>
            <span class="notif-badge">{unreadCount()}</span>
          </Show>
        </button>

        <button
          type="button"
          class={`topbar-icon-btn ${openMenu() === 'profile' ? 'is-active' : ''}`}
          aria-label="Profil akun"
          aria-expanded={openMenu() === 'profile'}
          onClick={() => toggleMenu('profile')}
        >
          <UserIcon />
        </button>

        <Show when={openMenu() === 'notif'}>
          <div class="topbar-dropdown notif-dropdown" role="dialog" aria-label="Notifikasi">
            <div class="notif-dropdown-header">
              <span class="notif-dropdown-title">Notifikasi</span>
              <Show when={unreadCount() > 0}>
                <button
                  type="button"
                  class="topbar-dropdown-clear"
                  onClick={markAllRead}
                >
                  Tandai semua sudah dibaca
                </button>
              </Show>
            </div>

            <Show
              when={notifications().length > 0}
              fallback={
                <div class="notif-card notif-empty">
                  <span>Semua notifikasi sudah ditangani.</span>
                </div>
              }
            >
              <div class="notif-card-list">
                <For each={notifications()}>
                  {(item) => (
                    <div class="notif-card">
                      <div class="notif-card-icon">
                        <OrdersIcon size={18} />
                      </div>

                      <div class="notif-card-body">
                        <div class="notif-card-title-row">
                          <Show when={item.unread}>
                            <span class="notif-unread-dot" aria-label="Belum dibaca" />
                          </Show>
                          <span class="notif-card-title">{item.title}</span>
                        </div>
                        <p class="notif-card-desc">{item.description}</p>
                        <button
                          type="button"
                          class="notif-card-cta"
                          onClick={() => {
                            markOneRead(item.id);
                            setOpenMenu(null);
                            props.onQuickPosts();
                          }}
                        >
                          {item.actionLabel}
                        </button>
                      </div>

                      <div class="notif-card-menu-wrap">
                        <button
                          type="button"
                          class="notif-more-btn"
                          aria-label="Opsi notifikasi"
                          onClick={() =>
                            setOpenCardMenuId((prev) => (prev === item.id ? null : item.id))
                          }
                        >
                          <MoreVerticalIcon size={16} />
                        </button>

                        <Show when={openCardMenuId() === item.id}>
                          <div class="notif-card-popover">
                            <Show when={item.unread}>
                              <button
                                type="button"
                                class="dropdown-action-btn"
                                onClick={() => markOneRead(item.id)}
                              >
                                Tandai dibaca
                              </button>
                            </Show>
                            <button
                              type="button"
                              class="dropdown-action-btn is-danger"
                              onClick={() => dismissOne(item.id)}
                            >
                              Hapus
                            </button>
                          </div>
                        </Show>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </Show>

        <Show when={openMenu() === 'profile'}>
          <div class="topbar-dropdown" role="dialog" aria-label="Menu pengguna">
            <div class="profile-summary">
              <div class="profile-name">{props.user.name}</div>
              <div class="profile-email">{props.user.email}</div>
            </div>
            <button
              type="button"
              class="dropdown-action-btn"
              onClick={() => setOpenMenu(null)}
            >
              <span class="dropdown-item-icon">
                <UserIcon size={18} />
              </span>
              <span>Informasi Akun</span>
            </button>
            <button
              type="button"
              class="dropdown-action-btn"
              onClick={() => {
                setOpenMenu(null);
                props.onOpenSecurity();
              }}
            >
              <span class="dropdown-item-icon">
                <ShieldLockIcon size={18} />
              </span>
              <span>Keamanan &amp; Sesi</span>
            </button>
            <button
              type="button"
              class="dropdown-action-btn"
              onClick={() => {
                setOpenMenu(null);
                props.onQuickMembers();
              }}
            >
              <span class="dropdown-item-icon">
                <BillingCardIcon size={18} />
              </span>
              <span>Kelola Anggota</span>
            </button>

            <div class="flex items-center justify-between gap-2.5 pl-3 pr-1.5 py-1.5 mt-0.5">
              <div class="inline-flex items-center gap-[11px] text-[13.5px] font-medium text-[#363945] dark:text-slate-300">
                <span class="dropdown-item-icon">
                  <ThemeContrastIcon size={18} />
                </span>
                <span>Tema</span>
              </div>
              <div
                class="inline-flex items-center gap-0.5 p-[3px] rounded-full bg-[#f1f2f6] dark:bg-[#0f121b] border border-gray-900/5 dark:border-[var(--border-subtle)]"
                role="radiogroup"
                aria-label="Pilih tema tampilan"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={props.theme === 'light'}
                  aria-label="Tema terang"
                  data-tooltip="Terang"
                  class={`w-7 h-[26px] p-0 border-0 rounded-full inline-flex items-center justify-center transition-all duration-150 ${
                    props.theme === 'light'
                      ? 'bg-[var(--surface-white)] dark:bg-[#252b3b] text-[var(--text-primary)] dark:text-slate-50 shadow-xs'
                      : 'bg-transparent text-gray-500 dark:text-slate-400 hover:text-[var(--text-primary)]'
                  }`}
                  onClick={() => props.onChangeTheme('light')}
                >
                  <SunIcon size={15} />
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={props.theme === 'dark'}
                  aria-label="Tema gelap"
                  data-tooltip="Gelap"
                  class={`w-7 h-[26px] p-0 border-0 rounded-full inline-flex items-center justify-center transition-all duration-150 ${
                    props.theme === 'dark'
                      ? 'bg-[var(--surface-white)] dark:bg-[#252b3b] text-[var(--text-primary)] dark:text-slate-50 shadow-xs'
                      : 'bg-transparent text-gray-500 dark:text-slate-400 hover:text-[var(--text-primary)]'
                  }`}
                  onClick={() => props.onChangeTheme('dark')}
                >
                  <MoonIcon size={15} />
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={props.theme === 'system'}
                  aria-label="Ikuti tema sistem"
                  data-tooltip="Sistem"
                  class={`w-7 h-[26px] p-0 border-0 rounded-full inline-flex items-center justify-center transition-all duration-150 ${
                    props.theme === 'system'
                      ? 'bg-[var(--surface-white)] dark:bg-[#252b3b] text-[var(--text-primary)] dark:text-slate-50 shadow-xs'
                      : 'bg-transparent text-gray-500 dark:text-slate-400 hover:text-[var(--text-primary)]'
                  }`}
                  onClick={() => props.onChangeTheme('system')}
                >
                  <MonitorIcon size={15} />
                </button>
              </div>
            </div>

            <div class="dropdown-divider" />
            <button
              type="button"
              class="dropdown-action-btn is-danger"
              onClick={() => {
                setOpenMenu(null);
                props.onLogout();
              }}
            >
              <span class="dropdown-item-icon">
                <LogoutIcon size={18} />
              </span>
              <span>Keluar</span>
            </button>
          </div>
        </Show>
      </div>
    </header>
  );
};
