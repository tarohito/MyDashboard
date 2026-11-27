import { For, createSignal, onCleanup, type Component, type JSX } from 'solid-js';
import { formatCount } from '../data/dashboardStore';
import {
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
  dotColor?: 'yellow' | 'green' | 'red';
}

export const Sidebar: Component<SidebarProps> = (props) => {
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
    { id: 'free', label: 'Free posts', dotColor: 'yellow' },
    { id: 'paid', label: 'Paid posts', dotColor: 'green' },
    { id: 'newsletters', label: 'Newsletters', dotColor: 'red' },
  ];

  const middleItems: NavItemDef[] = [
    { id: 'pages', label: 'Pages', icon: () => <PagesIcon size={18} /> },
    { id: 'tags', label: 'Tags', icon: () => <TagsIcon size={18} /> },
    { id: 'members', label: 'Members', icon: () => <MembersIcon size={18} /> },
    { id: 'offers', label: 'Offers', icon: () => <PercentIcon size={18} /> },
  ];

  return (
    <>
      <div
        class={`sidebar-backdrop ${props.mobileOpen ? 'is-open' : ''}`}
        onClick={props.onCloseMobile}
      />

      <aside class={`sidebar ${props.mobileOpen ? 'is-open' : ''}`} aria-label="Navigasi utama">
        <div
          class={`sidebar-scroll ${isScrolling() ? 'is-scrolling' : ''}`}
          onScroll={handleSidebarScroll}
        >
          {/* Group 1: Dashboard & View site */}
          <nav class="nav-group" aria-label="Navigasi atas">
            <For each={topItems}>
              {(item) => {
                const isActive = () => props.activeNav === item.id;
                return (
                  <button
                    type="button"
                    class={`nav-item ${isActive() ? 'is-active' : ''}`}
                    title={item.label}
                    aria-label={item.label}
                    onClick={() => props.onSelectNav(item.id)}
                  >
                    <span class="nav-icon">{item.icon()}</span>
                    <span class="nav-label">{item.label}</span>
                  </button>
                );
              }}
            </For>
          </nav>

          {/* Group 2: Posts + Quick Add (+) + Always-visible sub-filters */}
          <nav class="nav-group sidebar-section-gap" aria-label="Postingan">
            <div class={`posts-header-row ${props.activeNav === 'posts' && props.activePostsSub === 'all' ? 'is-active' : ''}`}>
              <button
                type="button"
                class={`nav-item posts-main-btn ${
                  props.activeNav === 'posts' && props.activePostsSub === 'all' ? 'is-active' : ''
                }`}
                title="Posts"
                aria-label="Posts"
                onClick={() => props.onSelectPostsSub('all')}
              >
                <span class="nav-icon">
                  <PostsIcon size={18} />
                </span>
                <span class="nav-label">Posts</span>
              </button>

              <button
                type="button"
                class="posts-add-btn"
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

            <div class="posts-submenu" role="group" aria-label="Filter Posts">
              <For each={postsSubItems}>
                {(sub) => {
                  const isSubActive = () =>
                    props.activeNav === 'posts' && props.activePostsSub === sub.id;
                  return (
                    <button
                      type="button"
                      class={`posts-submenu-item ${isSubActive() ? 'is-active' : ''}`}
                      onClick={() => props.onSelectPostsSub(sub.id)}
                    >
                      <span class="posts-submenu-label">{sub.label}</span>
                      {sub.dotColor && (
                        <span
                          class={`sidebar-dot is-${sub.dotColor}`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                }}
              </For>
            </div>
          </nav>

          {/* Group 3: Pages, Tags, Members (with count), Offers */}
          <nav class="nav-group sidebar-section-gap" aria-label="Konten dan audiens">
            <For each={middleItems}>
              {(item) => {
                const isActive = () => props.activeNav === item.id;
                return (
                  <button
                    type="button"
                    class={`nav-item ${isActive() ? 'is-active' : ''}`}
                    title={item.label}
                    aria-label={item.label}
                    onClick={() => props.onSelectNav(item.id)}
                  >
                    <span class="nav-icon">{item.icon()}</span>
                    <span class="nav-label">{item.label}</span>
                    {item.id === 'members' && (
                      <span class="members-count-pill">
                        {formatCount(props.memberCount)}
                      </span>
                    )}
                  </button>
                );
              }}
            </For>
          </nav>

          {/* Group 4: Ghost(Pro) */}
          <nav class="nav-group sidebar-section-gap" aria-label="Layanan">
            <button
              type="button"
              class={`nav-item ${props.activeNav === 'ghost-pro' ? 'is-active' : ''}`}
              title="Ghost(Pro)"
              aria-label="Ghost(Pro)"
              onClick={() => props.onSelectNav('ghost-pro')}
            >
              <span class="nav-icon">
                <GhostProIcon size={18} />
              </span>
              <span class="nav-label">Ghost(Pro)</span>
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
