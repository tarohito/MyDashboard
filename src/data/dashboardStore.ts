import { createEffect, createSignal } from 'solid-js';

export type ArticleStatus = 'Dipublikasi' | 'Draft';
export type ProjectStatus = 'Selesai' | 'Berjalan';
export type OrderStatus = 'Menunggu' | 'Diproses' | 'Selesai';

export interface ArticleItem {
  id: string;
  title: string;
  category: string;
  status: ArticleStatus;
  views: number;
  updatedAt: string;
  summary: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  client: string;
  category: string;
  stack: string[];
  status: ProjectStatus;
  featured: boolean;
  year: string;
  demoUrl: string;
}

export interface OrderItem {
  id: string;
  orderCode: string;
  clientName: string;
  clientContact: string;
  serviceName: string;
  price: number;
  status: OrderStatus;
  deadline: string;
  notes: string;
}

const STORAGE_KEYS = {
  articles: 'mydashboard_v1_articles',
  projects: 'mydashboard_v1_projects',
  orders: 'mydashboard_v1_orders',
} as const;

const DEFAULT_ARTICLES: ArticleItem[] = [
  {
    id: 'art-1',
    title: 'Panduan Membangun Dashboard Real-time Ringan dengan SolidJS',
    category: 'Tutorial',
    status: 'Dipublikasi',
    views: 1420,
    updatedAt: '26 Nov 2026',
    summary: 'Perbandingan fine-grained reactivity SolidJS vs Virtual DOM untuk metrik live.',
  },
  {
    id: 'art-2',
    title: 'Prinsip UI/UX Thumb-Zone untuk Navigasi Mobile Modern',
    category: 'UI/UX',
    status: 'Dipublikasi',
    views: 980,
    updatedAt: '24 Nov 2026',
    summary: 'Penempatan tombol aksi utama dan drawer di area jangkauan jempol.',
  },
  {
    id: 'art-3',
    title: 'Checklist Teknis Sebelum Meluncurkan Website Company Profile',
    category: 'Bisnis',
    status: 'Draft',
    views: 0,
    updatedAt: '22 Nov 2026',
    summary: 'SEO dasar, optimasi gambar, SSL, dan konfigurasi DNS sebelum go-live.',
  },
  {
    id: 'art-4',
    title: 'Desain Sistem Border Radius Dinamis dengan CSS Custom Properties',
    category: 'CSS',
    status: 'Dipublikasi',
    views: 760,
    updatedAt: '19 Nov 2026',
    summary: 'Cara menjaga konsistensi kelengkungan elemen dari shell luar hingga tombol.',
  },
];

const DEFAULT_PROJECTS: ProjectItem[] = [
  {
    id: 'prj-1',
    name: 'Portal Analitik Cek Sumas',
    client: 'PT Sumas Digital',
    category: 'Dashboard',
    stack: ['SolidJS', 'TypeScript', 'SSE'],
    status: 'Selesai',
    featured: true,
    year: '2026',
    demoUrl: 'https://cek.sumas.id',
  },
  {
    id: 'prj-2',
    name: 'Sistem POS & Kasir E-Paper',
    client: 'Kopi Nusantara',
    category: 'Web App',
    stack: ['Vite', 'TypeScript', 'REST API'],
    status: 'Selesai',
    featured: true,
    year: '2026',
    demoUrl: 'https://pos.contoh.id',
  },
  {
    id: 'prj-3',
    name: 'Company Profile Maklon Kosmetik',
    client: 'CV Pesona Cantik',
    category: 'Company Profile',
    stack: ['Next.js', 'CSS Modules'],
    status: 'Berjalan',
    featured: false,
    year: '2026',
    demoUrl: 'https://maklon.contoh.id',
  },
  {
    id: 'prj-4',
    name: 'Platform Undangan Digital Interaktif',
    client: 'Studio Momen',
    category: 'Landing Page',
    stack: ['SolidJS', 'Cloudflare'],
    status: 'Selesai',
    featured: true,
    year: '2025',
    demoUrl: 'https://undangan.contoh.id',
  },
];

const DEFAULT_ORDERS: OrderItem[] = [
  {
    id: 'ord-1',
    orderCode: 'ORD-104',
    clientName: 'Andi Pratama',
    clientContact: '0812-8890-1122',
    serviceName: 'Pembuatan Website Company Profile + SEO',
    price: 3500000,
    status: 'Diproses',
    deadline: '04 Des 2026',
    notes: 'Revisi halaman layanan & integrasi WhatsApp CTA.',
  },
  {
    id: 'ord-2',
    orderCode: 'ORD-103',
    clientName: 'Sinta Wijaya',
    clientContact: 'sinta@tokomoda.id',
    serviceName: 'Desain UI/UX Dashboard Admin',
    price: 2750000,
    status: 'Menunggu',
    deadline: '09 Des 2026',
    notes: 'Menunggu materi brand guidelines dan daftar metrik KPI.',
  },
  {
    id: 'ord-3',
    orderCode: 'ORD-102',
    clientName: 'Budi Santoso',
    clientContact: '0856-3321-7789',
    serviceName: 'Landing Page Produk & Integrasi Form Order',
    price: 1850000,
    status: 'Diproses',
    deadline: '01 Des 2026',
    notes: 'Selesai slicing responsif, tinggal uji kirim form.',
  },
  {
    id: 'ord-4',
    orderCode: 'ORD-101',
    clientName: 'Rina Kusuma',
    clientContact: 'rina@kliniksehat.id',
    serviceName: 'Maintenance Bulanan & Optimasi Kecepatan',
    price: 1200000,
    status: 'Selesai',
    deadline: '20 Nov 2026',
    notes: 'Skor Lighthouse meningkat dari 64 ke 96.',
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

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function createDashboardStore() {
  const [articles, setArticles] = createSignal<ArticleItem[]>(
    loadInitial(STORAGE_KEYS.articles, DEFAULT_ARTICLES),
  );
  const [projects, setProjects] = createSignal<ProjectItem[]>(
    loadInitial(STORAGE_KEYS.projects, DEFAULT_PROJECTS),
  );
  const [orders, setOrders] = createSignal<OrderItem[]>(
    loadInitial(STORAGE_KEYS.orders, DEFAULT_ORDERS),
  );

  createEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.articles, JSON.stringify(articles()));
    } catch {
      // ignore storage errors
    }
  });

  createEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.projects, JSON.stringify(projects()));
    } catch {
      // ignore storage errors
    }
  });

  createEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders()));
    } catch {
      // ignore storage errors
    }
  });

  const addArticle = (input: Omit<ArticleItem, 'id' | 'views' | 'updatedAt'>) => {
    const item: ArticleItem = {
      ...input,
      id: `art-${Date.now()}`,
      views: input.status === 'Dipublikasi' ? 1 : 0,
      updatedAt: 'Baru saja',
    };
    setArticles((prev) => [item, ...prev]);
  };

  const updateArticle = (id: string, patch: Partial<ArticleItem>) => {
    setArticles((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: 'Baru saja' } : a)),
    );
  };

  const deleteArticle = (id: string) => {
    setArticles((prev) => prev.filter((a) => a.id !== id));
  };

  const addProject = (input: Omit<ProjectItem, 'id'>) => {
    const item: ProjectItem = {
      ...input,
      id: `prj-${Date.now()}`,
    };
    setProjects((prev) => [item, ...prev]);
  };

  const updateProject = (id: string, patch: Partial<ProjectItem>) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const deleteProject = (id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
  };

  const addOrder = (input: Omit<OrderItem, 'id' | 'orderCode'>) => {
    const nextNum = 101 + orders().length + Math.floor(Math.random() * 5);
    const item: OrderItem = {
      ...input,
      id: `ord-${Date.now()}`,
      orderCode: `ORD-${nextNum}`,
    };
    setOrders((prev) => [item, ...prev]);
  };

  const updateOrder = (id: string, patch: Partial<OrderItem>) => {
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const deleteOrder = (id: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== id));
  };

  return {
    articles,
    projects,
    orders,
    addArticle,
    updateArticle,
    deleteArticle,
    addProject,
    updateProject,
    deleteProject,
    addOrder,
    updateOrder,
    deleteOrder,
  };
}

export type DashboardStore = ReturnType<typeof createDashboardStore>;
