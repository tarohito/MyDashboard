import { createEffect, createMemo, createSignal } from 'solid-js';

export type PostStatus = 'Draft' | 'Scheduled' | 'Published';
export type PostAccess = 'Free' | 'Paid';
export type PageStatus = 'Published' | 'Draft';
export type MemberTier = 'Free' | 'Paid' | 'Complimentary';

export interface PostItem {
  id: string;
  title: string;
  slug?: string;
  content?: string;
  featuredImage?: string;
  language?: 'ID' | 'EN';
  excerpt: string;
  tag: string;
  status: PostStatus;
  access: PostAccess;
  isNewsletter: boolean;
  author: string;
  views: number;
  updatedAt: string;
  scheduledAt?: string;
}

export interface PageItem {
  id: string;
  title: string;
  slug: string;
  status: PageStatus;
  updatedAt: string;
}

export interface TagItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
}

export interface MemberItem {
  id: string;
  name: string;
  email: string;
  tier: MemberTier;
  openRate: number;
  createdAt: string;
}

export interface OfferItem {
  id: string;
  name: string;
  code: string;
  discount: string;
  tier: string;
  redemptions: number;
  active: boolean;
}

const STORAGE_KEYS = {
  posts: 'ghostdash_v1_posts',
  pages: 'ghostdash_v1_pages',
  tags: 'ghostdash_v1_tags',
  members: 'ghostdash_v1_members',
  offers: 'ghostdash_v1_offers',
} as const;

const BASE_HISTORICAL_MEMBERS = 13037;

const DEFAULT_POSTS: PostItem[] = [
  {
    id: 'post-1',
    title: 'Membangun Arsitektur Publikasi Modern yang Cepat dan Skalabel',
    excerpt: 'Strategi optimasi pembacaan konten, caching edge, dan distribusi newsletter ke ribuan member.',
    tag: 'Engineering',
    status: 'Published',
    access: 'Free',
    isNewsletter: true,
    author: 'Admin',
    views: 4820,
    updatedAt: '26 Nov 2026',
  },
  {
    id: 'post-2',
    title: 'Playbook Monetisasi Membership & Tier Berbayar untuk Kreator',
    excerpt: 'Cara merancang penawaran tahunan, trial gratis, dan konten eksklusif bagi pelanggan berbayar.',
    tag: 'Growth',
    status: 'Published',
    access: 'Paid',
    isNewsletter: true,
    author: 'Admin',
    views: 3190,
    updatedAt: '24 Nov 2026',
  },
  {
    id: 'post-3',
    title: 'Edisi Khusus: Tren Desain Editorial & Tipografi 2027',
    excerpt: 'Rangkuman pola tata letak majalah digital dan sistem komponen UI untuk kenyamanan membaca.',
    tag: 'Design',
    status: 'Scheduled',
    access: 'Paid',
    isNewsletter: true,
    author: 'Admin',
    views: 0,
    updatedAt: '25 Nov 2026',
    scheduledAt: '02 Des 2026 · 09:00',
  },
  {
    id: 'post-4',
    title: 'Catatan Rilis Infrastruktur & Peningkatan Performa API',
    excerpt: 'Ringkasan peningkatan latensi, enkripsi sesi, serta alur onboarding member baru.',
    tag: 'Product',
    status: 'Draft',
    access: 'Free',
    isNewsletter: false,
    author: 'Admin',
    views: 0,
    updatedAt: '22 Nov 2026',
  },
  {
    id: 'post-5',
    title: 'Panduan Segmentasi Audiens dan Automasi Email Mingguan',
    excerpt: 'Mengelompokkan pelanggan berdasarkan tingkat keterlibatan dan topik favorit.',
    tag: 'Newsletter',
    status: 'Published',
    access: 'Free',
    isNewsletter: true,
    author: 'Admin',
    views: 2640,
    updatedAt: '19 Nov 2026',
  },
];

const DEFAULT_PAGES: PageItem[] = [
  {
    id: 'page-1',
    title: 'Tentang Publikasi',
    slug: '/about',
    status: 'Published',
    updatedAt: '20 Nov 2026',
  },
  {
    id: 'page-2',
    title: 'Paket Membership & Manfaat',
    slug: '/membership',
    status: 'Published',
    updatedAt: '18 Nov 2026',
  },
  {
    id: 'page-3',
    title: 'Kebijakan Privasi & Ketentuan',
    slug: '/privacy',
    status: 'Published',
    updatedAt: '10 Nov 2026',
  },
  {
    id: 'page-4',
    title: 'Media Kit & Kolaborasi 2027',
    slug: '/media-kit',
    status: 'Draft',
    updatedAt: '25 Nov 2026',
  },
];

const DEFAULT_TAGS: TagItem[] = [
  {
    id: 'tag-1',
    name: 'Engineering',
    slug: 'engineering',
    description: 'Artikel teknis arsitektur sistem, API, dan performa web.',
    color: '#6366f1',
  },
  {
    id: 'tag-2',
    name: 'Growth',
    slug: 'growth',
    description: 'Strategi pertumbuhan pembaca, konversi paid member, dan retensi.',
    color: '#10b981',
  },
  {
    id: 'tag-3',
    name: 'Design',
    slug: 'design',
    description: 'Sistem desain antarmuka, tipografi editorial, dan riset UX.',
    color: '#f59e0b',
  },
  {
    id: 'tag-4',
    name: 'Newsletter',
    slug: 'newsletter',
    description: 'Edisi kurasi mingguan untuk pelanggan email.',
    color: '#ef4444',
  },
  {
    id: 'tag-5',
    name: 'Product',
    slug: 'product',
    description: 'Pembaruan fitur dan catatan rilis produk.',
    color: '#3b82f6',
  },
];

const DEFAULT_MEMBERS: MemberItem[] = [
  {
    id: 'mem-1',
    name: 'Nadia Larasati',
    email: 'nadia@studioaksara.id',
    tier: 'Paid',
    openRate: 84,
    createdAt: '26 Nov 2026',
  },
  {
    id: 'mem-2',
    name: 'Bagas Prakoso',
    email: 'bagas.prakoso@mail.id',
    tier: 'Paid',
    openRate: 78,
    createdAt: '25 Nov 2026',
  },
  {
    id: 'mem-3',
    name: 'Citra Dewi',
    email: 'citra@mediakreatif.co',
    tier: 'Complimentary',
    openRate: 92,
    createdAt: '23 Nov 2026',
  },
  {
    id: 'mem-4',
    name: 'Reza Mahendra',
    email: 'reza.m@kantor.id',
    tier: 'Free',
    openRate: 61,
    createdAt: '21 Nov 2026',
  },
];

const DEFAULT_OFFERS: OfferItem[] = [
  {
    id: 'off-1',
    name: 'Promo Akhir Tahun Tahunan',
    code: 'YEAREND30',
    discount: '30% off',
    tier: 'Annual Paid',
    redemptions: 184,
    active: true,
  },
  {
    id: 'off-2',
    name: 'Uji Coba Member Baru 14 Hari',
    code: 'WELCOME14',
    discount: '14 hari gratis',
    tier: 'Monthly Paid',
    redemptions: 412,
    active: true,
  },
  {
    id: 'off-3',
    name: 'Diskon Komunitas Pendidikan',
    code: 'EDU50',
    discount: '50% off',
    tier: 'Annual Paid',
    redemptions: 67,
    active: false,
  },
];

function loadInitial<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

export function createDashboardStore() {
  const [posts, setPosts] = createSignal<PostItem[]>(
    loadInitial(STORAGE_KEYS.posts, DEFAULT_POSTS),
  );
  const [pages, setPages] = createSignal<PageItem[]>(
    loadInitial(STORAGE_KEYS.pages, DEFAULT_PAGES),
  );
  const [tags, setTags] = createSignal<TagItem[]>(
    loadInitial(STORAGE_KEYS.tags, DEFAULT_TAGS),
  );
  const [members, setMembers] = createSignal<MemberItem[]>(
    loadInitial(STORAGE_KEYS.members, DEFAULT_MEMBERS),
  );
  const [offers, setOffers] = createSignal<OfferItem[]>(
    loadInitial(STORAGE_KEYS.offers, DEFAULT_OFFERS),
  );

  const totalMemberCount = createMemo(() => BASE_HISTORICAL_MEMBERS + members().length);

  const persist = <T,>(key: string, value: T) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // ignore storage errors
    }
  };

  createEffect(() => persist(STORAGE_KEYS.posts, posts()));
  createEffect(() => persist(STORAGE_KEYS.pages, pages()));
  createEffect(() => persist(STORAGE_KEYS.tags, tags()));
  createEffect(() => persist(STORAGE_KEYS.members, members()));
  createEffect(() => persist(STORAGE_KEYS.offers, offers()));

  const addPost = (
    input: Omit<PostItem, 'id' | 'views' | 'updatedAt' | 'author'> & { author?: string },
  ) => {
    const item: PostItem = {
      ...input,
      id: `post-${Date.now()}`,
      author: input.author?.trim() || 'Admin',
      views: input.status === 'Published' ? 1 : 0,
      updatedAt: 'Baru saja',
    };
    setPosts((prev) => [item, ...prev]);
  };

  const updatePost = (id: string, patch: Partial<PostItem>) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: 'Baru saja' } : p)),
    );
  };

  const deletePost = (id: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== id));
  };

  const addPage = (input: Omit<PageItem, 'id' | 'updatedAt'>) => {
    const cleanSlug = input.slug.startsWith('/') ? input.slug : `/${input.slug}`;
    setPages((prev) => [
      { ...input, slug: cleanSlug, id: `page-${Date.now()}`, updatedAt: 'Baru saja' },
      ...prev,
    ]);
  };

  const updatePage = (id: string, patch: Partial<PageItem>) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: 'Baru saja' } : p)),
    );
  };

  const deletePage = (id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
  };

  const addTag = (input: Omit<TagItem, 'id'>) => {
    setTags((prev) => [{ ...input, id: `tag-${Date.now()}` }, ...prev]);
  };

  const deleteTag = (id: string) => {
    setTags((prev) => prev.filter((t) => t.id !== id));
  };

  const addMember = (input: Omit<MemberItem, 'id' | 'openRate' | 'createdAt'>) => {
    setMembers((prev) => [
      {
        ...input,
        id: `mem-${Date.now()}`,
        openRate: 100,
        createdAt: 'Baru saja',
      },
      ...prev,
    ]);
  };

  const deleteMember = (id: string) => {
    setMembers((prev) => prev.filter((m) => m.id !== id));
  };

  const addOffer = (input: Omit<OfferItem, 'id' | 'redemptions'>) => {
    setOffers((prev) => [
      { ...input, id: `off-${Date.now()}`, redemptions: 0 },
      ...prev,
    ]);
  };

  const toggleOffer = (id: string) => {
    setOffers((prev) =>
      prev.map((o) => (o.id === id ? { ...o, active: !o.active } : o)),
    );
  };

  const deleteOffer = (id: string) => {
    setOffers((prev) => prev.filter((o) => o.id !== id));
  };

  return {
    posts,
    pages,
    tags,
    members,
    offers,
    totalMemberCount,
    addPost,
    updatePost,
    deletePost,
    addPage,
    updatePage,
    deletePage,
    addTag,
    deleteTag,
    addMember,
    deleteMember,
    addOffer,
    toggleOffer,
    deleteOffer,
  };
}

export type DashboardStore = ReturnType<typeof createDashboardStore>;
