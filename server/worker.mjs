import { Hono } from 'hono';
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
  if (!c.env?.DB) {
    return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  }
  const body = await c.req.json().catch(() => null);
  if (!body || !/^https:\/\/res\.cloudinary\.com\//i.test(String(body.secureUrl || ''))) {
    return c.json({ error: 'URL Cloudinary tidak valid.' }, 400);
  }
  const repo = createD1CmsRepository(c.env.DB);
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

app.delete('/api/trash/media/:id', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  }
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
  const repo = createD1CmsRepository(c.env.DB);
  await repo.permanentDeleteByTable('media', id);
  return c.json({ ok: true });
});

// D1 Paginated Posts (lightweight projection + FTS5 search)
app.get('/api/posts', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  }
  const repo = createD1CmsRepository(c.env.DB);
  const result = await repo.listPosts({
    page: c.req.query('page'),
    limit: c.req.query('limit') || '10',
    status: c.req.query('status') || '',
    tag: c.req.query('tag') || '',
    q: c.req.query('q') || '',
  });
  return c.json(result);
});

app.get('/api/posts/:id', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  }
  const repo = createD1CmsRepository(c.env.DB);
  const post = await repo.getPostById(c.req.param('id'));
  if (!post) {
    return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
  }
  return c.json({ post });
});

app.get('/api/media', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  }
  const repo = createD1CmsRepository(c.env.DB);
  const result = await repo.listMedia({
    page: c.req.query('page'),
    limit: c.req.query('limit') || '12',
    type: c.req.query('type') || '',
    q: c.req.query('q') || '',
  });
  return c.json(result);
});

app.get('/api/services', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  }
  const repo = createD1CmsRepository(c.env.DB);
  const result = await repo.listServices({
    page: c.req.query('page'),
    limit: c.req.query('limit') || '12',
    category: c.req.query('category') || '',
    q: c.req.query('q') || '',
  });
  return c.json(result);
});

app.get('/api/orders', async (c) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  }
  const repo = createD1CmsRepository(c.env.DB);
  const result = await repo.listOrders({
    page: c.req.query('page'),
    limit: c.req.query('limit') || '10',
    status: c.req.query('status') || '',
    paymentStatus: c.req.query('paymentStatus') || '',
    q: c.req.query('q') || '',
  });
  return c.json(result);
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

// Fallback to built SPA static assets on Cloudflare Workers Assets
app.all('*', (c) => {
  if (c.env?.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.json({ error: 'Not found' }, 404);
});

export default app;
