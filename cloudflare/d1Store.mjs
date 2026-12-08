/**
 * Cloudflare D1 repository for high-scale CMS workloads (thousands to 100k+ records).
 * Uses:
 * - Light list projections (omits heavy `content` HTML on list queries)
 * - Composite indexes + FTS5 full-text search (avoids full table scans / high D1 rows read)
 * - Soft-delete (`deleted_at`) for unified Move to Trash across posts, pages, tags, and media
 */

function sanitizeFtsQuery(raw) {
  const tokens = String(raw || '')
    .trim()
    .replace(/["'*^():-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 6);
  if (tokens.length === 0) return '';
  return tokens.map((t) => `${t}*`).join(' AND ');
}

function mapPostSummaryRow(row) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    featuredImage: row.featured_image || undefined,
    featuredImageAlt: row.featured_image_alt || undefined,
    tag: row.tag,
    status: row.status,
    author: row.author,
    authorId: row.author_id || undefined,
    views: Number(row.views || 0),
    scheduledAt: row.scheduled_at || undefined,
    seo: safeParseJson(row.seo_json, {}),
    updatedAt: row.updated_at,
    updatedAtIso: row.updated_at_iso,
    deletedAt: row.deleted_at || undefined,
  };
}

function safeParseJson(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function createD1CmsRepository(db) {
  return {
    async listPosts({ page = 1, limit = 20, status = '', tag = '', q = '' } = {}) {
      const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
      const safePage = Math.max(1, Number(page) || 1);
      const offset = (safePage - 1) * safeLimit;
      const ftsQuery = sanitizeFtsQuery(q);

      const where = ['p.deleted_at IS NULL'];
      const binds = [];

      if (status && status !== 'ALL') {
        where.push('p.status = ?');
        binds.push(status);
      }
      if (tag && tag.toLowerCase() !== 'all') {
        where.push('LOWER(p.tag) = LOWER(?)');
        binds.push(tag);
      }

      const joinFts = ftsQuery ? 'INNER JOIN posts_fts fts ON fts.post_id = p.id' : '';
      if (ftsQuery) {
        where.push('posts_fts MATCH ?');
        binds.push(ftsQuery);
      }

      const whereSql = `WHERE ${where.join(' AND ')}`;

      const [rowsRes, countRes, statusCountsRes] = await db.batch([
        db
          .prepare(
            `SELECT p.id, p.title, p.slug, p.excerpt, p.featured_image, p.featured_image_alt,
                    p.tag, p.status, p.author, p.author_id, p.views, p.scheduled_at,
                    p.seo_json, p.updated_at, p.updated_at_iso
             FROM posts p ${joinFts}
             ${whereSql}
             ORDER BY p.updated_at_iso DESC, p.id DESC
             LIMIT ? OFFSET ?`,
          )
          .bind(...binds, safeLimit, offset),
        db
          .prepare(`SELECT COUNT(*) AS total FROM posts p ${joinFts} ${whereSql}`)
          .bind(...binds),
        db.prepare(
          `SELECT status, COUNT(*) AS cnt FROM posts WHERE deleted_at IS NULL GROUP BY status`,
        ),
      ]);

      const total = Number(countRes.results?.[0]?.total || 0);
      const counts = { all: 0, drafts: 0, scheduled: 0, published: 0 };
      for (const row of statusCountsRes.results || []) {
        const c = Number(row.cnt || 0);
        counts.all += c;
        if (row.status === 'Draft') counts.drafts = c;
        else if (row.status === 'Scheduled') counts.scheduled = c;
        else if (row.status === 'Published') counts.published = c;
      }

      return {
        posts: (rowsRes.results || []).map(mapPostSummaryRow),
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
        counts,
      };
    },

    async getPostById(idOrSlug) {
      const row = await db
        .prepare(
          `SELECT * FROM posts WHERE deleted_at IS NULL AND (id = ? OR slug = ?) LIMIT 1`,
        )
        .bind(idOrSlug, idOrSlug)
        .first();
      if (!row) return null;
      return {
        ...mapPostSummaryRow(row),
        content: row.content || '',
      };
    },

    async listMedia({ page = 1, limit = 24, type = '', q = '' } = {}) {
      const safeLimit = Math.min(100, Math.max(1, Number(limit) || 24));
      const safePage = Math.max(1, Number(page) || 1);
      const offset = (safePage - 1) * safeLimit;

      const where = ['deleted_at IS NULL'];
      const binds = [];
      if (type && type !== 'ALL') {
        where.push('UPPER(type) = UPPER(?)');
        binds.push(type);
      }
      if (q && q.trim()) {
        where.push('LOWER(name) LIKE LOWER(?)');
        binds.push(`%${q.trim()}%`);
      }

      const whereSql = `WHERE ${where.join(' AND ')}`;
      const [rowsRes, countRes] = await db.batch([
        db
          .prepare(
            `SELECT id, name, url, public_id, provider, type, size_label, added_at
             FROM media ${whereSql}
             ORDER BY added_at DESC
             LIMIT ? OFFSET ?`,
          )
          .bind(...binds, safeLimit, offset),
        db.prepare(`SELECT COUNT(*) AS total FROM media ${whereSql}`).bind(...binds),
      ]);

      const total = Number(countRes.results?.[0]?.total || 0);
      return {
        assets: (rowsRes.results || []).map((m) => ({
          id: m.id,
          name: m.name,
          url: m.url,
          publicId: m.public_id || undefined,
          provider: m.provider || 'cloudinary',
          type: m.type,
          sizeLabel: m.size_label || undefined,
          addedAt: Number(m.added_at || 0),
        })),
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      };
    },

    async registerCloudinaryMedia(asset) {
      await db
        .prepare(
          `INSERT INTO media (id, name, url, public_id, provider, type, size_label, added_at)
           VALUES (?, ?, ?, ?, 'cloudinary', ?, ?, ?)`,
        )
        .bind(
          asset.id,
          asset.name,
          asset.url,
          asset.publicId || null,
          asset.type,
          asset.sizeLabel || null,
          asset.addedAt,
        )
        .run();
      return asset;
    },

    async listServices({ page = 1, limit = 12, category = '', q = '' } = {}) {
      const safeLimit = Math.min(100, Math.max(1, Number(limit) || 12));
      const safePage = Math.max(1, Number(page) || 1);
      const offset = (safePage - 1) * safeLimit;
      const where = ['deleted_at IS NULL'];
      const binds = [];
      if (category && category !== 'ALL') {
        where.push('category = ?');
        binds.push(category);
      }
      if (q && q.trim()) {
        where.push('(LOWER(name) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?))');
        const like = `%${q.trim()}%`;
        binds.push(like, like);
      }
      const whereSql = `WHERE ${where.join(' AND ')}`;
      const [rowsRes, countRes] = await db.batch([
        db
          .prepare(
            `SELECT * FROM services ${whereSql} ORDER BY updated_at_iso DESC LIMIT ? OFFSET ?`,
          )
          .bind(...binds, safeLimit, offset),
        db.prepare(`SELECT COUNT(*) AS total FROM services ${whereSql}`).bind(...binds),
      ]);
      const total = Number(countRes.results?.[0]?.total || 0);
      return {
        services: (rowsRes.results || []).map((s) => ({
          id: s.id,
          name: s.name,
          category: s.category,
          price: Number(s.price || 0),
          estimatedDays: Number(s.estimated_days || 7),
          revisionLimit: Number(s.revision_limit || 2),
          deliverables: s.deliverables || '',
          description: s.description || '',
          active: Boolean(s.active),
          updatedAt: s.updated_at,
          updatedAtIso: s.updated_at_iso,
        })),
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      };
    },

    async listOrders({ page = 1, limit = 10, status = '', paymentStatus = '', q = '' } = {}) {
      const safeLimit = Math.min(100, Math.max(1, Number(limit) || 10));
      const safePage = Math.max(1, Number(page) || 1);
      const offset = (safePage - 1) * safeLimit;
      const where = ['deleted_at IS NULL'];
      const binds = [];
      if (status && status !== 'ALL') {
        where.push('project_status = ?');
        binds.push(status);
      }
      if (paymentStatus && paymentStatus !== 'ALL') {
        where.push('payment_status = ?');
        binds.push(paymentStatus);
      }
      if (q && q.trim()) {
        where.push(
          '(LOWER(client_name) LIKE LOWER(?) OR LOWER(client_company) LIKE LOWER(?) OR LOWER(invoice_number) LIKE LOWER(?) OR LOWER(po_number) LIKE LOWER(?) OR LOWER(service_name) LIKE LOWER(?))',
        );
        const like = `%${q.trim()}%`;
        binds.push(like, like, like, like, like);
      }
      const whereSql = `WHERE ${where.join(' AND ')}`;
      const [rowsRes, countRes] = await db.batch([
        db
          .prepare(
            `SELECT * FROM orders ${whereSql} ORDER BY updated_at_iso DESC LIMIT ? OFFSET ?`,
          )
          .bind(...binds, safeLimit, offset),
        db.prepare(`SELECT COUNT(*) AS total FROM orders ${whereSql}`).bind(...binds),
      ]);
      const total = Number(countRes.results?.[0]?.total || 0);
      return {
        orders: (rowsRes.results || []).map((o) => ({
          id: o.id,
          invoiceNumber: o.invoice_number,
          poNumber: o.po_number || '',
          clientName: o.client_name,
          clientCompany: o.client_company || '',
          clientEmail: o.client_email || '',
          clientWhatsapp: o.client_whatsapp || '',
          serviceId: o.service_id || undefined,
          serviceName: o.service_name,
          items: (() => {
            try {
              const parsed = o.items_json ? JSON.parse(o.items_json) : [];
              return Array.isArray(parsed) && parsed.length > 0 ? parsed : undefined;
            } catch {
              return undefined;
            }
          })(),
          brief: o.brief || '',
          totalAmount: Number(o.total_amount || 0),
          paidAmount: Number(o.paid_amount || 0),
          paymentStatus: o.payment_status,
          paymentTerms: o.payment_terms,
          paymentMethod: o.payment_method,
          projectStatus: o.project_status,
          revisionUsed: Number(o.revision_used || 0),
          revisionLimit: Number(o.revision_limit || 2),
          previewUrl: o.preview_url || '',
          deadline: o.deadline || '',
          createdAt: o.created_at,
          updatedAt: o.updated_at,
          updatedAtIso: o.updated_at_iso,
        })),
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      };
    },

    async createPost(post) {
      await db
        .prepare(
          `INSERT INTO posts (
             id, title, slug, excerpt, content, featured_image, featured_image_alt,
             tag, status, author, author_id, views, scheduled_at, seo_json, updated_at, updated_at_iso
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          post.id,
          post.title,
          post.slug,
          post.excerpt || '',
          post.content || '',
          post.featuredImage || null,
          post.featuredImageAlt || null,
          post.tag || 'Engineering',
          post.status || 'Draft',
          post.author || 'Admin',
          post.authorId || null,
          Number(post.views || 0),
          post.scheduledAt || null,
          JSON.stringify(post.seo || {}),
          post.updatedAt,
          post.updatedAtIso,
        )
        .run();
      return post;
    },

    async updatePost(id, post) {
      await db
        .prepare(
          `UPDATE posts
           SET title = ?, slug = ?, excerpt = ?, content = ?, featured_image = ?, featured_image_alt = ?,
               tag = ?, status = ?, author = ?, scheduled_at = ?, seo_json = ?, updated_at = ?, updated_at_iso = ?
           WHERE id = ? AND deleted_at IS NULL`,
        )
        .bind(
          post.title,
          post.slug,
          post.excerpt || '',
          post.content || '',
          post.featuredImage || null,
          post.featuredImageAlt || null,
          post.tag || 'Engineering',
          post.status || 'Draft',
          post.author || 'Admin',
          post.scheduledAt || null,
          JSON.stringify(post.seo || {}),
          post.updatedAt,
          post.updatedAtIso,
          id,
        )
        .run();
      return this.getPostById(id);
    },

    async updateMediaName(id, name) {
      const res = await db
        .prepare(`UPDATE media SET name = ? WHERE id = ? AND deleted_at IS NULL`)
        .bind(name, id)
        .run();
      if (!res.meta?.changes) return null;
      const m = await db
        .prepare(`SELECT id, name, url, public_id, provider, type, size_label, added_at FROM media WHERE id = ? LIMIT 1`)
        .bind(id)
        .first();
      if (!m) return null;
      return {
        id: m.id,
        name: m.name,
        url: m.url,
        publicId: m.public_id || undefined,
        provider: m.provider || 'cloudinary',
        type: m.type,
        sizeLabel: m.size_label || undefined,
        addedAt: Number(m.added_at || 0),
      };
    },

    async listTags({ q = '' } = {}) {
      const where = ['deleted_at IS NULL'];
      const binds = [];
      if (q && q.trim()) {
        where.push('(LOWER(name) LIKE LOWER(?) OR LOWER(slug) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?))');
        const like = `%${q.trim()}%`;
        binds.push(like, like, like);
      }
      const res = await db
        .prepare(`SELECT id, name, slug, description, color FROM tags WHERE ${where.join(' AND ')} ORDER BY name ASC`)
        .bind(...binds)
        .all();
      const tags = (res.results || []).map((t) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        description: t.description || '',
        color: t.color || '#6366f1',
      }));
      return { tags, total: tags.length, page: 1, limit: tags.length || 10, totalPages: 1 };
    },

    async createTag(tag) {
      await db
        .prepare(`INSERT INTO tags (id, name, slug, description, color) VALUES (?, ?, ?, ?, ?)`)
        .bind(tag.id, tag.name, tag.slug, tag.description || '', tag.color || '#6366f1')
        .run();
      return tag;
    },

    async updateTag(id, tag, oldName) {
      await db
        .prepare(`UPDATE tags SET name = ?, slug = ?, description = ?, color = ? WHERE id = ? AND deleted_at IS NULL`)
        .bind(tag.name, tag.slug, tag.description || '', tag.color || '#6366f1', id)
        .run();
      let updatedPostsCount = 0;
      if (oldName && oldName !== tag.name) {
        const res = await db
          .prepare(`UPDATE posts SET tag = ? WHERE LOWER(tag) = LOWER(?)`)
          .bind(tag.name, oldName)
          .run();
        updatedPostsCount = Number(res.meta?.changes || 0);
      }
      return { tag, updatedPostsCount };
    },

    async createService(service) {
      await db
        .prepare(
          `INSERT INTO services (
             id, name, category, price, estimated_days, revision_limit,
             deliverables, description, active, updated_at, updated_at_iso
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          service.id,
          service.name,
          service.category,
          service.price,
          service.estimatedDays,
          service.revisionLimit,
          service.deliverables || '',
          service.description || '',
          service.active ? 1 : 0,
          service.updatedAt,
          service.updatedAtIso,
        )
        .run();
      return service;
    },

    async updateService(id, service) {
      await db
        .prepare(
          `UPDATE services
           SET name = ?, category = ?, price = ?, estimated_days = ?, revision_limit = ?,
               deliverables = ?, description = ?, active = ?, updated_at = ?, updated_at_iso = ?
           WHERE id = ? AND deleted_at IS NULL`,
        )
        .bind(
          service.name,
          service.category,
          service.price,
          service.estimatedDays,
          service.revisionLimit,
          service.deliverables || '',
          service.description || '',
          service.active ? 1 : 0,
          service.updatedAt,
          service.updatedAtIso,
          id,
        )
        .run();
      return service;
    },

    async createOrder(order) {
      await db
        .prepare(
          `INSERT INTO orders (
             id, invoice_number, po_number, client_name, client_company, client_email, client_whatsapp,
             service_id, service_name, items_json, brief, total_amount, paid_amount, payment_status,
             payment_terms, payment_method, project_status, revision_used, revision_limit,
             preview_url, deadline, created_at, updated_at, updated_at_iso
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          order.id,
          order.invoiceNumber,
          order.poNumber || '',
          order.clientName,
          order.clientCompany || '',
          order.clientEmail || '',
          order.clientWhatsapp || '',
          order.serviceId || null,
          order.serviceName,
          JSON.stringify(order.items || []),
          order.brief || '',
          order.totalAmount,
          order.paidAmount,
          order.paymentStatus,
          order.paymentTerms,
          order.paymentMethod,
          order.projectStatus,
          order.revisionUsed,
          order.revisionLimit,
          order.previewUrl || '',
          order.deadline || '',
          order.createdAt,
          order.updatedAt,
          order.updatedAtIso,
        )
        .run();
      return order;
    },

    async updateOrder(id, order) {
      await db
        .prepare(
          `UPDATE orders
           SET po_number = ?, client_name = ?, client_company = ?, client_email = ?, client_whatsapp = ?,
               service_id = ?, service_name = ?, items_json = ?, brief = ?, total_amount = ?, paid_amount = ?,
               payment_status = ?, payment_terms = ?, payment_method = ?, project_status = ?,
               revision_used = ?, revision_limit = ?, preview_url = ?, deadline = ?, updated_at = ?, updated_at_iso = ?
           WHERE id = ? AND deleted_at IS NULL`,
        )
        .bind(
          order.poNumber || '',
          order.clientName,
          order.clientCompany || '',
          order.clientEmail || '',
          order.clientWhatsapp || '',
          order.serviceId || null,
          order.serviceName,
          JSON.stringify(order.items || []),
          order.brief || '',
          order.totalAmount,
          order.paidAmount,
          order.paymentStatus,
          order.paymentTerms,
          order.paymentMethod,
          order.projectStatus,
          order.revisionUsed,
          order.revisionLimit,
          order.previewUrl || '',
          order.deadline || '',
          order.updatedAt,
          order.updatedAtIso,
          id,
        )
        .run();
      return order;
    },

    async listTrash() {
      const [postsRes, ordersRes, servicesRes, tagsRes, mediaRes] = await db.batch([
        db.prepare(`SELECT * FROM posts WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`),
        db.prepare(`SELECT * FROM orders WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`),
        db.prepare(`SELECT * FROM services WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`),
        db.prepare(`SELECT * FROM tags WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`),
        db.prepare(`SELECT * FROM media WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC`),
      ]);
      return {
        posts: (postsRes.results || []).map(mapPostSummaryRow),
        orders: (ordersRes.results || []).map((o) => ({
          id: o.id,
          invoiceNumber: o.invoice_number,
          poNumber: o.po_number || '',
          clientName: o.client_name,
          clientCompany: o.client_company || '',
          clientEmail: o.client_email || '',
          clientWhatsapp: o.client_whatsapp || '',
          serviceId: o.service_id || undefined,
          serviceName: o.service_name,
          items: safeParseJson(o.items_json, undefined),
          brief: o.brief || '',
          totalAmount: Number(o.total_amount || 0),
          paidAmount: Number(o.paid_amount || 0),
          paymentStatus: o.payment_status,
          paymentTerms: o.payment_terms,
          paymentMethod: o.payment_method,
          projectStatus: o.project_status,
          revisionUsed: Number(o.revision_used || 0),
          revisionLimit: Number(o.revision_limit || 2),
          previewUrl: o.preview_url || '',
          deadline: o.deadline || '',
          createdAt: o.created_at,
          updatedAt: o.updated_at,
          updatedAtIso: o.updated_at_iso,
          deletedAt: o.deleted_at || undefined,
        })),
        services: (servicesRes.results || []).map((s) => ({
          id: s.id,
          name: s.name,
          category: s.category,
          price: Number(s.price || 0),
          estimatedDays: Number(s.estimated_days || 7),
          revisionLimit: Number(s.revision_limit || 2),
          deliverables: s.deliverables || '',
          description: s.description || '',
          active: Boolean(s.active),
          updatedAt: s.updated_at,
          updatedAtIso: s.updated_at_iso,
          deletedAt: s.deleted_at || undefined,
        })),
        tags: (tagsRes.results || []).map((t) => ({
          id: t.id,
          name: t.name,
          slug: t.slug,
          description: t.description || '',
          color: t.color || '#6366f1',
          deletedAt: t.deleted_at || undefined,
        })),
        media: (mediaRes.results || []).map((m) => ({
          id: m.id,
          name: m.name,
          url: m.url,
          publicId: m.public_id || undefined,
          provider: m.provider || 'cloudinary',
          type: m.type,
          sizeLabel: m.size_label || undefined,
          addedAt: Number(m.added_at || 0),
          deletedAt: m.deleted_at || undefined,
        })),
      };
    },

    async softDeleteByTable(table, id) {
      const allowed = new Set(['posts', 'tags', 'media', 'services', 'orders']);
      if (!allowed.has(table)) throw new Error('Invalid table');
      const now = new Date().toISOString();
      const res = await db
        .prepare(`UPDATE ${table} SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL`)
        .bind(now, id)
        .run();
      return Number(res.meta?.changes || 0) > 0;
    },

    async restoreByTable(table, id) {
      const allowed = new Set(['posts', 'tags', 'media', 'services', 'orders']);
      if (!allowed.has(table)) throw new Error('Invalid table');
      const res = await db
        .prepare(`UPDATE ${table} SET deleted_at = NULL WHERE id = ? AND deleted_at IS NOT NULL`)
        .bind(id)
        .run();
      return Number(res.meta?.changes || 0) > 0;
    },

    async permanentDeleteByTable(table, id) {
      const allowed = new Set(['posts', 'tags', 'media', 'services', 'orders']);
      if (!allowed.has(table)) throw new Error('Invalid table');
      const res = await db
        .prepare(`DELETE FROM ${table} WHERE id = ? AND deleted_at IS NOT NULL`)
        .bind(id)
        .run();
      return Number(res.meta?.changes || 0) > 0;
    },

    async emptyTrash() {
      await db.batch([
        db.prepare(`DELETE FROM posts WHERE deleted_at IS NOT NULL`),
        db.prepare(`DELETE FROM orders WHERE deleted_at IS NOT NULL`),
        db.prepare(`DELETE FROM services WHERE deleted_at IS NOT NULL`),
        db.prepare(`DELETE FROM tags WHERE deleted_at IS NOT NULL`),
        db.prepare(`DELETE FROM media WHERE deleted_at IS NOT NULL`),
      ]);
    },

    async getSetting(key, fallback = null) {
      const row = await db
        .prepare(`SELECT value_json FROM app_settings WHERE key = ? LIMIT 1`)
        .bind(key)
        .first();
      return row ? safeParseJson(row.value_json, fallback) : fallback;
    },

    async setSetting(key, value) {
      const now = new Date().toISOString();
      await db
        .prepare(
          `INSERT INTO app_settings (key, value_json, updated_at_iso)
           VALUES (?, ?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at_iso = excluded.updated_at_iso`,
        )
        .bind(key, JSON.stringify(value ?? {}), now)
        .run();
      return { key, updatedAtIso: now };
    },

    async exportAllTables() {
      const [posts, services, orders, tags, media, settings] = await db.batch([
        db.prepare(`SELECT * FROM posts ORDER BY updated_at_iso DESC`),
        db.prepare(`SELECT * FROM services ORDER BY updated_at_iso DESC`),
        db.prepare(`SELECT * FROM orders ORDER BY updated_at_iso DESC`),
        db.prepare(`SELECT * FROM tags ORDER BY name ASC`),
        db.prepare(`SELECT * FROM media ORDER BY added_at DESC`),
        db.prepare(`SELECT * FROM app_settings ORDER BY key ASC`),
      ]);
      return {
        exportedAt: new Date().toISOString(),
        posts: posts.results || [],
        services: services.results || [],
        orders: orders.results || [],
        tags: tags.results || [],
        media: media.results || [],
        appSettings: settings.results || [],
      };
    },
  };
}
