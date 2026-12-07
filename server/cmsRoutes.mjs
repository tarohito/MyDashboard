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
  DEFAULT_PAGES,
  DEFAULT_POSTS,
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
            pages: Array.isArray(parsed.pages) ? parsed.pages : cloneSeed(DEFAULT_PAGES),
            media: Array.isArray(parsed.media) ? parsed.media : cloneSeed(DEFAULT_MEDIA_ASSETS),
            tags: Array.isArray(parsed.tags) ? parsed.tags : cloneSeed(DEFAULT_TAGS),
          };
        }
      } catch {
        // fall through to fresh seeded defaults
      }
    }
    const initial = {
      seedVersion: CMS_SEED_VERSION,
      posts: cloneSeed(DEFAULT_POSTS),
      pages: cloneSeed(DEFAULT_PAGES),
      media: cloneSeed(DEFAULT_MEDIA_ASSETS),
      tags: cloneSeed(DEFAULT_TAGS),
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
      provider: 'local',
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

    const trashedPages = canManageEditorial
      ? cmsDb.pages
          .filter((p) => Boolean(p.deletedAt))
          .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
      : [];

    return c.json({
      posts: trashedPosts,
      pages: trashedPages,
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

  app.post('/api/trash/pages/:id/restore', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin memulihkan halaman.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.pages.find((p) => p.id === id && p.deletedAt);
    if (!target) {
      return c.json({ error: 'Halaman di tempat sampah tidak ditemukan.' }, 404);
    }

    target.slug = ensureUniquePageSlug(target.slug || target.title, target.id);
    delete target.deletedAt;
    saveCmsDb();
    return c.json({ ok: true, page: target });
  });

  app.delete('/api/trash/pages/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin menghapus permanen halaman.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.pages.find((p) => p.id === id && p.deletedAt);
    if (!target) {
      return c.json({ error: 'Halaman di tempat sampah tidak ditemukan.' }, 404);
    }

    cmsDb.pages = cmsDb.pages.filter((p) => p.id !== id);
    saveCmsDb();
    return c.json({ ok: true });
  });

  app.delete('/api/trash/empty', requireAuth, requireCsrf, async (c) => {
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
    cmsDb.pages = cmsDb.pages.filter((p) => !p.deletedAt);
    cmsDb.tags = cmsDb.tags.filter((t) => !t.deletedAt);
    saveCmsDb();
    return c.json({ ok: true });
  });

  // --- PAGES / HALAMAN CRUD + MOVE TO TRASH ---
  function ensureUniquePageSlug(desired, excludeId = null) {
    const raw = String(desired || '').trim().replace(/^\/+/, '');
    const base = slugify(raw) || `halaman-${Date.now()}`;
    let candidate = `/${base}`;
    let suffix = 2;
    while (
      cmsDb.pages.some(
        (p) => !p.deletedAt && p.slug.toLowerCase() === candidate && p.id !== excludeId,
      )
    ) {
      candidate = `/${base}-${suffix}`;
      suffix += 1;
    }
    return candidate;
  }

  app.get('/api/pages', requireAuth, (c) => {
    const q = String(c.req.query('q') || '').trim().toLowerCase();
    const status = String(c.req.query('status') || '').trim();
    const filtered = cmsDb.pages.filter((p) => {
      if (p.deletedAt) return false;
      if (status && status !== 'ALL' && p.status !== status) return false;
      if (q && !`${p.title} ${p.slug}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const paged = paginateItems(filtered, c);
    return jsonWithEtag(c, {
      pages: paged.items,
      total: paged.total,
      page: paged.page,
      limit: paged.limit,
      totalPages: paged.totalPages,
    });
  });

  app.post('/api/pages', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin mengelola halaman.' }, 403);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;
    const title = String(body.title || '').trim();
    if (title.length < 2 || title.length > 120) {
      return c.json({ error: 'Judul halaman harus terdiri dari 2 hingga 120 karakter.' }, 400);
    }

    const status = body.status === 'Published' ? 'Published' : 'Draft';
    const now = new Date();
    const page = {
      id: `page-${crypto.randomUUID()}`,
      title,
      slug: ensureUniquePageSlug(body.slug || title),
      status,
      updatedAt: formatDateId(now),
      updatedAtIso: now.toISOString(),
    };

    cmsDb.pages.unshift(page);
    saveCmsDb();
    return c.json({ page }, 201);
  });

  app.patch('/api/pages/:id', requireAuth, requireCsrf, async (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin mengubah halaman.' }, 403);
    }

    const id = c.req.param('id');
    const existing = cmsDb.pages.find((p) => p.id === id && !p.deletedAt);
    if (!existing) {
      return c.json({ error: 'Halaman tidak ditemukan.' }, 404);
    }

    const parsed = await readLargeJson(c);
    if (parsed.error) {
      return c.json({ error: parsed.error }, parsed.errorStatus);
    }
    const body = parsed.data;

    const nextTitle =
      typeof body.title === 'string' ? body.title.trim() : existing.title;
    if (nextTitle.length < 2 || nextTitle.length > 120) {
      return c.json({ error: 'Judul halaman harus terdiri dari 2 hingga 120 karakter.' }, 400);
    }

    const now = new Date();
    const updated = {
      ...existing,
      title: nextTitle,
      slug:
        typeof body.slug === 'string' && body.slug.trim()
          ? ensureUniquePageSlug(body.slug, id)
          : existing.slug,
      status:
        body.status === 'Published' || body.status === 'Draft'
          ? body.status
          : existing.status,
      updatedAt: formatDateId(now),
      updatedAtIso: now.toISOString(),
    };

    cmsDb.pages = cmsDb.pages.map((p) => (p.id === id ? updated : p));
    saveCmsDb();
    return c.json({ page: updated });
  });

  app.delete('/api/pages/:id', requireAuth, requireCsrf, (c) => {
    const { auth } = c.var;
    const role = normalizeRole(auth.user.role);
    if (!['Owner', 'Admin', 'Editor'].includes(role)) {
      return c.json({ error: 'Anda tidak memiliki izin memindahkan halaman ke sampah.' }, 403);
    }

    const id = c.req.param('id');
    const target = cmsDb.pages.find((p) => p.id === id && !p.deletedAt);
    if (!target) {
      return c.json({ error: 'Halaman tidak ditemukan.' }, 404);
    }

    target.deletedAt = new Date().toISOString();
    saveCmsDb();
    return c.json({ ok: true, page: target });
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
    const post = cmsDb.posts.find((p) => !p.deletedAt && (p.slug === slug || p.id === slug));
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
}
