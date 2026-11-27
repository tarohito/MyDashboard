import { Show, createSignal, onCleanup, onMount, type Component } from 'solid-js';
import {
  BellIcon,
  BillingCardIcon,
  BrandLogoIcon,
  CoinIcon,
  LogoutIcon,
  ShieldLockIcon,
  UserIcon,
} from './Icons';

interface TopBarProps {
  activeOrderCount: number;
  userEmail: string;
  onQuickOrders: () => void;
  onNavigateHome: () => void;
  onLogout: () => void;
}

export const TopBar: Component<TopBarProps> = (props) => {
  const [unreadCount, setUnreadCount] = createSignal(1);
  const [openMenu, setOpenMenu] = createSignal<'notif' | 'profile' | null>(null);

  let dropdownAreaRef: HTMLDivElement | undefined;

  const toggleMenu = (target: 'notif' | 'profile') => {
    setOpenMenu((prev) => (prev === target ? null : target));
  };

  onMount(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (!openMenu()) return;
      const target = e.target as Node | null;
      if (dropdownAreaRef && target && !dropdownAreaRef.contains(target)) {
        setOpenMenu(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openMenu()) {
        setOpenMenu(null);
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
          aria-label="Lihat orderan jasa aktif"
          onClick={props.onQuickOrders}
        >
          <span class="referral-coin-badge">
            <CoinIcon size={15} />
          </span>
          <span class="referral-pill-text">
            <span class="referral-pill-text-full">Orderan jasa aktif saat ini: </span>
            <strong>{props.activeOrderCount} Order</strong>
          </span>
        </button>
      </div>

      <div class="topbar-right" ref={dropdownAreaRef}>
        <button
          type="button"
          class="topbar-icon-btn"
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
          class="topbar-icon-btn"
          aria-label="Profil akun"
          aria-expanded={openMenu() === 'profile'}
          onClick={() => toggleMenu('profile')}
        >
          <UserIcon />
        </button>

        <Show when={openMenu() === 'notif'}>
          <div class="topbar-dropdown" role="dialog" aria-label="Daftar notifikasi">
            <div class="topbar-dropdown-header">
              <span>Notifikasi</span>
              <Show when={unreadCount() > 0}>
                <button
                  type="button"
                  class="topbar-dropdown-clear"
                  onClick={() => setUnreadCount(0)}
                >
                  Tandai dibaca
                </button>
              </Show>
            </div>
            <div class="notif-item">
              <div class="notif-item-title">Orderan baru masuk (ORD-104)</div>
              <div>Andi Pratama memesan pembuatan website Company Profile + SEO.</div>
            </div>
          </div>
        </Show>

        <Show when={openMenu() === 'profile'}>
          <div class="topbar-dropdown" role="dialog" aria-label="Menu pengguna">
            <div class="profile-summary">
              <div class="profile-name">Studio Tarohito</div>
              <div class="profile-email">{props.userEmail}</div>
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
              onClick={() => setOpenMenu(null)}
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
                props.onQuickOrders();
              }}
            >
              <span class="dropdown-item-icon">
                <BillingCardIcon size={18} />
              </span>
              <span>Rekap Orderan Jasa</span>
            </button>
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
