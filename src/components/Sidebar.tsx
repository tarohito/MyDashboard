import { For, Show, createSignal, onCleanup, type Component, type JSX } from 'solid-js';
import {
  AppCubeIcon,
  ChevronRightIcon,
  CloseIcon,
  DevGridPlusIcon,
  FeedbackIcon,
  GlobeIcon,
  HomeIcon,
  MailIcon,
  MarketingNodesIcon,
  SparkleAgentIcon,
  StoreIcon,
  WebsiteIcon,
} from './Icons';

export type NavSectionId =
  | 'beranda'
  | 'agent'
  | 'website'
  | 'domain'
  | 'email'
  | 'layanan-lainnya'
  | 'aplikasi-hostinger'
  | 'marketing'
  | 'alat-pengembang';

export type DomainSubId = 'pencarian' | 'transfer' | 'dns' | 'profil-kontak';

interface SidebarProps {
  activeNav: NavSectionId;
  activeDomainSub: DomainSubId;
  mobileOpen: boolean;
  onSelectNav: (nav: NavSectionId) => void;
  onSelectDomainSub: (sub: DomainSubId) => void;
  onOpenFeedback: () => void;
  onCloseMobile: () => void;
}

interface PrimaryNavItem {
  id: NavSectionId;
  label: string;
  icon: () => JSX.Element;
}

interface AccordionGroup {
  id: 'aplikasi-hostinger' | 'marketing' | 'alat-pengembang';
  label: string;
  icon: () => JSX.Element;
  children: string[];
}

export const Sidebar: Component<SidebarProps> = (props) => {
  const [openAccordions, setOpenAccordions] = createSignal<Record<string, boolean>>({});
  const [activeAccordionChild, setActiveAccordionChild] = createSignal<string | null>(null);
  const [isScrolling, setIsScrolling] = createSignal(false);

  let scrollHideTimer: ReturnType<typeof setTimeout> | undefined;

  const handleSidebarScroll = () => {
    setIsScrolling(true);
    if (scrollHideTimer) clearTimeout(scrollHideTimer);
    scrollHideTimer = setTimeout(() => {
      setIsScrolling(false);
    }, 900);
  };

  onCleanup(() => {
    if (scrollHideTimer) clearTimeout(scrollHideTimer);
  });

  const primaryItems: PrimaryNavItem[] = [
    { id: 'beranda', label: 'Beranda', icon: () => <HomeIcon /> },
    { id: 'agent', label: 'Agent', icon: () => <SparkleAgentIcon /> },
    { id: 'website', label: 'Website', icon: () => <WebsiteIcon /> },
    { id: 'domain', label: 'Domain', icon: () => <GlobeIcon /> },
    { id: 'email', label: 'Email', icon: () => <MailIcon /> },
    { id: 'layanan-lainnya', label: 'Layanan lainnya', icon: () => <StoreIcon /> },
  ];

  const domainSubItems: { id: DomainSubId; label: string }[] = [
    { id: 'pencarian', label: 'Pencarian domain' },
    { id: 'transfer', label: 'Transfer' },
    { id: 'dns', label: 'DNS' },
    { id: 'profil-kontak', label: 'Profil kontak' },
  ];

  const accordionGroups: AccordionGroup[] = [
    {
      id: 'aplikasi-hostinger',
      label: 'Aplikasi Hostinger',
      icon: () => <AppCubeIcon />,
      children: ['Website Builder', 'Horizon AI', 'Email Bisnis'],
    },
    {
      id: 'marketing',
      label: 'Marketing',
      icon: () => <MarketingNodesIcon />,
      children: ['SEO Toolkit', 'Email Marketing', 'Analitik Pengunjung'],
    },
    {
      id: 'alat-pengembang',
      label: 'Alat pengembang',
      icon: () => <DevGridPlusIcon />,
      children: ['Akses SSH', 'Git Deployment', 'API & Webhook'],
    },
  ];

  const toggleAccordion = (id: AccordionGroup['id']) => {
    setOpenAccordions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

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
          <nav class="nav-group">
            <For each={primaryItems}>
              {(item) => {
                const isActive = () => props.activeNav === item.id;
                return (
                  <div>
                    <button
                      type="button"
                      class={`nav-item ${isActive() ? 'is-active' : ''}`}
                      title={item.label}
                      aria-label={item.label}
                      onClick={() => {
                        setActiveAccordionChild(null);
                        props.onSelectNav(item.id);
                      }}
                    >
                      <span class="nav-icon">{item.icon()}</span>
                      <span class="nav-label">{item.label}</span>
                    </button>

                    <Show when={item.id === 'domain' && props.activeNav === 'domain'}>
                      <div class="submenu-tree" role="group" aria-label="Submenu Domain">
                        <For each={domainSubItems}>
                          {(sub) => (
                            <button
                              type="button"
                              class={`submenu-item ${
                                props.activeDomainSub === sub.id ? 'is-active' : ''
                              }`}
                              onClick={() => props.onSelectDomainSub(sub.id)}
                            >
                              {sub.label}
                            </button>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>
                );
              }}
            </For>
          </nav>

          <div class="sidebar-accordions">
            <For each={accordionGroups}>
              {(group) => {
                const isOpen = () => Boolean(openAccordions()[group.id]);
                const isGroupActive = () => props.activeNav === group.id;
                return (
                  <div>
                    <button
                      type="button"
                      class={`accordion-trigger ${isGroupActive() ? 'is-active' : ''}`}
                      title={group.label}
                      aria-label={group.label}
                      aria-expanded={isOpen()}
                      onClick={() => toggleAccordion(group.id)}
                    >
                      <span class="nav-icon accordion-mini-icon">{group.icon()}</span>
                      <span class="accordion-label">{group.label}</span>
                      <ChevronRightIcon
                        size={16}
                        class={`accordion-chevron ${isOpen() ? 'is-open' : ''}`}
                      />
                    </button>

                    <Show when={isOpen()}>
                      <div class="accordion-list">
                        <For each={group.children}>
                          {(child) => (
                            <button
                              type="button"
                              class={`accordion-link ${
                                activeAccordionChild() === child ? 'is-active' : ''
                              }`}
                              onClick={() => {
                                setActiveAccordionChild(child);
                                props.onSelectNav(group.id);
                              }}
                            >
                              {child}
                            </button>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>
                );
              }}
            </For>
          </div>
        </div>

        <div class="sidebar-footer">
          <button
            type="button"
            class="nav-item"
            title="Beri masukan"
            aria-label="Beri masukan"
            onClick={props.onOpenFeedback}
          >
            <span class="nav-icon">
              <FeedbackIcon />
            </span>
            <span class="nav-label">Beri masukan</span>
          </button>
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
