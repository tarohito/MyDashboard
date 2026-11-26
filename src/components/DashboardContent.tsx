import { For, Match, Show, Switch, createMemo, createSignal, type Component } from 'solid-js';
import {
  formatRupiah,
  type ArticleItem,
  type ArticleStatus,
  type DashboardStore,
  type OrderItem,
  type OrderStatus,
  type ProjectItem,
  type ProjectStatus,
} from '../data/dashboardStore';
import {
  EditIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
} from './Icons';
import type {
  ArtikelSubId,
  NavSectionId,
  OrderanSubId,
  ProyekSubId,
} from './Sidebar';

interface DashboardContentProps {
  store: DashboardStore;
  activeNav: NavSectionId;
  activeArtikelSub: ArtikelSubId;
  activeProyekSub: ProyekSubId;
  activeOrderanSub: OrderanSubId;
  onSelectNav: (nav: NavSectionId) => void;
  onSelectArtikelSub: (sub: ArtikelSubId) => void;
  onSelectProyekSub: (sub: ProyekSubId) => void;
  onSelectOrderanSub: (sub: OrderanSubId) => void;
}

const NAV_TITLES: Record<NavSectionId, string> = {
  beranda: 'Beranda',
  agent: 'Asisten Agent',
  artikel: 'Artikel',
  proyek: 'Proyek & Porto',
  orderan: 'Orderan Jasa',
  'layanan-paket': 'Layanan & Paket',
  'klien-laporan': 'Klien & Laporan',
  pengaturan: 'Pengaturan',
};

export const DashboardContent: Component<DashboardContentProps> = (props) => {
  const [searchQuery, setSearchQuery] = createSignal('');
  const [radiusBase, setRadiusBase] = createSignal(10);

  // Article modal state
  const [articleModalOpen, setArticleModalOpen] = createSignal(false);
  const [editingArticleId, setEditingArticleId] = createSignal<string | null>(null);
  const [artTitle, setArtTitle] = createSignal('');
  const [artCategory, setArtCategory] = createSignal('Tutorial');
  const [artStatus, setArtStatus] = createSignal<ArticleStatus>('Dipublikasi');
  const [artSummary, setArtSummary] = createSignal('');

  // Project modal state
  const [projectModalOpen, setProjectModalOpen] = createSignal(false);
  const [editingProjectId, setEditingProjectId] = createSignal<string | null>(null);
  const [prjName, setPrjName] = createSignal('');
  const [prjClient, setPrjClient] = createSignal('');
  const [prjCategory, setPrjCategory] = createSignal('Web App');
  const [prjStack, setPrjStack] = createSignal('SolidJS, TypeScript');
  const [prjStatus, setPrjStatus] = createSignal<ProjectStatus>('Selesai');
  const [prjFeatured, setPrjFeatured] = createSignal(true);
  const [prjYear, setPrjYear] = createSignal('2026');
  const [prjDemoUrl, setPrjDemoUrl] = createSignal('https://');

  // Order modal state
  const [orderModalOpen, setOrderModalOpen] = createSignal(false);
  const [editingOrderId, setEditingOrderId] = createSignal<string | null>(null);
  const [ordClientName, setOrdClientName] = createSignal('');
  const [ordClientContact, setOrdClientContact] = createSignal('');
  const [ordServiceName, setOrdServiceName] = createSignal('');
  const [ordPrice, setOrdPrice] = createSignal('2500000');
  const [ordStatus, setOrdStatus] = createSignal<OrderStatus>('Menunggu');
  const [ordDeadline, setOrdDeadline] = createSignal('15 Des 2026');
  const [ordNotes, setOrdNotes] = createSignal('');

  // Live computed stats
  const publishedCount = createMemo(
    () => props.store.articles().filter((a) => a.status === 'Dipublikasi').length,
  );
  const draftCount = createMemo(
    () => props.store.articles().filter((a) => a.status === 'Draft').length,
  );
  const activeOrdersCount = createMemo(
    () => props.store.orders().filter((o) => o.status !== 'Selesai').length,
  );
  const completedOrdersCount = createMemo(
    () => props.store.orders().filter((o) => o.status === 'Selesai').length,
  );
  const totalOrderValue = createMemo(() =>
    props.store.orders().reduce((sum, o) => sum + o.price, 0),
  );

  // Filtered lists
  const filteredArticles = createMemo(() => {
    const q = searchQuery().trim().toLowerCase();
    return props.store.articles().filter((a) => {
      if (props.activeArtikelSub === 'dipublikasi' && a.status !== 'Dipublikasi') return false;
      if (props.activeArtikelSub === 'draft' && a.status !== 'Draft') return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q)
      );
    });
  });

  const filteredProjects = createMemo(() => {
    const q = searchQuery().trim().toLowerCase();
    return props.store.projects().filter((p) => {
      if (props.activeProyekSub === 'unggulan' && !p.featured) return false;
      if (props.activeProyekSub === 'berjalan' && p.status !== 'Berjalan') return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.client.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.stack.some((s) => s.toLowerCase().includes(q))
      );
    });
  });

  const filteredOrders = createMemo(() => {
    const q = searchQuery().trim().toLowerCase();
    return props.store.orders().filter((o) => {
      if (props.activeOrderanSub === 'diproses' && o.status !== 'Diproses') return false;
      if (props.activeOrderanSub === 'menunggu' && o.status !== 'Menunggu') return false;
      if (props.activeOrderanSub === 'selesai' && o.status !== 'Selesai') return false;
      if (!q) return true;
      return (
        o.orderCode.toLowerCase().includes(q) ||
        o.clientName.toLowerCase().includes(q) ||
        o.serviceName.toLowerCase().includes(q)
      );
    });
  });

  // Modal helpers
  const openNewArticleModal = () => {
    setEditingArticleId(null);
    setArtTitle('');
    setArtCategory('Tutorial');
    setArtStatus('Dipublikasi');
    setArtSummary('');
    setArticleModalOpen(true);
  };

  const openEditArticleModal = (item: ArticleItem) => {
    setEditingArticleId(item.id);
    setArtTitle(item.title);
    setArtCategory(item.category);
    setArtStatus(item.status);
    setArtSummary(item.summary);
    setArticleModalOpen(true);
  };

  const saveArticle = (e: Event) => {
    e.preventDefault();
    const title = artTitle().trim();
    if (!title) return;
    const id = editingArticleId();
    const payload = {
      title,
      category: artCategory().trim() || 'Umum',
      status: artStatus(),
      summary: artSummary().trim() || 'Artikel baru di dashboard.',
    };
    if (id) {
      props.store.updateArticle(id, payload);
    } else {
      props.store.addArticle(payload);
    }
    setArticleModalOpen(false);
  };

  const openNewProjectModal = () => {
    setEditingProjectId(null);
    setPrjName('');
    setPrjClient('');
    setPrjCategory('Web App');
    setPrjStack('SolidJS, TypeScript');
    setPrjStatus('Selesai');
    setPrjFeatured(true);
    setPrjYear('2026');
    setPrjDemoUrl('https://');
    setProjectModalOpen(true);
  };

  const openEditProjectModal = (item: ProjectItem) => {
    setEditingProjectId(item.id);
    setPrjName(item.name);
    setPrjClient(item.client);
    setPrjCategory(item.category);
    setPrjStack(item.stack.join(', '));
    setPrjStatus(item.status);
    setPrjFeatured(item.featured);
    setPrjYear(item.year);
    setPrjDemoUrl(item.demoUrl);
    setProjectModalOpen(true);
  };

  const saveProject = (e: Event) => {
    e.preventDefault();
    const name = prjName().trim();
    if (!name) return;
    const id = editingProjectId();
    const stack = prjStack()
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const payload = {
      name,
      client: prjClient().trim() || 'Internal Studio',
      category: prjCategory().trim() || 'Web App',
      stack: stack.length ? stack : ['SolidJS'],
      status: prjStatus(),
      featured: prjFeatured(),
      year: prjYear().trim() || '2026',
      demoUrl: prjDemoUrl().trim() || 'https://contoh.id',
    };
    if (id) {
      props.store.updateProject(id, payload);
    } else {
      props.store.addProject(payload);
    }
    setProjectModalOpen(false);
  };

  const openNewOrderModal = () => {
    setEditingOrderId(null);
    setOrdClientName('');
    setOrdClientContact('');
    setOrdServiceName('');
    setOrdPrice('2500000');
    setOrdStatus('Menunggu');
    setOrdDeadline('15 Des 2026');
    setOrdNotes('');
    setOrderModalOpen(true);
  };

  const openEditOrderModal = (item: OrderItem) => {
    setEditingOrderId(item.id);
    setOrdClientName(item.clientName);
    setOrdClientContact(item.clientContact);
    setOrdServiceName(item.serviceName);
    setOrdPrice(String(item.price));
    setOrdStatus(item.status);
    setOrdDeadline(item.deadline);
    setOrdNotes(item.notes);
    setOrderModalOpen(true);
  };

  const saveOrder = (e: Event) => {
    e.preventDefault();
    const clientName = ordClientName().trim();
    const serviceName = ordServiceName().trim();
    if (!clientName || !serviceName) return;
    const priceNum = Number(ordPrice().replace(/[^0-9]/g, '')) || 0;
    const id = editingOrderId();
    const payload = {
      clientName,
      clientContact: ordClientContact().trim() || '-',
      serviceName,
      price: priceNum,
      status: ordStatus(),
      deadline: ordDeadline().trim() || '-',
      notes: ordNotes().trim() || '-',
    };
    if (id) {
      props.store.updateOrder(id, payload);
    } else {
      props.store.addOrder(payload);
    }
    setOrderModalOpen(false);
  };

  const handleRadiusChange = (val: number) => {
    setRadiusBase(val);
    document.documentElement.style.setProperty('--radius-base', `${val}px`);
  };

  const orderStatusClass = (status: OrderStatus) => {
    if (status === 'Selesai') return 'status-pill is-success';
    if (status === 'Diproses') return 'status-pill is-brand';
    return 'status-pill is-warn';
  };

  return (
    <div class="main-scroll">
      <div class="page-header">
        <div class="page-header-left">
          <h1 class="page-title">{NAV_TITLES[props.activeNav]}</h1>
          <Show when={props.activeNav === 'beranda'}>
            <span class="page-subtitle-chip">Ringkasan Live</span>
          </Show>
        </div>

        <div class="page-header-actions">
          <Show when={props.activeNav === 'artikel'}>
            <button type="button" class="btn-primary" onClick={openNewArticleModal}>
              <PlusIcon size={16} />
              <span>Tulis Artikel</span>
            </button>
          </Show>
          <Show when={props.activeNav === 'proyek'}>
            <button type="button" class="btn-primary" onClick={openNewProjectModal}>
              <PlusIcon size={16} />
              <span>Tambah Proyek</span>
            </button>
          </Show>
          <Show when={props.activeNav === 'orderan'}>
            <button type="button" class="btn-primary" onClick={openNewOrderModal}>
              <PlusIcon size={16} />
              <span>Catat Orderan</span>
            </button>
          </Show>
        </div>
      </div>

      {/* Tablet Sub-tabs */}
      <Show when={props.activeNav === 'artikel'}>
        <div class="tablet-domain-tabs" role="tablist" aria-label="Filter Artikel">
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeArtikelSub === 'semua' ? 'is-active' : ''}`}
            onClick={() => props.onSelectArtikelSub('semua')}
          >
            Semua artikel
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeArtikelSub === 'dipublikasi' ? 'is-active' : ''}`}
            onClick={() => props.onSelectArtikelSub('dipublikasi')}
          >
            Dipublikasi
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeArtikelSub === 'draft' ? 'is-active' : ''}`}
            onClick={() => props.onSelectArtikelSub('draft')}
          >
            Draft
          </button>
        </div>
      </Show>

      <Show when={props.activeNav === 'proyek'}>
        <div class="tablet-domain-tabs" role="tablist" aria-label="Filter Proyek">
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeProyekSub === 'semua' ? 'is-active' : ''}`}
            onClick={() => props.onSelectProyekSub('semua')}
          >
            Semua proyek
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeProyekSub === 'unggulan' ? 'is-active' : ''}`}
            onClick={() => props.onSelectProyekSub('unggulan')}
          >
            Unggulan
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeProyekSub === 'berjalan' ? 'is-active' : ''}`}
            onClick={() => props.onSelectProyekSub('berjalan')}
          >
            Sedang berjalan
          </button>
        </div>
      </Show>

      <Show when={props.activeNav === 'orderan'}>
        <div class="tablet-domain-tabs" role="tablist" aria-label="Filter Orderan">
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeOrderanSub === 'semua' ? 'is-active' : ''}`}
            onClick={() => props.onSelectOrderanSub('semua')}
          >
            Semua orderan
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeOrderanSub === 'diproses' ? 'is-active' : ''}`}
            onClick={() => props.onSelectOrderanSub('diproses')}
          >
            Diproses
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeOrderanSub === 'menunggu' ? 'is-active' : ''}`}
            onClick={() => props.onSelectOrderanSub('menunggu')}
          >
            Menunggu
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeOrderanSub === 'selesai' ? 'is-active' : ''}`}
            onClick={() => props.onSelectOrderanSub('selesai')}
          >
            Selesai
          </button>
        </div>
      </Show>

      <Switch>
        {/* BERANDA: Ringkasan */}
        <Match when={props.activeNav === 'beranda'}>
          <div class="kpi-grid">
            <button
              type="button"
              class="kpi-card"
              onClick={() => props.onSelectNav('artikel')}
            >
              <span class="kpi-label">Artikel Terbit</span>
              <strong class="kpi-value">{publishedCount()}</strong>
              <span class="kpi-meta">{draftCount()} draft tersimpan</span>
            </button>

            <button
              type="button"
              class="kpi-card"
              onClick={() => props.onSelectNav('proyek')}
            >
              <span class="kpi-label">Proyek &amp; Porto</span>
              <strong class="kpi-value">{props.store.projects().length}</strong>
              <span class="kpi-meta">
                {props.store.projects().filter((p) => p.featured).length} unggulan
              </span>
            </button>

            <button
              type="button"
              class="kpi-card"
              onClick={() => props.onSelectNav('orderan')}
            >
              <span class="kpi-label">Orderan Aktif</span>
              <strong class="kpi-value">{activeOrdersCount()}</strong>
              <span class="kpi-meta">{completedOrdersCount()} selesai dikerjakan</span>
            </button>

            <button
              type="button"
              class="kpi-card"
              onClick={() => props.onSelectNav('orderan')}
            >
              <span class="kpi-label">Total Nilai Jasa</span>
              <strong class="kpi-value kpi-value-money">{formatRupiah(totalOrderValue())}</strong>
              <span class="kpi-meta">Dari {props.store.orders().length} catatan order</span>
            </button>
          </div>

          <div class="quick-actions-row">
            <button type="button" class="btn-primary" onClick={openNewOrderModal}>
              <PlusIcon size={16} />
              <span>Catat Orderan Jasa</span>
            </button>
            <button type="button" class="subview-back-btn" onClick={openNewArticleModal}>
              <PlusIcon size={15} />
              <span>Tulis Artikel</span>
            </button>
            <button type="button" class="subview-back-btn" onClick={openNewProjectModal}>
              <PlusIcon size={15} />
              <span>Tambah Proyek Porto</span>
            </button>
          </div>

          <div class="overview-split">
            <section class="content-card content-card-compact" aria-label="Orderan jasa terbaru">
              <div class="section-card-head">
                <h2 class="section-card-title">Orderan Jasa Terbaru</h2>
                <button
                  type="button"
                  class="btn-link-inline"
                  onClick={() => props.onSelectNav('orderan')}
                >
                  Lihat semua
                </button>
              </div>
              <div class="compact-list">
                <For each={props.store.orders().slice(0, 4)}>
                  {(order) => (
                    <div class="compact-list-row">
                      <div class="compact-list-main">
                        <div class="compact-list-title">
                          {order.clientName} · <span class="muted-code">{order.orderCode}</span>
                        </div>
                        <div class="compact-list-sub">{order.serviceName}</div>
                      </div>
                      <div class="compact-list-right">
                        <span class="compact-price">{formatRupiah(order.price)}</span>
                        <span class={orderStatusClass(order.status)}>{order.status}</span>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </section>

            <section class="content-card content-card-compact" aria-label="Konten & portofolio terbaru">
              <div class="section-card-head">
                <h2 class="section-card-title">Artikel &amp; Proyek Terbaru</h2>
                <button
                  type="button"
                  class="btn-link-inline"
                  onClick={() => props.onSelectNav('artikel')}
                >
                  Kelola konten
                </button>
              </div>
              <div class="compact-list">
                <For each={props.store.articles().slice(0, 2)}>
                  {(art) => (
                    <div class="compact-list-row">
                      <div class="compact-list-main">
                        <div class="compact-list-title">{art.title}</div>
                        <div class="compact-list-sub">
                          Artikel · {art.category} · {art.updatedAt}
                        </div>
                      </div>
                      <span
                        class={`status-pill ${
                          art.status === 'Dipublikasi' ? 'is-success' : 'is-neutral'
                        }`}
                      >
                        {art.status}
                      </span>
                    </div>
                  )}
                </For>
                <For each={props.store.projects().slice(0, 2)}>
                  {(prj) => (
                    <div class="compact-list-row">
                      <div class="compact-list-main">
                        <div class="compact-list-title">{prj.name}</div>
                        <div class="compact-list-sub">
                          Proyek · {prj.client} · {prj.year}
                        </div>
                      </div>
                      <span
                        class={`status-pill ${
                          prj.status === 'Selesai' ? 'is-brand' : 'is-warn'
                        }`}
                      >
                        {prj.status}
                      </span>
                    </div>
                  )}
                </For>
              </div>
            </section>
          </div>
        </Match>

        {/* ARTIKEL */}
        <Match when={props.activeNav === 'artikel'}>
          <section class="content-card content-card-compact" aria-label="Daftar Artikel">
            <div class="toolbar-row">
              <div class="search-box">
                <SearchIcon size={16} />
                <input
                  type="text"
                  class="search-box-input"
                  placeholder="Cari judul, kategori, atau ringkasan artikel..."
                  value={searchQuery()}
                  onInput={(e) => setSearchQuery(e.currentTarget.value)}
                />
              </div>
              <div class="toolbar-chips">
                <span class="tag-pill">{filteredArticles().length} artikel</span>
              </div>
            </div>

            <Show
              when={filteredArticles().length > 0}
              fallback={
                <div class="empty-inline">
                  <p>Belum ada artikel yang cocok dengan filter ini.</p>
                  <button type="button" class="btn-primary" onClick={openNewArticleModal}>
                    Tulis Artikel Pertama
                  </button>
                </div>
              }
            >
              <div class="item-stack">
                <For each={filteredArticles()}>
                  {(art) => (
                    <article class="list-item-card">
                      <div class="list-item-main">
                        <div class="list-item-top">
                          <span class="tag-pill">{art.category}</span>
                          <span
                            class={`status-pill ${
                              art.status === 'Dipublikasi' ? 'is-success' : 'is-neutral'
                            }`}
                          >
                            {art.status}
                          </span>
                          <span class="meta-dot-text">
                            {art.views.toLocaleString('id-ID')} tayangan · {art.updatedAt}
                          </span>
                        </div>
                        <h3 class="list-item-title">{art.title}</h3>
                        <p class="list-item-desc">{art.summary}</p>
                      </div>

                      <div class="list-item-actions">
                        <button
                          type="button"
                          class="subview-back-btn"
                          onClick={() =>
                            props.store.updateArticle(art.id, {
                              status:
                                art.status === 'Dipublikasi' ? 'Draft' : 'Dipublikasi',
                            })
                          }
                        >
                          {art.status === 'Dipublikasi' ? 'Jadikan Draft' : 'Publikasikan'}
                        </button>
                        <button
                          type="button"
                          class="icon-action-btn"
                          title="Edit artikel"
                          aria-label="Edit artikel"
                          onClick={() => openEditArticleModal(art)}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          class="icon-action-btn is-danger"
                          title="Hapus artikel"
                          aria-label="Hapus artikel"
                          onClick={() => props.store.deleteArticle(art.id)}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </article>
                  )}
                </For>
              </div>
            </Show>
          </section>
        </Match>

        {/* PROYEK & PORTO */}
        <Match when={props.activeNav === 'proyek'}>
          <section class="content-card content-card-compact" aria-label="Daftar Proyek Portofolio">
            <div class="toolbar-row">
              <div class="search-box">
                <SearchIcon size={16} />
                <input
                  type="text"
                  class="search-box-input"
                  placeholder="Cari nama proyek, klien, atau tech stack..."
                  value={searchQuery()}
                  onInput={(e) => setSearchQuery(e.currentTarget.value)}
                />
              </div>
              <div class="toolbar-chips">
                <span class="tag-pill">{filteredProjects().length} proyek</span>
              </div>
            </div>

            <Show
              when={filteredProjects().length > 0}
              fallback={
                <div class="empty-inline">
                  <p>Belum ada proyek portofolio di filter ini.</p>
                  <button type="button" class="btn-primary" onClick={openNewProjectModal}>
                    Tambah Proyek Baru
                  </button>
                </div>
              }
            >
              <div class="portfolio-grid">
                <For each={filteredProjects()}>
                  {(prj) => (
                    <article class="portfolio-card">
                      <div class="portfolio-card-top">
                        <div class="list-item-top">
                          <span class="tag-pill">{prj.category}</span>
                          <span
                            class={`status-pill ${
                              prj.status === 'Selesai' ? 'is-success' : 'is-warn'
                            }`}
                          >
                            {prj.status}
                          </span>
                        </div>
                        <button
                          type="button"
                          class={`icon-action-btn ${prj.featured ? 'is-starred' : ''}`}
                          title={prj.featured ? 'Hapus dari unggulan' : 'Tandai unggulan'}
                          aria-label="Tandai proyek unggulan"
                          onClick={() =>
                            props.store.updateProject(prj.id, { featured: !prj.featured })
                          }
                        >
                          <StarIcon filled={prj.featured} />
                        </button>
                      </div>

                      <h3 class="list-item-title">{prj.name}</h3>
                      <p class="list-item-desc">
                        Klien: <strong>{prj.client}</strong> · {prj.year}
                      </p>

                      <div class="stack-tags">
                        <For each={prj.stack}>
                          {(tech) => <span class="stack-chip">{tech}</span>}
                        </For>
                      </div>

                      <div class="portfolio-card-foot">
                        <button
                          type="button"
                          class="subview-back-btn"
                          onClick={() =>
                            props.store.updateProject(prj.id, {
                              status: prj.status === 'Selesai' ? 'Berjalan' : 'Selesai',
                            })
                          }
                        >
                          {prj.status === 'Selesai' ? 'Set Berjalan' : 'Tandai Selesai'}
                        </button>
                        <div class="list-item-actions">
                          <button
                            type="button"
                            class="icon-action-btn"
                            title="Edit proyek"
                            aria-label="Edit proyek"
                            onClick={() => openEditProjectModal(prj)}
                          >
                            <EditIcon />
                          </button>
                          <button
                            type="button"
                            class="icon-action-btn is-danger"
                            title="Hapus proyek"
                            aria-label="Hapus proyek"
                            onClick={() => props.store.deleteProject(prj.id)}
                          >
                            <TrashIcon />
                          </button>
                        </div>
                      </div>
                    </article>
                  )}
                </For>
              </div>
            </Show>
          </section>
        </Match>

        {/* ORDERAN JASA */}
        <Match when={props.activeNav === 'orderan'}>
          <section class="content-card content-card-compact" aria-label="Pencatatan Orderan Jasa">
            <div class="toolbar-row">
              <div class="search-box">
                <SearchIcon size={16} />
                <input
                  type="text"
                  class="search-box-input"
                  placeholder="Cari kode order, nama klien, atau layanan..."
                  value={searchQuery()}
                  onInput={(e) => setSearchQuery(e.currentTarget.value)}
                />
              </div>
              <div class="toolbar-chips">
                <span class="tag-pill">
                  Total: {formatRupiah(filteredOrders().reduce((s, o) => s + o.price, 0))}
                </span>
              </div>
            </div>

            <Show
              when={filteredOrders().length > 0}
              fallback={
                <div class="empty-inline">
                  <p>Belum ada catatan orderan jasa pada filter ini.</p>
                  <button type="button" class="btn-primary" onClick={openNewOrderModal}>
                    Catat Orderan Baru
                  </button>
                </div>
              }
            >
              <div class="table-scroll">
                <table class="info-table">
                  <thead>
                    <tr>
                      <th>Kode &amp; Klien</th>
                      <th>Layanan Jasa</th>
                      <th>Nominal</th>
                      <th>Deadline</th>
                      <th>Status</th>
                      <th style={{ 'text-align': 'right' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={filteredOrders()}>
                      {(order) => (
                        <tr>
                          <td>
                            <div class="table-primary-text">
                              <span class="muted-code">{order.orderCode}</span> · {order.clientName}
                            </div>
                            <div class="table-sub-text">{order.clientContact}</div>
                          </td>
                          <td>
                            <div class="table-primary-text">{order.serviceName}</div>
                            <div class="table-sub-text">{order.notes}</div>
                          </td>
                          <td class="table-money">{formatRupiah(order.price)}</td>
                          <td>{order.deadline}</td>
                          <td>
                            <select
                              class={`status-select ${
                                order.status === 'Selesai'
                                  ? 'is-success'
                                  : order.status === 'Diproses'
                                    ? 'is-brand'
                                    : 'is-warn'
                              }`}
                              aria-label={`Ubah status order ${order.orderCode}`}
                              value={order.status}
                              onChange={(e) =>
                                props.store.updateOrder(order.id, {
                                  status: e.currentTarget.value as OrderStatus,
                                })
                              }
                            >
                              <option value="Menunggu">Menunggu</option>
                              <option value="Diproses">Diproses</option>
                              <option value="Selesai">Selesai</option>
                            </select>
                          </td>
                          <td>
                            <div class="list-item-actions" style={{ 'justify-content': 'flex-end' }}>
                              <button
                                type="button"
                                class="icon-action-btn"
                                title="Edit orderan"
                                aria-label="Edit orderan"
                                onClick={() => openEditOrderModal(order)}
                              >
                                <EditIcon />
                              </button>
                              <button
                                type="button"
                                class="icon-action-btn is-danger"
                                title="Hapus orderan"
                                aria-label="Hapus orderan"
                                onClick={() => props.store.deleteOrder(order.id)}
                              >
                                <TrashIcon />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </Show>
          </section>
        </Match>

        {/* PENGATURAN */}
        <Match when={props.activeNav === 'pengaturan'}>
          <section class="content-card content-card-compact" aria-label="Pengaturan Tampilan">
            <div class="section-card-head">
              <div>
                <h2 class="section-card-title">Pengaturan Skala Rounded Dinamis</h2>
                <p class="list-item-desc" style={{ margin: '4px 0 0' }}>
                  Ubah nilai dasar <code>--radius-base</code> untuk menyesuaikan tingkat kelengkungan di seluruh halaman secara real-time.
                </p>
              </div>
              <span class="tag-pill">{radiusBase()}px</span>
            </div>

            <div class="radius-control-box">
              <label for="radius-slider" class="radius-label">
                Radius dasar: <strong>{radiusBase()}px</strong> (Shell:{' '}
                {Math.round(radiusBase() * 2.2)}px · Card: {Math.round(radiusBase() * 1.8)}px)
              </label>
              <input
                id="radius-slider"
                type="range"
                min="6"
                max="16"
                step="1"
                value={radiusBase()}
                onInput={(e) => handleRadiusChange(Number(e.currentTarget.value))}
                class="radius-slider"
              />
            </div>
          </section>
        </Match>

        {/* AGENT / LAYANAN / KLIEN */}
        <Match when={true}>
          <section class="content-card content-card-compact" aria-label={NAV_TITLES[props.activeNav]}>
            <div class="section-card-head">
              <div>
                <h2 class="section-card-title">{NAV_TITLES[props.activeNav]}</h2>
                <p class="list-item-desc" style={{ margin: '4px 0 0' }}>
                  Ringkasan langsung dari data Artikel, Proyek &amp; Porto, serta Orderan Jasa Anda.
                </p>
              </div>
            </div>
            <div class="kpi-grid" style={{ 'margin-top': '12px' }}>
              <button
                type="button"
                class="kpi-card"
                onClick={() => props.onSelectNav('artikel')}
              >
                <span class="kpi-label">Total Artikel</span>
                <strong class="kpi-value">{props.store.articles().length}</strong>
                <span class="kpi-meta">{publishedCount()} dipublikasi</span>
              </button>
              <button
                type="button"
                class="kpi-card"
                onClick={() => props.onSelectNav('proyek')}
              >
                <span class="kpi-label">Total Proyek</span>
                <strong class="kpi-value">{props.store.projects().length}</strong>
                <span class="kpi-meta">Portofolio aktif</span>
              </button>
              <button
                type="button"
                class="kpi-card"
                onClick={() => props.onSelectNav('orderan')}
              >
                <span class="kpi-label">Orderan Jasa</span>
                <strong class="kpi-value">{props.store.orders().length}</strong>
                <span class="kpi-meta">{formatRupiah(totalOrderValue())}</span>
              </button>
            </div>
          </section>
        </Match>
      </Switch>

      {/* Modal: Artikel */}
      <Show when={articleModalOpen()}>
        <div class="modal-backdrop" onClick={() => setArticleModalOpen(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">
                {editingArticleId() ? 'Edit Artikel' : 'Tulis Artikel Baru'}
              </h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup"
                onClick={() => setArticleModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form class="modal-form" onSubmit={saveArticle}>
              <label class="form-field">
                <span>Judul Artikel</span>
                <input
                  type="text"
                  class="domain-input"
                  required
                  placeholder="Contoh: Tips Optimasi Kecepatan Website"
                  value={artTitle()}
                  onInput={(e) => setArtTitle(e.currentTarget.value)}
                />
              </label>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Kategori</span>
                  <input
                    type="text"
                    class="domain-input"
                    value={artCategory()}
                    onInput={(e) => setArtCategory(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Status</span>
                  <select
                    class="domain-input"
                    value={artStatus()}
                    onChange={(e) => setArtStatus(e.currentTarget.value as ArticleStatus)}
                  >
                    <option value="Dipublikasi">Dipublikasi</option>
                    <option value="Draft">Draft</option>
                  </select>
                </label>
              </div>
              <label class="form-field">
                <span>Ringkasan</span>
                <textarea
                  class="feedback-textarea"
                  placeholder="Ringkasan singkat isi artikel..."
                  value={artSummary()}
                  onInput={(e) => setArtSummary(e.currentTarget.value)}
                />
              </label>
              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setArticleModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  Simpan Artikel
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      {/* Modal: Proyek */}
      <Show when={projectModalOpen()}>
        <div class="modal-backdrop" onClick={() => setProjectModalOpen(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">
                {editingProjectId() ? 'Edit Proyek Porto' : 'Tambah Proyek Baru'}
              </h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup"
                onClick={() => setProjectModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form class="modal-form" onSubmit={saveProject}>
              <label class="form-field">
                <span>Nama Proyek</span>
                <input
                  type="text"
                  class="domain-input"
                  required
                  placeholder="Contoh: Dashboard Toko Online"
                  value={prjName()}
                  onInput={(e) => setPrjName(e.currentTarget.value)}
                />
              </label>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Klien</span>
                  <input
                    type="text"
                    class="domain-input"
                    placeholder="Nama klien / perusahaan"
                    value={prjClient()}
                    onInput={(e) => setPrjClient(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Kategori</span>
                  <input
                    type="text"
                    class="domain-input"
                    value={prjCategory()}
                    onInput={(e) => setPrjCategory(e.currentTarget.value)}
                  />
                </label>
              </div>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Tech Stack (pisah koma)</span>
                  <input
                    type="text"
                    class="domain-input"
                    value={prjStack()}
                    onInput={(e) => setPrjStack(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Status</span>
                  <select
                    class="domain-input"
                    value={prjStatus()}
                    onChange={(e) => setPrjStatus(e.currentTarget.value as ProjectStatus)}
                  >
                    <option value="Selesai">Selesai</option>
                    <option value="Berjalan">Berjalan</option>
                  </select>
                </label>
              </div>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Tahun</span>
                  <input
                    type="text"
                    class="domain-input"
                    value={prjYear()}
                    onInput={(e) => setPrjYear(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field form-checkbox-row">
                  <input
                    type="checkbox"
                    checked={prjFeatured()}
                    onChange={(e) => setPrjFeatured(e.currentTarget.checked)}
                  />
                  <span>Tampilkan sebagai Unggulan</span>
                </label>
              </div>
              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setProjectModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  Simpan Proyek
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      {/* Modal: Orderan Jasa */}
      <Show when={orderModalOpen()}>
        <div class="modal-backdrop" onClick={() => setOrderModalOpen(false)}>
          <div class="modal-card" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">
                {editingOrderId() ? 'Edit Orderan Jasa' : 'Catat Orderan Jasa Baru'}
              </h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup"
                onClick={() => setOrderModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form class="modal-form" onSubmit={saveOrder}>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Nama Klien</span>
                  <input
                    type="text"
                    class="domain-input"
                    required
                    placeholder="Contoh: Budi Santoso"
                    value={ordClientName()}
                    onInput={(e) => setOrdClientName(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Kontak (WA / Email)</span>
                  <input
                    type="text"
                    class="domain-input"
                    placeholder="0812-xxxx-xxxx"
                    value={ordClientContact()}
                    onInput={(e) => setOrdClientContact(e.currentTarget.value)}
                  />
                </label>
              </div>
              <label class="form-field">
                <span>Layanan Jasa</span>
                <input
                  type="text"
                  class="domain-input"
                  required
                  placeholder="Contoh: Pembuatan Landing Page + SEO"
                  value={ordServiceName()}
                  onInput={(e) => setOrdServiceName(e.currentTarget.value)}
                />
              </label>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Nominal (Rp)</span>
                  <input
                    type="number"
                    class="domain-input"
                    value={ordPrice()}
                    onInput={(e) => setOrdPrice(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Deadline</span>
                  <input
                    type="text"
                    class="domain-input"
                    value={ordDeadline()}
                    onInput={(e) => setOrdDeadline(e.currentTarget.value)}
                  />
                </label>
              </div>
              <label class="form-field">
                <span>Status Pengerjaan</span>
                <select
                  class="domain-input"
                  value={ordStatus()}
                  onChange={(e) => setOrdStatus(e.currentTarget.value as OrderStatus)}
                >
                  <option value="Menunggu">Menunggu</option>
                  <option value="Diproses">Diproses</option>
                  <option value="Selesai">Selesai</option>
                </select>
              </label>
              <label class="form-field">
                <span>Catatan Order</span>
                <textarea
                  class="feedback-textarea"
                  placeholder="Detail kebutuhan klien atau revisi..."
                  value={ordNotes()}
                  onInput={(e) => setOrdNotes(e.currentTarget.value)}
                />
              </label>
              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setOrderModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  Simpan Orderan
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>
    </div>
  );
};
