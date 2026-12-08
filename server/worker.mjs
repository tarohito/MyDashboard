import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { createD1CmsRepository } from '../cloudflare/d1Store.mjs';
import {
  createCloudinaryUploadSignature,
  destroyCloudinaryAsset,
  getCloudinaryConfig,
} from './cloudinary.mjs';

/**
 * Cloudflare Workers Entrypoint (Hono + D1 + Static Assets).
 * Bindings expected in wrangler.toml:
 * - DB: D1Database
 * - ASSETS: Fetcher (serves Vite dist/ build)
 * Secrets / Vars:
 * - WORKER_AUTH_SECRET (required for signed HttpOnly `sid` session cookies)
 * - API_SECRET (optional Bearer secret for trusted automation/admin calls)
 * - ALLOWED_ORIGINS (optional comma-separated list of allowed origins)
 * - SITE_BASE_URL
 */

const app = new Hono();

app.use(
  '*',
  secureHeaders({
    xContentTypeOptions: 'nosniff',
    xFrameOptions: 'DENY',
    referrerPolicy: 'strict-origin-when-cross-origin',
    crossOriginOpenerPolicy: 'same-origin',
  }),
);

app.use('/api/*', async (c, next) => {
  await next();
  if (!c.res.headers.has('Content-Security-Policy')) {
    c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  }
});

const PUBLIC_EDGE_CACHE = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';
const VALID_ROLES = new Set(['Owner', 'Admin', 'Editor', 'Author']);
const textEncoder = new TextEncoder();

function normalizeRole(role) {
  return VALID_ROLES.has(role) ? role : 'Author';
}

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

function isValidSafeAssetUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return true;
  if (val.startsWith('/') && !val.startsWith('//')) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidOptionalHttpUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeRichHtml(rawHtml) {
  if (typeof rawHtml !== 'string' || !rawHtml) return '';
  let clean = rawHtml;
  clean = clean.replace(
    /<\s*(script|style|iframe|object|embed|svg|math|form|textarea|select|button|template|noscript)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    '',
  );
  clean = clean.replace(
    /<\s*\/?\s*(script|style|iframe|object|embed|svg|math|form|input|meta|link|base|applet|frame|frameset|template)\b[^>]*\/?>/gi,
    '',
  );
  clean = clean.replace(
    /\s+(?:on[a-z0-9_-]+|srcdoc)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    '',
  );
  clean = clean.replace(
    /\s+(href|src|action|formaction|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (match, _attr, dQuoted, sQuoted, bare) => {
      const rawUrl = (dQuoted ?? sQuoted ?? bare ?? '').trim();
      const normalized = rawUrl.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
      if (
        normalized.startsWith('javascript:') ||
        normalized.startsWith('vbscript:') ||
        normalized.startsWith('data:text/html') ||
        normalized.startsWith('data:image/svg')
      ) {
        return '';
      }
      return match;
    },
  );
  return clean;
}

function base64UrlToUint8Array(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function constantTimeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(a)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

async function verifySignedSessionCookie(token, secret) {
  if (!token || !secret) return null;
  const parts = String(token).split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return null;
  const [, payloadB64, sigB64] = parts;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      textEncoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      base64UrlToUint8Array(sigB64),
      textEncoder.encode(`v1.${payloadB64}`),
    );
    if (!valid) return null;
    const payloadJson = new TextDecoder().decode(base64UrlToUint8Array(payloadB64));
    const payload = JSON.parse(payloadJson);
    if (!payload || typeof payload !== 'object') return null;
    if (typeof payload.exp !== 'number' || payload.exp <= Date.now()) return null;
    if (typeof payload.uid !== 'string' || !payload.uid) return null;
    return {
      userId: payload.uid,
      role: normalizeRole(payload.role),
      csrfToken: typeof payload.csrf === 'string' ? payload.csrf : '',
      authType: 'cookie',
    };
  } catch {
    return null;
  }
}

function isWorkerSameOrigin(c) {
  const origin = c.req.header('origin');
  if (!origin) return true;
  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const allowedEnv = String(c.env?.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowedEnv.includes(origin)) return true;
  const reqHost = new URL(c.req.url).host.toLowerCase();
  return originHost === reqHost;
}

const requireWorkerAuth = async (c, next) => {
  const sessionSecret = String(c.env?.WORKER_AUTH_SECRET || '').trim();
  const apiSecret = String(c.env?.API_SECRET || '').trim();

  if (!sessionSecret && !apiSecret) {
    return c.json(
      { error: 'Autentikasi Worker belum dikonfigurasi (WORKER_AUTH_SECRET / API_SECRET).' },
      503,
    );
  }

  // 1. Check Authorization: Bearer <API_SECRET>
  const authHeader = c.req.header('authorization') || '';
  if (apiSecret && authHeader.startsWith('Bearer ')) {
    const provided = authHeader.slice(7).trim();
    if (provided && (await constantTimeEqualStrings(provided, apiSecret))) {
      c.set('workerAuth', {
        userId: 'worker_api_admin',
        role: 'Owner',
        csrfToken: '',
        authType: 'bearer',
      });
      await next();
      return;
    }
    return c.json({ error: 'Token autentikasi tidak valid.' }, 401);
  }

  // 2. Check signed HttpOnly `sid` session cookie
  const sid = getCookie(c, 'sid');
  if (sid && sessionSecret) {
    const session = await verifySignedSessionCookie(sid, sessionSecret);
    if (session) {
      c.set('workerAuth', session);
      await next();
      return;
    }
  }

  return c.json({ error: 'Sesi tidak aktif atau autentikasi diperlukan.' }, 401);
};

const requireWorkerCsrf = async (c, next) => {
  const auth = c.get('workerAuth');
  if (auth?.authType === 'bearer') {
    await next();
    return;
  }
  if (!isWorkerSameOrigin(c)) {
    return c.json({ error: 'Permintaan ditolak.' }, 403);
  }
  const headerToken = c.req.header('x-csrf-token') || '';
  if (!auth?.csrfToken || !(await constantTimeEqualStrings(headerToken, auth.csrfToken))) {
    return c.json({ error: 'Permintaan tidak sah atau sesi berakhir.' }, 403);
  }
  await next();
};

const requireWorkerRole = (allowedRoles) => async (c, next) => {
  const auth = c.get('workerAuth');
  const role = normalizeRole(auth?.role);
  if (!allowedRoles.includes(role)) {
    return c.json({ error: 'Anda tidak memiliki izin untuk aksi ini.' }, 403);
  }
  await next();
};

async function readJsonBody(c) {
  const len = Number(c.req.header('content-length') || 0);
  if (len > 512 * 1024) {
    return { error: 'Payload terlalu besar (maksimal 512 KB).', status: 413 };
  }
  try {
    const text = await c.req.text();
    if (text.length > 512 * 1024) {
      return { error: 'Payload terlalu besar (maksimal 512 KB).', status: 413 };
    }
    const data = text.trim() ? JSON.parse(text) : {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { error: 'Format JSON tidak valid.', status: 400 };
    }
    delete data.__proto__;
    delete data.constructor;
    delete data.prototype;
    return { data };
  } catch {
    return { error: 'Body JSON tidak dapat dibaca.', status: 400 };
  }
}

function requireDb(c) {
  if (!c.env?.DB) {
    return null;
  }
  return createD1CmsRepository(c.env.DB);
}

app.get('/api/health', (c) => c.json({ ok: true }));

// Media Routes (Authenticated + RBAC)
app.get('/api/media/config', requireWorkerAuth, (c) => {
  const cloud = getCloudinaryConfig(c.env);
  return c.json({
    provider: cloud ? 'cloudinary' : 'local',
    cloudName: cloud?.cloudName ?? null,
    maxBytes: 5 * 1024 * 1024,
  });
});

app.post(
  '/api/media/signature',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const cloud = getCloudinaryConfig(c.env);
    if (!cloud) {
      return c.json({ error: 'Cloudinary env belum dikonfigurasi di Worker.' }, 501);
    }
    const signed = await createCloudinaryUploadSignature(cloud);
    return c.json(signed);
  },
);

app.post(
  '/api/media/register',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    const parsed = await readJsonBody(c);
    if (parsed.error) return c.json({ error: parsed.error }, parsed.status || 400);
    const body = parsed.data;
    if (!/^https:\/\/res\.cloudinary\.com\//i.test(String(body.secureUrl || ''))) {
      return c.json({ error: 'URL Cloudinary tidak valid.' }, 400);
    }
    const rawFormat = String(body.format || 'jpeg').toUpperCase();
    if (rawFormat === 'SVG') {
      return c.json({ error: 'Format SVG tidak diizinkan demi keamanan.' }, 400);
    }
    const type = ['JPEG', 'JPG'].includes(rawFormat)
      ? 'JPEG'
      : ['PNG', 'WEBP'].includes(rawFormat)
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
      name: String(body.name || 'gambar.jpg').replace(/[^\w.\-\s()]/g, '').trim().slice(0, 120) || 'gambar.jpg',
      url: String(body.secureUrl),
      publicId: body.publicId ? String(body.publicId) : undefined,
      provider: 'cloudinary',
      type,
      sizeLabel,
      addedAt: Date.now(),
    });
    return c.json({ asset }, 201);
  },
);

app.get('/api/media', requireWorkerAuth, async (c) => {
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

app.patch(
  '/api/media/:id',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    const parsed = await readJsonBody(c);
    if (parsed.error) return c.json({ error: parsed.error }, parsed.status || 400);
    const nextName = String(parsed.data.name || '').replace(/[^\w.\-\s()]/g, '').trim().slice(0, 120);
    if (nextName.length < 2) {
      return c.json({ error: 'Nama file media harus terdiri dari minimal 2 karakter.' }, 400);
    }
    const updated = await repo.updateMediaName(c.req.param('id'), nextName);
    if (!updated) return c.json({ error: 'Media tidak ditemukan.' }, 404);
    return c.json({ asset: updated });
  },
);

app.delete(
  '/api/media/:id',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    const ok = await repo.softDeleteByTable('media', c.req.param('id'));
    if (!ok) return c.json({ error: 'Media tidak ditemukan.' }, 404);
    return c.json({ ok: true });
  },
);

// Posts CRUD
app.get('/api/posts', requireWorkerAuth, async (c) => {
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

app.get('/api/posts/:id', requireWorkerAuth, async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const post = await repo.getPostById(c.req.param('id'));
  if (!post) return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
  return c.json({ post });
});

app.post('/api/posts', requireWorkerAuth, requireWorkerCsrf, async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const auth = c.get('workerAuth');
  const parsed = await readJsonBody(c);
  if (parsed.error) return c.json({ error: parsed.error }, parsed.status || 400);
  const body = parsed.data;

  if (body.seo && typeof body.seo === 'object' && !isValidOptionalHttpUrl(body.seo.canonicalUrl)) {
    return c.json({ error: 'Canonical URL harus diawali dengan http:// atau https://.' }, 400);
  }
  if (typeof body.featuredImage === 'string' && !isValidSafeAssetUrl(body.featuredImage)) {
    return c.json({ error: 'URL gambar unggulan tidak valid.' }, 400);
  }

  const now = new Date();
  const title = String(body.title || '').trim().slice(0, 180) || 'Tanpa Judul';
  const post = await repo.createPost({
    id: `post-${crypto.randomUUID()}`,
    title,
    slug: slugify(body.slug || title) || `post-${Date.now()}`,
    content: sanitizeRichHtml(typeof body.content === 'string' ? body.content : ''),
    featuredImage:
      typeof body.featuredImage === 'string' && body.featuredImage.trim()
        ? body.featuredImage.trim()
        : undefined,
    featuredImageAlt:
      typeof body.featuredImageAlt === 'string' && body.featuredImageAlt.trim()
        ? body.featuredImageAlt.trim()
        : undefined,
    excerpt: String(body.excerpt || '').trim() || 'Ringkasan singkat konten publikasi.',
    tag: String(body.tag || 'Engineering').trim(),
    status: ['Draft', 'Scheduled', 'Published'].includes(body.status) ? body.status : 'Draft',
    author: String(body.author || 'Admin').trim(),
    authorId: auth.userId,
    views: 0,
    scheduledAt:
      body.status === 'Scheduled' && typeof body.scheduledAt === 'string'
        ? body.scheduledAt.trim()
        : undefined,
    seo: body.seo && typeof body.seo === 'object' ? body.seo : {},
    updatedAt: formatDateId(now),
    updatedAtIso: now.toISOString(),
  });
  return c.json({ post }, 201);
});

app.patch('/api/posts/:id', requireWorkerAuth, requireWorkerCsrf, async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const auth = c.get('workerAuth');
  const id = c.req.param('id');
  const existing = await repo.getPostById(id);
  if (!existing) return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
  if (auth.role === 'Author' && (!existing.authorId || existing.authorId !== auth.userId)) {
    return c.json({ error: 'Penulis hanya dapat mengubah postingan miliknya sendiri.' }, 403);
  }
  const parsed = await readJsonBody(c);
  if (parsed.error) return c.json({ error: parsed.error }, parsed.status || 400);
  const body = parsed.data;
  const now = new Date();
  const nextTitle = body.title !== undefined ? String(body.title || '').trim() : existing.title;
  if (nextTitle.length < 2 || nextTitle.length > 180) {
    return c.json({ error: 'Judul artikel harus terdiri dari 2 hingga 180 karakter.' }, 400);
  }
  if (body.seo && typeof body.seo === 'object' && !isValidOptionalHttpUrl(body.seo.canonicalUrl)) {
    return c.json({ error: 'Canonical URL harus diawali dengan http:// atau https://.' }, 400);
  }
  if (typeof body.featuredImage === 'string' && !isValidSafeAssetUrl(body.featuredImage)) {
    return c.json({ error: 'URL gambar unggulan tidak valid.' }, 400);
  }
  const nextStatus = ['Draft', 'Scheduled', 'Published'].includes(body.status) ? body.status : existing.status;
  const updated = await repo.updatePost(id, {
    ...existing,
    title: nextTitle,
    slug: typeof body.slug === 'string' && body.slug.trim() ? slugify(body.slug) : existing.slug,
    content: typeof body.content === 'string' ? sanitizeRichHtml(body.content) : existing.content,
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
    scheduledAt:
      nextStatus === 'Scheduled'
        ? typeof body.scheduledAt === 'string'
          ? body.scheduledAt.trim()
          : existing.scheduledAt
        : undefined,
    seo: body.seo && typeof body.seo === 'object' ? body.seo : existing.seo,
    updatedAt: formatDateId(now),
    updatedAtIso: now.toISOString(),
  });
  return c.json({ post: updated });
});

app.delete('/api/posts/:id', requireWorkerAuth, requireWorkerCsrf, async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const auth = c.get('workerAuth');
  const id = c.req.param('id');
  const existing = await repo.getPostById(id);
  if (!existing) return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
  if (auth.role === 'Author' && (!existing.authorId || existing.authorId !== auth.userId)) {
    return c.json({ error: 'Penulis hanya dapat menghapus postingan miliknya sendiri.' }, 403);
  }
  const ok = await repo.softDeleteByTable('posts', id);
  if (!ok) return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
  return c.json({ ok: true });
});

// Services CRUD
app.get('/api/services', requireWorkerAuth, async (c) => {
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

app.post(
  '/api/services',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    const parsed = await readJsonBody(c);
    if (parsed.error) return c.json({ error: parsed.error }, parsed.status || 400);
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
  },
);

app.delete(
  '/api/services/:id',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    const ok = await repo.softDeleteByTable('services', c.req.param('id'));
    if (!ok) return c.json({ error: 'Produk / jasa tidak ditemukan.' }, 404);
    return c.json({ ok: true });
  },
);

// Orders CRUD (Owner / Admin / Editor only)
app.get('/api/orders', requireWorkerAuth, requireWorkerRole(['Owner', 'Admin', 'Editor']), async (c) => {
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

app.delete(
  '/api/orders/:id',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    const ok = await repo.softDeleteByTable('orders', c.req.param('id'));
    if (!ok) return c.json({ error: 'Pesanan tidak ditemukan.' }, 404);
    return c.json({ ok: true });
  },
);

// Tags CRUD
app.get('/api/tags', requireWorkerAuth, async (c) => {
  const repo = requireDb(c);
  if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
  const result = await repo.listTags({ q: c.req.query('q') || '' });
  return c.json(result);
});

app.post(
  '/api/tags',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    const parsed = await readJsonBody(c);
    if (parsed.error) return c.json({ error: parsed.error }, parsed.status || 400);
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
  },
);

app.delete(
  '/api/tags/:id',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    const ok = await repo.softDeleteByTable('tags', c.req.param('id'));
    if (!ok) return c.json({ error: 'Kategori tidak ditemukan.' }, 404);
    return c.json({ ok: true, reassignedPostsCount: 0, fallbackTag: 'Umum' });
  },
);

// Trash Routes (Owner / Admin / Editor)
app.get('/api/trash', requireWorkerAuth, requireWorkerRole(['Owner', 'Admin', 'Editor']), async (c) => {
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
  app.post(
    `/api/trash/${segment}/:id/restore`,
    requireWorkerAuth,
    requireWorkerCsrf,
    requireWorkerRole(['Owner', 'Admin', 'Editor']),
    async (c) => {
      const repo = requireDb(c);
      if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
      const ok = await repo.restoreByTable(table, c.req.param('id'));
      if (!ok) return c.json({ error: `${label} di tempat sampah tidak ditemukan.` }, 404);
      return c.json({ ok: true });
    },
  );

  if (segment !== 'media') {
    app.delete(
      `/api/trash/${segment}/:id`,
      requireWorkerAuth,
      requireWorkerCsrf,
      requireWorkerRole(['Owner', 'Admin', 'Editor']),
      async (c) => {
        const repo = requireDb(c);
        if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
        const ok = await repo.permanentDeleteByTable(table, c.req.param('id'));
        if (!ok) return c.json({ error: `${label} di tempat sampah tidak ditemukan.` }, 404);
        return c.json({ ok: true });
      },
    );
  }
}

app.delete(
  '/api/trash/media/:id',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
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
  },
);

app.delete(
  '/api/trash/empty',
  requireWorkerAuth,
  requireWorkerCsrf,
  requireWorkerRole(['Owner', 'Admin', 'Editor']),
  async (c) => {
    const repo = requireDb(c);
    if (!repo) return c.json({ error: 'Binding Cloudflare D1 (DB) belum dikonfigurasi.' }, 500);
    await repo.emptyTrash();
    return c.json({ ok: true });
  },
);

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
