import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { createD1CmsRepository } from '../cloudflare/d1Store.mjs';
import {
  createCloudinaryUploadSignature,
  destroyCloudinaryAsset,
  getCloudinaryConfig,
} from './cloudinary.mjs';

/**
 * Cloudflare Workers Entrypoint (Hono + D1 + Cloudinary + Static Assets).
 * Bindings expected in wrangler.toml:
 * - DB: D1Database
 * - ASSETS: Fetcher (serves Vite dist/ build)
 * Secrets / Vars:
 * - CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, CLOUDINARY_FOLDER
 * - SITE_BASE_URL
 */

const app = new Hono();

app.use('*', secureHeaders());

const PUBLIC_EDGE_CACHE = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';

function formatDateId(date = new Date()) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${String(date.getDate()).padStart(2, '0')} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

async function readJsonBody(c) {
  try {
    const data = await c.req.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { error: 'Format JSON tidak valid.' };
    }
    delete data.__proto__;
    delete data.constructor;
    delete data.prototype;
    return { data };
  } catch {
    return { error: 'Body JSON tidak dapat dibaca.' };
  }
}

function requireDb(c) {
  if (!c.env?.DB) {
    return null;
  }
  return createD1CmsRepository(c.env.DB);
}

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    runtime: 'cloudflare-workers',
    d1Bound: Boolean(c.env?.DB),
    cloudinaryConfigured: Boolean(getCloudinaryConfig(c.env)),
  }),
);

// Cloudinary Direct Signed Upload (0 MB image payload through Worker)
app.get('/api/media/config', (c) => {
  const cloud = getCloudinaryConfig(c.env);
  return c.json({
    provider: cloud ? 'cloudinary' : 'local',
    cloudName: cloud?.cloudName ?? null,
    maxBytes: 5 * 1024 * 1024,
  });
});

app.post('/api/media/signature', async (c) => {
  const cloud = getCloudinaryConfig(c.env);
  if (!cloud) {
    return c.json({ error: 'Cloudinary env belum dikonfigurasi di Worker.' }, 501);
  }
  const signed = await createCloudinaryUploadSignature(cloud);
  return c.json(signed);
});

app.post('/api/media/register', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const parsed = await readJsonBody(c);
  if (parsed.error) return c.json({ error: parsed.error }, 400);
  const body = parsed.data;
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(String(body.secureUrl || ''))) {
    return c.json({ error: 'URL Cloudinary tidak valid.' }, 400);
  }
  const rawFormat = String(body.format || 'jpeg').toUpperCase();
  const type = ['JPEG', 'JPG'].includes(rawFormat)
    ? 'JPEG'
    : ['PNG', 'WEBP', 'SVG'].includes(rawFormat)
      ? rawFormat
      : 'JPEG';
  const bytes = Number(body.bytes || 0);
  const sizeLabel =
    bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : bytes >= 1024
        ? `${Math.round(bytes / 1024)} KB`
        : bytes > 0
          ? `${bytes} B`
          : undefined;

  const asset = await repo.registerCloudinaryMedia({
    id: `media-${crypto.randomUUID()}`,
    name: String(body.name || 'gambar.jpg').slice(0, 120),
    url: String(body.secureUrl),
    publicId: body.publicId ? String(body.publicId) : undefined,
    provider: 'cloudinary',
    type,
    sizeLabel,
    addedAt: Date.now(),
  });
  return c.json({ asset }, 201);
});

app.get('/api/media', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const result = await repo.listMedia({
    page: c.req.query('page'),
    limit: c.req.query('limit') || '100',
    type: c.req.query('type') || '',
    q: c.req.query('q') || '',
  });
  return c.json(result);
});

app.patch('/api/media/:id', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const parsed = await readJsonBody(c);
  if (parsed.error) return c.json({ error: parsed.error }, 400);
  const nextName = String(parsed.data.name || '').replace(/[^\w.\-\s()]/g, '').trim().slice(0, 120);
  if (nextName.length < 2) {
    return c.json({ error: 'Nama file media harus terdiri dari minimal 2 karakter.' }, 400);
  }
  const updated = await repo.updateMediaName(c.req.param('id'), nextName);
  if (!updated) return c.json({ error: 'Media tidak ditemukan.' }, 404);
  return c.json({ asset: updated });
});

app.delete('/api/media/:id', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const ok = await repo.softDeleteByTable('media', c.req.param('id'));
  if (!ok) return c.json({ error: 'Media tidak ditemukan.' }, 404);
  return c.json({ ok: true });
});

// Posts CRUD
app.get('/api/posts', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const result = await repo.listPosts({
    page: c.req.query('page'),
    limit: c.req.query('limit') || '100',
    status: c.req.query('status') || '',
    tag: c.req.query('tag') || '',
    q: c.req.query('q') || '',
  });
  return c.json(result);
});

app.get('/api/posts/:id', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const post = await repo.getPostById(c.req.param('id'));
  if (!post) return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
  return c.json({ post });
});

app.post('/api/posts', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const parsed = await readJsonBody(c);
  if (parsed.error) return c.json({ error: parsed.error }, 400);
  const body = parsed.data;
  const now = new Date();
  const title = String(body.title || '').trim().slice(0, 180) || 'Tanpa Judul';
  const post = await repo.createPost({
    id: `post-${crypto.randomUUID()}`,
    title,
    slug: slugify(body.slug || title) || `post-${Date.now()}`,
    content: typeof body.content === 'string' ? body.content : '',
    featuredImage: typeof body.featuredImage === 'string' && body.featuredImage.trim() ? body.featuredImage.trim() : undefined,
    featuredImageAlt: typeof body.featuredImageAlt === 'string' && body.featuredImageAlt.trim() ? body.featuredImageAlt.trim() : undefined,
    excerpt: String(body.excerpt || '').trim() || 'Ringkasan singkat konten publikasi.',
    tag: String(body.tag || 'Engineering').trim(),
    status: ['Draft', 'Scheduled', 'Published'].includes(body.status) ? body.status : 'Draft',
    author: String(body.author || 'Admin').trim(),
    views: 0,
    scheduledAt: body.status === 'Scheduled' && typeof body.scheduledAt === 'string' ? body.scheduledAt.trim() : undefined,
    seo: body.seo && typeof body.seo === 'object' ? body.seo : {},
    updatedAt: formatDateId(now),
    updatedAtIso: now.toISOString(),
  });
  return c.json({ post }, 201);
});

app.patch('/api/posts/:id', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const id = c.req.param('id');
  const existing = await repo.getPostById(id);
  if (!existing) return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
  const parsed = await readJsonBody(c);
  if (parsed.error) return c.json({ error: parsed.error }, 400);
  const body = parsed.data;
  const now = new Date();
  const nextTitle = body.title !== undefined ? String(body.title || '').trim() : existing.title;
  if (nextTitle.length < 2 || nextTitle.length > 180) {
    return c.json({ error: 'Judul artikel harus terdiri dari 2 hingga 180 karakter.' }, 400);
  }
  const nextStatus = ['Draft', 'Scheduled', 'Published'].includes(body.status) ? body.status : existing.status;
  const updated = await repo.updatePost(id, {
    ...existing,
    title: nextTitle,
    slug: typeof body.slug === 'string' && body.slug.trim() ? slugify(body.slug) : existing.slug,
    content: typeof body.content === 'string' ? body.content : existing.content,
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
    excerpt: typeof body.excerpt === 'string' && body.excerpt.trim() ? body.excerpt.trim() : existing.excerpt,
    tag: typeof body.tag === 'string' && body.tag.trim() ? body.tag.trim() : existing.tag,
    status: nextStatus,
    author: typeof body.author === 'string' && body.author.trim() ? body.author.trim() : existing.author,
    scheduledAt: nextStatus === 'Scheduled' ? (typeof body.scheduledAt === 'string' ? body.scheduledAt.trim() : existing.scheduledAt) : undefined,
    seo: body.seo && typeof body.seo === 'object' ? body.seo : existing.seo,
    updatedAt: formatDateId(now),
    updatedAtIso: now.toISOString(),
  });
  return c.json({ post: updated });
});

app.delete('/api/posts/:id', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const ok = await repo.softDeleteByTable('posts', c.req.param('id'));
  if (!ok) return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
  return c.json({ ok: true });
});

// Services CRUD
app.get('/api/services', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const result = await repo.listServices({
    page: c.req.query('page'),
    limit: c.req.query('limit') || '100',
    category: c.req.query('category') || '',
    q: c.req.query('q') || '',
  });
  return c.json(result);
});

app.post('/api/services', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const parsed = await readJsonBody(c);
  if (parsed.error) return c.json({ error: parsed.error }, 400);
  const body = parsed.data;
  const name = String(body.name || '').trim();
  if (name.length < 2 || name.length > 120) {
    return c.json({ error: 'Nama produk / jasa harus terdiri dari 2 hingga 120 karakter.' }, 400);
  }
  const now = new Date();
  const service = await repo.createService({
    id: `svc-${crypto.randomUUID()}`,
    name,
    category: ['Website', 'Desain UI/UX', 'Branding', 'Maintenance'].includes(body.category)
      ? body.category
      : 'Website',
    price: Math.max(0, Math.round(Number(body.price) || 0)),
    estimatedDays: Math.min(365, Math.max(1, Math.round(Number(body.estimatedDays) || 7))),
    revisionLimit: Math.min(20, Math.max(0, Math.round(Number(body.revisionLimit ?? 2)))),
    deliverables: String(body.deliverables || '').trim().slice(0, 400),
    description: String(body.description || '').trim().slice(0, 400),
    active: body.active !== false,
    updatedAt: formatDateId(now),
    updatedAtIso: now.toISOString(),
  });
  return c.json({ service }, 201);
});

app.delete('/api/services/:id', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const ok = await repo.softDeleteByTable('services', c.req.param('id'));
  if (!ok) return c.json({ error: 'Produk / jasa tidak ditemukan.' }, 404);
  return c.json({ ok: true });
});

// Orders CRUD
app.get('/api/orders', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const result = await repo.listOrders({
    page: c.req.query('page'),
    limit: c.req.query('limit') || '100',
    status: c.req.query('status') || '',
    paymentStatus: c.req.query('paymentStatus') || '',
    q: c.req.query('q') || '',
  });
  return c.json(result);
});

app.delete('/api/orders/:id', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const ok = await repo.softDeleteByTable('orders', c.req.param('id'));
  if (!ok) return c.json({ error: 'Pesanan tidak ditemukan.' }, 404);
  return c.json({ ok: true });
});

// Tags CRUD
app.get('/api/tags', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const result = await repo.listTags({ q: c.req.query('q') || '' });
  return c.json(result);
});

app.post('/api/tags', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const parsed = await readJsonBody(c);
  if (parsed.error) return c.json({ error: parsed.error }, 400);
  const body = parsed.data;
  const name = String(body.name || '').trim();
  if (name.length < 2 || name.length > 60) {
    return c.json({ error: 'Nama kategori harus terdiri dari 2 hingga 60 karakter.' }, 400);
  }
  const tag = await repo.createTag({
    id: `tag-${crypto.randomUUID()}`,
    name,
    slug: slugify(body.slug || name) || `kategori-${Date.now()}`,
    description: String(body.description || '').trim().slice(0, 240) || 'Kategori topik publikasi.',
    color: /^#[0-9a-fA-F]{6}$/.test(String(body.color || '')) ? body.color : '#6366f1',
  });
  return c.json({ tag }, 201);
});

app.delete('/api/tags/:id', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const ok = await repo.softDeleteByTable('tags', c.req.param('id'));
  if (!ok) return c.json({ error: 'Kategori tidak ditemukan.' }, 404);
  return c.json({ ok: true, reassignedPostsCount: 0, fallbackTag: 'Umum' });
});

// Trash Routes
app.get('/api/trash', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  return c.json(await repo.listTrash());
});

for (const [segment, table, label] of [
  ['posts', 'posts', 'Postingan'],
  ['orders', 'orders', 'Pesanan'],
  ['services', 'services', 'Produk / jasa'],
  ['tags', 'tags', 'Kategori'],
  ['media', 'media', 'Media'],
]) {
  app.post(`/api/trash/${segment}/:id/restore`, async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    const ok = await repo.restoreByTable(table, c.req.param('id'));
    if (!ok) return c.json({ error: `${label} di tempat sampah tidak ditemukan.` }, 404);
    return c.json({ ok: true });
  });

  if (segment !== 'media') {
    app.delete(`/api/trash/${segment}/:id`, async (c) => {
      const repo = requireDb(c);
      if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
      const ok = await repo.permanentDeleteByTable(table, c.req.param('id'));
      if (!ok) return c.json({ error: `${label} di tempat sampah tidak ditemukan.` }, 404);
      return c.json({ ok: true });
    });
  }
}

app.delete('/api/trash/media/:id', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const id = c.req.param('id');
  const row = await c.env.DB.prepare(
    `SELECT id, public_id FROM media WHERE id = ? AND deleted_at IS NOT NULL LIMIT 1`,
  )
    .bind(id)
    .first();
  if (!row) {
    return c.json({ error: 'Media di tempat sampah tidak ditemukan.' }, 404);
  }
  if (row.public_id) {
    await destroyCloudinaryAsset(row.public_id, c.env).catch(() => {});
  }
  await repo.permanentDeleteByTable('media', id);
  return c.json({ ok: true });
});

app.delete('/api/trash/empty', async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  await repo.emptyTrash();
  return c.json({ ok: true });
});

// Edge-cached public robots.txt
app.get('/api/seo/robots.txt', (c) => {
  const siteBase = String(c.env?.SITE_BASE_URL || 'https://example.com').replace(/\/+$/, '');
  const body = `User-agent: *\nAllow: /\n\nSitemap: ${siteBase}/api/seo/sitemap.xml\n`;
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': PUBLIC_EDGE_CACHE,
    },
  });
});

app.all('/api/*', (c) =>
  c.json({ error: 'Endpoint tidak ditemukan.', code: 'NOT_FOUND' }, 404),
);

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return c.json(
      { error: err.message || 'Permintaan tidak dapat diproses.', code: 'HTTP_ERROR' },
      err.status,
    );
  }
  console.error('[worker-error]', err);
  return c.json({ error: 'Terjadi kesalahan internal server.', code: 'SERVER_ERROR' }, 500);
});

// Fallback to built SPA static assets on Cloudflare Workers Assets
app.all('*', (c) => {
  if (c.env?.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.json({ error: 'Endpoint tidak ditemukan.', code: 'NOT_FOUND' }, 404);
});

export default app;
