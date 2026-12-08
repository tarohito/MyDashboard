import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  createCloudinaryUploadSignature,
  destroyCloudinaryAsset,
  getCloudinaryConfig,
} from './cloudinary.mjs';
import {
  CMS_SEED_VERSION,
  DEFAULT_MEDIA_ASSETS,
  DEFAULT_ORDERS,
  DEFAULT_POSTS,
  DEFAULT_SERVICES,
  DEFAULT_TAGS,
} from './cmsSeedData.mjs';

const SITE_BASE_URL = 'https://rolab-web.rolabdesain.workers.dev';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_POST_JSON_BYTES = 512 * 1024; // 512 KB

const ALLOWED_IMAGE_MIMES = new Map([
  ['image/jpeg', { ext: '.jpg', type: 'JPEG' }],
  ['image/jpg', { ext: '.jpg', type: 'JPEG' }],
  ['image/png', { ext: '.png', type: 'PNG' }],
  ['image/webp', { ext: '.webp', type: 'WEBP' }],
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

function detectImageSignature(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', type: 'JPEG', mime: 'image/jpeg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', type: 'PNG', mime: 'image/png' };
  }
  // GIF: GIF87a or GIF89a
  const gifHead = buf.subarray(0, 6).toString('ascii');
  if (gifHead === 'GIF87a' || gifHead === 'GIF89a') {
    return { ext: '.gif', type: 'JPEG', mime: 'image/gif' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', type: 'WEBP', mime: 'image/webp' };
  }
  return null;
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

function sanitizeRichHtml(rawHtml) {
  if (typeof rawHtml !== 'string' || !rawHtml) return '';
  let clean = rawHtml;
  // Remove dangerous elements along with their inner content
  clean = clean.replace(
    /<\s*(script|style|iframe|object|embed|svg|math|form|textarea|select|button|template|noscript)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    '',
  );
  // Remove self-closing or unclosed dangerous tags
  clean = clean.replace(
    /<\s*\/?\s*(script|style|iframe|object|embed|svg|math|form|input|meta|link|base|applet|frame|frameset|template)\b[^>]*\/?>/gi,
    '',
  );
  // Strip inline event handlers (on*="...", on*='...', on*=unquoted) and srcdoc
  clean = clean.replace(
    /\s+(?:on[a-z0-9_-]+|srcdoc)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    '',
  );
  // Neutralize dangerous protocols in href / src / action / xlink:href
  clean = clean.replace(
    /\s+(href|src|action|formaction|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (match, attr, dQuoted, sQuoted, bare) => {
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

function deepSanitizeObject(value, depth = 0) {
  if (depth > 8 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => deepSanitizeObject(item, depth + 1));
  }
  const clean = {};
  for (const [k, v] of Object.entries(value)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    clean[k] = deepSanitizeObject(v, depth + 1);
  }
  return clean;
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

function cloneSeed(list) {
  return JSON.parse(JSON.stringify(list));
}

const DEFAULT_APP_SETTINGS = {
  invoice: {
    studioName: 'Rolab Creative Studio',
    studioTagline: 'Digital Product · Brand Identity · Web Engineering',
    studioAddress: 'Jl. Kemang Raya No. 48, Jakarta Selatan 12730',
    studioContact: 'hello@rolab.studio · rolab.studio · +62 812-8800-4412',
    invoicePrefix: 'INV',
    bankChannel: 'Bank Central Asia (BCA)',
    bankAccount: '8830 4129 00',
    bankHolder: 'PT Rolab Kreatif Nusantara',
    qrisChannel: 'QRIS Nasional (All E-Wallet & Mobile Banking)',
    qrisAccount: 'NMID ID10260048291088',
    qrisHolder: 'Rolab Creative Studio',
    ewalletChannel: 'GoPay / OVO / DANA',
    ewalletAccount: '0812-8800-4412',
    ewalletHolder: 'Rolab Creative Studio',
    transferNote:
      'Hak penggunaan penuh & file sumber final diserahkan setelah pelunasan 100%.',
    footerNote:
      'Terima kasih atas kolaborasi kreatif Anda bersama Rolab Creative Studio.',
    signerName: 'Rolab Creative Studio',
    signerTitle: 'Account & Finance Director',
  },
  cloudflare: {
    accountId: '',
    databaseName: 'mydashboard-db',
    databaseId: '',
    includeTrashInBackup: true,
    backupNote: 'Backup rutin sebelum migrasi skema atau rilis produksi.',
    lastBackupAt: null,
  },
};

function mergeAppSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    invoice: {
      ...DEFAULT_APP_SETTINGS.invoice,
      ...(s.invoice && typeof s.invoice === 'object' ? s.invoice : {}),
    },
    cloudflare: {
      ...DEFAULT_APP_SETTINGS.cloudflare,
      ...(s.cloudflare && typeof s.cloudflare === 'object' ? s.cloudflare : {}),
    },
  };
}

export function registerCmsRoutes(app, { dataDir, requireAuth, requireCsrf, normalizeRole }) {
  const cmsDbPath = path.join(dataDir, 'cms-db.json');
  const uploadsDir = path.join(dataDir, 'uploads');

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

  function loadCmsDb() {
    if (fs.existsSync(cmsDbPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(cmsDbPath, 'utf8'));
        if (parsed.seedVersion === CMS_SEED_VERSION) {
          return {
            seedVersion: CMS_SEED_VERSION,
            posts: Array.isArray(parsed.posts) ? parsed.posts : cloneSeed(DEFAULT_POSTS),
            services: Array.isArray(parsed.services)
              ? parsed.services
              : cloneSeed(DEFAULT_SERVICES),
            orders: Array.isArray(parsed.orders) ? parsed.orders : cloneSeed(DEFAULT_ORDERS),
            media: Array.isArray(parsed.media) ? parsed.media : cloneSeed(DEFAULT_MEDIA_ASSETS),
            tags: Array.isArray(parsed.tags) ? parsed.tags : cloneSeed(DEFAULT_TAGS),
            settings: mergeAppSettings(parsed.settings),
          };
        }
      } catch {
        // fall through to fresh seeded defaults
      }
    }
    const initial = {
      seedVersion: CMS_SEED_VERSION,
      posts: cloneSeed(DEFAULT_POSTS),
      services: cloneSeed(DEFAULT_SERVICES),
      orders: cloneSeed(DEFAULT_ORDERS),
      media: cloneSeed(DEFAULT_MEDIA_ASSETS),
      tags: cloneSeed(DEFAULT_TAGS),
      settings: mergeAppSettings(null),
    };
    fs.writeFileSync(cmsDbPath, JSON.stringify(initial, null, 2), { mode: 0o600 });
    return initial;
  }

  const cmsDb = loadCmsDb();
  const uploadRateMap = new Map();

  function consumeUploadRateLimit(userId) {
    const now = Date.now();
    const windowMs = 10 * 60 * 1000;
    const prev = uploadRateMap.get(userId) || [];
    const active = prev.filter((t) => now - t < windowMs);
    if (active.length >= 30) {
      uploadRateMap.set(userId, active);
      return Math.max(1, Math.ceil(((active[0] ?? now) + windowMs - now) / 1000));
    }
    active.push(now);
    uploadRateMap.set(userId, active);
    return 0;
  }

  function saveCmsDb() {
    const tmp = `${cmsDbPath}.tmp`;
    try {
      fs.writeFileSync(tmp, JSON.stringify(cmsDb, null, 2), { mode: 0o600 });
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

  function paginateItems(items, c) {
    const rawPage = c.req.query('page');
    const rawLimit = c.req.query('limit');
    const total = items.length;
    if (!rawPage && !rawLimit) {
      return {
        items,
        total,
        page: 1,
        limit: total || 10,
        totalPages: 1,
      };
    }
    const limit = Math.min(100, Math.max(1, Number.parseInt(rawLimit || '10', 10) || 10));
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const page = Math.min(totalPages, Math.max(1, Number.parseInt(rawPage || '1', 10) || 1));
    const start = (page - 1) * limit;
    return {
      items: items.slice(start, start + limit),
      total,
      page,
      limit,
      totalPages,
    };
  }

  function stripPostContent(post) {
    const { content: _omitted, ...summary } = post;
    return summary;
  }

  function jsonWithEtag(c, payload) {
    const body = JSON.stringify(payload);
    const etag = `"${crypto.createHash('sha1').update(body).digest('base64url')}"`;
    const ifNoneMatch = c.req.header('if-none-match');
    if (ifNoneMatch && ifNoneMatch === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': 'private, no-cache',
        },
      });
    }
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        ETag: etag,
        'Cache-Control': 'private, no-cache',
      },
    });
  }

  // --- MEDIA LIBRARY, CLOUDINARY DIRECT SIGNED UPLOAD & LOCAL FALLBACK ---
  app.get('/api/media/config', requireAuth, (c) => {
    const cloud = getCloudinaryConfig(process.env);
    return c.json({
      provider: cloud ? 'cloudinary' : 'local',
      cloudName: cloud?.cloudName ?? null,
      maxBytes: MAX_UPLOAD_BYTES,
    });
  });

  app.post('/api/media/signature', requireAuth, requireCsrf, async (c) => {
    const cloud = getCloudinaryConfig(process.env);
    if (!cloud) {
      return c.json(
        { error: 'Cloudinary belum dikonfigurasi di server. Gunakan unggahan standar.' },
        501,
      );
    }
    const signed = await createCloudinaryUploadSignature(cloud);
    return c.json(signed);
  });

  app.post('/api/media/register', requireAuth, requireCsrf, async (c) => {
    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;
    const secureUrl = String(body.secureUrl || body.url || '').trim();
    const publicId = String(body.publicId || '').trim();
    if (!secureUrl || !/^https:\/\/res\.cloudinary\.com\//i.test(secureUrl)) {
      return c.json({ error: 'URL Cloudinary tidak valid.' }, 400);
    }

    const rawFormat = String(body.format || 'jpeg').toUpperCase();
    const normalizedType = ['JPEG', 'JPG'].includes(rawFormat)
      ? 'JPEG'
      : ['PNG', 'WEBP', 'SVG'].includes(rawFormat)
        ? rawFormat
        : 'JPEG';
    const rawName = path.basename(String(body.name || `${publicId || 'gambar'}.${normalizedType.toLowerCase()}`));
    const safeDisplayName = rawName.replace(/[^\w.\-\s()]/g, '').trim() || `gambar.${normalizedType.toLowerCase()}`;
    const bytes = Number(body.bytes || 0);

    const asset = {
      id: `media-${crypto.randomUUID()}`,
      name: safeDisplayName,
      url: secureUrl,
      publicId: publicId || undefined,
      provider: 'cloudinary',
      type: normalizedType,
      sizeLabel: bytes > 0 ? formatBytes(bytes) : undefined,
      addedAt: Date.now(),
    };

    cmsDb.media.unshift(asset);
    saveCmsDb();
    return c.json({ asset }, 201);
  });

  app.get('/api/media', requireAuth, (c) => {
    const q = String(c.req.query('q') || '').trim().toLowerCase();
    const typeFilter = String(c.req.query('type') || '').trim().toUpperCase();

    const filtered = cmsDb.media.filter((m) => {
      if (m.deletedAt) return false;
      if (typeFilter && typeFilter !== 'ALL' && String(m.type || '').toUpperCase() !== typeFilter) {
        return false;
      }
      if (q && !String(m.name || '').toLowerCase().includes(q)) return false;
      return true;
    });

    const paged = paginateItems(filtered, c);
    return jsonWithEtag(c, {
      assets: paged.items,
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
    });
  });

  app.post('/api/media/upload', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const retryAfter = consumeUploadRateLimit(auth.user.id);
    if (retryAfter > 0) {
      c.header('Retry-After', String(retryAfter));
      return c.json(
        { error: `Terlalu banyak unggahan dalam waktu singkat. Coba lagi dalam ${retryAfter} detik.` },
        429,
      );
    }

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
        { error: 'Format gambar tidak didukung. Gunakan JPEG, PNG, WEBP, atau GIF.' },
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

    const fileBuf = Buffer.from(arrayBuf);
    const detected = detectImageSignature(fileBuf);
    if (!detected) {
      return c.json(
        { error: 'Isi file bukan gambar JPEG, PNG, WEBP, atau GIF yang valid.' },
        400,
      );
    }

    const rawName = path.basename(String(file.name || `gambar${detected.ext}`));
    const safeDisplayName = rawName.replace(/[^\w.\-\s()]/g, '').trim() || `gambar${detected.ext}`;
    const storedName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${detected.ext}`;
    const targetPath = path.join(uploadsDir, storedName);

    try {
      fs.writeFileSync(targetPath, fileBuf);
    } catch (err) {
      console.error('[media-upload-write-error]', err);
      return c.json({ error: 'Gagal menyimpan file gambar di server.' }, 500);
    }

    const asset = {
      id: `media-${crypto.randomUUID()}`,
      name: safeDisplayName,
      url: `/api/media/files/${storedName}`,
      storedName,
      provider: 'local',
      type: detected.type,
      sizeLabel: formatBytes(arrayBuf.byteLength),
      addedAt: Date.now(),
    };

    cmsDb.media.unshift(asset);
    try {
      saveCmsDb();
    } catch (err) {
      cmsDb.media = cmsDb.media.filter((m) => m.id !== asset.id);
      try {
        if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
      } catch {
        // ignore cleanup error
      }
      return c.json(
        { error: err instanceof Error ? err.message : 'Gagal menyimpan metadata gambar.' },
        500,
      );
    }

    return c.json({ asset }, 201);
  });

  app.get('/api/media/files/:filename', (c) => {
    const filename = c.req.param('filename');
    if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return c.json({ error: 'Nama file tidak valid.' }, 400);
    }

    const resolvedBase = path.resolve(uploadsDir);
    const fullPath = path.resolve(uploadsDir, filename);
    if (!fullPath.startsWith(`${resolvedBase}${path.sep}`)) {
      return c.json({ error: 'Nama file tidak valid.' }, 400);
    }
    if (!fs.existsSync(fullPath)) {
      return c.json({ error: 'File tidak ditemukan.' }, 404);
    }

    const ext = path.extname(filename).toLowerCase();
    const isSvg = ext === '.svg';
    const contentType = isSvg ? 'application/octet-stream' : EXT_TO_MIME[ext] || 'application/octet-stream';
    const data = fs.readFileSync(fullPath);

    return new Response(data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        ...(isSvg ? { 'Content-Disposition': `attachment; filename="${filename}"` } : {}),
      },
    });
  });

  app.patch('/api/media/:id', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin mengubah media.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.media.find((m) => m.id === id && !m.deletedAt);
    if (!target) {
      return c.json({ error: 'Media tidak ditemukan.' }, 404);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;
    const nextName = String(body.name || '')
      .replace(/[^\w.\-\s()]/g, '')
      .trim()
      .slice(0, 120);
    if (nextName.length < 2) {
      return c.json({ error: 'Nama file media harus terdiri dari minimal 2 karakter.' }, 400);
    }

    const updated = { ...target, name: nextName };
    cmsDb.media = cmsDb.media.map((m) => (m.id === id ? updated : m));
    saveCmsDb();
    return c.json({ asset: updated });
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

  // --- POSTS CRUD + LIGHT PROJECTION + SERVER PAGINATION + RBAC ---
  app.get('/api/posts', requireAuth, (c) => {
    const q = String(c.req.query('q') || '').trim().toLowerCase();
    const status = String(c.req.query('status') || '').trim();
    const tag = String(c.req.query('tag') || '').trim().toLowerCase();
    const includeContent = c.req.query('includeContent') === '1';

    const activePosts = cmsDb.posts.filter((p) => !p.deletedAt);
    const counts = {
      all: activePosts.length,
      drafts: activePosts.filter((p) => p.status === 'Draft').length,
      scheduled: activePosts.filter((p) => p.status === 'Scheduled').length,
      published: activePosts.filter((p) => p.status === 'Published').length,
    };

    const filtered = activePosts.filter((p) => {
      if (status && status !== 'ALL' && p.status !== status) return false;
      if (tag && tag !== 'all' && String(p.tag || '').toLowerCase() !== tag) return false;
      if (q) {
        const hay = `${p.title} ${p.tag} ${p.excerpt} ${p.author}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const paged = paginateItems(filtered, c);
    const projected = includeContent ? paged.items : paged.items.map(stripPostContent);

    return jsonWithEtag(c, {
      posts: projected,
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
      counts,
    });
  });

  app.get('/api/posts/:id', requireAuth, (c) => {
    const id = c.req.param('id');
    const post = cmsDb.posts.find((p) => !p.deletedAt && (p.id === id || p.slug === id));
    if (!post) {
      return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
    }
    return c.json({ post });
  });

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

  function isValidOptionalEmail(raw) {
    const val = String(raw || '').trim();
    if (!val) return true;
    return val.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val);
  }

  app.post('/api/posts', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;

    const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
    if (rawTitle.length > 180) {
      return c.json({ error: 'Judul artikel maksimal 180 karakter.' }, 400);
    }
    const title = rawTitle || 'Tanpa Judul';
    if (body.seo && typeof body.seo === 'object' && !isValidOptionalHttpUrl(body.seo.canonicalUrl)) {
      return c.json({ error: 'Canonical URL harus diawali dengan http:// atau https://.' }, 400);
    }
    if (typeof body.featuredImage === 'string' && !isValidSafeAssetUrl(body.featuredImage)) {
      return c.json({ error: 'URL gambar unggulan tidak valid.' }, 400);
    }

    const content = sanitizeRichHtml(typeof body.content === 'string' ? body.content : '');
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
    const existing = cmsDb.posts.find((p) => p.id === id && !p.deletedAt);
    if (!existing) {
      return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
    }

    if (role === 'Author' && (!existing.authorId || existing.authorId !== auth.user.id)) {
      return c.json({ error: 'Penulis hanya dapat mengubah postingan miliknya sendiri.' }, 403);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;

    let nextTitle = existing.title;
    if (body.title !== undefined) {
      const trimmedTitle = String(body.title || '').trim();
      if (trimmedTitle.length < 2 || trimmedTitle.length > 180) {
        return c.json({ error: 'Judul artikel harus terdiri dari 2 hingga 180 karakter.' }, 400);
      }
      nextTitle = trimmedTitle;
    }

    if (body.seo && typeof body.seo === 'object' && !isValidOptionalHttpUrl(body.seo.canonicalUrl)) {
      return c.json({ error: 'Canonical URL harus diawali dengan http:// atau https://.' }, 400);
    }
    if (typeof body.featuredImage === 'string' && !isValidSafeAssetUrl(body.featuredImage)) {
      return c.json({ error: 'URL gambar unggulan tidak valid.' }, 400);
    }

    const nextContent =
      typeof body.content === 'string' ? sanitizeRichHtml(body.content) : existing.content ?? '';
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

    if (role === 'Author' && (!existing.authorId || existing.authorId !== auth.user.id)) {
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
          return Boolean(p.authorId && p.authorId === auth.user.id);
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

    const trashedOrders = canManageEditorial
      ? cmsDb.orders
          .filter((o) => Boolean(o.deletedAt))
          .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
      : [];

    const trashedServices = canManageEditorial
      ? cmsDb.services
          .filter((s) => Boolean(s.deletedAt))
          .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
      : [];

    return c.json({
      posts: trashedPosts,
      orders: trashedOrders,
      services: trashedServices,
      media: trashedMedia,
      tags: trashedTags,
    });
  });

  app.post('/api/trash/posts/:id/restore', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    const id = c.req.param('id');
    const existing = cmsDb.posts.find((p) => p.id === id && p.deletedAt);
    if (!existing) {
      return c.json({ error: 'Postingan di tempat sampah tidak ditemukan.' }, 404);
    }
    if (role === 'Author' && (!existing.authorId || existing.authorId !== auth.user.id)) {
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
    if (role === 'Author' && (!existing.authorId || existing.authorId !== auth.user.id)) {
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

  app.delete('/api/trash/media/:id', requireAuth, requireCsrf, async (c) => {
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

    if (target.publicId) {
      await destroyCloudinaryAsset(target.publicId, process.env).catch((err) => {
        console.warn('[cloudinary-destroy-warn]', err?.message || err);
      });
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

  app.post('/api/trash/orders/:id/restore', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin memulihkan pesanan.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.orders.find((o) => o.id === id && o.deletedAt);
    if (!target) {
      return c.json({ error: 'Pesanan di tempat sampah tidak ditemukan.' }, 404);
    }

    delete target.deletedAt;
    saveCmsDb();
    return c.json({ ok: true, order: target });
  });

  app.delete('/api/trash/orders/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin menghapus permanen pesanan.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.orders.find((o) => o.id === id && o.deletedAt);
    if (!target) {
      return c.json({ error: 'Pesanan di tempat sampah tidak ditemukan.' }, 404);
    }

    cmsDb.orders = cmsDb.orders.filter((o) => o.id !== id);
    saveCmsDb();
    return c.json({ ok: true });
  });

  app.post('/api/trash/services/:id/restore', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin memulihkan produk / jasa.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.services.find((s) => s.id === id && s.deletedAt);
    if (!target) {
      return c.json({ error: 'Produk / jasa di tempat sampah tidak ditemukan.' }, 404);
    }

    delete target.deletedAt;
    saveCmsDb();
    return c.json({ ok: true, service: target });
  });

  app.delete('/api/trash/services/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin menghapus permanen produk / jasa.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.services.find((s) => s.id === id && s.deletedAt);
    if (!target) {
      return c.json({ error: 'Produk / jasa di tempat sampah tidak ditemukan.' }, 404);
    }

    cmsDb.services = cmsDb.services.filter((s) => s.id !== id);
    saveCmsDb();
    return c.json({ ok: true });
  });

  app.delete('/api/trash/empty', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);

    if (role === 'Author') {
      cmsDb.posts = cmsDb.posts.filter(
        (p) => !(p.deletedAt && p.authorId && p.authorId === auth.user.id),
      );
      saveCmsDb();
      return c.json({ ok: true });
    }

    const trashedMedia = cmsDb.media.filter((m) => Boolean(m.deletedAt));
    await Promise.all(
      trashedMedia
        .filter((m) => Boolean(m.publicId))
        .map((m) =>
          destroyCloudinaryAsset(m.publicId, process.env).catch((err) => {
            console.warn('[cloudinary-destroy-warn]', err?.message || err);
          }),
        ),
    );
    trashedMedia.forEach(removePhysicalUpload);
    cmsDb.media = cmsDb.media.filter((m) => !m.deletedAt);
    cmsDb.posts = cmsDb.posts.filter((p) => !p.deletedAt);
    cmsDb.orders = cmsDb.orders.filter((o) => !o.deletedAt);
    cmsDb.services = cmsDb.services.filter((s) => !s.deletedAt);
    cmsDb.tags = cmsDb.tags.filter((t) => !t.deletedAt);
    saveCmsDb();
    return c.json({ ok: true });
  });

  // --- SERVICES CATALOG (KATALOG JASA) CRUD + MOVE TO TRASH ---
  const VALID_SERVICE_CATEGORIES = ['Website', 'Desain UI/UX', 'Branding', 'Maintenance'];

  app.get('/api/services', requireAuth, (c) => {
    const q = String(c.req.query('q') || '').trim().toLowerCase();
    const category = String(c.req.query('category') || '').trim();
    const activeOnly = c.req.query('active') === '1';

    const filtered = cmsDb.services.filter((s) => {
      if (s.deletedAt) return false;
      if (activeOnly && !s.active) return false;
      if (category && category !== 'ALL' && s.category !== category) return false;
      if (q && !`${s.name} ${s.category} ${s.deliverables} ${s.description}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const paged = paginateItems(filtered, c);
    return jsonWithEtag(c, {
      services: paged.items,
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
    });
  });

  app.post('/api/services', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin mengelola katalog produk / jasa.' }, 403);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;
    const name = String(body.name || '').trim();
    if (name.length < 2 || name.length > 120) {
      return c.json({ error: 'Nama produk / jasa harus terdiri dari 2 hingga 120 karakter.' }, 400);
    }

    const category = VALID_SERVICE_CATEGORIES.includes(body.category)
      ? body.category
      : 'Website';
    const price = Math.max(0, Math.round(Number(body.price) || 0));
    const estimatedDays = Math.min(365, Math.max(1, Math.round(Number(body.estimatedDays) || 7)));
    const revisionLimit = Math.min(20, Math.max(0, Math.round(Number(body.revisionLimit ?? 2))));
    const deliverables = String(body.deliverables || '').trim().slice(0, 400);
    const description = String(body.description || '').trim().slice(0, 400);
    const now = new Date();

    const service = {
      id: `svc-${crypto.randomUUID()}`,
      name,
      category,
      price,
      estimatedDays,
      revisionLimit,
      deliverables: deliverables || 'Konsultasi brief, pengerjaan profesional, dan serah terima file final.',
      description: description || 'Produk / jasa profesional sesuai kebutuhan bisnis Anda.',
      active: body.active !== false,
      updatedAt: formatDateId(now),
      updatedAtIso: now.toISOString(),
    };

    cmsDb.services.unshift(service);
    saveCmsDb();
    return c.json({ service }, 201);
  });

  app.patch('/api/services/:id', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin mengubah produk / jasa.' }, 403);
    }

    const id = c.req.param('id');
    const existing = cmsDb.services.find((s) => s.id === id && !s.deletedAt);
    if (!existing) {
      return c.json({ error: 'Produk / jasa tidak ditemukan.' }, 404);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;

    const nextName = typeof body.name === 'string' ? body.name.trim() : existing.name;
    if (nextName.length < 2 || nextName.length > 120) {
      return c.json({ error: 'Nama produk / jasa harus terdiri dari 2 hingga 120 karakter.' }, 400);
    }

    const now = new Date();
    const updated = {
      ...existing,
      name: nextName,
      category: VALID_SERVICE_CATEGORIES.includes(body.category)
        ? body.category
        : existing.category,
      price:
        body.price !== undefined
          ? Math.max(0, Math.round(Number(body.price) || 0))
          : existing.price,
      estimatedDays:
        body.estimatedDays !== undefined
          ? Math.min(365, Math.max(1, Math.round(Number(body.estimatedDays) || 7)))
          : existing.estimatedDays,
      revisionLimit:
        body.revisionLimit !== undefined
          ? Math.min(20, Math.max(0, Math.round(Number(body.revisionLimit) || 0)))
          : existing.revisionLimit,
      deliverables:
        typeof body.deliverables === 'string'
          ? body.deliverables.trim().slice(0, 400)
          : existing.deliverables,
      description:
        typeof body.description === 'string'
          ? body.description.trim().slice(0, 400)
          : existing.description,
      active: typeof body.active === 'boolean' ? body.active : existing.active,
      updatedAt: formatDateId(now),
      updatedAtIso: now.toISOString(),
    };

    cmsDb.services = cmsDb.services.map((s) => (s.id === id ? updated : s));
    saveCmsDb();
    return c.json({ service: updated });
  });

  app.delete('/api/services/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin memindahkan produk / jasa ke sampah.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.services.find((s) => s.id === id && !s.deletedAt);
    if (!target) {
      return c.json({ error: 'Produk / jasa tidak ditemukan.' }, 404);
    }

    target.deletedAt = new Date().toISOString();
    saveCmsDb();
    return c.json({ ok: true, service: target });
  });

  // --- CLIENT ORDERS & TRANSACTIONS (PESANAN & TRANSAKSI) CRUD + MOVE TO TRASH ---
  const VALID_PROJECT_STATUSES = ['Pending', 'InProgress', 'Revision', 'Completed', 'Cancelled'];
  const VALID_PAYMENT_STATUSES = ['Unpaid', 'DP', 'Paid'];
  const VALID_PAYMENT_TERMS = ['DP 50%', 'Lunas di Awal', 'Tempo NET 14', 'Tempo NET 30'];
  const VALID_PAYMENT_METHODS = ['Transfer Bank', 'QRIS', 'E-Wallet'];

  function generateNextInvoiceNumber() {
    const year = new Date().getFullYear();
    const rawPrefix = String(cmsDb.settings?.invoice?.invoicePrefix || 'INV')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 12);
    const prefix = rawPrefix || 'INV';
    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let maxSeq = 0;
    const pattern = new RegExp(`^${escapedPrefix}-${year}-(\\d+)$`, 'i');
    for (const o of cmsDb.orders) {
      const m = String(o.invoiceNumber || '').match(pattern);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
    return `${prefix}-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
  }

  function sanitizeWhatsapp(raw) {
    const digits = String(raw || '').replace(/\D+/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    return digits.slice(0, 18);
  }

  function computePaymentFields({ totalAmount, paidAmount, paymentStatus, prevPaid, prevStatus }) {
    const total = Math.max(0, Math.round(Number(totalAmount) || 0));
    let paid = Math.max(0, Math.min(total, Math.round(Number(paidAmount) || 0)));
    let status = VALID_PAYMENT_STATUSES.includes(paymentStatus) ? paymentStatus : null;

    if (status && status !== prevStatus && paid === prevPaid) {
      if (status === 'Paid') paid = total;
      else if (status === 'Unpaid') paid = 0;
      else if (status === 'DP' && (paid === 0 || paid >= total)) {
        paid = Math.round(total * 0.5);
      }
    } else if (!status || paid !== prevPaid) {
      if (total > 0 && paid >= total) status = 'Paid';
      else if (paid > 0) status = 'DP';
      else status = 'Unpaid';
    }

    return { totalAmount: total, paidAmount: paid, paymentStatus: status };
  }

  app.get('/api/orders', requireAuth, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin melihat daftar pesanan.' }, 403);
    }

    const q = String(c.req.query('q') || '').trim().toLowerCase();
    const status = String(c.req.query('status') || '').trim();
    const paymentStatus = String(c.req.query('paymentStatus') || '').trim();

    const activeOrders = cmsDb.orders.filter((o) => !o.deletedAt);
    const counts = {
      all: activeOrders.length,
      Pending: activeOrders.filter((o) => o.projectStatus === 'Pending').length,
      InProgress: activeOrders.filter((o) => o.projectStatus === 'InProgress').length,
      Revision: activeOrders.filter((o) => o.projectStatus === 'Revision').length,
      Completed: activeOrders.filter((o) => o.projectStatus === 'Completed').length,
      Cancelled: activeOrders.filter((o) => o.projectStatus === 'Cancelled').length,
    };

    const summary = activeOrders.reduce(
      (acc, o) => {
        if (o.projectStatus !== 'Cancelled') {
          acc.totalRevenue += Number(o.paidAmount || 0);
          acc.totalReceivable += Math.max(0, Number(o.totalAmount || 0) - Number(o.paidAmount || 0));
        }
        if (['Pending', 'InProgress', 'Revision'].includes(o.projectStatus)) {
          acc.activeProjects += 1;
        }
        return acc;
      },
      { totalRevenue: 0, totalReceivable: 0, activeProjects: 0 },
    );

    const filtered = activeOrders.filter((o) => {
      if (status && status !== 'ALL' && o.projectStatus !== status) return false;
      if (paymentStatus && paymentStatus !== 'ALL' && o.paymentStatus !== paymentStatus) return false;
      if (q) {
        const itemsText = Array.isArray(o.items)
          ? o.items.map((it) => `${it.name || ''} ${it.notes || ''}`).join(' ')
          : '';
        const hay = `${o.invoiceNumber} ${o.poNumber || ''} ${o.clientName} ${o.clientCompany || ''} ${o.serviceName} ${itemsText} ${o.clientEmail || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const paged = paginateItems(filtered, c);
    return jsonWithEtag(c, {
      orders: paged.items,
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
      counts,
      summary,
    });
  });

  function sanitizeOrderItems(rawItems) {
    if (!Array.isArray(rawItems)) return null;
    const out = [];
    for (let i = 0; i < Math.min(rawItems.length, 30); i += 1) {
      const entry = rawItems[i];
      if (!entry || typeof entry !== 'object') continue;
      const linked = entry.serviceId
        ? cmsDb.services.find((s) => s.id === entry.serviceId && !s.deletedAt)
        : null;
      const name = String(entry.name || linked?.name || '').trim().slice(0, 140);
      if (name.length < 2) continue;
      const qty = Math.min(99, Math.max(1, Math.round(Number(entry.qty) || 1)));
      const unitPrice = Math.min(
        10_000_000_000,
        Math.max(0, Math.round(Number(entry.unitPrice ?? linked?.price ?? 0) || 0)),
      );
      const category = String(entry.category || linked?.category || '').trim().slice(0, 60);
      const notes = String(entry.notes || '').trim().slice(0, 300);
      out.push({
        id: String(entry.id || `item-${i + 1}`).slice(0, 64),
        ...(linked?.id ? { serviceId: linked.id } : {}),
        name,
        ...(category ? { category } : {}),
        qty,
        unitPrice,
        ...(notes ? { notes } : {}),
      });
    }
    return out;
  }

  app.post('/api/orders', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin membuat pesanan.' }, 403);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;
    const clientName = String(body.clientName || '').trim();
    if (clientName.length < 2 || clientName.length > 100) {
      return c.json({ error: 'Nama klien harus terdiri dari 2 hingga 100 karakter.' }, 400);
    }
    if (!isValidOptionalEmail(body.clientEmail)) {
      return c.json({ error: 'Format email klien tidak valid.' }, 400);
    }
    if (!isValidOptionalHttpUrl(body.previewUrl)) {
      return c.json({ error: 'Tautan Figma / Staging harus diawali dengan http:// atau https://.' }, 400);
    }

    const sanitizedItems = sanitizeOrderItems(body.items);
    const linkedService = body.serviceId
      ? cmsDb.services.find((s) => s.id === body.serviceId && !s.deletedAt)
      : null;

    let finalItems = sanitizedItems && sanitizedItems.length > 0 ? sanitizedItems : null;
    const primaryServiceName = finalItems
      ? finalItems[0].name
      : String(body.serviceName || '').trim() || linkedService?.name || '';
    if (primaryServiceName.length < 2) {
      return c.json({ error: 'Pilih minimal 1 item katalog atau isi nama produk / jasa pesanan.' }, 400);
    }

    const itemsSubtotal = finalItems
      ? finalItems.reduce((sum, item) => sum + item.qty * item.unitPrice, 0)
      : null;
    const rawTotal =
      body.totalAmount !== undefined && body.totalAmount !== null
        ? body.totalAmount
        : itemsSubtotal ?? linkedService?.price ?? 0;

    const payment = computePaymentFields({
      totalAmount: rawTotal,
      paidAmount: body.paidAmount ?? 0,
      paymentStatus: body.paymentStatus,
      prevPaid: -1,
      prevStatus: '',
    });

    if (!finalItems) {
      finalItems = [
        {
          id: 'item-1',
          ...(linkedService?.id ? { serviceId: linkedService.id } : {}),
          name: primaryServiceName.slice(0, 140),
          ...(linkedService?.category ? { category: linkedService.category } : {}),
          qty: 1,
          unitPrice: payment.totalAmount,
        },
      ];
    }

    const primaryServiceId = finalItems[0]?.serviceId || linkedService?.id || undefined;
    const primaryLinked = primaryServiceId
      ? cmsDb.services.find((s) => s.id === primaryServiceId && !s.deletedAt)
      : null;

    const projectStatus = VALID_PROJECT_STATUSES.includes(body.projectStatus)
      ? body.projectStatus
      : 'Pending';
    const paymentTerms = VALID_PAYMENT_TERMS.includes(body.paymentTerms)
      ? body.paymentTerms
      : 'DP 50%';
    const paymentMethod = VALID_PAYMENT_METHODS.includes(body.paymentMethod)
      ? body.paymentMethod
      : 'Transfer Bank';
    const revisionLimit = Math.min(
      20,
      Math.max(0, Math.round(Number(body.revisionLimit ?? primaryLinked?.revisionLimit ?? 2))),
    );
    const revisionUsed = Math.min(
      revisionLimit,
      Math.max(0, Math.round(Number(body.revisionUsed ?? 0))),
    );

    const now = new Date();
    const order = {
      id: `ord-${crypto.randomUUID()}`,
      invoiceNumber: generateNextInvoiceNumber(),
      poNumber: String(body.poNumber || '').trim().slice(0, 60),
      clientName,
      clientCompany: String(body.clientCompany || '').trim().slice(0, 120),
      clientEmail: String(body.clientEmail || '').trim().slice(0, 120),
      clientWhatsapp: sanitizeWhatsapp(body.clientWhatsapp),
      serviceId: primaryServiceId,
      serviceName: primaryServiceName.slice(0, 140),
      items: finalItems,
      brief: String(body.brief || '').trim().slice(0, 1000),
      totalAmount: payment.totalAmount,
      paidAmount: payment.paidAmount,
      paymentStatus: payment.paymentStatus,
      paymentTerms,
      paymentMethod,
      projectStatus,
      revisionUsed,
      revisionLimit,
      previewUrl: String(body.previewUrl || '').trim().slice(0, 300),
      deadline: String(body.deadline || '').trim().slice(0, 20),
      createdAt: formatDateId(now),
      updatedAt: formatDateId(now),
      updatedAtIso: now.toISOString(),
    };

    cmsDb.orders.unshift(order);
    saveCmsDb();
    return c.json({ order }, 201);
  });

  app.patch('/api/orders/:id', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin mengubah pesanan.' }, 403);
    }

    const id = c.req.param('id');
    const existing = cmsDb.orders.find((o) => o.id === id && !o.deletedAt);
    if (!existing) {
      return c.json({ error: 'Pesanan tidak ditemukan.' }, 404);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;

    const nextClientName =
      typeof body.clientName === 'string' ? body.clientName.trim() : existing.clientName;
    if (nextClientName.length < 2 || nextClientName.length > 100) {
      return c.json({ error: 'Nama klien harus terdiri dari 2 hingga 100 karakter.' }, 400);
    }
    if (body.clientEmail !== undefined && !isValidOptionalEmail(body.clientEmail)) {
      return c.json({ error: 'Format email klien tidak valid.' }, 400);
    }
    if (body.previewUrl !== undefined && !isValidOptionalHttpUrl(body.previewUrl)) {
      return c.json({ error: 'Tautan Figma / Staging harus diawali dengan http:// atau https://.' }, 400);
    }

    let nextItems = existing.items;
    if (body.items !== undefined) {
      const sanitized = sanitizeOrderItems(body.items);
      if (!sanitized || sanitized.length === 0) {
        return c.json({ error: 'Pesanan harus memiliki minimal 1 produk / jasa.' }, 400);
      }
      nextItems = sanitized;
    }

    const nextServiceName =
      body.items !== undefined && nextItems && nextItems.length > 0
        ? nextItems[0].name
        : typeof body.serviceName === 'string'
          ? body.serviceName.trim()
          : existing.serviceName;
    if (nextServiceName.length < 2) {
      return c.json({ error: 'Nama produk / jasa pesanan tidak boleh kosong.' }, 400);
    }

    const nextServiceId =
      body.items !== undefined && nextItems && nextItems.length > 0
        ? nextItems[0].serviceId || undefined
        : body.serviceId !== undefined
          ? body.serviceId || undefined
          : existing.serviceId;

    const computedItemsTotal =
      body.items !== undefined && nextItems && nextItems.length > 0
        ? nextItems.reduce((sum, item) => sum + item.qty * item.unitPrice, 0)
        : undefined;

    const payment = computePaymentFields({
      totalAmount:
        body.totalAmount !== undefined
          ? body.totalAmount
          : computedItemsTotal !== undefined
            ? computedItemsTotal
            : existing.totalAmount,
      paidAmount: body.paidAmount !== undefined ? body.paidAmount : existing.paidAmount,
      paymentStatus: body.paymentStatus ?? existing.paymentStatus,
      prevPaid: existing.paidAmount,
      prevStatus: existing.paymentStatus,
    });

    const nextRevisionLimit =
      body.revisionLimit !== undefined
        ? Math.min(20, Math.max(0, Math.round(Number(body.revisionLimit) || 0)))
        : existing.revisionLimit;
    const nextRevisionUsed =
      body.revisionUsed !== undefined
        ? Math.min(nextRevisionLimit, Math.max(0, Math.round(Number(body.revisionUsed) || 0)))
        : Math.min(nextRevisionLimit, existing.revisionUsed);

    const now = new Date();
    const updated = {
      ...existing,
      poNumber:
        typeof body.poNumber === 'string' ? body.poNumber.trim().slice(0, 60) : existing.poNumber,
      clientName: nextClientName,
      clientCompany:
        typeof body.clientCompany === 'string'
          ? body.clientCompany.trim().slice(0, 120)
          : existing.clientCompany,
      clientEmail:
        typeof body.clientEmail === 'string'
          ? body.clientEmail.trim().slice(0, 120)
          : existing.clientEmail,
      clientWhatsapp:
        typeof body.clientWhatsapp === 'string'
          ? sanitizeWhatsapp(body.clientWhatsapp)
          : existing.clientWhatsapp,
      serviceId: nextServiceId,
      serviceName: nextServiceName.slice(0, 140),
      ...(nextItems ? { items: nextItems } : {}),
      brief: typeof body.brief === 'string' ? body.brief.trim().slice(0, 1000) : existing.brief,
      totalAmount: payment.totalAmount,
      paidAmount: payment.paidAmount,
      paymentStatus: payment.paymentStatus,
      paymentTerms: VALID_PAYMENT_TERMS.includes(body.paymentTerms)
        ? body.paymentTerms
        : existing.paymentTerms,
      paymentMethod: VALID_PAYMENT_METHODS.includes(body.paymentMethod)
        ? body.paymentMethod
        : existing.paymentMethod,
      projectStatus: VALID_PROJECT_STATUSES.includes(body.projectStatus)
        ? body.projectStatus
        : existing.projectStatus,
      revisionUsed: nextRevisionUsed,
      revisionLimit: nextRevisionLimit,
      previewUrl:
        typeof body.previewUrl === 'string'
          ? body.previewUrl.trim().slice(0, 300)
          : existing.previewUrl,
      deadline:
        typeof body.deadline === 'string' ? body.deadline.trim().slice(0, 20) : existing.deadline,
      updatedAt: formatDateId(now),
      updatedAtIso: now.toISOString(),
    };

    cmsDb.orders = cmsDb.orders.map((o) => (o.id === id ? updated : o));
    saveCmsDb();
    return c.json({ order: updated });
  });

  app.delete('/api/orders/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin memindahkan pesanan ke sampah.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.orders.find((o) => o.id === id && !o.deletedAt);
    if (!target) {
      return c.json({ error: 'Pesanan tidak ditemukan.' }, 404);
    }

    target.deletedAt = new Date().toISOString();
    saveCmsDb();
    return c.json({ ok: true, order: target });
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
    const q = String(c.req.query('q') || '').trim().toLowerCase();
    const filtered = cmsDb.tags.filter((t) => {
      if (t.deletedAt) return false;
      if (q && !`${t.name} ${t.slug} ${t.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const paged = paginateItems(filtered, c);
    return jsonWithEtag(c, {
      tags: paged.items,
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
    });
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

  // --- REAL PUBLIC SEO & AI CRAWLER ENDPOINTS (EDGE-CACHEABLE) ---
  const PUBLIC_EDGE_CACHE = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400';

  app.get('/api/posts/:slug/schema.json', (c) => {
    const slug = c.req.param('slug');
    const post = cmsDb.posts.find(
      (p) => !p.deletedAt && p.status === 'Published' && !p.seo?.noIndex && (p.slug === slug || p.id === slug),
    );
    if (!post) {
      return c.json({ error: 'Postingan tidak ditemukan.' }, 404);
    }
    return new Response(JSON.stringify(buildBlogPostingJsonLd(post), null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/ld+json; charset=utf-8',
        'Cache-Control': PUBLIC_EDGE_CACHE,
      },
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
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': PUBLIC_EDGE_CACHE,
      },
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
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': PUBLIC_EDGE_CACHE,
      },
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
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': PUBLIC_EDGE_CACHE,
      },
    });
  });

  // --- APP SETTINGS (INVOICE & CLOUDFLARE D1 BACKUP) ---
  function buildSettingsPayload() {
    const settings = mergeAppSettings(cmsDb.settings);

    const activePosts = cmsDb.posts.filter((p) => !p.deletedAt);
    const activeServices = cmsDb.services.filter((s) => !s.deletedAt);
    const activeOrders = cmsDb.orders.filter((o) => !o.deletedAt);
    const activeTags = cmsDb.tags.filter((t) => !t.deletedAt);
    const activeMedia = cmsDb.media.filter((m) => !m.deletedAt);
    const trashTotal =
      cmsDb.posts.filter((p) => p.deletedAt).length +
      cmsDb.services.filter((s) => s.deletedAt).length +
      cmsDb.orders.filter((o) => o.deletedAt).length +
      cmsDb.tags.filter((t) => t.deletedAt).length +
      cmsDb.media.filter((m) => m.deletedAt).length;

    return {
      settings: {
        invoice: settings.invoice,
        cloudflare: settings.cloudflare,
      },
      stats: {
        posts: activePosts.length,
        services: activeServices.length,
        orders: activeOrders.length,
        tags: activeTags.length,
        mediaTotal: activeMedia.length,
        trashTotal,
      },
    };
  }

  function sqlValue(val) {
    if (val === null || val === undefined) return 'NULL';
    if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '0';
    if (typeof val === 'boolean') return val ? '1' : '0';
    return `'${String(val).replace(/'/g, "''")}'`;
  }

  function buildCloudflareD1SqlDump(includeTrash) {
    const nowIso = new Date().toISOString();
    const dbName = cmsDb.settings?.cloudflare?.databaseName || 'mydashboard-db';
    const posts = includeTrash ? cmsDb.posts : cmsDb.posts.filter((p) => !p.deletedAt);
    const services = includeTrash ? cmsDb.services : cmsDb.services.filter((s) => !s.deletedAt);
    const orders = includeTrash ? cmsDb.orders : cmsDb.orders.filter((o) => !o.deletedAt);
    const tags = includeTrash ? cmsDb.tags : cmsDb.tags.filter((t) => !t.deletedAt);
    const media = includeTrash ? cmsDb.media : cmsDb.media.filter((m) => !m.deletedAt);

    const out = [
      `-- MyDashboard Cloudflare D1 SQL Backup`,
      `-- Database: ${dbName}`,
      `-- Exported At: ${nowIso}`,
      `-- Apply: wrangler d1 execute ${dbName} --remote --file=./mydashboard-d1-backup.sql`,
      '',
      'PRAGMA foreign_keys = OFF;',
      '',
    ];

    for (const t of tags) {
      out.push(
        `INSERT OR REPLACE INTO tags (id, name, slug, description, color, deleted_at) VALUES (${[
          t.id,
          t.name,
          t.slug,
          t.description || '',
          t.color || '#6366f1',
          t.deletedAt || null,
        ]
          .map(sqlValue)
          .join(', ')});`,
      );
    }
    if (tags.length) out.push('');

    for (const s of services) {
      out.push(
        `INSERT OR REPLACE INTO services (id, name, category, price, estimated_days, revision_limit, deliverables, description, active, updated_at, updated_at_iso, deleted_at) VALUES (${[
          s.id,
          s.name,
          s.category,
          Number(s.price || 0),
          Number(s.estimatedDays || 7),
          Number(s.revisionLimit ?? 2),
          s.deliverables || '',
          s.description || '',
          s.active === false ? 0 : 1,
          s.updatedAt || formatDateId(),
          s.updatedAtIso || nowIso,
          s.deletedAt || null,
        ]
          .map(sqlValue)
          .join(', ')});`,
      );
    }
    if (services.length) out.push('');

    for (const o of orders) {
      out.push(
        `INSERT OR REPLACE INTO orders (id, invoice_number, po_number, client_name, client_company, client_email, client_whatsapp, service_id, service_name, items_json, brief, total_amount, paid_amount, payment_status, payment_terms, payment_method, project_status, revision_used, revision_limit, preview_url, deadline, created_at, updated_at, updated_at_iso, deleted_at) VALUES (${[
          o.id,
          o.invoiceNumber,
          o.poNumber || '',
          o.clientName,
          o.clientCompany || '',
          o.clientEmail || '',
          o.clientWhatsapp || '',
          o.serviceId || null,
          o.serviceName,
          JSON.stringify(Array.isArray(o.items) ? o.items : []),
          o.brief || '',
          Number(o.totalAmount || 0),
          Number(o.paidAmount || 0),
          o.paymentStatus || 'Unpaid',
          o.paymentTerms || 'DP 50%',
          o.paymentMethod || 'Transfer Bank',
          o.projectStatus || 'Pending',
          Number(o.revisionUsed || 0),
          Number(o.revisionLimit ?? 2),
          o.previewUrl || '',
          o.deadline || '',
          o.createdAt || formatDateId(),
          o.updatedAt || formatDateId(),
          o.updatedAtIso || nowIso,
          o.deletedAt || null,
        ]
          .map(sqlValue)
          .join(', ')});`,
      );
    }
    if (orders.length) out.push('');

    for (const p of posts) {
      out.push(
        `INSERT OR REPLACE INTO posts (id, title, slug, excerpt, content, featured_image, featured_image_alt, tag, status, author, author_id, views, scheduled_at, seo_json, updated_at, updated_at_iso, deleted_at) VALUES (${[
          p.id,
          p.title,
          p.slug || slugify(p.title) || p.id,
          p.excerpt || '',
          p.content || '',
          p.featuredImage || null,
          p.featuredImageAlt || null,
          p.tag || 'Engineering',
          p.status || 'Draft',
          p.author || 'Admin',
          p.authorId || null,
          Number(p.views || 0),
          p.scheduledAt || null,
          JSON.stringify(p.seo || {}),
          p.updatedAt || formatDateId(),
          p.updatedAtIso || nowIso,
          p.deletedAt || null,
        ]
          .map(sqlValue)
          .join(', ')});`,
      );
    }
    if (posts.length) out.push('');

    for (const m of media) {
      out.push(
        `INSERT OR REPLACE INTO media (id, name, url, public_id, provider, type, size_label, added_at, deleted_at) VALUES (${[
          m.id,
          m.name,
          m.url,
          m.publicId || null,
          m.provider || 'local',
          m.type || 'JPEG',
          m.sizeLabel || null,
          Number(m.addedAt || Date.now()),
          m.deletedAt || null,
        ]
          .map(sqlValue)
          .join(', ')});`,
      );
    }
    if (media.length) out.push('');

    // Simpan konfigurasi invoice & metadata cloudflare (tanpa menyertakan API secret mentah di file SQL)
    const safeSettingsSnapshot = {
      invoice: cmsDb.settings?.invoice || DEFAULT_APP_SETTINGS.invoice,
      cloudflare: cmsDb.settings?.cloudflare || DEFAULT_APP_SETTINGS.cloudflare,
    };
    out.push(
      `INSERT OR REPLACE INTO app_settings (key, value_json, updated_at_iso) VALUES (${sqlValue('workspace')}, ${sqlValue(JSON.stringify(safeSettingsSnapshot))}, ${sqlValue(nowIso)});`,
    );
    out.push('');
    out.push('PRAGMA foreign_keys = ON;');
    out.push('');
    return out.join('\n');
  }

  app.get('/api/settings', requireAuth, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin mengakses pengaturan workspace.' }, 403);
    }
    const payload = buildSettingsPayload();
    if (!['Owner', 'Admin'].includes(role)) {
      return c.json({
        ...payload,
        settings: {
          ...payload.settings,
          cloudflare: {
            ...DEFAULT_APP_SETTINGS.cloudflare,
            databaseName: '',
          },
        },
      });
    }
    return c.json(payload);
  });

  app.patch('/api/settings/invoice', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin'].includes(role)) {
      return c.json({ error: 'Hanya Pemilik atau Admin yang dapat mengubah pengaturan invoice.' }, 403);
    }
    const parsed = await readLargeJson(c);
    if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);
    const body = parsed.data;

    const studioName = String(body.studioName ?? cmsDb.settings.invoice.studioName).trim().slice(0, 120);
    if (studioName.length < 2) {
      return c.json({ error: 'Nama studio / usaha minimal 2 karakter.' }, 400);
    }

    const rawPrefix = String(body.invoicePrefix ?? cmsDb.settings.invoice.invoicePrefix)
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 12);

    cmsDb.settings = mergeAppSettings(cmsDb.settings);
    cmsDb.settings.invoice = {
      studioName,
      studioTagline: String(body.studioTagline ?? cmsDb.settings.invoice.studioTagline).trim().slice(0, 160),
      studioAddress: String(body.studioAddress ?? cmsDb.settings.invoice.studioAddress).trim().slice(0, 220),
      studioContact: String(body.studioContact ?? cmsDb.settings.invoice.studioContact).trim().slice(0, 220),
      invoicePrefix: rawPrefix || 'INV',
      bankChannel: String(body.bankChannel ?? cmsDb.settings.invoice.bankChannel).trim().slice(0, 120),
      bankAccount: String(body.bankAccount ?? cmsDb.settings.invoice.bankAccount).trim().slice(0, 80),
      bankHolder: String(body.bankHolder ?? cmsDb.settings.invoice.bankHolder).trim().slice(0, 120),
      qrisChannel: String(body.qrisChannel ?? cmsDb.settings.invoice.qrisChannel).trim().slice(0, 120),
      qrisAccount: String(body.qrisAccount ?? cmsDb.settings.invoice.qrisAccount).trim().slice(0, 80),
      qrisHolder: String(body.qrisHolder ?? cmsDb.settings.invoice.qrisHolder).trim().slice(0, 120),
      ewalletChannel: String(body.ewalletChannel ?? cmsDb.settings.invoice.ewalletChannel).trim().slice(0, 120),
      ewalletAccount: String(body.ewalletAccount ?? cmsDb.settings.invoice.ewalletAccount).trim().slice(0, 80),
      ewalletHolder: String(body.ewalletHolder ?? cmsDb.settings.invoice.ewalletHolder).trim().slice(0, 120),
      transferNote: String(body.transferNote ?? cmsDb.settings.invoice.transferNote).trim().slice(0, 320),
      footerNote: String(body.footerNote ?? cmsDb.settings.invoice.footerNote).trim().slice(0, 320),
      signerName: String(body.signerName ?? cmsDb.settings.invoice.signerName).trim().slice(0, 120),
      signerTitle: String(body.signerTitle ?? cmsDb.settings.invoice.signerTitle).trim().slice(0, 120),
    };
    saveCmsDb();
    return c.json(buildSettingsPayload());
  });

  app.patch('/api/settings/cloudflare', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin'].includes(role)) {
      return c.json({ error: 'Hanya Pemilik atau Admin yang dapat mengubah pengaturan Cloudflare D1.' }, 403);
    }
    const parsed = await readLargeJson(c);
    if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);
    const body = parsed.data;

    const dbName = String(body.databaseName ?? cmsDb.settings.cloudflare.databaseName)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);

    cmsDb.settings = mergeAppSettings(cmsDb.settings);
    cmsDb.settings.cloudflare = {
      ...cmsDb.settings.cloudflare,
      accountId: String(body.accountId ?? cmsDb.settings.cloudflare.accountId).trim().slice(0, 64),
      databaseName: dbName || 'mydashboard-db',
      databaseId: String(body.databaseId ?? cmsDb.settings.cloudflare.databaseId).trim().slice(0, 64),
      includeTrashInBackup:
        typeof body.includeTrashInBackup === 'boolean'
          ? body.includeTrashInBackup
          : cmsDb.settings.cloudflare.includeTrashInBackup,
      backupNote: String(body.backupNote ?? cmsDb.settings.cloudflare.backupNote).trim().slice(0, 260),
    };
    saveCmsDb();
    return c.json(buildSettingsPayload());
  });

  app.get('/api/settings/backup/export', requireAuth, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin'].includes(role)) {
      return c.json({ error: 'Hanya Pemilik atau Admin yang dapat mengekspor backup database.' }, 403);
    }

    const format = String(c.req.query('format') || 'json').toLowerCase();
    const includeTrash =
      c.req.query('includeTrash') !== undefined
        ? c.req.query('includeTrash') === '1'
        : cmsDb.settings?.cloudflare?.includeTrashInBackup !== false;
    const stamp = new Date().toISOString().slice(0, 10);
    const dbName = cmsDb.settings?.cloudflare?.databaseName || 'mydashboard-db';

    cmsDb.settings = mergeAppSettings(cmsDb.settings);
    cmsDb.settings.cloudflare.lastBackupAt = new Date().toISOString();
    saveCmsDb();

    if (format === 'sql') {
      const sqlContent = buildCloudflareD1SqlDump(includeTrash);
      return new Response(sqlContent, {
        status: 200,
        headers: {
          'Content-Type': 'application/sql; charset=utf-8',
          'Content-Disposition': `attachment; filename="${dbName}-d1-backup-${stamp}.sql"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const payload = {
      format: 'mydashboard-backup-v1',
      exportedAt: new Date().toISOString(),
      cloudflareDatabaseName: dbName,
      includeTrash,
      posts: includeTrash ? cmsDb.posts : cmsDb.posts.filter((p) => !p.deletedAt),
      services: includeTrash ? cmsDb.services : cmsDb.services.filter((s) => !s.deletedAt),
      orders: includeTrash ? cmsDb.orders : cmsDb.orders.filter((o) => !o.deletedAt),
      tags: includeTrash ? cmsDb.tags : cmsDb.tags.filter((t) => !t.deletedAt),
      media: includeTrash ? cmsDb.media : cmsDb.media.filter((m) => !m.deletedAt),
      settings: {
        invoice: cmsDb.settings.invoice,
        cloudflare: cmsDb.settings.cloudflare,
      },
    };

    return new Response(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${dbName}-backup-${stamp}.json"`,
        'Cache-Control': 'no-store',
      },
    });
  });

  app.post('/api/settings/backup/restore', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin'].includes(role)) {
      return c.json({ error: 'Hanya Pemilik atau Admin yang dapat memulihkan backup database.' }, 403);
    }

    const rawText = await c.req.text();
    if (!rawText.trim()) {
      return c.json({ error: 'File backup kosong.' }, 400);
    }
    if (Buffer.byteLength(rawText, 'utf8') > 10 * 1024 * 1024) {
      return c.json({ error: 'Ukuran file backup terlalu besar (maksimal 10 MB).' }, 413);
    }

    let rawBackup;
    try {
      rawBackup = JSON.parse(rawText);
    } catch {
      return c.json({ error: 'Format file backup JSON tidak valid.' }, 400);
    }

    const backup = deepSanitizeObject(rawBackup);

    if (
      !backup ||
      typeof backup !== 'object' ||
      !Array.isArray(backup.posts) ||
      !Array.isArray(backup.services) ||
      !Array.isArray(backup.orders) ||
      !Array.isArray(backup.tags) ||
      !Array.isArray(backup.media)
    ) {
      return c.json(
        {
          error:
            'Struktur backup tidak dikenali. Pastikan file berasal dari ekspor Backup JSON MyDashboard.',
        },
        400,
      );
    }

    const MAX_RESTORE_RECORDS = 10_000;
    const prevSnapshot = {
      posts: cmsDb.posts,
      services: cmsDb.services,
      orders: cmsDb.orders,
      tags: cmsDb.tags,
      media: cmsDb.media,
      settings: cmsDb.settings,
    };

    cmsDb.posts = backup.posts
      .slice(0, MAX_RESTORE_RECORDS)
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.title === 'string')
      .map((p) => ({
        ...p,
        content: typeof p.content === 'string' ? sanitizeRichHtml(p.content) : '',
        featuredImage:
          typeof p.featuredImage === 'string' && isValidSafeAssetUrl(p.featuredImage)
            ? p.featuredImage
            : undefined,
        seo: sanitizeSeo(p.seo, p.excerpt),
      }));

    cmsDb.services = backup.services
      .slice(0, MAX_RESTORE_RECORDS)
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.name === 'string');

    cmsDb.orders = backup.orders
      .slice(0, MAX_RESTORE_RECORDS)
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.clientName === 'string')
      .map((o) => ({
        ...o,
        previewUrl:
          typeof o.previewUrl === 'string' && isValidOptionalHttpUrl(o.previewUrl)
            ? o.previewUrl
            : '',
      }));

    cmsDb.tags = backup.tags
      .slice(0, MAX_RESTORE_RECORDS)
      .filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && typeof x.name === 'string')
      .map((t) => ({
        ...t,
        color: sanitizeTagColor(t.color),
      }));

    cmsDb.media = backup.media
      .slice(0, MAX_RESTORE_RECORDS)
      .filter(
        (x) =>
          x &&
          typeof x === 'object' &&
          typeof x.id === 'string' &&
          typeof x.url === 'string' &&
          isValidSafeAssetUrl(x.url),
      );

    if (backup.settings && typeof backup.settings === 'object') {
      cmsDb.settings = mergeAppSettings(backup.settings);
    }

    try {
      saveCmsDb();
    } catch (err) {
      cmsDb.posts = prevSnapshot.posts;
      cmsDb.services = prevSnapshot.services;
      cmsDb.orders = prevSnapshot.orders;
      cmsDb.tags = prevSnapshot.tags;
      cmsDb.media = prevSnapshot.media;
      cmsDb.settings = prevSnapshot.settings;
      return c.json(
        { error: err instanceof Error ? err.message : 'Gagal menyimpan data hasil pemulihan.' },
        500,
      );
    }

    return c.json({
      ok: true,
      ...buildSettingsPayload(),
    });
  });
}
