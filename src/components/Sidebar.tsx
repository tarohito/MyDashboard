import { For, Show, createSignal, onCleanup, type Component, type JSX } from 'solid-js';
import {
  AppCubeIcon,
  ArticleIcon,
  ChevronRightIcon,
  CloseIcon,
  DevGridPlusIcon,
  FeedbackIcon,
  HomeIcon,
  MarketingNodesIcon,
  OrdersIcon,
  PortfolioIcon,
  SparkleAgentIcon,
} from './Icons';

export type NavSectionId =
  | 'beranda'
  | 'agent'
  | 'artikel'
  | 'proyek'
  | 'orderan'
  | 'layanan-paket'
  | 'klien-laporan'
  | 'pengaturan';

export type ArtikelSubId = 'semua' | 'dipublikasi' | 'draft';
export type ProyekSubId = 'semua' | 'unggulan' | 'berjalan';
export type OrderanSubId = 'semua' | 'diproses' | 'menunggu' | 'selesai';

interface SidebarProps {
  activeNav: NavSectionId;
  activeArtikelSub: ArtikelSubId;
  activeProyekSub: ProyekSubId;
  activeOrderanSub: OrderanSubId;
  mobileOpen: boolean;
  onSelectNav: (nav: NavSectionId) => void;
  onSelectArtikelSub: (sub: ArtikelSubId) => void;
  onSelectProyekSub: (sub: ProyekSubId) => void;
  onSelectOrderanSub: (sub: OrderanSubId) => void;
  onOpenFeedback: () => void;
  onCloseMobile: () => void;
}

interface PrimaryNavItem {
  id: NavSectionId;
  label: string;
  icon: () => JSX.Element;
}

interface AccordionGroup {
  id: 'layanan-paket' | 'klien-laporan' | 'pengaturan';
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
    { id: 'artikel', label: 'Artikel', icon: () => <ArticleIcon /> },
    { id: 'proyek', label: 'Proyek & Porto', icon: () => <PortfolioIcon /> },
    { id: 'orderan', label: 'Orderan Jasa', icon: () => <OrdersIcon /> },
  ];

  const artikelSubItems: { id: ArtikelSubId; label: string }[] = [
    { id: 'semua', label: 'Semua artikel' },
    { id: 'dipublikasi', label: 'Dipublikasi' },
    { id: 'draft', label: 'Draft' },
  ];

  const proyekSubItems: { id: ProyekSubId; label: string }[] = [
    { id: 'semua', label: 'Semua proyek' },
    { id: 'unggulan', label: 'Unggulan' },
    { id: 'berjalan', label: 'Sedang berjalan' },
  ];

  const orderanSubItems: { id: OrderanSubId; label: string }[] = [
    { id: 'semua', label: 'Semua orderan' },
    { id: 'diproses', label: 'Diproses' },
    { id: 'menunggu', label: 'Menunggu' },
    { id: 'selesai', label: 'Selesai' },
  ];

  const accordionGroups: AccordionGroup[] = [
    {
      id: 'layanan-paket',
      label: 'Layanan & Paket',
      icon: () => <AppCubeIcon />,
      children: ['Website & App', 'UI/UX Design', 'Maintenance'],
    },
    {
      id: 'klien-laporan',
      label: 'Klien & Laporan',
      icon: () => <MarketingNodesIcon />,
      children: ['Daftar Klien', 'Rekap Pemasukan', 'Statistik Artikel'],
    },
    {
      id: 'pengaturan',
      label: 'Pengaturan',
      icon: () => <DevGridPlusIcon />,
      children: ['Profil Portofolio', 'Tampilan & Radius', 'Ekspor Data'],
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

                    <Show when={item.id === 'artikel' && props.activeNav === 'artikel'}>
                      <div class="submenu-tree" role="group" aria-label="Submenu Artikel">
                        <For each={artikelSubItems}>
                          {(sub) => (
                            <button
                              type="button"
                              class={`submenu-item ${
                                props.activeArtikelSub === sub.id ? 'is-active' : ''
                              }`}
                              onClick={() => props.onSelectArtikelSub(sub.id)}
                            >
                              {sub.label}
                            </button>
                          )}
                        </For>
                      </div>
                    </Show>

                    <Show when={item.id === 'proyek' && props.activeNav === 'proyek'}>
                      <div class="submenu-tree" role="group" aria-label="Submenu Proyek & Porto">
                        <For each={proyekSubItems}>
                          {(sub) => (
                            <button
                              type="button"
                              class={`submenu-item ${
                                props.activeProyekSub === sub.id ? 'is-active' : ''
                              }`}
                              onClick={() => props.onSelectProyekSub(sub.id)}
                            >
                              {sub.label}
                            </button>
                          )}
                        </For>
                      </div>
                    </Show>

                    <Show when={item.id === 'orderan' && props.activeNav === 'orderan'}>
                      <div class="submenu-tree" role="group" aria-label="Submenu Orderan Jasa">
                        <For each={orderanSubItems}>
                          {(sub) => (
                            <button
                              type="button"
                              class={`submenu-item ${
                                props.activeOrderanSub === sub.id ? 'is-active' : ''
                              }`}
                              onClick={() => props.onSelectOrderanSub(sub.id)}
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
