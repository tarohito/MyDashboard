-- Cloudflare D1 (SQLite) Production Schema for MyDashboard CMS
-- Apply locally:  wrangler d1 execute mydashboard-db --local --file=./cloudflare/schema.sql
-- Apply remotely: wrangler d1 execute mydashboard-db --remote --file=./cloudflare/schema.sql

PRAGMA foreign_keys = ON;

-- 1. Users & RBAC
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  role TEXT NOT NULL DEFAULT 'Author' CHECK (role IN ('Owner', 'Admin', 'Editor', 'Author')),
  password_hash TEXT NOT NULL,
  totp_enabled INTEGER NOT NULL DEFAULT 0,
  totp_secret TEXT,
  pending_totp_secret TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_role_created ON users(role, created_at DESC);

-- 2. HttpOnly Sessions & 2FA Challenges
CREATE TABLE IF NOT EXISTS sessions (
  id_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS pending_challenges (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_challenges_expires ON pending_challenges(expires_at);

-- 3. Posts (with soft-delete deleted_at & lightweight list projection indexes)
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
  excerpt TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  featured_image TEXT,
  featured_image_alt TEXT,
  tag TEXT NOT NULL DEFAULT 'Engineering',
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Scheduled', 'Published')),
  author TEXT NOT NULL DEFAULT 'Admin',
  author_id TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  scheduled_at TEXT,
  seo_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  updated_at_iso TEXT NOT NULL,
  deleted_at TEXT
);

-- Composite indexes keep paginated queries fast (O(log N)) even at 100k+ posts
CREATE INDEX IF NOT EXISTS idx_posts_active_updated ON posts(deleted_at, updated_at_iso DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_posts_active_status_updated ON posts(deleted_at, status, updated_at_iso DESC);
CREATE INDEX IF NOT EXISTS idx_posts_active_tag_updated ON posts(deleted_at, tag COLLATE NOCASE, updated_at_iso DESC);
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id, deleted_at);

-- FTS5 Full-Text Search index for instant search across thousands of posts without full table scans
CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
  post_id UNINDEXED,
  title,
  excerpt,
  tag,
  author,
  tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS trg_posts_fts_insert AFTER INSERT ON posts BEGIN
  INSERT INTO posts_fts(post_id, title, excerpt, tag, author)
  VALUES (NEW.id, NEW.title, NEW.excerpt, NEW.tag, NEW.author);
END;

CREATE TRIGGER IF NOT EXISTS trg_posts_fts_update AFTER UPDATE OF title, excerpt, tag, author ON posts BEGIN
  DELETE FROM posts_fts WHERE post_id = OLD.id;
  INSERT INTO posts_fts(post_id, title, excerpt, tag, author)
  VALUES (NEW.id, NEW.title, NEW.excerpt, NEW.tag, NEW.author);
END;

CREATE TRIGGER IF NOT EXISTS trg_posts_fts_delete AFTER DELETE ON posts BEGIN
  DELETE FROM posts_fts WHERE post_id = OLD.id;
END;

-- 4. Services Catalog (with soft-delete deleted_at)
CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Website', 'Desain UI/UX', 'Branding', 'Maintenance')),
  price INTEGER NOT NULL DEFAULT 0,
  estimated_days INTEGER NOT NULL DEFAULT 7,
  revision_limit INTEGER NOT NULL DEFAULT 2,
  deliverables TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  updated_at_iso TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_services_active_updated ON services(deleted_at, updated_at_iso DESC);
CREATE INDEX IF NOT EXISTS idx_services_active_category ON services(deleted_at, category, active);

-- 5. Client Service Orders & Transactions (supports DP, Pelunasan, B2B PO Number, & soft-delete)
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE COLLATE NOCASE,
  po_number TEXT NOT NULL DEFAULT '',
  client_name TEXT NOT NULL,
  client_company TEXT NOT NULL DEFAULT '',
  client_email TEXT NOT NULL DEFAULT '',
  client_whatsapp TEXT NOT NULL DEFAULT '',
  service_id TEXT,
  service_name TEXT NOT NULL,
  items_json TEXT NOT NULL DEFAULT '[]',
  brief TEXT NOT NULL DEFAULT '',
  total_amount INTEGER NOT NULL DEFAULT 0,
  paid_amount INTEGER NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Unpaid', 'DP', 'Paid')),
  payment_terms TEXT NOT NULL DEFAULT 'DP 50%' CHECK (payment_terms IN ('DP 50%', 'Lunas di Awal', 'Tempo NET 14', 'Tempo NET 30')),
  payment_method TEXT NOT NULL DEFAULT 'Transfer Bank' CHECK (payment_method IN ('Transfer Bank', 'QRIS', 'E-Wallet')),
  project_status TEXT NOT NULL DEFAULT 'Pending' CHECK (project_status IN ('Pending', 'InProgress', 'Revision', 'Completed', 'Cancelled')),
  revision_used INTEGER NOT NULL DEFAULT 0,
  revision_limit INTEGER NOT NULL DEFAULT 2,
  preview_url TEXT NOT NULL DEFAULT '',
  deadline TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_at_iso TEXT NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_active_updated ON orders(deleted_at, updated_at_iso DESC);
CREATE INDEX IF NOT EXISTS idx_orders_active_status ON orders(deleted_at, project_status, updated_at_iso DESC);
CREATE INDEX IF NOT EXISTS idx_orders_active_payment ON orders(deleted_at, payment_status, updated_at_iso DESC);

-- 5. Categories / Tags (with soft-delete deleted_at)
CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE,
  slug TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#6366f1',
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_tags_active_name ON tags(deleted_at, name COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_tags_active_slug ON tags(deleted_at, slug COLLATE NOCASE);

-- 6. Media Library (Cloudinary metadata + soft-delete deleted_at)
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  public_id TEXT,
  provider TEXT NOT NULL DEFAULT 'cloudinary',
  type TEXT NOT NULL DEFAULT 'JPEG',
  size_label TEXT,
  added_at INTEGER NOT NULL,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_media_active_added ON media(deleted_at, added_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_active_type ON media(deleted_at, type, added_at DESC);

-- 7. Application Settings (Invoice profile, Cloudflare D1 backup metadata, Cloudinary config)
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL DEFAULT '{}',
  updated_at_iso TEXT NOT NULL
);
