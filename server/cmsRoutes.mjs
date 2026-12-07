import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SITE_BASE_URL = 'https://rolab-web.rolabdesain.workers.dev';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_POST_JSON_BYTES = 512 * 1024; // 512 KB

const ALLOWED_IMAGE_MIMES = new Map([
  ['image/jpeg', { ext: '.jpg', type: 'JPEG' }],
  ['image/jpg', { ext: '.jpg', type: 'JPEG' }],
  ['image/png', { ext: '.png', type: 'PNG' }],
  ['image/webp', { ext: '.webp', type: 'WEBP' }],
  ['image/svg+xml', { ext: '.svg', type: 'SVG' }],
  ['image/gif', { ext: '.gif', type: 'JPEG' }],
]);

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
};

const DEFAULT_MEDIA_ASSETS = [
  {
    id: 'media-1',
    name: 'case-for-static.jpg',
    url: 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=800&q=80',
    type: 'JPEG',
    sizeLabel: '184 KB',
    addedAt: 1700000007000,
  },
  {
    id: 'media-2',
    name: 'learning-in-public.jpg',
    url: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=800&q=80',
    type: 'JPEG',
    sizeLabel: '162 KB',
    addedAt: 1700000006000,
  },
  {
    id: 'media-3',
    name: 'weekend-side-project.jpg',
    url: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80',
    type: 'JPEG',
    sizeLabel: '210 KB',
    addedAt: 1700000005000,
  },
  {
    id: 'media-4',
    name: 'small-tools.jpg',
    url: 'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?auto=format&fit=crop&w=800&q=80',
    type: 'JPEG',
    sizeLabel: '196 KB',
    addedAt: 1700000004000,
  },
  {
    id: 'media-5',
    name: 'designing-with-constraints.jpg',
    url: 'https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?auto=format&fit=crop&w=800&q=80',
    type: 'JPEG',
    sizeLabel: '148 KB',
    addedAt: 1700000003000,
  },
  {
    id: 'media-6',
    name: 'notes-on-simplicity.jpg',
    url: 'https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=800&q=80',
    type: 'JPEG',
    sizeLabel: '132 KB',
    addedAt: 1700000002000,
  },
  {
    id: 'media-7',
    name: 'building-long-term.jpg',
    url: 'https://images.unsplash.com/photo-1542831371-29b0f74f9713?auto=format&fit=crop&w=800&q=80',
    type: 'JPEG',
    sizeLabel: '224 KB',
    addedAt: 1700000001000,
  },
];

const DEFAULT_POSTS = [
  {
    id: 'post-1',
    title: 'Membangun Arsitektur Publikasi Modern yang Cepat dan Skalabel',
    slug: 'membangun-arsitektur-publikasi-modern',
    excerpt:
      'Strategi optimasi pembacaan konten, caching edge, dan distribusi artikel ke ribuan pembaca.',
    tag: 'Engineering',
    status: 'Published',
    author: 'Admin',
    views: 4820,
    updatedAt: '26 Nov 2026',
    updatedAtIso: '2026-11-26T09:00:00.000Z',
    seo: {
      tldr: 'Strategi optimasi pembacaan konten, caching edge, dan distribusi artikel ke ribuan pembaca.',
    },
  },
  {
    id: 'post-2',
    title: 'Playbook Pertumbuhan Audiens & Konten Editorial untuk Kreator',
    slug: 'playbook-pertumbuhan-audiens-editorial',
    excerpt:
      'Cara merancang kalender konten, optimasi baca, dan menjaga retensi pembaca setia.',
    tag: 'Growth',
    status: 'Published',
    author: 'Admin',
    views: 3190,
    updatedAt: '24 Nov 2026',
    updatedAtIso: '2026-11-24T09:00:00.000Z',
    seo: {
      tldr: 'Cara merancang kalender konten, optimasi baca, dan menjaga retensi pembaca setia.',
    },
  },
  {
    id: 'post-3',
    title: 'Edisi Khusus: Tren Desain Editorial & Tipografi 2027',
    slug: 'tren-desain-editorial-tipografi-2027',
    excerpt:
      'Rangkuman pola tata letak majalah digital dan sistem komponen UI untuk kenyamanan membaca.',
    tag: 'Design',
    status: 'Scheduled',
    author: 'Admin',
    views: 0,
    updatedAt: '25 Nov 2026',
    updatedAtIso: '2026-11-25T09:00:00.000Z',
    scheduledAt: '02 Des 2026 · 09:00',
    seo: {
      tldr: 'Rangkuman pola tata letak majalah digital dan sistem komponen UI untuk kenyamanan membaca.',
    },
  },
  {
    id: 'post-4',
    title: 'Catatan Rilis Infrastruktur & Peningkatan Performa API',
    slug: 'catatan-rilis-infrastruktur-performa-api',
    excerpt:
      'Ringkasan peningkatan latensi, enkripsi sesi, serta alur onboarding pengguna baru.',
    tag: 'Product',
    status: 'Draft',
    author: 'Admin',
    views: 0,
    updatedAt: '22 Nov 2026',
    updatedAtIso: '2026-11-22T09:00:00.000Z',
    seo: {
      tldr: 'Ringkasan peningkatan latensi, enkripsi sesi, serta alur onboarding pengguna baru.',
    },
  },
  {
    id: 'post-5',
    title: 'Panduan Segmentasi Audiens dan Automasi Konten Mingguan',
    slug: 'panduan-segmentasi-audiens-automasi-konten',
    excerpt:
      'Mengelompokkan pembaca berdasarkan tingkat keterlibatan dan topik favorit.',
    tag: 'Product',
    status: 'Published',
    author: 'Admin',
    views: 2640,
    updatedAt: '19 Nov 2026',
    updatedAtIso: '2026-11-19T09:00:00.000Z',
    seo: {
      tldr: 'Mengelompokkan pembaca berdasarkan tingkat keterlibatan dan topik favorit.',
    },
  },
];

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateId(date = new Date()) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${String(date.getDate()).padStart(2, '0')} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildBlogPostingJsonLd(post) {
  const cleanSlug = (post.slug || slugify(post.title) || post.id).replace(/^\/+/, '');
  const url = `${SITE_BASE_URL}/blog/${cleanSlug}`;
  const headline = (post.seo?.metaTitle || '').trim() || post.title;
  const description = (post.seo?.metaDescription || '').trim() || post.excerpt;
  const summary = (post.excerpt || '').trim();
  const isoDate = post.updatedAtIso || new Date().toISOString();

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    inLanguage: 'id-ID',
    headline,
    description,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': (post.seo?.canonicalUrl || '').trim() || url,
    },
    author: {
      '@type': 'Person',
      name: post.author || 'Admin',
    },
    articleSection: post.tag || 'Umum',
    datePublished: isoDate,
    dateModified: isoDate,
  };

  if ((post.seo?.focusKeyword || '').trim()) {
    schema.keywords = post.seo.focusKeyword.trim();
  }
  if (summary) {
    schema.abstract = summary;
  }
  if (post.featuredImage) {
    schema.image = post.featuredImage.startsWith('/')
      ? `${SITE_BASE_URL}${post.featuredImage}`
      : post.featuredImage;
  }
  return schema;
}

const DEFAULT_TAGS = [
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

export function registerCmsRoutes(app, { dataDir, requireAuth, requireCsrf, normalizeRole }) {
  const cmsDbPath = path.join(dataDir, 'cms-db.json');
  const uploadsDir = path.join(dataDir, 'uploads');

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

  function loadCmsDb() {
    if (fs.existsSync(cmsDbPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(cmsDbPath, 'utf8'));
        return {
          posts: Array.isArray(parsed.posts) ? parsed.posts : DEFAULT_POSTS,
          media: Array.isArray(parsed.media) ? parsed.media : DEFAULT_MEDIA_ASSETS,
          tags: Array.isArray(parsed.tags) ? parsed.tags : DEFAULT_TAGS,
        };
      } catch {
        // fall through to defaults
      }
    }
    const initial = {
      posts: DEFAULT_POSTS,
      media: DEFAULT_MEDIA_ASSETS,
      tags: DEFAULT_TAGS,
    };
    fs.writeFileSync(cmsDbPath, JSON.stringify(initial, null, 2));
    return initial;
  }

  const cmsDb = loadCmsDb();

  function saveCmsDb() {
    const tmp = `${cmsDbPath}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(cmsDb, null, 2));
      fs.renameSync(tmp, cmsDbPath);
    } catch (err) {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        // ignore cleanup error
      }
      console.error('[cms-db-save-error]', err);
      throw new Error('Gagal menyimpan data CMS ke penyimpanan server.');
    }
  }

  async function readLargeJson(c) {
    const len = Number(c.req.header('content-length') || 0);
    if (len > MAX_POST_JSON_BYTES) {
      return {
        errorStatus: 413,
        error: 'Payload artikel terlalu besar (maksimal 512 KB).',
      };
    }
    try {
      const text = await c.req.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_POST_JSON_BYTES) {
        return {
          errorStatus: 413,
          error: 'Payload artikel terlalu besar (maksimal 512 KB).',
        };
      }
      if (!text.trim()) return { data: {} };
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { errorStatus: 400, error: 'Format JSON artikel tidak valid.' };
      }
      delete parsed.__proto__;
      delete parsed.constructor;
      delete parsed.prototype;
      return { data: parsed };
    } catch {
      return { errorStatus: 400, error: 'Body JSON artikel tidak dapat dibaca.' };
    }
  }

  function sanitizeSeo(rawSeo, excerpt) {
    const s = rawSeo && typeof rawSeo === 'object' ? rawSeo : {};
    const cleanExcerpt = String(excerpt || '').trim();
    return {
      metaTitle: typeof s.metaTitle === 'string' ? s.metaTitle.trim().slice(0, 120) : '',
      metaDescription:
        typeof s.metaDescription === 'string' ? s.metaDescription.trim().slice(0, 320) : '',
      focusKeyword:
        typeof s.focusKeyword === 'string' ? s.focusKeyword.trim().slice(0, 100) : '',
      canonicalUrl:
        typeof s.canonicalUrl === 'string' ? s.canonicalUrl.trim().slice(0, 500) : '',
      noIndex: Boolean(s.noIndex),
      // Always derived automatically from excerpt on backend too
      tldr: cleanExcerpt,
    };
  }

  function ensureUniqueSlug(desired, excludeId = null) {
    const base = slugify(desired) || `post-${Date.now()}`;
    let candidate = base;
    let suffix = 2;
    while (cmsDb.posts.some((p) => p.slug === candidate && p.id !== excludeId)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    return candidate;
  }

  // --- MEDIA LIBRARY & REAL FILE UPLOAD ---
  app.get('/api/media', requireAuth, (c) => {
    return c.json({ assets: cmsDb.media.filter((m) => !m.deletedAt) });
  });

  app.post('/api/media/upload', requireAuth, requireCsrf, async (c) => {
    let formData;
    try {
      formData = await c.req.formData();
    } catch {
      return c.json({ error: 'Format unggahan tidak valid.' }, 400);
    }

    const file = formData.get('file');
    if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
      return c.json({ error: 'File gambar wajib disertakan.' }, 400);
    }

    const mime = String(file.type || '').toLowerCase();
    const mimeMeta = ALLOWED_IMAGE_MIMES.get(mime);
    if (!mimeMeta) {
      return c.json(
        { error: 'Format gambar tidak didukung. Gunakan JPEG, PNG, WEBP, GIF, atau SVG.' },
        400,
      );
    }

    const arrayBuf = await file.arrayBuffer();
    if (arrayBuf.byteLength === 0) {
      return c.json({ error: 'File gambar kosong.' }, 400);
    }
    if (arrayBuf.byteLength > MAX_UPLOAD_BYTES) {
      return c.json({ error: 'Ukuran gambar maksimal 5 MB.' }, 413);
    }

    const rawName = path.basename(String(file.name || `gambar${mimeMeta.ext}`));
    const safeDisplayName = rawName.replace(/[^\w.\-\s()]/g, '').trim() || `gambar${mimeMeta.ext}`;
    const storedName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${mimeMeta.ext}`;
    const targetPath = path.join(uploadsDir, storedName);

    fs.writeFileSync(targetPath, Buffer.from(arrayBuf));

    const asset = {
      id: `media-${crypto.randomUUID()}`,
      name: safeDisplayName,
      url: `/api/media/files/${storedName}`,
      storedName,
      type: mimeMeta.type,
      sizeLabel: formatBytes(arrayBuf.byteLength),
      addedAt: Date.now(),
    };

    cmsDb.media.unshift(asset);
    saveCmsDb();

    return c.json({ asset }, 201);
  });

  app.get('/api/media/files/:filename', (c) => {
    const filename = c.req.param('filename');
    if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return c.json({ error: 'Nama file tidak valid.' }, 400);
    }

    const fullPath = path.join(uploadsDir, filename);
    if (!fs.existsSync(fullPath)) {
      return c.json({ error: 'File tidak ditemukan.' }, 404);
    }

    const ext = path.extname(filename).toLowerCase();
    const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';
    const data = fs.readFileSync(fullPath);

    return new Response(data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  });

  app.delete('/api/media/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin menghapus media.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.media.find((m) => m.id === id && !m.deletedAt);
    if (!target) {
      return c.json({ error: 'Media tidak ditemukan.' }, 404);
    }

    target.deletedAt = new Date().toISOString();
    saveCmsDb();
    return c.json({ ok: true, asset: target });
  });

  // --- POSTS CRUD + SERVER-SIDE SEO / AI SYNC + RBAC ---
  app.get('/api/posts', requireAuth, (c) => {
    return c.json({ posts: cmsDb.posts.filter((p) => !p.deletedAt) });
  });

  app.post('/api/posts', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;

    const title = String(body.title || '').trim() || 'Tanpa Judul';
    const content = typeof body.content === 'string' ? body.content : '';
    const plainFallback = stripHtml(content).slice(0, 140);
    const excerpt =
      String(body.excerpt || '').trim() ||
      plainFallback ||
      'Ringkasan singkat konten publikasi.';
    const status = ['Draft', 'Scheduled', 'Published'].includes(body.status)
      ? body.status
      : 'Draft';

    const now = new Date();
    const post = {
      id: `post-${crypto.randomUUID()}`,
      title,
      slug: ensureUniqueSlug(body.slug || title),
      content,
      featuredImage:
        typeof body.featuredImage === 'string' && body.featuredImage.trim()
          ? body.featuredImage.trim()
          : undefined,
      featuredImageAlt:
        typeof body.featuredImageAlt === 'string' && body.featuredImageAlt.trim()
          ? body.featuredImageAlt.trim()
          : undefined,
      excerpt,
      tag: String(body.tag || 'Engineering').trim(),
      status,
      author: String(body.author || auth.user.name || 'Admin').trim(),
      authorId: auth.user.id,
      views: 0,
      updatedAt: formatDateId(now),
      updatedAtIso: now.toISOString(),
      scheduledAt:
        status === 'Scheduled' && typeof body.scheduledAt === 'string'
          ? body.scheduledAt.trim()
          : undefined,
      seo: sanitizeSeo(body.seo, excerpt),
    };

    cmsDb.posts.unshift(post);
    saveCmsDb();

    return c.json({ post, jsonLd: buildBlogPostingJsonLd(post) }, 201);
  });

  app.patch('/api/posts/:id', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    const id = c.req.param('id');
    const existing = cmsDb.posts.find((p) => p.id === id);
    if (!existing) {
      return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
    }

    if (role === 'Author' && existing.authorId && existing.authorId !== auth.user.id) {
      return c.json({ error: 'Penulis hanya dapat mengubah postingan miliknya sendiri.' }, 403);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;

    const nextTitle =
      typeof body.title === 'string' && body.title.trim() ? body.title.trim() : existing.title;
    const nextContent = typeof body.content === 'string' ? body.content : existing.content ?? '';
    const nextExcerpt =
      typeof body.excerpt === 'string' && body.excerpt.trim()
        ? body.excerpt.trim()
        : existing.excerpt;
    const nextStatus = ['Draft', 'Scheduled', 'Published'].includes(body.status)
      ? body.status
      : existing.status;

    const now = new Date();
    const updated = {
      ...existing,
      title: nextTitle,
      slug:
        typeof body.slug === 'string' && body.slug.trim()
          ? ensureUniqueSlug(body.slug, existing.id)
          : existing.slug || ensureUniqueSlug(nextTitle, existing.id),
      content: nextContent,
      featuredImage:
        body.featuredImage === null
          ? undefined
          : typeof body.featuredImage === 'string'
            ? body.featuredImage.trim() || undefined
            : existing.featuredImage,
      featuredImageAlt:
        body.featuredImageAlt === null
          ? undefined
          : typeof body.featuredImageAlt === 'string'
            ? body.featuredImageAlt.trim() || undefined
            : existing.featuredImageAlt,
      excerpt: nextExcerpt,
      tag: typeof body.tag === 'string' && body.tag.trim() ? body.tag.trim() : existing.tag,
      status: nextStatus,
      author:
        typeof body.author === 'string' && body.author.trim()
          ? body.author.trim()
          : existing.author,
      updatedAt: formatDateId(now),
      updatedAtIso: now.toISOString(),
      scheduledAt:
        nextStatus === 'Scheduled'
          ? typeof body.scheduledAt === 'string'
            ? body.scheduledAt.trim()
            : existing.scheduledAt
          : undefined,
      seo: sanitizeSeo(body.seo ?? existing.seo, nextExcerpt),
    };

    cmsDb.posts = cmsDb.posts.map((p) => (p.id === id ? updated : p));
    saveCmsDb();

    return c.json({ post: updated, jsonLd: buildBlogPostingJsonLd(updated) });
  });

  app.delete('/api/posts/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    const id = c.req.param('id');
    const existing = cmsDb.posts.find((p) => p.id === id && !p.deletedAt);
    if (!existing) {
      return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
    }

    if (role === 'Author' && existing.authorId && existing.authorId !== auth.user.id) {
      return c.json({ error: 'Penulis hanya dapat menghapus postingan miliknya sendiri.' }, 403);
    }

    existing.deletedAt = new Date().toISOString();
    saveCmsDb();
    return c.json({ ok: true, post: existing });
  });

  // --- TRASH (TEMPAT SAMPAH) ENDPOINTS ---
  function removePhysicalUpload(asset) {
    if (asset?.storedName && /^[a-zA-Z0-9._-]+$/.test(asset.storedName)) {
      const fullPath = path.join(uploadsDir, asset.storedName);
      if (fs.existsSync(fullPath)) {
        try {
          fs.unlinkSync(fullPath);
        } catch {
          // ignore unlink failure
        }
      }
    }
  }

  app.get('/api/trash', requireAuth, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    const canManageEditorial = ['Owner', 'Admin', 'Editor'].includes(role);

    const trashedPosts = cmsDb.posts
      .filter((p) => {
        if (!p.deletedAt) return false;
        if (role === 'Author') {
          return !p.authorId || p.authorId === auth.user.id;
        }
        return true;
      })
      .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)));

    const trashedMedia = canManageEditorial
      ? cmsDb.media
          .filter((m) => Boolean(m.deletedAt))
          .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
      : [];

    const trashedTags = canManageEditorial
      ? cmsDb.tags
          .filter((t) => Boolean(t.deletedAt))
          .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
      : [];

    return c.json({ posts: trashedPosts, media: trashedMedia, tags: trashedTags });
  });

  app.post('/api/trash/posts/:id/restore', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    const id = c.req.param('id');
    const existing = cmsDb.posts.find((p) => p.id === id && p.deletedAt);
    if (!existing) {
      return c.json({ error: 'Postingan di tempat sampah tidak ditemukan.' }, 404);
    }
    if (role === 'Author' && existing.authorId && existing.authorId !== auth.user.id) {
      return c.json({ error: 'Penulis hanya dapat memulihkan postingan miliknya sendiri.' }, 403);
    }

    delete existing.deletedAt;
    saveCmsDb();
    return c.json({ ok: true, post: existing });
  });

  app.delete('/api/trash/posts/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    const id = c.req.param('id');
    const existing = cmsDb.posts.find((p) => p.id === id && p.deletedAt);
    if (!existing) {
      return c.json({ error: 'Postingan di tempat sampah tidak ditemukan.' }, 404);
    }
    if (role === 'Author' && existing.authorId && existing.authorId !== auth.user.id) {
      return c.json({ error: 'Penulis hanya dapat menghapus permanen postingan miliknya sendiri.' }, 403);
    }

    cmsDb.posts = cmsDb.posts.filter((p) => p.id !== id);
    saveCmsDb();
    return c.json({ ok: true });
  });

  app.post('/api/trash/media/:id/restore', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin memulihkan media.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.media.find((m) => m.id === id && m.deletedAt);
    if (!target) {
      return c.json({ error: 'Media di tempat sampah tidak ditemukan.' }, 404);
    }

    delete target.deletedAt;
    saveCmsDb();
    return c.json({ ok: true, asset: target });
  });

  app.delete('/api/trash/media/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin menghapus permanen media.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.media.find((m) => m.id === id && m.deletedAt);
    if (!target) {
      return c.json({ error: 'Media di tempat sampah tidak ditemukan.' }, 404);
    }

    removePhysicalUpload(target);
    cmsDb.media = cmsDb.media.filter((m) => m.id !== id);
    saveCmsDb();
    return c.json({ ok: true });
  });

  app.post('/api/trash/tags/:id/restore', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin memulihkan kategori.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.tags.find((t) => t.id === id && t.deletedAt);
    if (!target) {
      return c.json({ error: 'Kategori di tempat sampah tidak ditemukan.' }, 404);
    }

    const nameConflict = cmsDb.tags.some(
      (t) => !t.deletedAt && t.id !== id && t.name.toLowerCase() === target.name.toLowerCase(),
    );
    if (nameConflict) {
      return c.json(
        { error: `Kategori aktif dengan nama "${target.name}" sudah ada.` },
        409,
      );
    }

    target.slug = ensureUniqueTagSlug(target.slug || target.name, target.id);
    delete target.deletedAt;
    saveCmsDb();
    return c.json({ ok: true, tag: target });
  });

  app.delete('/api/trash/tags/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin menghapus permanen kategori.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.tags.find((t) => t.id === id && t.deletedAt);
    if (!target) {
      return c.json({ error: 'Kategori di tempat sampah tidak ditemukan.' }, 404);
    }

    cmsDb.tags = cmsDb.tags.filter((t) => t.id !== id);
    saveCmsDb();
    return c.json({ ok: true });
  });

  app.delete('/api/trash/empty', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);

    if (role === 'Author') {
      cmsDb.posts = cmsDb.posts.filter(
        (p) => !(p.deletedAt && (!p.authorId || p.authorId === auth.user.id)),
      );
      saveCmsDb();
      return c.json({ ok: true });
    }

    const trashedMedia = cmsDb.media.filter((m) => Boolean(m.deletedAt));
    trashedMedia.forEach(removePhysicalUpload);
    cmsDb.media = cmsDb.media.filter((m) => !m.deletedAt);
    cmsDb.posts = cmsDb.posts.filter((p) => !p.deletedAt);
    cmsDb.tags = cmsDb.tags.filter((t) => !t.deletedAt);
    saveCmsDb();
    return c.json({ ok: true });
  });

  // --- TAGS / KATEGORI CRUD + POST SYNC + MOVE TO TRASH ---
  function sanitizeTagColor(raw) {
    const val = String(raw || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(val) ? val : '#6366f1';
  }

  function ensureUniqueTagSlug(desired, excludeId = null) {
    const base = slugify(desired) || `kategori-${Date.now()}`;
    let candidate = base;
    let suffix = 2;
    while (
      cmsDb.tags.some(
        (t) => !t.deletedAt && t.slug.toLowerCase() === candidate && t.id !== excludeId,
      )
    ) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    return candidate;
  }

  app.get('/api/tags', requireAuth, (c) => {
    return c.json({ tags: cmsDb.tags.filter((t) => !t.deletedAt) });
  });

  app.post('/api/tags', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin mengelola kategori.' }, 403);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;
    const name = String(body.name || '').trim();
    if (name.length < 2 || name.length > 60) {
      return c.json({ error: 'Nama kategori harus terdiri dari 2 hingga 60 karakter.' }, 400);
    }
    if (cmsDb.tags.some((t) => !t.deletedAt && t.name.toLowerCase() === name.toLowerCase())) {
      return c.json({ error: `Kategori "${name}" sudah ada.` }, 409);
    }

    const rawSlug = String(body.slug || '').trim().toLowerCase();
    if (rawSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rawSlug)) {
      return c.json(
        { error: 'Alamat URL kategori hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).' },
        400,
      );
    }
    if (rawSlug && cmsDb.tags.some((t) => !t.deletedAt && t.slug.toLowerCase() === rawSlug)) {
      return c.json({ error: `Slug "${rawSlug}" sudah digunakan kategori lain.` }, 409);
    }

    const description = String(body.description || '').trim();
    if (description.length > 240) {
      return c.json({ error: 'Deskripsi kategori maksimal 240 karakter.' }, 400);
    }

    const tag = {
      id: `tag-${crypto.randomUUID()}`,
      name,
      slug: rawSlug || ensureUniqueTagSlug(name),
      description: description || 'Kategori topik publikasi.',
      color: sanitizeTagColor(body.color),
    };

    cmsDb.tags.unshift(tag);
    saveCmsDb();
    return c.json({ tag }, 201);
  });

  app.patch('/api/tags/:id', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin mengubah kategori.' }, 403);
    }

    const id = c.req.param('id');
    const existing = cmsDb.tags.find((t) => t.id === id && !t.deletedAt);
    if (!existing) {
      return c.json({ error: 'Kategori tidak ditemukan.' }, 404);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;

    const nextName =
      typeof body.name === 'string' ? body.name.trim() : existing.name;
    if (nextName.length < 2 || nextName.length > 60) {
      return c.json({ error: 'Nama kategori harus terdiri dari 2 hingga 60 karakter.' }, 400);
    }
    if (
      cmsDb.tags.some(
        (t) => !t.deletedAt && t.id !== id && t.name.toLowerCase() === nextName.toLowerCase(),
      )
    ) {
      return c.json({ error: `Kategori "${nextName}" sudah ada.` }, 409);
    }

    const rawSlug =
      typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : existing.slug;
    if (rawSlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rawSlug)) {
      return c.json(
        { error: 'Alamat URL kategori hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).' },
        400,
      );
    }
    if (
      rawSlug &&
      cmsDb.tags.some((t) => !t.deletedAt && t.id !== id && t.slug.toLowerCase() === rawSlug)
    ) {
      return c.json({ error: `Slug "${rawSlug}" sudah digunakan kategori lain.` }, 409);
    }

    const nextDesc =
      typeof body.description === 'string'
        ? body.description.trim()
        : existing.description;
    if (nextDesc.length > 240) {
      return c.json({ error: 'Deskripsi kategori maksimal 240 karakter.' }, 400);
    }

    const oldName = existing.name;
    const updated = {
      ...existing,
      name: nextName,
      slug: rawSlug || ensureUniqueTagSlug(nextName, id),
      description: nextDesc || 'Kategori topik publikasi.',
      color: typeof body.color === 'string' ? sanitizeTagColor(body.color) : existing.color,
    };

    cmsDb.tags = cmsDb.tags.map((t) => (t.id === id ? updated : t));

    // Automatically synchronize posts referencing the renamed category
    let updatedPostsCount = 0;
    if (oldName.toLowerCase() !== nextName.toLowerCase() || oldName !== nextName) {
      cmsDb.posts = cmsDb.posts.map((p) => {
        if (String(p.tag || '').toLowerCase() === oldName.toLowerCase()) {
          updatedPostsCount += 1;
          return { ...p, tag: nextName };
        }
        return p;
      });
    }

    saveCmsDb();
    return c.json({ tag: updated, updatedPostsCount });
  });

  app.delete('/api/tags/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin memindahkan kategori ke sampah.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.tags.find((t) => t.id === id && !t.deletedAt);
    if (!target) {
      return c.json({ error: 'Kategori tidak ditemukan.' }, 404);
    }

    const remainingActive = cmsDb.tags.filter((t) => t.id !== id && !t.deletedAt);
    const fallbackTag = remainingActive[0]?.name || 'Umum';
    let reassignedPostsCount = 0;

    cmsDb.posts = cmsDb.posts.map((p) => {
      if (String(p.tag || '').toLowerCase() === target.name.toLowerCase()) {
        reassignedPostsCount += 1;
        return { ...p, tag: fallbackTag };
      }
      return p;
    });

    target.deletedAt = new Date().toISOString();
    saveCmsDb();
    return c.json({ ok: true, reassignedPostsCount, fallbackTag });
  });

  // --- REAL PUBLIC SEO & AI CRAWLER ENDPOINTS ---
  app.get('/api/posts/:slug/schema.json', (c) => {
    const slug = c.req.param('slug');
    const post = cmsDb.posts.find((p) => !p.deletedAt && (p.slug === slug || p.id === slug));
    if (!post) {
      return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
    }
    return new Response(JSON.stringify(buildBlogPostingJsonLd(post), null, 2), {
      status: 200,
      headers: { 'Content-Type': 'application/ld+json; charset=utf-8' },
    });
  });

  app.get('/api/seo/sitemap.xml', (c) => {
    const published = cmsDb.posts.filter(
      (p) => !p.deletedAt && p.status === 'Published' && !p.seo?.noIndex,
    );
    const postUrls = published.map((p) => {
      const cleanSlug = (p.slug || slugify(p.title) || p.id).replace(/^\/+/, '');
      const loc = (p.seo?.canonicalUrl || '').trim() || `${SITE_BASE_URL}/blog/${cleanSlug}`;
      const lastmod = (p.updatedAtIso || new Date().toISOString()).slice(0, 10);
      return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
    });

    const today = new Date().toISOString().slice(0, 10);
    const tagUrls = cmsDb.tags
      .filter(
        (t) =>
          !t.deletedAt &&
          published.some((p) => String(p.tag || '').toLowerCase() === t.name.toLowerCase()),
      )
      .map(
        (t) =>
          `  <url>\n    <loc>${escapeXml(`${SITE_BASE_URL}/kategori/${t.slug}`)}</loc>\n    <lastmod>${escapeXml(today)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.6</priority>\n  </url>`,
      );

    const urls = [...postUrls, ...tagUrls].join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
    return new Response(xml, {
      status: 200,
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    });
  });

  app.get('/api/seo/robots.txt', (c) => {
    const body = [
      'User-agent: *',
      'Allow: /',
      '',
      'User-agent: Googlebot',
      'Allow: /',
      '',
      'User-agent: Bingbot',
      'Allow: /',
      '',
      'User-agent: OAI-SearchBot',
      'Allow: /',
      '',
      'User-agent: PerplexityBot',
      'Allow: /',
      '',
      'User-agent: ClaudeBot',
      'Allow: /',
      '',
      `Sitemap: ${SITE_BASE_URL}/api/seo/sitemap.xml`,
    ].join('\n');
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  });

  app.get('/api/seo/llms.txt', (c) => {
    const published = cmsDb.posts.filter(
      (p) => !p.deletedAt && p.status === 'Published' && !p.seo?.noIndex,
    );
    const lines = [
      '# Rolab CMS Publication',
      '> Artikel editorial terstruktur untuk mesin pencari dan AI Search.',
      '',
      '## Artikel Terbit',
      ...published.map((p) => {
        const cleanSlug = (p.slug || slugify(p.title) || p.id).replace(/^\/+/, '');
        const loc = (p.seo?.canonicalUrl || '').trim() || `${SITE_BASE_URL}/blog/${cleanSlug}`;
        return `- [${p.title}](${loc}): ${p.excerpt}`;
      }),
      '',
    ];
    return new Response(lines.join('\n'), {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  });
}
