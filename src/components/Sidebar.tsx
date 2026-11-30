import { For, Show, createMemo, createSignal, onCleanup, type Component, type JSX } from 'solid-js';
import {
  canManagePagesAndTags,
  canManageUsers,
  type UserRole,
} from '../services/authClient';
import {
  ChevronRightIcon,
  CloseIcon,
  GalleryIcon,
  HomeIcon,
  PagesIcon,
  PostsIcon,
  TagsIcon,
  TrashIcon,
  UserIcon,
  ViewSiteIcon,
} from './Icons';

export type NavSectionId =
  | 'dashboard'
  | 'view-site'
  | 'posts'
  | 'pages'
  | 'tags'
  | 'gallery'
  | 'users'
  | 'trash'
  | 'account';

export type PostsSubId =
  | 'all'
  | 'drafts'
  | 'scheduled'
  | 'published';

interface SidebarProps {
  activeNav: NavSectionId;
  activePostsSub: PostsSubId;
  userRole: UserRole;
  minimized?: boolean;
  mobileOpen: boolean;
  onSelectNav: (nav: NavSectionId) => void;
  onSelectPostsSub: (sub: PostsSubId) => void;
  onNewPost: () => void;
  onCloseMobile: () => void;
}

interface NavItemDef {
  id: NavSectionId;
  label: string;
  icon: () => JSX.Element;
}

interface PostsSubDef {
  id: PostsSubId;
  label: string;
}

export const Sidebar: Component<SidebarProps> = (props) => {
  const [postsOpen, setPostsOpen] = createSignal(true);
  const [isScrolling, setIsScrolling] = createSignal(false);
  let scrollHideTimer: number | undefined;

  const handleSidebarScroll = () => {
    setIsScrolling(true);
    window.clearTimeout(scrollHideTimer);
    scrollHideTimer = window.setTimeout(() => {
      setIsScrolling(false);
    }, 700);
  };

  onCleanup(() => {
    window.clearTimeout(scrollHideTimer);
  });

  const topItems: NavItemDef[] = [
    { id: 'dashboard', label: 'Dasbor', icon: () => <HomeIcon size={18} /> },
    { id: 'view-site', label: 'Lihat situs', icon: () => <ViewSiteIcon size={18} /> },
  ];

  const postsSubItems: PostsSubDef[] = [
    { id: 'drafts', label: 'Draf' },
    { id: 'scheduled', label: 'Dijadwalkan' },
    { id: 'published', label: 'Terbit' },
  ];

  const middleItems = createMemo<NavItemDef[]>(() => {
    const items: NavItemDef[] = [];
    if (canManagePagesAndTags(props.userRole)) {
      items.push(
        { id: 'pages', label: 'Halaman', icon: () => <PagesIcon size={18} /> },
        { id: 'tags', label: 'Kategori', icon: () => <TagsIcon size={18} /> },
      );
    }
    items.push({ id: 'gallery', label: 'Galeri', icon: () => <GalleryIcon size={18} /> });
    if (canManageUsers(props.userRole)) {
      items.push({ id: 'users', label: 'Pengguna', icon: () => <UserIcon size={18} /> });
    }
    items.push({ id: 'trash', label: 'Tempat Sampah', icon: () => <TrashIcon size={18} /> });
    return items;
  });

  const navItemClass = (active: boolean) =>
    `nav-item group w-full flex items-center gap-[11px] rounded-[var(--radius-control)] border-0 text-left text-[13.5px] transition-all duration-150 ${
      active
        ? 'is-active bg-[var(--surface-white)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-active-nav)]'
        : 'bg-transparent text-[#363945] dark:text-slate-300 font-medium hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <>
      <div
        class={`sidebar-backdrop ${props.mobileOpen ? 'is-open' : ''}`}
        onClick={props.onCloseMobile}
      />

      <aside
        class={`sidebar shrink-0 bg-[var(--sidebar-bg)] border-r border-[#eaecf0] dark:border-[var(--border-subtle)] flex flex-col justify-between select-none ${
          props.mobileOpen ? 'is-open' : ''
        } ${props.minimized ? 'is-minimized' : ''}`}
        aria-label="Navigasi utama"
      >
        <div
          class={`sidebar-scroll flex-1 overflow-y-auto ${
            isScrolling() ? 'is-scrolling' : ''
          }`}
          onScroll={handleSidebarScroll}
        >
          <nav class="nav-group flex flex-col gap-1" aria-label="Menu utama">
            {/* Dashboard & View site */}
            <For each={topItems}>
              {(item) => {
                const isActive = () => props.activeNav === item.id;
                return (
                  <button
                    type="button"
                    class={navItemClass(isActive())}
                    aria-label={item.label}
                    onClick={() => props.onSelectNav(item.id)}
                  >
                    <span
                      class={`nav-icon inline-flex items-center justify-center w-[22px] h-[22px] shrink-0 ${
                        isActive()
                          ? 'text-[var(--text-primary)]'
                          : 'text-[#4b4f5e] dark:text-slate-400 group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {item.icon()}
                    </span>
                    <span class="nav-label truncate">{item.label}</span>
                  </button>
                );
              }}
            </For>

            {/* Posts (unified row with chevron) + collapsible submenu */}
            <div class="flex flex-col">
              <button
                type="button"
                class={navItemClass(
                  props.activeNav === 'posts' && props.activePostsSub === 'all',
                )}
                aria-label="Postingan"
                aria-expanded={postsOpen()}
                onClick={() => {
                  if (props.activeNav === 'posts') {
                    setPostsOpen((v) => !v);
                  } else {
                    setPostsOpen(true);
                    props.onSelectPostsSub('all');
                  }
                }}
              >
                <span
                  class={`nav-icon inline-flex items-center justify-center w-[22px] h-[22px] shrink-0 ${
                    props.activeNav === 'posts' && props.activePostsSub === 'all'
                      ? 'text-[var(--text-primary)]'
                      : 'text-[#4b4f5e] dark:text-slate-400 group-hover:text-[var(--text-primary)]'
                  }`}
                >
                  <PostsIcon size={18} />
                </span>
                <span class="nav-label truncate">Postingan</span>
                <span
                  class="posts-add-btn ml-auto inline-flex items-center justify-center w-5 h-5 shrink-0 text-[#525866] dark:text-slate-400 group-hover:text-[var(--text-primary)]"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPostsOpen((v) => !v);
                  }}
                >
                  <ChevronRightIcon
                    size={15}
                    class={`transition-transform duration-150 ${postsOpen() ? 'rotate-90' : ''}`}
                  />
                </span>
              </button>

              {/* Vertical guide line alongside Draf - Buletin */}
              <Show when={postsOpen()}>
                <div
                  class="posts-submenu my-1 ml-[23px] pl-3.5 border-l border-[var(--tree-line)] flex-col gap-0.5"
                  role="group"
                  aria-label="Filter Postingan"
                >
                  <For each={postsSubItems}>
                    {(sub) => {
                      const isSubActive = () =>
                        props.activeNav === 'posts' && props.activePostsSub === sub.id;
                      return (
                        <button
                          type="button"
                          class={`w-full flex items-center justify-between gap-2 px-2.5 py-[7px] rounded-[var(--radius-compact)] border-0 text-left text-[13.5px] transition-all duration-150 ${
                            isSubActive()
                              ? 'bg-[var(--surface-white)] text-[var(--text-primary)] font-semibold shadow-[var(--shadow-active-nav)]'
                              : 'bg-transparent text-[#4b4f5e] dark:text-slate-400 font-normal hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)]'
                          }`}
                          onClick={() => props.onSelectPostsSub(sub.id)}
                        >
                          <span class="truncate">{sub.label}</span>
                        </button>
                      );
                    }}
                  </For>
                </div>
              </Show>
            </div>

            {/* Halaman, Kategori, Anggota, Pengguna */}
            <For each={middleItems()}>
              {(item) => {
                const isActive = () => props.activeNav === item.id;
                return (
                  <button
                    type="button"
                    class={navItemClass(isActive())}
                    aria-label={item.label}
                    onClick={() => props.onSelectNav(item.id)}
                  >
                    <span
                      class={`nav-icon inline-flex items-center justify-center w-[22px] h-[22px] shrink-0 ${
                        isActive()
                          ? 'text-[var(--text-primary)]'
                          : 'text-[#4b4f5e] dark:text-slate-400 group-hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {item.icon()}
                    </span>
                    <span class="nav-label truncate">{item.label}</span>
                  </button>
                );
              }}
            </For>
          </nav>
        </div>

        <div class="mobile-drawer-close-wrap">
          <button
            type="button"
            class="mobile-drawer-close-btn"
            aria-label="Tutup menu navigasi"
            onClick={props.onCloseMobile}
          >
            <CloseIcon size={20} />
          </button>
        </div>
      </aside>
    </>
  );
};
