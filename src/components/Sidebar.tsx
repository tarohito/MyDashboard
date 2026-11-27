import { For, Show, createSignal, onCleanup, type Component, type JSX } from 'solid-js';
import { formatCount } from '../data/dashboardStore';
import {
  ChevronRightIcon,
  CloseIcon,
  GhostProIcon,
  HomeIcon,
  MembersIcon,
  PagesIcon,
  PercentIcon,
  PlusIcon,
  PostsIcon,
  TagsIcon,
  ViewSiteIcon,
} from './Icons';

export type NavSectionId =
  | 'dashboard'
  | 'view-site'
  | 'posts'
  | 'pages'
  | 'tags'
  | 'members'
  | 'offers'
  | 'ghost-pro';

export type PostsSubId =
  | 'all'
  | 'drafts'
  | 'scheduled'
  | 'published'
  | 'free'
  | 'paid'
  | 'newsletters';

interface SidebarProps {
  activeNav: NavSectionId;
  activePostsSub: PostsSubId;
  memberCount: number;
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
  dotClass?: string;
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
    { id: 'dashboard', label: 'Dashboard', icon: () => <HomeIcon size={18} /> },
    { id: 'view-site', label: 'View site', icon: () => <ViewSiteIcon size={18} /> },
  ];

  const postsSubItems: PostsSubDef[] = [
    { id: 'drafts', label: 'Drafts' },
    { id: 'scheduled', label: 'Scheduled' },
    { id: 'published', label: 'Published' },
    { id: 'free', label: 'Free posts', dotClass: 'bg-amber-500' },
    { id: 'paid', label: 'Paid posts', dotClass: 'bg-green-500' },
    { id: 'newsletters', label: 'Newsletters', dotClass: 'bg-red-500' },
  ];

  const middleItems: NavItemDef[] = [
    { id: 'pages', label: 'Pages', icon: () => <PagesIcon size={18} /> },
    { id: 'tags', label: 'Tags', icon: () => <TagsIcon size={18} /> },
    { id: 'members', label: 'Members', icon: () => <MembersIcon size={18} /> },
    { id: 'offers', label: 'Offers', icon: () => <PercentIcon size={18} /> },
  ];

  const navItemClass = (active: boolean) =>
    `nav-item group w-full flex items-center gap-[11px] px-3 py-[9px] rounded-[var(--radius-control)] border-0 text-left text-[13.5px] transition-all duration-150 ${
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
        }`}
        aria-label="Navigasi utama"
      >
        <div
          class={`sidebar-scroll flex-1 overflow-y-auto px-2.5 pt-3.5 pb-4 ${
            isScrolling() ? 'is-scrolling' : ''
          }`}
          onScroll={handleSidebarScroll}
        >
          {/* Group 1: Dashboard & View site */}
          <nav class="nav-group flex flex-col gap-0.5" aria-label="Navigasi atas">
            <For each={topItems}>
              {(item) => {
                const isActive = () => props.activeNav === item.id;
                return (
                  <button
                    type="button"
                    class={navItemClass(isActive())}
                    title={item.label}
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

          {/* Group 2: Posts + Collapse/Expand + Quick Add (+) + Submenu with vertical guide line */}
          <nav
            class="nav-group sidebar-section-gap mt-5 flex flex-col gap-0.5"
            aria-label="Postingan"
          >
            <div class="posts-header-row flex items-center justify-between gap-0.5">
              <button
                type="button"
                class={`${navItemClass(
                  props.activeNav === 'posts' && props.activePostsSub === 'all',
                )} flex-1 min-w-0`}
                title="Posts"
                aria-label="Posts"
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
                <span class="nav-label truncate">Posts</span>
              </button>

              <button
                type="button"
                class="posts-add-btn w-7 h-7 rounded-[var(--radius-compact)] border-0 bg-transparent text-[#525866] dark:text-slate-400 inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)]"
                title={postsOpen() ? 'Tutup submenu Posts' : 'Buka submenu Posts'}
                aria-label={postsOpen() ? 'Tutup submenu Posts' : 'Buka submenu Posts'}
                aria-expanded={postsOpen()}
                onClick={(e) => {
                  e.stopPropagation();
                  setPostsOpen((v) => !v);
                }}
              >
                <ChevronRightIcon
                  size={15}
                  class={`transition-transform duration-150 ${postsOpen() ? 'rotate-90' : ''}`}
                />
              </button>

              <button
                type="button"
                class="posts-add-btn w-7 h-7 mr-1 rounded-[var(--radius-compact)] border-0 bg-transparent text-[#525866] dark:text-slate-400 inline-flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)]"
                title="Buat post baru"
                aria-label="Buat post baru"
                onClick={(e) => {
                  e.stopPropagation();
                  props.onNewPost();
                }}
              >
                <PlusIcon size={15} />
              </button>
            </div>

            {/* Vertical guide line alongside Drafts - Newsletters */}
            <Show when={postsOpen()}>
              <div
                class="posts-submenu mt-1 ml-[23px] pl-3.5 border-l border-[var(--tree-line)] flex-col gap-0.5"
                role="group"
                aria-label="Filter Posts"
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
                        {sub.dotClass && (
                          <span
                            class={`sidebar-dot w-[7px] h-[7px] rounded-full shrink-0 ${sub.dotClass}`}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  }}
                </For>
              </div>
            </Show>
          </nav>

          {/* Group 3: Pages, Tags, Members (with count pill), Offers */}
          <nav
            class="nav-group sidebar-section-gap mt-5 flex flex-col gap-0.5"
            aria-label="Konten dan audiens"
          >
            <For each={middleItems}>
              {(item) => {
                const isActive = () => props.activeNav === item.id;
                return (
                  <button
                    type="button"
                    class={navItemClass(isActive())}
                    title={item.label}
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
                    {item.id === 'members' && (
                      <span class="members-count-pill ml-auto text-[11.5px] font-medium text-gray-500 dark:text-slate-300 bg-gray-200 dark:bg-[#252b3b] px-[7px] py-[2px] rounded-full leading-[1.3] shrink-0">
                        {formatCount(props.memberCount)}
                      </span>
                    )}
                  </button>
                );
              }}
            </For>
          </nav>

          {/* Group 4: Ghost(Pro) */}
          <nav
            class="nav-group sidebar-section-gap mt-5 flex flex-col gap-0.5"
            aria-label="Layanan"
          >
            <button
              type="button"
              class={navItemClass(props.activeNav === 'ghost-pro')}
              title="Ghost(Pro)"
              aria-label="Ghost(Pro)"
              onClick={() => props.onSelectNav('ghost-pro')}
            >
              <span
                class={`nav-icon inline-flex items-center justify-center w-[22px] h-[22px] shrink-0 ${
                  props.activeNav === 'ghost-pro'
                    ? 'text-[var(--text-primary)]'
                    : 'text-[#4b4f5e] dark:text-slate-400 group-hover:text-[var(--text-primary)]'
                }`}
              >
                <GhostProIcon size={18} />
              </span>
              <span class="nav-label truncate">Ghost(Pro)</span>
            </button>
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
