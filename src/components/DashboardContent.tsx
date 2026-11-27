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
  type PostItem,
  type PostStatus,
} from '../data/dashboardStore';
import {
  EditIcon,
  EyeIcon,
  MembersIcon,
  PercentIcon,
  PlusIcon,
  PostsIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
} from './Icons';
import { PostEditor, type PostEditorPayload } from './PostEditor';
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

const POST_STATUS_OPTIONS: {
  value: PostStatus;
  label: string;
  tone: 'success' | 'brand' | 'neutral';
}[] = [
  { value: 'Published', label: 'Published', tone: 'success' },
  { value: 'Scheduled', label: 'Scheduled', tone: 'brand' },
  { value: 'Draft', label: 'Draft', tone: 'neutral' },
];

const PAGE_STATUS_OPTIONS: {
  value: PageStatus;
  label: string;
  tone: 'success' | 'neutral';
}[] = [
  { value: 'Published', label: 'Published', tone: 'success' },
  { value: 'Draft', label: 'Draft', tone: 'neutral' },
];

const MEMBER_TIER_OPTIONS: {
  value: MemberTier;
  label: string;
  tone: 'neutral' | 'success' | 'brand';
}[] = [
  { value: 'Free', label: 'Free', tone: 'neutral' },
  { value: 'Paid', label: 'Paid', tone: 'success' },
  { value: 'Complimentary', label: 'Complimentary', tone: 'brand' },
];

function badgeToneClass(tone: 'success' | 'brand' | 'neutral'): string {
  if (tone === 'success') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300';
  }
  if (tone === 'brand') {
    return 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300';
  }
  return 'bg-gray-100 text-gray-600 dark:bg-[#252b3b] dark:text-slate-300';
}

const cardSurfaceClass =
  'bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-[var(--radius-card)] shadow-[var(--shadow-card)] p-5';

const itemRowClass =
  'flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]';

const kpiCardClass =
  'flex flex-col items-start text-left gap-1.5 p-5 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)] transition-all duration-150 hover:border-[var(--brand-primary)]/45 hover:shadow-sm hover:-translate-y-0.5';

const filterChipClass = (active: boolean) =>
  `h-8 px-3 rounded-full text-xs font-medium border transition-colors ${
    active
      ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300 border-[var(--brand-primary)]/35 font-semibold'
      : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:bg-[var(--sidebar-hover)] hover:text-[var(--text-primary)]'
  }`;

const tagPillClass =
  'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-[var(--brand-soft)] text-[var(--brand-primary)] dark:text-violet-300';

const textLinkBtnClass =
  'px-2.5 py-1 rounded-[var(--radius-compact)] text-xs font-semibold text-[var(--brand-primary)] hover:bg-[var(--brand-soft)] transition-colors';

const iconBtnClass =
  'w-8 h-8 rounded-[var(--radius-compact)] border border-[var(--border-subtle)] bg-[var(--surface-white)] text-[var(--text-secondary)] inline-flex items-center justify-center transition-colors hover:bg-[var(--sidebar-bg)] hover:text-[var(--text-primary)]';

const dangerIconBtnClass =
  'w-8 h-8 rounded-[var(--radius-compact)] border border-[var(--border-subtle)] bg-[var(--surface-white)] text-[var(--text-secondary)] inline-flex items-center justify-center transition-colors hover:bg-red-50 hover:border-red-200 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:border-red-500/30 dark:hover:text-red-400';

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

  // Full-page Post Editor state
  const [postEditorOpen, setPostEditorOpen] = createSignal(false);
  const [editingPost, setEditingPost] = createSignal<PostItem | null>(null);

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
    setEditingPost(null);
    setPostEditorOpen(true);
  };

  const openEditPostModal = (post: PostItem) => {
    setEditingPost(post);
    setPostEditorOpen(true);
  };

  let lastNav = props.activeNav;
  let lastSub = props.activePostsSub;
  createEffect(() => {
    const nav = props.activeNav;
    const sub = props.activePostsSub;
    if (nav !== lastNav || sub !== lastSub) {
      lastNav = nav;
      lastSub = sub;
      setPostEditorOpen(false);
    }
  });

  let lastTrigger = props.newPostTrigger;
  createEffect(() => {
    const trigger = props.newPostTrigger;
    if (trigger > lastTrigger) {
      lastTrigger = trigger;
      openNewPostModal();
    }
  });

  const handleSavePostEditor = (payload: PostEditorPayload) => {
    const current = editingPost();
    if (current) {
      props.store.updatePost(current.id, payload);
    } else {
      props.store.addPost(payload);
    }
    setPostEditorOpen(false);
    setEditingPost(null);
    props.onSelectPostsSub('all');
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

  const pageTitleText = () =>
    props.activeNav === 'posts'
      ? POSTS_SUB_LABELS[props.activePostsSub]
      : NAV_TITLES[props.activeNav];

  return (
    <Show
      when={!postEditorOpen()}
      fallback={
        <PostEditor
          initialPost={editingPost()}
          defaultStatus={
            props.activePostsSub === 'scheduled'
              ? 'Scheduled'
              : props.activePostsSub === 'published'
                ? 'Published'
                : 'Draft'
          }
          defaultAccess={props.activePostsSub === 'paid' ? 'Paid' : 'Free'}
          tags={props.store.tags()}
          onSave={handleSavePostEditor}
          onCancel={() => {
            setPostEditorOpen(false);
            setEditingPost(null);
          }}
        />
      }
    >
      <div class="main-scroll flex-1 overflow-y-auto px-4 pt-5 pb-20 sm:px-6 sm:pb-8 md:px-8 md:pt-7 space-y-5">
      {/* Page Header */}
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="space-y-1">
          <h1 class="text-[22px] font-semibold tracking-tight text-[var(--text-primary)] leading-tight">
            {pageTitleText()}
          </h1>
          <p class="text-[13px] text-[var(--text-secondary)]">
            {NAV_SUBTITLES[props.activeNav]}
          </p>
        </div>

        <div class="flex items-center gap-2 shrink-0">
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
          <div class="space-y-5">
            {/* Editorial Blog Hero Banner */}
            <section
              aria-label="Ringkasan publikasi blog"
              class="relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]"
            >
              {/* Soft right-side lavender/violet gradient wash */}
              <div
                aria-hidden="true"
                class="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#e8e3ff]/80 dark:to-[#673de6]/20"
              />
              <div
                aria-hidden="true"
                class="pointer-events-none absolute -top-24 right-0 w-[440px] h-[280px] rounded-full bg-[#cfc5ff]/45 dark:bg-[#825ef6]/20 blur-3xl"
              />

              <div class="relative flex flex-col md:flex-row items-stretch justify-between gap-6 px-6 py-6 sm:px-8 sm:py-7 min-h-[196px]">
                {/* Left Copy & CTA */}
                <div class="flex flex-col justify-center gap-3 max-w-md z-10">
                  <h2 class="text-[24px] sm:text-[26px] font-semibold tracking-tight leading-[1.2] text-[var(--text-primary)]">
                    Tulis &amp; publikasikan artikel berikutnya
                  </h2>
                  <p class="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                    Kelola draf tulisan, kirim newsletter ke pembaca setia, dan pantau performa blog Anda di satu tempat.
                  </p>
                  <div class="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      class="btn-primary"
                      onClick={openNewPostModal}
                    >
                      <PlusIcon size={16} />
                      <span>Tulis artikel baru</span>
                    </button>
                    <button
                      type="button"
                      class="subview-back-btn"
                      onClick={() => props.onSelectPostsSub('all')}
                    >
                      Kelola posts
                    </button>
                  </div>
                </div>

                {/* Right Layered Editorial UI Illustration */}
                <div
                  aria-hidden="true"
                  class="hidden md:block relative w-[360px] lg:w-[410px] shrink-0 select-none"
                >
                  {/* Floating tilted purple badge icon */}
                  <div class="absolute left-0 bottom-7 z-20 w-12 h-12 rounded-[14px] bg-[var(--brand-primary)] text-white shadow-lg shadow-[#673de6]/30 -rotate-12 inline-flex items-center justify-center">
                    <PostsIcon size={22} />
                  </div>

                  {/* Back Posts preview card */}
                  <div class="absolute left-7 right-0 -bottom-7 rounded-t-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-md p-4 space-y-2.5">
                    <div class="text-[12.5px] font-semibold text-[var(--text-primary)]">
                      Posts
                    </div>

                    {/* Row 1 */}
                    <div class="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
                      <div class="flex items-center gap-2.5 min-w-0">
                        <div class="w-12 h-9 rounded-lg bg-gradient-to-br from-violet-500 via-fuchsia-500 to-amber-400 shrink-0 flex items-center justify-center">
                          <span class="w-6 h-5 rounded bg-white/90 block" />
                        </div>
                        <div class="min-w-0">
                          <div class="text-[11.5px] font-semibold text-[var(--text-primary)] truncate">
                            Editorial &rsquo;26
                          </div>
                          <div class="text-[10px] text-[var(--text-muted)]">
                            Published today
                          </div>
                        </div>
                      </div>
                      <div class="text-right shrink-0 pl-2 border-l border-[var(--border-subtle)]">
                        <div class="text-[9.5px] text-[var(--text-muted)]">Open rate</div>
                        <div class="text-[11.5px] font-bold text-[var(--text-primary)]">68%</div>
                      </div>
                    </div>

                    {/* Row 2 peeking */}
                    <div class="flex items-center gap-2.5 p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] opacity-70">
                      <div class="w-12 h-7 rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 shrink-0" />
                      <div class="space-y-1 flex-1">
                        <div class="h-2 w-24 rounded-full bg-[var(--border-strong)]" />
                        <div class="h-1.5 w-16 rounded-full bg-[var(--border-subtle)]" />
                      </div>
                    </div>
                  </div>

                  {/* Floating Readers / Sparkline Stat Card */}
                  <div class="absolute right-4 -top-1 z-30 w-[166px] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)] p-3.5">
                    <div class="text-[10.5px] font-medium text-[var(--text-muted)]">
                      Pembaca aktif
                    </div>
                    <div class="mt-0.5 flex items-center gap-1.5">
                      <strong class="text-[17px] font-bold tracking-tight text-[var(--text-primary)]">
                        {formatCount(totalViews())}
                      </strong>
                      <span class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                        +18,4%
                      </span>
                    </div>

                    {/* Smooth Emerald Sparkline */}
                    <svg
                      viewBox="0 0 140 44"
                      class="w-full h-10 mt-2 overflow-visible"
                      fill="none"
                    >
                      <defs>
                        <linearGradient id="bannerSparkFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stop-color="#10b981" stop-opacity="0.22" />
                          <stop offset="100%" stop-color="#10b981" stop-opacity="0" />
                        </linearGradient>
                      </defs>
                      <path
                        d="M2 36 C 24 34, 34 31, 52 29 C 72 27, 84 23, 102 18 C 116 14, 126 10, 136 6 L 136 42 L 2 42 Z"
                        fill="url(#bannerSparkFill)"
                      />
                      <path
                        d="M2 36 C 24 34, 34 31, 52 29 C 72 27, 84 23, 102 18 C 116 14, 126 10, 136 6"
                        stroke="#059669"
                        stroke-width="2"
                        stroke-linecap="round"
                      />
                      <circle cx="136" cy="6" r="3" fill="#059669" />
                    </svg>
                  </div>
                </div>
              </div>
            </section>

            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                class={`${kpiCardClass} justify-between gap-3`}
                onClick={() => props.onSelectNav('members')}
              >
                <span class="w-11 h-11 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                  <MembersIcon size={22} />
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Total Members</span>
                  <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {formatCount(props.store.totalMemberCount())}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">+18% pertumbuhan bulan ini</span>
                </div>
              </button>

              <button
                type="button"
                class={`${kpiCardClass} justify-between gap-3`}
                onClick={() => props.onSelectPostsSub('published')}
              >
                <span class="w-11 h-11 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                  <PostsIcon size={22} />
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Published Posts</span>
                  <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {publishedPosts().length}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">
                    {draftPostsCount()} draft · {scheduledPostsCount()} scheduled
                  </span>
                </div>
              </button>

              <button
                type="button"
                class={`${kpiCardClass} justify-between gap-3`}
                onClick={() => props.onSelectPostsSub('all')}
              >
                <span class="w-11 h-11 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                  <EyeIcon size={22} />
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Total Pembacaan</span>
                  <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {formatCount(totalViews())}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">Akumulasi tayangan artikel</span>
                </div>
              </button>

              <button
                type="button"
                class={`${kpiCardClass} justify-between gap-3`}
                onClick={() => props.onSelectNav('offers')}
              >
                <span class="w-11 h-11 rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-secondary)] inline-flex items-center justify-center shrink-0">
                  <PercentIcon size={22} />
                </span>
                <div class="flex flex-col gap-1 min-w-0">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Active Offers</span>
                  <strong class="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    {activeOffersCount()}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">
                    {props.store.offers().length} total kampanye promo
                  </span>
                </div>
              </button>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section class={`${cardSurfaceClass} space-y-4`} aria-label="Postingan terbaru">
                <div class="flex items-center justify-between gap-3">
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Postingan Terbaru
                  </h2>
                  <button
                    type="button"
                    class={textLinkBtnClass}
                    onClick={() => props.onSelectPostsSub('all')}
                  >
                    Lihat semua
                  </button>
                </div>

                <div class="flex flex-col gap-3">
                  <For each={props.store.posts().slice(0, 4)}>
                    {(post) => (
                      <div class={itemRowClass}>
                        <div class="min-w-0 flex-1 space-y-1.5">
                          <div class="flex items-center gap-2">
                            <span
                              class={`w-2 h-2 rounded-full shrink-0 ${
                                post.access === 'Paid' ? 'bg-green-500' : 'bg-amber-500'
                              }`}
                            />
                            <strong class="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                              {post.title}
                            </strong>
                          </div>
                          <div class="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                            <span class={tagPillClass}>{post.tag}</span>
                            <span
                              class={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeToneClass(
                                post.status === 'Published'
                                  ? 'success'
                                  : post.status === 'Scheduled'
                                    ? 'brand'
                                    : 'neutral',
                              )}`}
                            >
                              {post.status}
                            </span>
                            <span>•</span>
                            <span>{post.updatedAt}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </For>
                </div>
              </section>

              <section class={`${cardSurfaceClass} space-y-4`} aria-label="Member terbaru">
                <div class="flex items-center justify-between gap-3">
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Aktivitas Member
                  </h2>
                  <button
                    type="button"
                    class={textLinkBtnClass}
                    onClick={() => props.onSelectNav('members')}
                  >
                    Kelola member
                  </button>
                </div>

                <div class="flex flex-col gap-3">
                  <For each={props.store.members().slice(0, 4)}>
                    {(member) => (
                      <div class={itemRowClass}>
                        <div class="min-w-0 flex-1 space-y-1">
                          <strong class="block text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                            {member.name}
                          </strong>
                          <p class="text-xs text-[var(--text-secondary)] truncate">{member.email}</p>
                          <div class="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-[var(--text-muted)]">
                            <span
                              class={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeToneClass(
                                member.tier === 'Paid'
                                  ? 'success'
                                  : member.tier === 'Complimentary'
                                    ? 'brand'
                                    : 'neutral',
                              )}`}
                            >
                              {member.tier}
                            </span>
                            <span>•</span>
                            <span>Open rate {member.openRate}%</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </For>
                </div>
              </section>
            </div>
          </div>
        </Match>

        {/* 2. VIEW SITE */}
        <Match when={props.activeNav === 'view-site'}>
          <section class={`${cardSurfaceClass} space-y-4`} aria-label="Pratinjau Situs Publik">
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="space-y-1">
                <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                  Pratinjau Situs Publikasi
                </h2>
                <p class="text-xs text-[var(--text-secondary)]">
                  Menampilkan artikel terbit dan tautan halaman aktif yang dapat diakses pembaca.
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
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

            <div class="rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--canvas-bg)] p-5 space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
                <strong class="text-base font-semibold text-[var(--text-primary)]">
                  Publikasi Editorial
                </strong>
                <div class="flex flex-wrap items-center gap-2">
                  <For each={props.store.pages().filter((p) => p.status === 'Published')}>
                    {(page) => (
                      <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--surface-card)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                        {page.title} ({page.slug})
                      </span>
                    )}
                  </For>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <For each={publishedPosts()}>
                  {(post) => (
                    <article class="flex flex-col gap-2.5 p-4 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-card)]">
                      <div class="flex items-center justify-between gap-2">
                        <span class={tagPillClass}>{post.tag}</span>
                        <span
                          class={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeToneClass(
                            post.access === 'Paid' ? 'brand' : 'success',
                          )}`}
                        >
                          {post.access}
                        </span>
                      </div>
                      <h3 class="text-[14.5px] font-semibold text-[var(--text-primary)] leading-snug">
                        {post.title}
                      </h3>
                      <p class="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {post.excerpt}
                      </p>
                      <div class="mt-auto pt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span>{post.author}</span>
                        <span>•</span>
                        <span>{formatCount(post.views)} pembaca</span>
                        <span>•</span>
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
          <section class={`${cardSurfaceClass} space-y-4`} aria-label="Daftar Posts">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div class="relative flex-1 min-w-[220px] max-w-md">
                <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] inline-flex">
                  <SearchIcon size={16} />
                </span>
                <input
                  type="search"
                  class="domain-input !pl-9"
                  placeholder="Cari judul, tag, atau ringkasan post..."
                  value={postQuery()}
                  onInput={(e) => setPostQuery(e.currentTarget.value)}
                />
              </div>

              <div class="flex flex-wrap items-center gap-2">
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
                      class={filterChipClass(props.activePostsSub === chip.id)}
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
                <div class="py-10 px-4 text-center rounded-[var(--radius-panel)] border border-dashed border-[var(--border-subtle)] text-sm text-[var(--text-muted)]">
                  Tidak ada post pada filter ini. Klik &ldquo;New post&rdquo; untuk membuat konten baru.
                </div>
              }
            >
              <div class="flex flex-col gap-3">
                <For each={filteredPosts()}>
                  {(post) => (
                    <article class={itemRowClass}>
                      <div class="min-w-0 flex-1 space-y-1.5">
                        <div class="flex flex-wrap items-center gap-2">
                          <span
                            class={`w-2 h-2 rounded-full shrink-0 ${
                              post.access === 'Paid' ? 'bg-green-500' : 'bg-amber-500'
                            }`}
                          />
                          <h3 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                            {post.title}
                          </h3>
                          <span class={tagPillClass}>{post.tag}</span>
                          <Show when={post.isNewsletter}>
                            <span
                              class={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeToneClass('neutral')}`}
                            >
                              <span class="w-1.5 h-1.5 rounded-full bg-red-500" />
                              Newsletter
                            </span>
                          </Show>
                        </div>
                        <p class="text-[12.5px] text-[var(--text-secondary)]">{post.excerpt}</p>
                        <div class="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span>{post.access} access</span>
                          <span>•</span>
                          <span>{formatCount(post.views)} pembaca</span>
                          <span>•</span>
                          <span>
                            {post.status === 'Scheduled' && post.scheduledAt
                              ? `Tayang ${post.scheduledAt}`
                              : `Update ${post.updatedAt}`}
                          </span>
                        </div>
                      </div>

                      <div class="flex items-center gap-2 shrink-0">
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
                          class={iconBtnClass}
                          data-tooltip="Edit post"
                          aria-label="Edit post"
                          onClick={() => openEditPostModal(post)}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          class={dangerIconBtnClass}
                          data-tooltip="Hapus post"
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
          <section class={`${cardSurfaceClass} space-y-4`} aria-label="Daftar Pages">
            <Show
              when={props.store.pages().length > 0}
              fallback={
                <div class="py-10 px-4 text-center rounded-[var(--radius-panel)] border border-dashed border-[var(--border-subtle)] text-sm text-[var(--text-muted)]">
                  Belum ada halaman statis tersimpan.
                </div>
              }
            >
              <div class="flex flex-col gap-3">
                <For each={props.store.pages()}>
                  {(page) => (
                    <article class={itemRowClass}>
                      <div class="min-w-0 flex-1 space-y-1">
                        <div class="flex flex-wrap items-center gap-2">
                          <h3 class="text-[14.5px] font-semibold text-[var(--text-primary)]">
                            {page.title}
                          </h3>
                          <span class={tagPillClass}>{page.slug}</span>
                        </div>
                        <p class="text-xs text-[var(--text-muted)]">
                          Terakhir diperbarui: {page.updatedAt}
                        </p>
                      </div>

                      <div class="flex items-center gap-2 shrink-0">
                        <SelectDropdown<PageStatus>
                          variant="pill"
                          ariaLabel={`Status halaman ${page.title}`}
                          value={page.status}
                          options={PAGE_STATUS_OPTIONS}
                          onChange={(next) => props.store.updatePage(page.id, { status: next })}
                        />
                        <button
                          type="button"
                          class={iconBtnClass}
                          data-tooltip="Edit halaman"
                          aria-label="Edit halaman"
                          onClick={() => openEditPageModal(page)}
                        >
                          <EditIcon />
                        </button>
                        <button
                          type="button"
                          class={dangerIconBtnClass}
                          data-tooltip="Hapus halaman"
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
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <For each={props.store.tags()}>
              {(tag) => {
                const count = () =>
                  props.store
                    .posts()
                    .filter((p) => p.tag.toLowerCase() === tag.name.toLowerCase()).length;
                return (
                  <article class="flex flex-col gap-3 p-5 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-white)]">
                    <div class="flex items-center justify-between gap-2">
                      <div class="inline-flex items-center gap-2">
                        <span
                          class="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: tag.color }}
                        />
                        <span class={tagPillClass}>/{tag.slug}</span>
                      </div>
                      <span
                        class={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeToneClass('neutral')}`}
                      >
                        {count()} posts
                      </span>
                    </div>

                    <div class="space-y-1">
                      <h3 class="text-[15px] font-semibold text-[var(--text-primary)]">
                        {tag.name}
                      </h3>
                      <p class="text-[12.5px] text-[var(--text-secondary)]">{tag.description}</p>
                    </div>

                    <div class="mt-auto pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        class={textLinkBtnClass}
                        onClick={() => {
                          setPostQuery(tag.name);
                          props.onSelectPostsSub('all');
                        }}
                      >
                        Lihat posts
                      </button>
                      <button
                        type="button"
                        class={dangerIconBtnClass}
                        data-tooltip="Hapus tag"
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
          <section class={`${cardSurfaceClass} space-y-4`} aria-label="Daftar Members">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div class="relative flex-1 min-w-[220px] max-w-md">
                <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] inline-flex">
                  <SearchIcon size={16} />
                </span>
                <input
                  type="search"
                  class="domain-input !pl-9"
                  placeholder="Cari nama atau email member..."
                  value={memberQuery()}
                  onInput={(e) => setMemberQuery(e.currentTarget.value)}
                />
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <span class={tagPillClass}>
                  Total: {formatCount(props.store.totalMemberCount())}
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
                      class={filterChipClass(memberTierFilter() === chip.id)}
                      onClick={() => setMemberTierFilter(chip.id)}
                    >
                      {chip.label}
                    </button>
                  )}
                </For>
              </div>
            </div>

            <div class="overflow-x-auto rounded-[var(--radius-panel)] border border-[var(--border-subtle)]">
              <table class="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr class="bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th class="px-4 py-3">Member</th>
                    <th class="px-4 py-3">Tier</th>
                    <th class="px-4 py-3">Email Open Rate</th>
                    <th class="px-4 py-3">Bergabung</th>
                    <th class="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--border-subtle)]">
                  <For each={filteredMembers()}>
                    {(member) => (
                      <tr class="hover:bg-[var(--sidebar-bg)]/50 transition-colors">
                        <td class="px-4 py-3">
                          <strong class="block font-semibold text-[var(--text-primary)]">
                            {member.name}
                          </strong>
                          <span class="text-xs text-[var(--text-muted)]">{member.email}</span>
                        </td>
                        <td class="px-4 py-3">
                          <span
                            class={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${badgeToneClass(
                              member.tier === 'Paid'
                                ? 'success'
                                : member.tier === 'Complimentary'
                                  ? 'brand'
                                  : 'neutral',
                            )}`}
                          >
                            {member.tier}
                          </span>
                        </td>
                        <td class="px-4 py-3 text-[var(--text-secondary)]">{member.openRate}%</td>
                        <td class="px-4 py-3 text-[var(--text-secondary)]">{member.createdAt}</td>
                        <td class="px-4 py-3 text-right">
                          <button
                            type="button"
                            class={dangerIconBtnClass}
                            data-tooltip="Hapus member"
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
          <section class={cardSurfaceClass} aria-label="Daftar Offers">
            <div class="overflow-x-auto rounded-[var(--radius-panel)] border border-[var(--border-subtle)]">
              <table class="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr class="bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)] text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th class="px-4 py-3">Nama Promo</th>
                    <th class="px-4 py-3">Kode</th>
                    <th class="px-4 py-3">Diskon / Trial</th>
                    <th class="px-4 py-3">Penukaran</th>
                    <th class="px-4 py-3">Status</th>
                    <th class="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--border-subtle)]">
                  <For each={props.store.offers()}>
                    {(offer) => (
                      <tr class="hover:bg-[var(--sidebar-bg)]/50 transition-colors">
                        <td class="px-4 py-3">
                          <strong class="block font-semibold text-[var(--text-primary)]">
                            {offer.name}
                          </strong>
                          <span class="text-xs text-[var(--text-muted)]">{offer.tier}</span>
                        </td>
                        <td class="px-4 py-3">
                          <span class={tagPillClass}>{offer.code}</span>
                        </td>
                        <td class="px-4 py-3 font-semibold text-[var(--text-primary)]">
                          {offer.discount}
                        </td>
                        <td class="px-4 py-3 text-[var(--text-secondary)]">
                          {offer.redemptions} kali
                        </td>
                        <td class="px-4 py-3">
                          <button
                            type="button"
                            class={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold border-0 transition-opacity hover:opacity-85 ${badgeToneClass(
                              offer.active ? 'success' : 'neutral',
                            )}`}
                            onClick={() => props.store.toggleOffer(offer.id)}
                          >
                            {offer.active ? 'Active' : 'Archived'}
                          </button>
                        </td>
                        <td class="px-4 py-3 text-right">
                          <button
                            type="button"
                            class={dangerIconBtnClass}
                            data-tooltip="Hapus offer"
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
          <div class="space-y-4">
            <section class={`${cardSurfaceClass} space-y-4`} aria-label="Status Ghost(Pro)">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="space-y-1">
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Ghost(Pro) Workspace
                  </h2>
                  <p class="text-xs text-[var(--text-secondary)]">
                    Paket langganan aktif dengan pengiriman newsletter terkelola dan kuota hingga 25,000 member.
                  </p>
                </div>
                <span
                  class={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${badgeToneClass('success')}`}
                >
                  <StarIcon size={13} filled />
                  Active Plan
                </span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div class="flex flex-col gap-1 p-4 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Kapasitas Member</span>
                  <strong class="text-2xl font-bold text-[var(--text-primary)]">
                    {formatCount(props.store.totalMemberCount())}
                  </strong>
                  <span class="text-xs text-[var(--text-secondary)]">Dari kuota 25,000 member</span>
                </div>
                <div class="flex flex-col gap-1 p-4 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Pengiriman Email</span>
                  <strong class="text-2xl font-bold text-[var(--text-primary)]">99.8%</strong>
                  <span class="text-xs text-[var(--text-secondary)]">Reputasi pengirim optimal</span>
                </div>
                <div class="flex flex-col gap-1 p-4 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
                  <span class="text-xs font-medium text-[var(--text-muted)]">Siklus Tagihan</span>
                  <strong class="text-2xl font-bold text-[var(--text-primary)]">Tahunan</strong>
                  <span class="text-xs text-[var(--text-secondary)]">Perpanjangan 12 Jan 2027</span>
                </div>
              </div>
            </section>

            <section class={`${cardSurfaceClass} space-y-4`} aria-label="Skala Rounded Antarmuka">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="space-y-1">
                  <h2 class="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Skala Rounded Antarmuka
                  </h2>
                  <p class="text-xs text-[var(--text-secondary)]">
                    Sesuaikan <code>--radius-base</code> untuk mengatur lengkungan kartu dan kontrol secara langsung.
                  </p>
                </div>
                <span class={tagPillClass}>{radiusBase()}px</span>
              </div>

              <div class="flex flex-col gap-2.5 p-4 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
                <label for="radius-slider" class="text-xs text-[var(--text-secondary)]">
                  Radius dasar: <strong class="text-[var(--text-primary)]">{radiusBase()}px</strong>{' '}
                  (Shell: {Math.round(radiusBase() * 2.2)}px · Card: {Math.round(radiusBase() * 1.8)}px)
                </label>
                <input
                  id="radius-slider"
                  type="range"
                  min="6"
                  max="16"
                  step="1"
                  value={radiusBase()}
                  onInput={(e) => handleRadiusChange(Number(e.currentTarget.value))}
                  class="w-full accent-[var(--brand-primary)]"
                />
              </div>
            </section>
          </div>
        </Match>
      </Switch>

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
            <form class="flex flex-col gap-4" onSubmit={handleSavePage}>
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
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            <form class="flex flex-col gap-4" onSubmit={handleSaveTag}>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  class="w-14 h-[38px] p-0.5 rounded-[var(--radius-control)] border border-[var(--border-input)] bg-[var(--surface-white)]"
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
            <form class="flex flex-col gap-4" onSubmit={handleSaveMember}>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            <form class="flex flex-col gap-4" onSubmit={handleSaveOffer}>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
    </Show>
  );
};
