import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { secureHeaders } from 'hono/secure-headers';
import { serve } from '@hono/node-server';
import { registerCmsRoutes } from './cmsRoutes.mjs';
import { CMS_SEED_VERSION, SEED_TEAM_USERS } from './cmsSeedData.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'auth-db.json');

const PORT = Number(process.env.AUTH_PORT || 8787);
const HOST = process.env.AUTH_HOST || '127.0.0.1';
const IS_PROD = process.env.NODE_ENV === 'production';
const TRUST_PROXY =
  process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1';
const ENABLE_DEMO_LOGIN =
  process.env.ENABLE_DEMO_LOGIN !== undefined
    ? process.env.ENABLE_DEMO_LOGIN === 'true' || process.env.ENABLE_DEMO_LOGIN === '1'
    : !IS_PROD;
const ALLOW_PUBLIC_REGISTER =
  process.env.ALLOW_PUBLIC_REGISTER !== undefined
    ? process.env.ALLOW_PUBLIC_REGISTER === 'true' || process.env.ALLOW_PUBLIC_REGISTER === '1'
    : !IS_PROD;

const MAX_BODY_BYTES = 8 * 1024; // 8 KB strict anti-DoS cap
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours absolute
const SESSION_IDLE_MS = 30 * 60 * 1000; // 30 minutes idle timeout
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes sliding window
const MAX_LOGIN_FAILS = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes lockout

const COMMON_WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password123',
  'qwerty123',
  'admin123',
  'admin1234',
  'letmein123',
]);

// --- Cryptographic Helpers ---
function loadAtRestEncryptionKey() {
  if (process.env.AUTH_ENCRYPTION_KEY && process.env.AUTH_ENCRYPTION_KEY.trim()) {
    return crypto
      .createHash('sha256')
      .update(process.env.AUTH_ENCRYPTION_KEY.trim())
      .digest();
  }
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const keyPath = path.join(DATA_DIR, '.secret.key');
  if (fs.existsSync(keyPath)) {
    const raw = fs.readFileSync(keyPath, 'utf8').trim();
    if (/^[0-9a-f]{64}$/i.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(keyPath, generated.toString('hex'), { mode: 0o600 });
  return generated;
}

const AT_REST_KEY = loadAtRestEncryptionKey();

function encryptSecretAtRest(plaintext) {
  if (!plaintext) return null;
  if (String(plaintext).startsWith('enc$v1$')) return String(plaintext);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', AT_REST_KEY, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plaintext), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `enc$v1$${iv.toString('hex')}$${tag.toString('hex')}$${encrypted.toString('hex')}`;
}

function decryptSecretAtRest(stored) {
  if (!stored || typeof stored !== 'string') return null;
  if (!stored.startsWith('enc$v1$')) {
    return stored; // Backwards-compatible read of legacy plaintext secret
  }
  const parts = stored.split('$');
  if (parts.length !== 5) return null;
  try {
    const iv = Buffer.from(parts[2], 'hex');
    const tag = Buffer.from(parts[3], 'hex');
    const ciphertext = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', AT_REST_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function scryptAsync(password, saltHex) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      Buffer.from(saltHex, 'hex'),
      64,
      { N: 16384, r: 8, p: 1 },
      (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey.toString('hex'));
      },
    );
  });
}

async function hashPassword(password) {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = await scryptAsync(password, saltHex);
  return `scrypt$16384$8$1$${saltHex}$${hashHex}`;
}

async function verifyPassword(password, stored) {
  const parts = String(stored).split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, , , , saltHex, expectedHex] = parts;
  const actualHex = await scryptAsync(password, saltHex);
  const a = Buffer.from(actualHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const DUMMY_SALT = crypto.randomBytes(16).toString('hex');
const DUMMY_HASH_PROMISE = hashPassword('Dummy#ConstantTime!2026');

function hashSessionId(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function safeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// --- RFC 6238 TOTP (Base32 + HMAC-SHA1 + Anti-Replay) ---
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function generateBase32Secret(bytes = 20) {
  const buf = crypto.randomBytes(bytes);
  let bits = '';
  for (const byte of buf) {
    bits += byte.toString(2).padStart(8, '0');
  }
  let out = '';
  for (let i = 0; i + 5 <= bits.length; i += 5) {
    out += BASE32_ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
  }
  return out;
}

function decodeBase32(secret) {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx !== -1) bits += idx.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

function computeTotpAt(secret, counter) {
  const key = decodeBase32(secret);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

function verifyTotpCode(storedSecret, inputCode, lastUsedStep = -1) {
  const plainSecret = decryptSecretAtRest(storedSecret);
  if (!plainSecret) return null;
  const cleanCode = String(inputCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) return null;
  const currentStep = Math.floor(Date.now() / 1000 / 30);
  for (const delta of [-1, 0, 1]) {
    const candidateStep = currentStep + delta;
    if (typeof lastUsedStep === 'number' && candidateStep <= lastUsedStep) {
      continue;
    }
    if (safeEqualStrings(computeTotpAt(plainSecret, candidateStep), cleanCode)) {
      return candidateStep;
    }
  }
  return null;
}

// --- Persistent Auth Store ---
async function buildSeededTeamUsers(existingUsers) {
  if (IS_PROD) return existingUsers;
  const existingEmails = new Set(
    existingUsers.map((u) => String(u.email || '').toLowerCase()),
  );
  const teamPasswordHash = await hashPassword('Tim#2026!Secure');
  const now = Date.now();
  const additions = [];
  for (let i = 0; i < SEED_TEAM_USERS.length; i += 1) {
    const [name, email, role, totpEnabled] = SEED_TEAM_USERS[i];
    if (existingEmails.has(email.toLowerCase())) continue;
    additions.push({
      id: `usr_team_${i + 1}`,
      name,
      email,
      role,
      passwordHash: teamPasswordHash,
      totpEnabled: Boolean(totpEnabled),
      totpSecret: totpEnabled ? encryptSecretAtRest(generateBase32Secret()) : null,
      pendingTotpSecret: null,
      lastTotpStep: -1,
      createdAt: now - (i + 1) * 3 * 24 * 60 * 60 * 1000,
    });
  }
  return [...existingUsers, ...additions];
}

async function initDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
      const baseUsers = Array.isArray(parsed.users) ? parsed.users : [];
      const sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
      const pendingChallenges = Array.isArray(parsed.pendingChallenges)
        ? parsed.pendingChallenges
        : [];
      // Upgrade any legacy plaintext TOTP secrets to encrypted-at-rest format
      let upgradedSecrets = false;
      for (const u of baseUsers) {
        if (u.totpSecret && !String(u.totpSecret).startsWith('enc$v1$')) {
          u.totpSecret = encryptSecretAtRest(u.totpSecret);
          upgradedSecrets = true;
        }
        if (u.pendingTotpSecret && !String(u.pendingTotpSecret).startsWith('enc$v1$')) {
          u.pendingTotpSecret = encryptSecretAtRest(u.pendingTotpSecret);
          upgradedSecrets = true;
        }
      }
      if (parsed.seedVersion !== CMS_SEED_VERSION || upgradedSecrets) {
        const upgraded = {
          seedVersion: CMS_SEED_VERSION,
          users:
            parsed.seedVersion !== CMS_SEED_VERSION
              ? await buildSeededTeamUsers(baseUsers)
              : baseUsers,
          sessions,
          pendingChallenges,
        };
        fs.writeFileSync(DB_PATH, JSON.stringify(upgraded, null, 2), { mode: 0o600 });
        return upgraded;
      }
      return {
        seedVersion: CMS_SEED_VERSION,
        users: baseUsers,
        sessions,
        pendingChallenges,
      };
    } catch {
      // fall through
    }
  }

  const initialEmail =
    String(process.env.INITIAL_OWNER_EMAIL || 'admin@mydashboard.id')
      .trim()
      .toLowerCase();
  const initialPassword =
    process.env.INITIAL_OWNER_PASSWORD && process.env.INITIAL_OWNER_PASSWORD.length >= 8
      ? process.env.INITIAL_OWNER_PASSWORD
      : IS_PROD
        ? crypto.randomBytes(18).toString('base64url')
        : 'Studio#2026!Secure';

  if (IS_PROD && !process.env.INITIAL_OWNER_PASSWORD) {
    console.warn(
      `[hono-auth] Generated one-time Owner password for ${initialEmail}: ${initialPassword} (set INITIAL_OWNER_PASSWORD in production)`,
    );
  }

  const demoPasswordHash = await hashPassword(initialPassword);
  const owner = {
    id: 'usr_studio_tarohito',
    name: 'Studio Tarohito',
    email: initialEmail,
    role: 'Owner',
    passwordHash: demoPasswordHash,
    totpEnabled: false,
    totpSecret: null,
    pendingTotpSecret: null,
    lastTotpStep: -1,
    createdAt: Date.now(),
  };
  const initial = {
    seedVersion: CMS_SEED_VERSION,
    users: await buildSeededTeamUsers([owner]),
    sessions: [],
    pendingChallenges: [],
  };
  fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), { mode: 0o600 });
  return initial;
}

const db = await initDb();

function saveDb() {
  const now = Date.now();
  db.sessions = db.sessions.filter(
    (s) => s.expiresAt > now && now - s.lastSeenAt <= SESSION_IDLE_MS,
  );
  db.pendingChallenges = db.pendingChallenges.filter((c) => c.expiresAt > now);
  const tmp = `${DB_PATH}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, DB_PATH);
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore cleanup error
    }
    console.error('[hono-auth-db-save-error]', err);
    throw new Error('Gagal menyimpan data autentikasi ke penyimpanan server.');
  }
}

// --- Rate Limiter ---
const loginFailures = new Map();
const actionBuckets = new Map();

function getRateKey(ip, email) {
  return `${ip}::${email || '*'}`;
}

function getAccountRateKey(email) {
  return `acct::${email}`;
}

function checkRateLimit(ip, email) {
  const now = Date.now();
  const keys = [getRateKey(ip, email), getRateKey(ip, '*')];
  if (email && email !== '*') {
    keys.push(getAccountRateKey(email));
  }
  for (const key of keys) {
    const entry = loginFailures.get(key);
    if (!entry) continue;
    if (entry.lockedUntil && entry.lockedUntil > now) {
      return Math.ceil((entry.lockedUntil - now) / 1000);
    }
    entry.timestamps = entry.timestamps.filter((t) => now - t < RATE_WINDOW_MS);
    if (entry.timestamps.length === 0 && (!entry.lockedUntil || entry.lockedUntil <= now)) {
      loginFailures.delete(key);
    }
  }
  return 0;
}

function recordFailure(ip, email) {
  const now = Date.now();
  const targets = [
    [getRateKey(ip, email), MAX_LOGIN_FAILS],
    [getRateKey(ip, '*'), MAX_LOGIN_FAILS * 3],
  ];
  if (email && email !== '*') {
    // Also throttle distributed brute-force attempts against a single account across IPs
    targets.push([getAccountRateKey(email), MAX_LOGIN_FAILS * 2]);
  }
  for (const [key, limit] of targets) {
    const entry = loginFailures.get(key) || { timestamps: [], lockedUntil: 0 };
    entry.timestamps = entry.timestamps.filter((t) => now - t < RATE_WINDOW_MS);
    entry.timestamps.push(now);
    if (entry.timestamps.length >= limit) {
      entry.lockedUntil = now + LOCKOUT_MS;
    }
    loginFailures.set(key, entry);
  }
}

function clearFailure(ip, email) {
  loginFailures.delete(getRateKey(ip, email));
  if (email && email !== '*') {
    loginFailures.delete(getAccountRateKey(email));
  }
}

function consumeActionRateLimit(bucketKey, maxHits, windowMs = RATE_WINDOW_MS) {
  const now = Date.now();
  const prev = actionBuckets.get(bucketKey) || [];
  const active = prev.filter((t) => now - t < windowMs);
  if (active.length >= maxHits) {
    actionBuckets.set(bucketKey, active);
    const oldest = active[0] ?? now;
    return Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
  }
  active.push(now);
  actionBuckets.set(bucketKey, active);
  return 0;
}

// --- Request & Validation Helpers ---
function getClientIp(c) {
  if (TRUST_PROXY) {
    const cfIp = c.req.header('cf-connecting-ip');
    if (cfIp && cfIp.trim()) return cfIp.trim();
    const fwd = c.req.header('x-forwarded-for');
    if (fwd && fwd.trim()) return fwd.split(',')[0].trim();
  }
  const rawAddr = c.env?.incoming?.socket?.remoteAddress;
  return rawAddr || '127.0.0.1';
}

function isHttpsRequest(c) {
  if (TRUST_PROXY && c.req.header('x-forwarded-proto') === 'https') {
    return true;
  }
  return Boolean(c.env?.incoming?.socket?.encrypted);
}

function setSessionCookie(c, rawSid, maxAgeSeconds) {
  setCookie(c, 'sid', rawSid, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    maxAge: maxAgeSeconds,
    secure: isHttpsRequest(c),
  });
}

function normalizeLoopbackHost(rawHost) {
  const clean = String(rawHost || '').trim().toLowerCase();
  if (!clean) return '';
  return clean
    .replace(/^127\.0\.0\.1(?=:|$)/, 'localhost')
    .replace(/^\[::1\](?=:|$)/, 'localhost');
}

function isSameOrigin(c) {
  const origin = c.req.header('origin');
  if (!origin) return true;

  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const allowedEnv = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowedEnv.includes(origin)) return true;

  const candidateHosts = new Set();
  const host = c.req.header('host');
  if (host) candidateHosts.add(host.trim().toLowerCase());

  if (TRUST_PROXY) {
    const fwdHost = c.req.header('x-forwarded-host');
    if (fwdHost) {
      for (const part of fwdHost.split(',')) {
        const trimmed = part.trim().toLowerCase();
        if (trimmed) candidateHosts.add(trimmed);
      }
    }
  }

  if (candidateHosts.has(originHost)) return true;

  const normalizedOrigin = normalizeLoopbackHost(originHost);
  for (const candidate of candidateHosts) {
    if (normalizeLoopbackHost(candidate) === normalizedOrigin) {
      return true;
    }
  }

  return false;
}

async function readSafeJson(c) {
  const contentType = c.req.header('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return { errorStatus: 415, error: 'Content-Type harus application/json.' };
  }
  const lenHeader = Number(c.req.header('content-length') || '0');
  if (lenHeader > MAX_BODY_BYTES) {
    return { errorStatus: 413, error: 'Payload terlalu besar.' };
  }

  const rawText = await c.req.text();
  if (Buffer.byteLength(rawText, 'utf8') > MAX_BODY_BYTES) {
    return { errorStatus: 413, error: 'Payload terlalu besar.' };
  }
  if (!rawText.trim()) return { data: {} };

  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { errorStatus: 400, error: 'Format JSON tidak valid.' };
    }
    delete parsed.__proto__;
    delete parsed.constructor;
    delete parsed.prototype;
    return { data: parsed };
  } catch {
    return { errorStatus: 400, error: 'Body JSON tidak dapat dibaca.' };
  }
}

const VALID_ROLES = new Set(['Owner', 'Admin', 'Editor', 'Author']);

function normalizeRole(role) {
  if (VALID_ROLES.has(role)) return role;
  return 'Author';
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: normalizeRole(user.role),
    totpEnabled: Boolean(user.totpEnabled),
    createdAt: typeof user.createdAt === 'number' ? user.createdAt : Date.now(),
  };
}

function createSessionForUser(c, user) {
  const rawSid = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  const ua = String(c.req.header('user-agent') || 'Browser').slice(0, 140);

  const session = {
    id: `ses_${crypto.randomBytes(8).toString('hex')}`,
    idHash: hashSessionId(rawSid),
    userId: user.id,
    csrfToken,
    ip: getClientIp(c),
    userAgent: ua,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };

  db.sessions.push(session);
  saveDb();
  return { rawSid, session };
}

function validateEmail(raw) {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 5 || email.length > 160) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

function validatePasswordInput(raw) {
  if (typeof raw !== 'string') return 'Kata sandi wajib diisi.';
  if (raw.length < 8) return 'Kata sandi minimal 8 karakter.';
  if (raw.length > 128) return 'Kata sandi maksimal 128 karakter.';
  if (COMMON_WEAK_PASSWORDS.has(raw.toLowerCase())) {
    return 'Kata sandi terlalu umum dan mudah ditebak.';
  }
  return null;
}

function authenticateContext(c) {
  const rawSid = getCookie(c, 'sid');
  if (!rawSid) return null;

  const sidHash = hashSessionId(rawSid);
  const now = Date.now();
  const session = db.sessions.find((s) => safeEqualStrings(s.idHash, sidHash));
  if (!session) return null;

  if (session.expiresAt <= now || now - session.lastSeenAt > SESSION_IDLE_MS) {
    db.sessions = db.sessions.filter((s) => s.idHash !== sidHash);
    saveDb();
    return null;
  }

  const user = db.users.find((u) => u.id === session.userId);
  if (!user) return null;

  session.lastSeenAt = now;
  saveDb();
  return { session, user };
}

// --- Hono App & Security Middlewares ---
const app = new Hono();

app.use(
  '*',
  secureHeaders({
    xContentTypeOptions: 'nosniff',
    xFrameOptions: 'DENY',
    referrerPolicy: 'strict-origin-when-cross-origin',
    crossOriginOpenerPolicy: 'same-origin',
    permissionsPolicy: {
      camera: [],
      geolocation: [],
      microphone: ['self'],
    },
  }),
);

app.use('*', async (c, next) => {
  await next();
  if (!c.res.headers.has('Content-Security-Policy')) {
    c.header(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
  }
});

app.use('/api/auth/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store, no-cache, must-revalidate');
  c.header('Pragma', 'no-cache');
});

const requireOrigin = async (c, next) => {
  if (!isSameOrigin(c)) {
    return c.json({ error: 'Permintaan ditolak.' }, 403);
  }
  await next();
};

const requireAuth = async (c, next) => {
  const auth = authenticateContext(c);
  if (!auth) {
    return c.json({ error: 'Sesi tidak aktif.' }, 401);
  }
  c.set('auth', auth);
  await next();
};

const requireCsrf = async (c, next) => {
  if (!isSameOrigin(c)) {
    return c.json({ error: 'Permintaan ditolak.' }, 403);
  }
  const auth = c.get('auth');
  const headerToken = c.req.header('x-csrf-token');
  if (!headerToken || !safeEqualStrings(headerToken, auth.session.csrfToken)) {
    return c.json({ error: 'Permintaan tidak sah atau sesi berakhir.' }, 403);
  }
  await next();
};

const requireRole = (allowedRoles) => async (c, next) => {
  const { auth } = c.var;
  const role = normalizeRole(auth?.user?.role);
  if (!allowedRoles.includes(role)) {
    return c.json({ error: 'Anda tidak memiliki izin untuk aksi ini.' }, 403);
  }
  await next();
};

// --- Routes ---
app.get('/api/health', (c) => c.json({ ok: true }));

app.get('/api/auth/config', (c) =>
  c.json({
    demoLoginEnabled: ENABLE_DEMO_LOGIN,
    publicRegisterEnabled: ALLOW_PUBLIC_REGISTER,
  }),
);

app.get('/api/auth/me', requireAuth, (c) => {
  const { auth } = c.var;
  const activeSessionsCount = db.sessions.filter(
    (s) => s.userId === auth.user.id,
  ).length;
  return c.json({
    user: sanitizeUser(auth.user),
    csrfToken: auth.session.csrfToken,
    activeSessionsCount,
  });
});

app.patch('/api/auth/profile', requireAuth, requireCsrf, async (c) => {
  const { auth } = c.var;
  const parsed = await readSafeJson(c);
  if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);
  const body = parsed.data;

  if (typeof body.name === 'string') {
    const nextName = body.name.trim().slice(0, 80);
    if (nextName.length < 2) {
      return c.json({ error: 'Nama minimal 2 karakter.' }, 400);
    }
    auth.user.name = nextName;
  }

  saveDb();
  return c.json({ user: sanitizeUser(auth.user) });
});

app.post('/api/auth/demo', requireOrigin, async (c) => {
  if (!ENABLE_DEMO_LOGIN) {
    return c.json({ error: 'Login akun demo dinonaktifkan pada lingkungan ini.' }, 403);
  }

  const ip = getClientIp(c);
  const retryAfter = consumeActionRateLimit(`demo::${ip}`, 15, RATE_WINDOW_MS);
  if (retryAfter > 0) {
    c.header('Retry-After', String(retryAfter));
    return c.json(
      { error: `Terlalu banyak permintaan. Coba lagi dalam ${retryAfter} detik.`, retryAfter },
      429,
    );
  }

  const demoUser =
    db.users.find((u) => u.id === 'usr_studio_tarohito') ||
    db.users.find((u) => normalizeRole(u.role) === 'Owner');
  if (!demoUser) {
    return c.json({ error: 'Akun demo tidak tersedia.' }, 404);
  }

  const oldSid = getCookie(c, 'sid');
  if (oldSid) {
    const oldHash = hashSessionId(oldSid);
    db.sessions = db.sessions.filter((s) => s.idHash !== oldHash);
  }

  if (demoUser.totpEnabled && demoUser.totpSecret) {
    const challengeToken = crypto.randomBytes(24).toString('base64url');
    db.pendingChallenges.push({
      tokenHash: hashSessionId(challengeToken),
      userId: demoUser.id,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    saveDb();
    return c.json({
      requiresTwoFactor: true,
      challengeToken,
    });
  }

  const { rawSid, session } = createSessionForUser(c, demoUser);
  const activeSessionsCount = db.sessions.filter((s) => s.userId === demoUser.id).length;
  setSessionCookie(c, rawSid, Math.floor(SESSION_TTL_MS / 1000));
  return c.json({
    user: sanitizeUser(demoUser),
    csrfToken: session.csrfToken,
    activeSessionsCount,
  });
});

app.post('/api/auth/register', requireOrigin, async (c) => {
  if (!ALLOW_PUBLIC_REGISTER) {
    return c.json(
      { error: 'Pendaftaran publik dinonaktifkan. Hubungi Admin atau Pemilik untuk undangan akun.' },
      403,
    );
  }

  const ip = getClientIp(c);
  const retryAfter = consumeActionRateLimit(`register::${ip}`, 5, RATE_WINDOW_MS);
  if (retryAfter > 0) {
    c.header('Retry-After', String(retryAfter));
    return c.json(
      { error: `Terlalu banyak percobaan pendaftaran. Coba lagi dalam ${retryAfter} detik.`, retryAfter },
      429,
    );
  }

  const parsed = await readSafeJson(c);
  if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);
  const body = parsed.data;

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
  const email = validateEmail(body.email);
  const passErr = validatePasswordInput(body.password);

  if (!name || name.length < 2) {
    return c.json({ error: 'Nama minimal 2 karakter.' }, 400);
  }
  if (!email) {
    return c.json({ error: 'Format email tidak valid.' }, 400);
  }
  if (passErr) {
    return c.json({ error: passErr }, 400);
  }

  const exists = db.users.some((u) => u.email === email);
  if (exists) {
    await scryptAsync(body.password, DUMMY_SALT);
    return c.json(
      { error: 'Pendaftaran tidak dapat diproses dengan email tersebut.' },
      409,
    );
  }

  const passwordHash = await hashPassword(body.password);
  const user = {
    id: `usr_${crypto.randomBytes(8).toString('hex')}`,
    name,
    email,
    role: 'Author',
    passwordHash,
    totpEnabled: false,
    totpSecret: null,
    pendingTotpSecret: null,
    lastTotpStep: -1,
    createdAt: Date.now(),
  };
  db.users.push(user);

  const { rawSid, session } = createSessionForUser(c, user);
  setSessionCookie(c, rawSid, Math.floor(SESSION_TTL_MS / 1000));
  return c.json(
    {
      user: sanitizeUser(user),
      csrfToken: session.csrfToken,
      activeSessionsCount: 1,
    },
    201,
  );
});

app.post('/api/auth/login', requireOrigin, async (c) => {
  const parsed = await readSafeJson(c);
  if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);
  const body = parsed.data;

  const email = validateEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  const ip = getClientIp(c);

  const retryAfter = checkRateLimit(ip, email || '*');
  if (retryAfter > 0) {
    c.header('Retry-After', String(retryAfter));
    return c.json(
      {
        error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${retryAfter} detik.`,
        retryAfter,
      },
      429,
    );
  }

  if (!email || password.length < 1 || password.length > 128) {
    recordFailure(ip, email || '*');
    return c.json({ error: 'Email atau kata sandi salah.' }, 401);
  }

  const user = db.users.find((u) => u.email === email);
  if (!user) {
    await verifyPassword(password, await DUMMY_HASH_PROMISE);
    recordFailure(ip, email);
    return c.json({ error: 'Email atau kata sandi salah.' }, 401);
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    recordFailure(ip, email);
    return c.json({ error: 'Email atau kata sandi salah.' }, 401);
  }

  clearFailure(ip, email);

  // Rotate out any prior session cookie (anti session-fixation)
  const oldSid = getCookie(c, 'sid');
  if (oldSid) {
    const oldHash = hashSessionId(oldSid);
    db.sessions = db.sessions.filter((s) => s.idHash !== oldHash);
  }

  if (user.totpEnabled && user.totpSecret) {
    const challengeToken = crypto.randomBytes(24).toString('base64url');
    db.pendingChallenges.push({
      tokenHash: hashSessionId(challengeToken),
      userId: user.id,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });
    saveDb();
    return c.json({
      requiresTwoFactor: true,
      challengeToken,
    });
  }

  const { rawSid, session } = createSessionForUser(c, user);
  const activeSessionsCount = db.sessions.filter(
    (s) => s.userId === user.id,
  ).length;
  setSessionCookie(c, rawSid, Math.floor(SESSION_TTL_MS / 1000));
  return c.json({
    user: sanitizeUser(user),
    csrfToken: session.csrfToken,
    activeSessionsCount,
  });
});

app.post('/api/auth/verify-2fa', requireOrigin, async (c) => {
  const parsed = await readSafeJson(c);
  if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);
  const body = parsed.data;

  const challengeToken =
    typeof body.challengeToken === 'string' ? body.challengeToken : '';
  const code = typeof body.code === 'string' ? body.code : '';
  const ip = getClientIp(c);

  const retryAfter = checkRateLimit(ip, '2fa');
  if (retryAfter > 0) {
    c.header('Retry-After', String(retryAfter));
    return c.json(
      { error: `Terlalu banyak percobaan 2FA. Tunggu ${retryAfter} detik.` },
      429,
    );
  }

  const chHash = hashSessionId(challengeToken);
  const ch = db.pendingChallenges.find(
    (item) => safeEqualStrings(item.tokenHash, chHash) && item.expiresAt > Date.now(),
  );
  if (!ch) {
    recordFailure(ip, '2fa');
    return c.json(
      { error: 'Tantangan 2FA tidak valid atau sudah kedaluwarsa.' },
      401,
    );
  }

  const user = db.users.find((u) => u.id === ch.userId);
  const matchedStep =
    user && user.totpSecret
      ? verifyTotpCode(user.totpSecret, code, user.lastTotpStep ?? -1)
      : null;
  if (!user || matchedStep === null) {
    recordFailure(ip, '2fa');
    return c.json({ error: 'Kode autentikator 6-digit salah atau sudah digunakan.' }, 401);
  }

  clearFailure(ip, '2fa');
  user.lastTotpStep = matchedStep;
  db.pendingChallenges = db.pendingChallenges.filter((item) => item.tokenHash !== chHash);

  const { rawSid, session } = createSessionForUser(c, user);
  const activeSessionsCount = db.sessions.filter(
    (s) => s.userId === user.id,
  ).length;
  setSessionCookie(c, rawSid, Math.floor(SESSION_TTL_MS / 1000));
  return c.json({
    user: sanitizeUser(user),
    csrfToken: session.csrfToken,
    activeSessionsCount,
  });
});

app.post('/api/auth/logout', requireOrigin, async (c) => {
  const auth = authenticateContext(c);
  if (!auth) {
    deleteCookie(c, 'sid', { path: '/' });
    return c.json({ ok: true });
  }
  const headerToken = c.req.header('x-csrf-token');
  if (!headerToken || !safeEqualStrings(headerToken, auth.session.csrfToken)) {
    return c.json({ error: 'CSRF token tidak valid atau kedaluwarsa.' }, 403);
  }
  db.sessions = db.sessions.filter((s) => s.id !== auth.session.id);
  saveDb();
  deleteCookie(c, 'sid', { path: '/' });
  return c.json({ ok: true });
});

app.post('/api/auth/logout-all', requireAuth, requireCsrf, (c) => {
  const { auth } = c.var;
  db.sessions = db.sessions.filter((s) => s.userId !== auth.user.id);
  saveDb();
  deleteCookie(c, 'sid', { path: '/' });
  return c.json({ ok: true });
});

app.get('/api/auth/sessions', requireAuth, (c) => {
  const { auth } = c.var;
  const sessions = db.sessions
    .filter((s) => s.userId === auth.user.id)
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
    .map((s) => ({
      id: s.id,
      ip: s.ip,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      isCurrent: s.id === auth.session.id,
    }));
  return c.json({ sessions });
});

app.delete('/api/auth/sessions/:id', requireAuth, requireCsrf, (c) => {
  const { auth } = c.var;
  const targetId = c.req.param('id');
  db.sessions = db.sessions.filter(
    (s) => !(s.userId === auth.user.id && s.id === targetId),
  );
  saveDb();
  const revokedCurrent = targetId === auth.session.id;
  if (revokedCurrent) {
    deleteCookie(c, 'sid', { path: '/' });
  }
  return c.json({ ok: true, revokedCurrent });
});

app.post('/api/auth/2fa/setup', requireAuth, requireCsrf, (c) => {
  const { auth } = c.var;
  const secret = generateBase32Secret(20);
  auth.user.pendingTotpSecret = encryptSecretAtRest(secret);
  saveDb();

  const label = encodeURIComponent(`MyDashboard:${auth.user.email}`);
  const otpauthUrl = `otpauth://totp/${label}?secret=${secret}&issuer=MyDashboard&algorithm=SHA1&digits=6&period=30`;

  return c.json({ secret, otpauthUrl });
});

app.post('/api/auth/2fa/enable', requireAuth, requireCsrf, async (c) => {
  const { auth } = c.var;
  const retryAfter = consumeActionRateLimit(`2fa-enable::${auth.user.id}`, 8, RATE_WINDOW_MS);
  if (retryAfter > 0) {
    c.header('Retry-After', String(retryAfter));
    return c.json(
      { error: `Terlalu banyak percobaan aktivasi 2FA. Coba lagi dalam ${retryAfter} detik.` },
      429,
    );
  }

  const parsed = await readSafeJson(c);
  if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);

  const pending = auth.user.pendingTotpSecret;
  const matchedStep = pending
    ? verifyTotpCode(pending, parsed.data.code, auth.user.lastTotpStep ?? -1)
    : null;
  if (!pending || matchedStep === null) {
    return c.json({ error: 'Kode verifikasi 2FA tidak valid.' }, 400);
  }
  auth.user.totpSecret = encryptSecretAtRest(decryptSecretAtRest(pending));
  auth.user.pendingTotpSecret = null;
  auth.user.totpEnabled = true;
  auth.user.lastTotpStep = matchedStep;
  saveDb();
  return c.json({ user: sanitizeUser(auth.user) });
});

app.post('/api/auth/2fa/disable', requireAuth, requireCsrf, async (c) => {
  const { auth } = c.var;
  const retryAfter = consumeActionRateLimit(`2fa-disable::${auth.user.id}`, 5, RATE_WINDOW_MS);
  if (retryAfter > 0) {
    c.header('Retry-After', String(retryAfter));
    return c.json(
      { error: `Terlalu banyak percobaan. Coba lagi dalam ${retryAfter} detik.` },
      429,
    );
  }

  const parsed = await readSafeJson(c);
  if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);

  const password =
    typeof parsed.data.password === 'string' ? parsed.data.password : '';
  if (!(await verifyPassword(password, auth.user.passwordHash))) {
    return c.json({ error: 'Konfirmasi kata sandi salah.' }, 401);
  }
  auth.user.totpEnabled = false;
  auth.user.totpSecret = null;
  auth.user.pendingTotpSecret = null;
  auth.user.lastTotpStep = -1;
  saveDb();
  return c.json({ user: sanitizeUser(auth.user) });
});

// --- Multi-User Management Routes (Owner & Admin) ---
app.get('/api/users', requireAuth, requireRole(['Owner', 'Admin']), (c) => {
  const now = Date.now();
  const users = db.users
    .slice()
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .map((u) => ({
      ...sanitizeUser(u),
      activeSessionsCount: db.sessions.filter(
        (s) =>
          s.userId === u.id &&
          s.expiresAt > now &&
          now - s.lastSeenAt <= SESSION_IDLE_MS,
      ).length,
    }));
  return c.json({ users });
});

app.post(
  '/api/users',
  requireAuth,
  requireCsrf,
  requireRole(['Owner', 'Admin']),
  async (c) => {
    const { auth } = c.var;
    const actorRole = normalizeRole(auth.user.role);
    const parsed = await readSafeJson(c);
    if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);
    const body = parsed.data;

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const email = validateEmail(body.email);
    const requestedRole = typeof body.role === 'string' ? body.role : 'Author';
    const passErr = validatePasswordInput(body.password);

    if (!name || name.length < 2) {
      return c.json({ error: 'Nama minimal 2 karakter.' }, 400);
    }
    if (!email) {
      return c.json({ error: 'Format email tidak valid.' }, 400);
    }
    if (!VALID_ROLES.has(requestedRole)) {
      return c.json({ error: 'Peran pengguna tidak valid.' }, 400);
    }
    if (actorRole !== 'Owner' && requestedRole === 'Owner') {
      return c.json({ error: 'Hanya Pemilik yang dapat menambahkan Pemilik baru.' }, 403);
    }
    if (passErr) {
      return c.json({ error: passErr }, 400);
    }
    if (db.users.some((u) => u.email === email)) {
      return c.json({ error: 'Email tersebut sudah terdaftar.' }, 409);
    }

    const passwordHash = await hashPassword(body.password);
    const newUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      name,
      email,
      role: requestedRole,
      passwordHash,
      totpEnabled: false,
      totpSecret: null,
      pendingTotpSecret: null,
      lastTotpStep: -1,
      createdAt: Date.now(),
    };
    db.users.push(newUser);
    saveDb();

    return c.json(
      { user: { ...sanitizeUser(newUser), activeSessionsCount: 0 } },
      201,
    );
  },
);

app.patch(
  '/api/users/:id',
  requireAuth,
  requireCsrf,
  requireRole(['Owner', 'Admin']),
  async (c) => {
    const { auth } = c.var;
    const actorRole = normalizeRole(auth.user.role);
    const targetId = c.req.param('id');
    const target = db.users.find((u) => u.id === targetId);
    if (!target) {
      return c.json({ error: 'Pengguna tidak ditemukan.' }, 404);
    }

    const targetRole = normalizeRole(target.role);
    if (actorRole !== 'Owner' && targetRole === 'Owner') {
      return c.json({ error: 'Admin tidak dapat mengubah akun Pemilik.' }, 403);
    }

    const parsed = await readSafeJson(c);
    if (parsed.error) return c.json({ error: parsed.error }, parsed.errorStatus);
    const body = parsed.data;

    let roleChanged = false;
    let passwordChanged = false;

    if (typeof body.name === 'string') {
      const nextName = body.name.trim().slice(0, 80);
      if (nextName.length < 2) {
        return c.json({ error: 'Nama minimal 2 karakter.' }, 400);
      }
      target.name = nextName;
    }

    if (typeof body.role === 'string') {
      if (!VALID_ROLES.has(body.role)) {
        return c.json({ error: 'Peran pengguna tidak valid.' }, 400);
      }
      if (actorRole !== 'Owner' && body.role === 'Owner') {
        return c.json({ error: 'Hanya Pemilik yang dapat menetapkan peran Pemilik.' }, 403);
      }
      if (targetRole === 'Owner' && body.role !== 'Owner') {
        const ownerCount = db.users.filter((u) => normalizeRole(u.role) === 'Owner').length;
        if (ownerCount <= 1) {
          return c.json(
            { error: 'Minimal harus ada satu akun Pemilik aktif.' },
            400,
          );
        }
      }
      if (body.role !== targetRole) {
        roleChanged = true;
      }
      target.role = body.role;
    }

    if (typeof body.password === 'string' && body.password.length > 0) {
      const passErr = validatePasswordInput(body.password);
      if (passErr) {
        return c.json({ error: passErr }, 400);
      }
      target.passwordHash = await hashPassword(body.password);
      passwordChanged = true;
    }

    // Revoke existing sessions whenever password or role changes
    if (passwordChanged || roleChanged) {
      db.sessions = db.sessions.filter(
        (s) => s.userId !== target.id || (target.id === auth.user.id && s.id === auth.session.id),
      );
    }

    saveDb();
    const now = Date.now();
    const activeSessionsCount = db.sessions.filter(
      (s) =>
        s.userId === target.id &&
        s.expiresAt > now &&
        now - s.lastSeenAt <= SESSION_IDLE_MS,
    ).length;

    return c.json({
      user: { ...sanitizeUser(target), activeSessionsCount },
    });
  },
);

app.delete(
  '/api/users/:id',
  requireAuth,
  requireCsrf,
  requireRole(['Owner', 'Admin']),
  (c) => {
    const { auth } = c.var;
    const actorRole = normalizeRole(auth.user.role);
    const targetId = c.req.param('id');

    if (targetId === auth.user.id) {
      return c.json({ error: 'Anda tidak dapat menghapus akun Anda sendiri.' }, 400);
    }

    const target = db.users.find((u) => u.id === targetId);
    if (!target) {
      return c.json({ error: 'Pengguna tidak ditemukan.' }, 404);
    }

    const targetRole = normalizeRole(target.role);
    if (actorRole !== 'Owner' && targetRole === 'Owner') {
      return c.json({ error: 'Admin tidak dapat menghapus akun Pemilik.' }, 403);
    }
    if (targetRole === 'Owner') {
      const ownerCount = db.users.filter((u) => normalizeRole(u.role) === 'Owner').length;
      if (ownerCount <= 1) {
        return c.json({ error: 'Minimal harus ada satu akun Pemilik aktif.' }, 400);
      }
    }

    db.users = db.users.filter((u) => u.id !== targetId);
    db.sessions = db.sessions.filter((s) => s.userId !== targetId);
    saveDb();
    return c.json({ ok: true });
  },
);

registerCmsRoutes(app, {
  dataDir: DATA_DIR,
  requireAuth,
  requireCsrf,
  normalizeRole,
});

app.notFound((c) =>
  c.json({ error: 'Endpoint tidak ditemukan.', code: 'NOT_FOUND' }, 404),
);

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return c.json(
      {
        error: err.message || 'Permintaan tidak dapat diproses.',
        code: 'HTTP_ERROR',
      },
      err.status,
    );
  }
  console.error('[hono-auth-error]', err);
  return c.json(
    {
      error: 'Terjadi kesalahan internal server.',
      code: 'SERVER_ERROR',
    },
    500,
  );
});

process.on('unhandledRejection', (reason) => {
  console.error('[hono-auth-unhandled-rejection]', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[hono-auth-uncaught-exception]', err);
});

serve({ fetch: app.fetch, port: PORT, hostname: HOST }, () => {
  console.log(`[hono-auth] listening on http://${HOST}:${PORT}`);
});
