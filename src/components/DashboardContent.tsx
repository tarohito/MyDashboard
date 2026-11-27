import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  type Component,
} from 'solid-js';
import {
  formatCount,
  type DashboardStore,
  type MemberTier,
  type PageItem,
  type PageStatus,
  type PostAccess,
  type PostItem,
  type PostStatus,
} from '../data/dashboardStore';
import {
  EditIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
} from './Icons';
import { SelectDropdown } from './SelectDropdown';
import type { NavSectionId, PostsSubId } from './Sidebar';

interface DashboardContentProps {
  store: DashboardStore;
  activeNav: NavSectionId;
  activePostsSub: PostsSubId;
  newPostTrigger: number;
  onSelectNav: (nav: NavSectionId) => void;
  onSelectPostsSub: (sub: PostsSubId) => void;
}

const NAV_TITLES: Record<NavSectionId, string> = {
  dashboard: 'Dashboard',
  'view-site': 'View site',
  posts: 'Posts',
  pages: 'Pages',
  tags: 'Tags',
  members: 'Members',
  offers: 'Offers',
  'ghost-pro': 'Ghost(Pro)',
};

const NAV_SUBTITLES: Record<NavSectionId, string> = {
  dashboard: 'Ringkasan publikasi, pertumbuhan member, dan performa konten terbaru.',
  'view-site': 'Pratinjau langsung tampilan halaman publik situs Anda.',
  posts: 'Kelola draft, jadwal tayang, publikasi bebas, konten berbayar, dan newsletter.',
  pages: 'Kelola halaman statis seperti Tentang, Membership, dan Kebijakan.',
  tags: 'Organisasi topik konten dan pengelompokan artikel publikasi.',
  members: 'Pantau pelanggan newsletter, tingkat keterbukaan email, dan tier member.',
  offers: 'Atur kode promo, diskon paket tahunan, dan uji coba gratis member.',
  'ghost-pro': 'Status paket langganan publikasi, kuota member, dan preferensi antarmuka.',
};

const POSTS_SUB_LABELS: Record<PostsSubId, string> = {
  all: 'All posts',
  drafts: 'Drafts',
  scheduled: 'Scheduled',
  published: 'Published',
  free: 'Free posts',
  paid: 'Paid posts',
  newsletters: 'Newsletters',
};

const POST_STATUS_OPTIONS: { value: PostStatus; label: string; tone: 'success' | 'brand' | 'neutral' }[] = [
  { value: 'Published', label: 'Published', tone: 'success' },
  { value: 'Scheduled', label: 'Scheduled', tone: 'brand' },
  { value: 'Draft', label: 'Draft', tone: 'neutral' },
];

const POST_ACCESS_OPTIONS: { value: PostAccess; label: string; tone: 'warn' | 'success' }[] = [
  { value: 'Free', label: 'Free', tone: 'warn' },
  { value: 'Paid', label: 'Paid', tone: 'success' },
];

const PAGE_STATUS_OPTIONS: { value: PageStatus; label: string; tone: 'success' | 'neutral' }[] = [
  { value: 'Published', label: 'Published', tone: 'success' },
  { value: 'Draft', label: 'Draft', tone: 'neutral' },
];

const MEMBER_TIER_OPTIONS: { value: MemberTier; label: string; tone: 'neutral' | 'success' | 'brand' }[] = [
  { value: 'Free', label: 'Free', tone: 'neutral' },
  { value: 'Paid', label: 'Paid', tone: 'success' },
  { value: 'Complimentary', label: 'Complimentary', tone: 'brand' },
];

export const DashboardContent: Component<DashboardContentProps> = (props) => {
  const [postQuery, setPostQuery] = createSignal('');
  const [memberQuery, setMemberQuery] = createSignal('');
  const [memberTierFilter, setMemberTierFilter] = createSignal<'ALL' | MemberTier>('ALL');

  // Dynamic radius control inside Ghost(Pro) settings card
  const [radiusBase, setRadiusBase] = createSignal(10);
  const handleRadiusChange = (val: number) => {
    setRadiusBase(val);
    document.documentElement.style.setProperty('--radius-base', `${val}px`);
  };

  // Post Modal state
  const [postModalOpen, setPostModalOpen] = createSignal(false);
  const [editingPostId, setEditingPostId] = createSignal<string | null>(null);
  const [postTitle, setPostTitle] = createSignal('');
  const [postExcerpt, setPostExcerpt] = createSignal('');
  const [postTag, setPostTag] = createSignal('Engineering');
  const [postStatus, setPostStatus] = createSignal<PostStatus>('Draft');
  const [postAccess, setPostAccess] = createSignal<PostAccess>('Free');
  const [postNewsletter, setPostNewsletter] = createSignal(true);
  const [postScheduledAt, setPostScheduledAt] = createSignal('05 Des 2026 · 09:00');

  // Page Modal state
  const [pageModalOpen, setPageModalOpen] = createSignal(false);
  const [editingPageId, setEditingPageId] = createSignal<string | null>(null);
  const [pageTitle, setPageTitle] = createSignal('');
  const [pageSlug, setPageSlug] = createSignal('');
  const [pageStatus, setPageStatus] = createSignal<PageStatus>('Published');

  // Tag Modal state
  const [tagModalOpen, setTagModalOpen] = createSignal(false);
  const [tagName, setTagName] = createSignal('');
  const [tagSlug, setTagSlug] = createSignal('');
  const [tagDescription, setTagDescription] = createSignal('');
  const [tagColor, setTagColor] = createSignal('#6366f1');

  // Member Modal state
  const [memberModalOpen, setMemberModalOpen] = createSignal(false);
  const [memberName, setMemberName] = createSignal('');
  const [memberEmail, setMemberEmail] = createSignal('');
  const [memberTier, setMemberTier] = createSignal<MemberTier>('Free');

  // Offer Modal state
  const [offerModalOpen, setOfferModalOpen] = createSignal(false);
  const [offerName, setOfferName] = createSignal('');
  const [offerCode, setOfferCode] = createSignal('');
  const [offerDiscount, setOfferDiscount] = createSignal('25% off');
  const [offerTier, setOfferTier] = createSignal('Annual Paid');

  const openNewPostModal = () => {
    setEditingPostId(null);
    setPostTitle('');
    setPostExcerpt('');
    setPostTag(props.store.tags()[0]?.name ?? 'Engineering');
    setPostStatus(
      props.activePostsSub === 'scheduled'
        ? 'Scheduled'
        : props.activePostsSub === 'published'
          ? 'Published'
          : 'Draft',
    );
    setPostAccess(props.activePostsSub === 'paid' ? 'Paid' : 'Free');
    setPostNewsletter(props.activePostsSub === 'newsletters' || true);
    setPostScheduledAt('05 Des 2026 · 09:00');
    setPostModalOpen(true);
  };

  const openEditPostModal = (post: PostItem) => {
    setEditingPostId(post.id);
    setPostTitle(post.title);
    setPostExcerpt(post.excerpt);
    setPostTag(post.tag);
    setPostStatus(post.status);
    setPostAccess(post.access);
    setPostNewsletter(post.isNewsletter);
    setPostScheduledAt(post.scheduledAt ?? '05 Des 2026 · 09:00');
    setPostModalOpen(true);
  };

  let lastTrigger = props.newPostTrigger;
  createEffect(() => {
    const trigger = props.newPostTrigger;
    if (trigger > lastTrigger) {
      lastTrigger = trigger;
      openNewPostModal();
    }
  });

  const handleSavePost = (e: Event) => {
    e.preventDefault();
    if (!postTitle().trim()) return;
    const payload = {
      title: postTitle().trim(),
      excerpt: postExcerpt().trim() || 'Ringkasan singkat konten publikasi.',
      tag: postTag(),
      status: postStatus(),
      access: postAccess(),
      isNewsletter: postNewsletter(),
      scheduledAt: postStatus() === 'Scheduled' ? postScheduledAt().trim() : undefined,
    };
    const editId = editingPostId();
    if (editId) {
      props.store.updatePost(editId, payload);
    } else {
      props.store.addPost(payload);
    }
    setPostModalOpen(false);
  };

  const openNewPageModal = () => {
    setEditingPageId(null);
    setPageTitle('');
    setPageSlug('/');
    setPageStatus('Published');
    setPageModalOpen(true);
  };

  const openEditPageModal = (page: PageItem) => {
    setEditingPageId(page.id);
    setPageTitle(page.title);
    setPageSlug(page.slug);
    setPageStatus(page.status);
    setPageModalOpen(true);
  };

  const handleSavePage = (e: Event) => {
    e.preventDefault();
    if (!pageTitle().trim()) return;
    const slug =
      pageSlug().trim() ||
      `/${pageTitle()
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')}`;
    const editId = editingPageId();
    if (editId) {
      props.store.updatePage(editId, {
        title: pageTitle().trim(),
        slug: slug.startsWith('/') ? slug : `/${slug}`,
        status: pageStatus(),
      });
    } else {
      props.store.addPage({
        title: pageTitle().trim(),
        slug,
        status: pageStatus(),
      });
    }
    setPageModalOpen(false);
  };

  const handleSaveTag = (e: Event) => {
    e.preventDefault();
    if (!tagName().trim()) return;
    const slug =
      tagSlug().trim() ||
      tagName()
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
    props.store.addTag({
      name: tagName().trim(),
      slug,
      description: tagDescription().trim() || 'Kategori topik publikasi.',
      color: tagColor(),
    });
    setTagName('');
    setTagSlug('');
    setTagDescription('');
    setTagModalOpen(false);
  };

  const handleSaveMember = (e: Event) => {
    e.preventDefault();
    if (!memberName().trim() || !memberEmail().trim()) return;
    props.store.addMember({
      name: memberName().trim(),
      email: memberEmail().trim(),
      tier: memberTier(),
    });
    setMemberName('');
    setMemberEmail('');
    setMemberTier('Free');
    setMemberModalOpen(false);
  };

  const handleSaveOffer = (e: Event) => {
    e.preventDefault();
    if (!offerName().trim() || !offerCode().trim()) return;
    props.store.addOffer({
      name: offerName().trim(),
      code: offerCode().trim().toUpperCase(),
      discount: offerDiscount().trim() || '20% off',
      tier: offerTier(),
      active: true,
    });
    setOfferName('');
    setOfferCode('');
    setOfferModalOpen(false);
  };

  // Filtered lists & KPI stats
  const publishedPosts = createMemo(() =>
    props.store.posts().filter((p) => p.status === 'Published'),
  );
  const draftPostsCount = createMemo(
    () => props.store.posts().filter((p) => p.status === 'Draft').length,
  );
  const scheduledPostsCount = createMemo(
    () => props.store.posts().filter((p) => p.status === 'Scheduled').length,
  );
  const activeOffersCount = createMemo(
    () => props.store.offers().filter((o) => o.active).length,
  );
  const totalViews = createMemo(() =>
    props.store.posts().reduce((acc, p) => acc + p.views, 0),
  );

  const filteredPosts = createMemo(() => {
    const q = postQuery().trim().toLowerCase();
    const sub = props.activePostsSub;
    return props.store.posts().filter((post) => {
      const matchSub =
        sub === 'all' ||
        (sub === 'drafts' && post.status === 'Draft') ||
        (sub === 'scheduled' && post.status === 'Scheduled') ||
        (sub === 'published' && post.status === 'Published') ||
        (sub === 'free' && post.access === 'Free') ||
        (sub === 'paid' && post.access === 'Paid') ||
        (sub === 'newsletters' && post.isNewsletter);
      const matchQ =
        !q ||
        post.title.toLowerCase().includes(q) ||
        post.tag.toLowerCase().includes(q) ||
        post.excerpt.toLowerCase().includes(q);
      return matchSub && matchQ;
    });
  });

  const filteredMembers = createMemo(() => {
    const q = memberQuery().trim().toLowerCase();
    const tier = memberTierFilter();
    return props.store.members().filter((m) => {
      const matchTier = tier === 'ALL' || m.tier === tier;
      const matchQ =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q);
      return matchTier && matchQ;
    });
  });

  const tagOptions = createMemo(() =>
    props.store.tags().map((t) => ({ value: t.name, label: t.name, tone: 'neutral' as const })),
  );

  const pageTitleText = () =>
    props.activeNav === 'posts'
      ? POSTS_SUB_LABELS[props.activePostsSub]
      : NAV_TITLES[props.activeNav];

  return (
    <div class="main-scroll">
      <div class="page-header-row">
        <div>
          <h1 class="page-title">{pageTitleText()}</h1>
          <p class="page-subtitle">{NAV_SUBTITLES[props.activeNav]}</p>
        </div>

        <div class="page-header-actions">
          <Show when={props.activeNav === 'dashboard' || props.activeNav === 'posts'}>
            <button type="button" class="btn-primary" onClick={openNewPostModal}>
              <PlusIcon size={16} />
              <span>New post</span>
            </button>
          </Show>
          <Show when={props.activeNav === 'pages'}>
            <button type="button" class="btn-primary" onClick={openNewPageModal}>
              <PlusIcon size={16} />
              <span>New page</span>
            </button>
          </Show>
          <Show when={props.activeNav === 'tags'}>
            <button type="button" class="btn-primary" onClick={() => setTagModalOpen(true)}>
              <PlusIcon size={16} />
              <span>New tag</span>
            </button>
          </Show>
          <Show when={props.activeNav === 'members'}>
            <button type="button" class="btn-primary" onClick={() => setMemberModalOpen(true)}>
              <PlusIcon size={16} />
              <span>New member</span>
            </button>
          </Show>
          <Show when={props.activeNav === 'offers'}>
            <button type="button" class="btn-primary" onClick={() => setOfferModalOpen(true)}>
              <PlusIcon size={16} />
              <span>New offer</span>
            </button>
          </Show>
        </div>
      </div>

      <Switch>
        {/* 1. DASHBOARD */}
        <Match when={props.activeNav === 'dashboard'}>
          <div class="kpi-grid">
            <button
              type="button"
              class="kpi-card"
              onClick={() => props.onSelectNav('members')}
            >
              <span class="kpi-label">Total Members</span>
              <strong class="kpi-value">{formatCount(props.store.totalMemberCount())}</strong>
              <span class="kpi-meta">+18% pertumbuhan bulan ini</span>
            </button>

            <button
              type="button"
              class="kpi-card"
              onClick={() => props.onSelectPostsSub('published')}
            >
              <span class="kpi-label">Published Posts</span>
              <strong class="kpi-value">{publishedPosts().length}</strong>
              <span class="kpi-meta">
                {draftPostsCount()} draft · {scheduledPostsCount()} scheduled
              </span>
            </button>

            <button
              type="button"
              class="kpi-card"
              onClick={() => props.onSelectPostsSub('all')}
            >
              <span class="kpi-label">Total Pembacaan</span>
              <strong class="kpi-value">{formatCount(totalViews())}</strong>
              <span class="kpi-meta">Akumulasi tayangan artikel</span>
            </button>

            <button
              type="button"
              class="kpi-card"
              onClick={() => props.onSelectNav('offers')}
            >
              <span class="kpi-label">Active Offers</span>
              <strong class="kpi-value">{activeOffersCount()}</strong>
              <span class="kpi-meta">{props.store.offers().length} total kampanye promo</span>
            </button>
          </div>

          <div class="overview-split">
            <section class="content-card content-card-compact" aria-label="Postingan terbaru">
              <div class="section-card-head">
                <h2 class="section-card-title">Postingan Terbaru</h2>
                <button
                  type="button"
                  class="text-link-btn"
                  onClick={() => props.onSelectPostsSub('all')}
                >
                  Lihat semua
                </button>
              </div>
              <div class="list-stack">
                <For each={props.store.posts().slice(0, 4)}>
                  {(post) => (
                    <div class="list-item-card">
                      <div class="list-item-main">
                        <div class="list-item-title-row">
                          <span
                            class={`sidebar-dot ${
                              post.access === 'Paid' ? 'is-green' : 'is-yellow'
                            }`}
                            title={post.access}
                          />
                          <strong class="list-item-title">{post.title}</strong>
                        </div>
                        <div class="list-item-meta">
                          <span class="tag-pill">{post.tag}</span>
                          <span
                            class={`status-badge ${
                              post.status === 'Published'
                                ? 'is-success'
                                : post.status === 'Scheduled'
                                  ? 'is-brand'
                                  : 'is-muted'
                            }`}
                          >
                            {post.status}
                          </span>
                          <span class="meta-dot">•</span>
                          <span>{post.updatedAt}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </section>

            <section class="content-card content-card-compact" aria-label="Member terbaru">
              <div class="section-card-head">
                <h2 class="section-card-title">Aktivitas Member</h2>
                <button
                  type="button"
                  class="text-link-btn"
                  onClick={() => props.onSelectNav('members')}
                >
                  Kelola member
                </button>
              </div>
              <div class="list-stack">
                <For each={props.store.members().slice(0, 4)}>
                  {(member) => (
                    <div class="list-item-card">
                      <div class="list-item-main">
                        <strong class="list-item-title">{member.name}</strong>
                        <p class="list-item-desc">{member.email}</p>
                        <div class="list-item-meta">
                          <span
                            class={`status-badge ${
                              member.tier === 'Paid'
                                ? 'is-success'
                                : member.tier === 'Complimentary'
                                  ? 'is-brand'
                                  : 'is-muted'
                            }`}
                          >
                            {member.tier}
                          </span>
                          <span class="meta-dot">•</span>
                          <span>Open rate {member.openRate}%</span>
                        </div>
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </section>
          </div>
        </Match>

        {/* 2. VIEW SITE */}
        <Match when={props.activeNav === 'view-site'}>
          <section class="content-card content-card-compact" aria-label="Pratinjau Situs Publik">
            <div class="section-card-head">
              <div>
                <h2 class="section-card-title">Pratinjau Situs Publikasi</h2>
                <p class="list-item-desc" style={{ margin: '4px 0 0' }}>
                  Menampilkan artikel terbit dan tautan halaman aktif yang dapat diakses pembaca.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', 'flex-wrap': 'wrap' }}>
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => props.onSelectNav('pages')}
                >
                  Kelola Pages
                </button>
                <button
                  type="button"
                  class="btn-primary"
                  onClick={() => props.onSelectPostsSub('published')}
                >
                  Kelola Published
                </button>
              </div>
            </div>

            <div
              style={{
                'margin-top': '14px',
                border: '1px solid var(--border-subtle)',
                'border-radius': 'var(--radius-panel)',
                padding: '20px',
                background: 'var(--sidebar-bg)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  'align-items': 'center',
                  'justify-content': 'space-between',
                  'flex-wrap': 'wrap',
                  gap: '12px',
                  'padding-bottom': '14px',
                  'border-bottom': '1px solid var(--border-subtle)',
                }}
              >
                <strong style={{ 'font-size': '16px', color: 'var(--text-primary)' }}>
                  Publikasi Editorial
                </strong>
                <div style={{ display: 'flex', gap: '12px', 'flex-wrap': 'wrap' }}>
                  <For each={props.store.pages().filter((p) => p.status === 'Published')}>
                    {(page) => (
                      <span class="tag-pill" style={{ background: 'var(--surface-white)' }}>
                        {page.title} ({page.slug})
                      </span>
                    )}
                  </For>
                </div>
              </div>

              <div class="portfolio-grid" style={{ 'margin-top': '16px' }}>
                <For each={publishedPosts()}>
                  {(post) => (
                    <article class="portfolio-card">
                      <div class="portfolio-card-top">
                        <span class="tag-pill">{post.tag}</span>
                        <span
                          class={`status-badge ${
                            post.access === 'Paid' ? 'is-brand' : 'is-success'
                          }`}
                        >
                          {post.access}
                        </span>
                      </div>
                      <h3 class="portfolio-title">{post.title}</h3>
                      <p class="list-item-desc">{post.excerpt}</p>
                      <div class="list-item-meta" style={{ 'margin-top': '10px' }}>
                        <span>{post.author}</span>
                        <span class="meta-dot">•</span>
                        <span>{formatCount(post.views)} pembaca</span>
                        <span class="meta-dot">•</span>
                        <span>{post.updatedAt}</span>
                      </div>
                    </article>
                  )}
                </For>
              </div>
            </div>
          </section>
        </Match>

        {/* 3. POSTS (+ Drafts / Scheduled / Published / Free / Paid / Newsletters) */}
        <Match when={props.activeNav === 'posts'}>
          <section class="content-card content-card-compact" aria-label="Daftar Posts">
            <div class="toolbar-row">
              <div class="toolbar-search-wrap">
                <SearchIcon size={16} />
                <input
                  type="search"
                  class="domain-input toolbar-search-input"
                  placeholder="Cari judul, tag, atau ringkasan post..."
                  value={postQuery()}
                  onInput={(e) => setPostQuery(e.currentTarget.value)}
                />
              </div>

              <div class="toolbar-filter-chips">
                <For
                  each={[
                    { id: 'all' as PostsSubId, label: 'All' },
                    { id: 'drafts' as PostsSubId, label: 'Drafts' },
                    { id: 'scheduled' as PostsSubId, label: 'Scheduled' },
                    { id: 'published' as PostsSubId, label: 'Published' },
                    { id: 'free' as PostsSubId, label: 'Free posts' },
                    { id: 'paid' as PostsSubId, label: 'Paid posts' },
                    { id: 'newsletters' as PostsSubId, label: 'Newsletters' },
                  ]}
                >
                  {(chip) => (
                    <button
                      type="button"
                      class={`filter-chip ${props.activePostsSub === chip.id ? 'is-active' : ''}`}
                      onClick={() => props.onSelectPostsSub(chip.id)}
                    >
                      {chip.label}
                    </button>
                  )}
                </For>
              </div>
            </div>

            <Show
              when={filteredPosts().length > 0}
              fallback={
                <div class="empty-state-box">
                  <p>Tidak ada post pada filter ini. Klik "+ New post" untuk membuat konten baru.</p>
                </div>
              }
            >
              <div class="list-stack">
                <For each={filteredPosts()}>
                  {(post) => (
                    <article class="list-item-card">
                      <div class="list-item-main">
                        <div class="list-item-title-row">
                          <span
                            class={`sidebar-dot ${
                              post.access === 'Paid' ? 'is-green' : 'is-yellow'
                            }`}
                            title={post.access}
                          />
                          <h3 class="list-item-title">{post.title}</h3>
                          <span class="tag-pill">{post.tag}</span>
                          <Show when={post.isNewsletter}>
                            <span
                              class="status-badge is-neutral"
                              style={{ display: 'inline-flex', 'align-items': 'center', gap: '5px' }}
                            >
                              <span class="sidebar-dot is-red" />
                              Newsletter
                            </span>
                          </Show>
                        </div>
                        <p class="list-item-desc">{post.excerpt}</p>
                        <div class="list-item-meta">
                          <span>{post.access} access</span>
                          <span class="meta-dot">•</span>
                          <span>{formatCount(post.views)} pembaca</span>
                          <span class="meta-dot">•</span>
                          <span>
                            {post.status === 'Scheduled' && post.scheduledAt
                              ? `Tayang ${post.scheduledAt}`
                              : `Update ${post.updatedAt}`}
                          </span>
                        </div>
                      </div>

                      <div class="list-item-actions">
                        <SelectDropdown<PostStatus>
                          variant="pill"
                          ariaLabel={`Status post ${post.title}`}
                          value={post.status}
                          options={POST_STATUS_OPTIONS}
                          onChange={(nextStatus) =>
                            props.store.updatePost(post.id, { status: nextStatus })
                          }
                        />
                        <button
                          type="button"
                          class="icon-action-btn"
                          title="Edit post"
                          aria-label="Edit post"
                          onClick={() => openEditPostModal(post)}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          class="icon-action-btn is-danger"
                          title="Hapus post"
                          aria-label="Hapus post"
                          onClick={() => props.store.deletePost(post.id)}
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

        {/* 4. PAGES */}
        <Match when={props.activeNav === 'pages'}>
          <section class="content-card content-card-compact" aria-label="Daftar Pages">
            <Show
              when={props.store.pages().length > 0}
              fallback={
                <div class="empty-state-box">
                  <p>Belum ada halaman statis tersimpan.</p>
                </div>
              }
            >
              <div class="list-stack">
                <For each={props.store.pages()}>
                  {(page) => (
                    <article class="list-item-card">
                      <div class="list-item-main">
                        <div class="list-item-title-row">
                          <h3 class="list-item-title">{page.title}</h3>
                          <span class="tag-pill">{page.slug}</span>
                        </div>
                        <div class="list-item-meta">
                          <span>Terakhir diperbarui: {page.updatedAt}</span>
                        </div>
                      </div>

                      <div class="list-item-actions">
                        <SelectDropdown<PageStatus>
                          variant="pill"
                          ariaLabel={`Status halaman ${page.title}`}
                          value={page.status}
                          options={PAGE_STATUS_OPTIONS}
                          onChange={(next) => props.store.updatePage(page.id, { status: next })}
                        />
                        <button
                          type="button"
                          class="icon-action-btn"
                          title="Edit halaman"
                          aria-label="Edit halaman"
                          onClick={() => openEditPageModal(page)}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          class="icon-action-btn is-danger"
                          title="Hapus halaman"
                          aria-label="Hapus halaman"
                          onClick={() => props.store.deletePage(page.id)}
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

        {/* 5. TAGS */}
        <Match when={props.activeNav === 'tags'}>
          <div class="portfolio-grid">
            <For each={props.store.tags()}>
              {(tag) => {
                const count = () =>
                  props.store.posts().filter((p) => p.tag.toLowerCase() === tag.name.toLowerCase()).length;
                return (
                  <article class="portfolio-card">
                    <div class="portfolio-card-top">
                      <div style={{ display: 'inline-flex', 'align-items': 'center', gap: '8px' }}>
                        <span
                          class="sidebar-dot"
                          style={{ background: tag.color, width: '9px', height: '9px' }}
                        />
                        <span class="tag-pill">/{tag.slug}</span>
                      </div>
                      <span class="status-badge is-neutral">{count()} posts</span>
                    </div>

                    <h3 class="portfolio-title">{tag.name}</h3>
                    <p class="list-item-desc">{tag.description}</p>

                    <div class="portfolio-card-footer">
                      <button
                        type="button"
                        class="text-link-btn"
                        onClick={() => {
                          setPostQuery(tag.name);
                          props.onSelectPostsSub('all');
                        }}
                      >
                        Lihat posts
                      </button>
                      <button
                        type="button"
                        class="icon-action-btn is-danger"
                        title="Hapus tag"
                        aria-label="Hapus tag"
                        onClick={() => props.store.deleteTag(tag.id)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </article>
                );
              }}
            </For>
          </div>
        </Match>

        {/* 6. MEMBERS */}
        <Match when={props.activeNav === 'members'}>
          <section class="content-card content-card-compact" aria-label="Daftar Members">
            <div class="toolbar-row">
              <div class="toolbar-search-wrap">
                <SearchIcon size={16} />
                <input
                  type="search"
                  class="domain-input toolbar-search-input"
                  placeholder="Cari nama atau email member..."
                  value={memberQuery()}
                  onInput={(e) => setMemberQuery(e.currentTarget.value)}
                />
              </div>

              <div class="toolbar-filter-chips">
                <span class="tag-pill">
                  Total terverifikasi: {formatCount(props.store.totalMemberCount())}
                </span>
                <For
                  each={[
                    { id: 'ALL' as const, label: 'All' },
                    { id: 'Free' as const, label: 'Free' },
                    { id: 'Paid' as const, label: 'Paid' },
                    { id: 'Complimentary' as const, label: 'Complimentary' },
                  ]}
                >
                  {(chip) => (
                    <button
                      type="button"
                      class={`filter-chip ${memberTierFilter() === chip.id ? 'is-active' : ''}`}
                      onClick={() => setMemberTierFilter(chip.id)}
                    >
                      {chip.label}
                    </button>
                  )}
                </For>
              </div>
            </div>

            <div class="table-wrap orders-table-wrap">
              <table class="orders-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Tier</th>
                    <th>Email Open Rate</th>
                    <th>Bergabung</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={filteredMembers()}>
                    {(member) => (
                      <tr>
                        <td>
                          <strong>{member.name}</strong>
                          <div class="table-subtext">{member.email}</div>
                        </td>
                        <td>
                          <span
                            class={`status-badge ${
                              member.tier === 'Paid'
                                ? 'is-success'
                                : member.tier === 'Complimentary'
                                  ? 'is-brand'
                                  : 'is-muted'
                            }`}
                          >
                            {member.tier}
                          </span>
                        </td>
                        <td>{member.openRate}%</td>
                        <td>{member.createdAt}</td>
                        <td>
                          <button
                            type="button"
                            class="icon-action-btn is-danger"
                            title="Hapus member"
                            aria-label="Hapus member"
                            onClick={() => props.store.deleteMember(member.id)}
                          >
                            <TrashIcon />
                          </button>
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </div>
          </section>
        </Match>

        {/* 7. OFFERS */}
        <Match when={props.activeNav === 'offers'}>
          <section class="content-card content-card-compact" aria-label="Daftar Offers">
            <div class="table-wrap orders-table-wrap">
              <table class="orders-table">
                <thead>
                  <tr>
                    <th>Nama Promo</th>
                    <th>Kode</th>
                    <th>Diskon / Trial</th>
                    <th>Penukaran</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={props.store.offers()}>
                    {(offer) => (
                      <tr>
                        <td>
                          <strong>{offer.name}</strong>
                          <div class="table-subtext">{offer.tier}</div>
                        </td>
                        <td>
                          <span class="tag-pill">{offer.code}</span>
                        </td>
                        <td class="price-cell">{offer.discount}</td>
                        <td>{offer.redemptions} kali</td>
                        <td>
                          <button
                            type="button"
                            class={`status-badge ${offer.active ? 'is-success' : 'is-muted'}`}
                            style={{ border: 'none' }}
                            onClick={() => props.store.toggleOffer(offer.id)}
                          >
                            {offer.active ? 'Active' : 'Archived'}
                          </button>
                        </td>
                        <td>
                          <button
                            type="button"
                            class="icon-action-btn is-danger"
                            title="Hapus offer"
                            aria-label="Hapus offer"
                            onClick={() => props.store.deleteOffer(offer.id)}
                          >
                            <TrashIcon />
                          </button>
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </div>
          </section>
        </Match>

        {/* 8. GHOST(PRO) */}
        <Match when={props.activeNav === 'ghost-pro'}>
          <div class="list-stack">
            <section class="content-card content-card-compact" aria-label="Status Ghost(Pro)">
              <div class="section-card-head">
                <div>
                  <h2 class="section-card-title">Ghost(Pro) Workspace</h2>
                  <p class="list-item-desc" style={{ margin: '4px 0 0' }}>
                    Paket langganan aktif dengan pengiriman newsletter terkelola dan kuota hingga 25,000 member.
                  </p>
                </div>
                <span class="status-badge is-success" style={{ display: 'inline-flex', 'align-items': 'center', gap: '5px' }}>
                  <StarIcon size={13} filled />
                  Active Plan
                </span>
              </div>

              <div class="kpi-grid" style={{ 'margin-top': '14px' }}>
                <div class="kpi-card">
                  <span class="kpi-label">Kapasitas Member</span>
                  <strong class="kpi-value">{formatCount(props.store.totalMemberCount())}</strong>
                  <span class="kpi-meta">Dari kuota 25,000 member</span>
                </div>
                <div class="kpi-card">
                  <span class="kpi-label">Pengiriman Email</span>
                  <strong class="kpi-value">99.8%</strong>
                  <span class="kpi-meta">Reputasi pengirim optimal</span>
                </div>
                <div class="kpi-card">
                  <span class="kpi-label">Siklus Tagihan</span>
                  <strong class="kpi-value">Tahunan</strong>
                  <span class="kpi-meta">Perpanjangan 12 Jan 2027</span>
                </div>
              </div>
            </section>

            <section class="content-card content-card-compact" aria-label="Skala Rounded Antarmuka">
              <div class="section-card-head">
                <div>
                  <h2 class="section-card-title">Skala Rounded Antarmuka</h2>
                  <p class="list-item-desc" style={{ margin: '4px 0 0' }}>
                    Sesuaikan <code>--radius-base</code> untuk mengatur lengkungan kartu dan kontrol secara langsung.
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
          </div>
        </Match>
      </Switch>

      {/* MODAL: NEW / EDIT POST */}
      <Show when={postModalOpen()}>
        <div class="modal-backdrop" onClick={() => setPostModalOpen(false)}>
          <div class="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">{editingPostId() ? 'Edit Post' : 'Buat Post Baru'}</h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal post"
                onClick={() => setPostModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form class="modal-form" onSubmit={handleSavePost}>
              <label class="form-field">
                <span>Judul Post</span>
                <input
                  type="text"
                  class="domain-input"
                  required
                  placeholder="Contoh: Panduan Skala Newsletter untuk Publikasi"
                  value={postTitle()}
                  onInput={(e) => setPostTitle(e.currentTarget.value)}
                />
              </label>

              <div class="form-row-2">
                <label class="form-field">
                  <span>Status</span>
                  <SelectDropdown<PostStatus>
                    ariaLabel="Status Post"
                    value={postStatus()}
                    options={POST_STATUS_OPTIONS}
                    onChange={setPostStatus}
                  />
                </label>
                <label class="form-field">
                  <span>Akses Member</span>
                  <SelectDropdown<PostAccess>
                    ariaLabel="Akses Member"
                    value={postAccess()}
                    options={POST_ACCESS_OPTIONS}
                    onChange={setPostAccess}
                  />
                </label>
              </div>

              <div class="form-row-2">
                <label class="form-field">
                  <span>Tag Utama</span>
                  <SelectDropdown<string>
                    ariaLabel="Tag Utama"
                    value={postTag()}
                    options={tagOptions()}
                    onChange={setPostTag}
                  />
                </label>
                <Show
                  when={postStatus() === 'Scheduled'}
                  fallback={
                    <label class="form-field">
                      <span>Kirim sebagai Newsletter</span>
                      <button
                        type="button"
                        class={`subview-back-btn ${postNewsletter() ? 'is-active' : ''}`}
                        style={{
                          height: '40px',
                          width: '100%',
                          'justify-content': 'space-between',
                          display: 'flex',
                          'align-items': 'center',
                          padding: '0 14px',
                        }}
                        onClick={() => setPostNewsletter((v) => !v)}
                      >
                        <span>{postNewsletter() ? 'Aktif (Kirim Email)' : 'Hanya Web'}</span>
                        <span
                          class={`sidebar-dot ${postNewsletter() ? 'is-red' : ''}`}
                          style={{
                            background: postNewsletter() ? '#ef4444' : '#cbd5e1',
                          }}
                        />
                      </button>
                    </label>
                  }
                >
                  <label class="form-field">
                    <span>Jadwal Tayang</span>
                    <input
                      type="text"
                      class="domain-input"
                      value={postScheduledAt()}
                      onInput={(e) => setPostScheduledAt(e.currentTarget.value)}
                    />
                  </label>
                </Show>
              </div>

              <label class="form-field">
                <span>Ringkasan / Excerpt</span>
                <textarea
                  class="feedback-textarea"
                  placeholder="Ringkasan singkat isi post..."
                  value={postExcerpt()}
                  onInput={(e) => setPostExcerpt(e.currentTarget.value)}
                />
              </label>

              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setPostModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  {editingPostId() ? 'Simpan Perubahan' : 'Simpan Post'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      {/* MODAL: NEW / EDIT PAGE */}
      <Show when={pageModalOpen()}>
        <div class="modal-backdrop" onClick={() => setPageModalOpen(false)}>
          <div class="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">{editingPageId() ? 'Edit Page' : 'Buat Page Baru'}</h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal page"
                onClick={() => setPageModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form class="modal-form" onSubmit={handleSavePage}>
              <label class="form-field">
                <span>Judul Halaman</span>
                <input
                  type="text"
                  class="domain-input"
                  required
                  placeholder="Contoh: Sponsor & Iklan"
                  value={pageTitle()}
                  onInput={(e) => setPageTitle(e.currentTarget.value)}
                />
              </label>
              <div class="form-row-2">
                <label class="form-field">
                  <span>URL Slug</span>
                  <input
                    type="text"
                    class="domain-input"
                    placeholder="/sponsor"
                    value={pageSlug()}
                    onInput={(e) => setPageSlug(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Status</span>
                  <SelectDropdown<PageStatus>
                    ariaLabel="Status Page"
                    value={pageStatus()}
                    options={PAGE_STATUS_OPTIONS}
                    onChange={setPageStatus}
                  />
                </label>
              </div>
              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setPageModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  Simpan Page
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      {/* MODAL: NEW TAG */}
      <Show when={tagModalOpen()}>
        <div class="modal-backdrop" onClick={() => setTagModalOpen(false)}>
          <div class="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">Buat Tag Baru</h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal tag"
                onClick={() => setTagModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form class="modal-form" onSubmit={handleSaveTag}>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Nama Tag</span>
                  <input
                    type="text"
                    class="domain-input"
                    required
                    placeholder="Contoh: Case Study"
                    value={tagName()}
                    onInput={(e) => setTagName(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Slug</span>
                  <input
                    type="text"
                    class="domain-input"
                    placeholder="case-study"
                    value={tagSlug()}
                    onInput={(e) => setTagSlug(e.currentTarget.value)}
                  />
                </label>
              </div>
              <label class="form-field">
                <span>Deskripsi</span>
                <textarea
                  class="feedback-textarea"
                  placeholder="Deskripsi singkat tag ini..."
                  value={tagDescription()}
                  onInput={(e) => setTagDescription(e.currentTarget.value)}
                />
              </label>
              <label class="form-field">
                <span>Warna Aksen</span>
                <input
                  type="color"
                  value={tagColor()}
                  onInput={(e) => setTagColor(e.currentTarget.value)}
                  style={{ width: '56px', height: '38px', padding: '2px', border: '1px solid var(--border-input)', 'border-radius': 'var(--radius-control)' }}
                />
              </label>
              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setTagModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  Simpan Tag
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      {/* MODAL: NEW MEMBER */}
      <Show when={memberModalOpen()}>
        <div class="modal-backdrop" onClick={() => setMemberModalOpen(false)}>
          <div class="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">Tambah Member Baru</h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal member"
                onClick={() => setMemberModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form class="modal-form" onSubmit={handleSaveMember}>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Nama Lengkap</span>
                  <input
                    type="text"
                    class="domain-input"
                    required
                    placeholder="Nama member"
                    value={memberName()}
                    onInput={(e) => setMemberName(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Email</span>
                  <input
                    type="email"
                    class="domain-input"
                    required
                    placeholder="member@email.com"
                    value={memberEmail()}
                    onInput={(e) => setMemberEmail(e.currentTarget.value)}
                  />
                </label>
              </div>
              <label class="form-field">
                <span>Tier Membership</span>
                <SelectDropdown<MemberTier>
                  ariaLabel="Tier Membership"
                  value={memberTier()}
                  options={MEMBER_TIER_OPTIONS}
                  onChange={setMemberTier}
                />
              </label>
              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setMemberModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  Tambah Member
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>

      {/* MODAL: NEW OFFER */}
      <Show when={offerModalOpen()}>
        <div class="modal-backdrop" onClick={() => setOfferModalOpen(false)}>
          <div class="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h2 class="modal-title">Buat Offer Baru</h2>
              <button
                type="button"
                class="modal-close"
                aria-label="Tutup modal offer"
                onClick={() => setOfferModalOpen(false)}
              >
                ×
              </button>
            </div>
            <form class="modal-form" onSubmit={handleSaveOffer}>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Nama Promo</span>
                  <input
                    type="text"
                    class="domain-input"
                    required
                    placeholder="Contoh: Promo Pembaca Awal"
                    value={offerName()}
                    onInput={(e) => setOfferName(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Kode Promo</span>
                  <input
                    type="text"
                    class="domain-input"
                    required
                    placeholder="EARLYBIRD25"
                    value={offerCode()}
                    onInput={(e) => setOfferCode(e.currentTarget.value)}
                  />
                </label>
              </div>
              <div class="form-row-2">
                <label class="form-field">
                  <span>Diskon / Benefit</span>
                  <input
                    type="text"
                    class="domain-input"
                    value={offerDiscount()}
                    onInput={(e) => setOfferDiscount(e.currentTarget.value)}
                  />
                </label>
                <label class="form-field">
                  <span>Target Tier</span>
                  <input
                    type="text"
                    class="domain-input"
                    value={offerTier()}
                    onInput={(e) => setOfferTier(e.currentTarget.value)}
                  />
                </label>
              </div>
              <div class="modal-actions">
                <button
                  type="button"
                  class="subview-back-btn"
                  onClick={() => setOfferModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" class="btn-primary">
                  Simpan Offer
                </button>
              </div>
            </form>
          </div>
        </div>
      </Show>
    </div>
  );
};
