import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'auth-db.json');

const PORT = Number(process.env.AUTH_PORT || 8787);
const HOST = process.env.AUTH_HOST || '127.0.0.1';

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

// Precomputed dummy hash to equalize timing when email is unknown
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

// --- RFC 6238 TOTP (Base32 + HMAC-SHA1) ---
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

function verifyTotpCode(secret, inputCode) {
  const cleanCode = String(inputCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode)) return false;
  const step = Math.floor(Date.now() / 1000 / 30);
  for (const delta of [-1, 0, 1]) {
    if (safeEqualStrings(computeTotpAt(secret, step + delta), cleanCode)) {
      return true;
    }
  }
  return false;
}

// --- Persistent Store ---
async function initDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        pendingChallenges: Array.isArray(parsed.pendingChallenges)
          ? parsed.pendingChallenges
          : [],
      };
    } catch {
      // fall through to fresh store
    }
  }

  const demoPasswordHash = await hashPassword('Studio#2026!Secure');
  const initial = {
    users: [
      {
        id: 'usr_studio_tarohito',
        name: 'Studio Tarohito',
        email: 'admin@mydashboard.id',
        role: 'Owner',
        passwordHash: demoPasswordHash,
        totpEnabled: false,
        totpSecret: null,
        pendingTotpSecret: null,
        createdAt: Date.now(),
      },
    ],
    sessions: [],
    pendingChallenges: [],
  };
  fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), { mode: 0o600 });
  return initial;
}

let db = await initDb();

function saveDb() {
  const now = Date.now();
  db.sessions = db.sessions.filter(
    (s) => s.expiresAt > now && now - s.lastSeenAt <= SESSION_IDLE_MS,
  );
  db.pendingChallenges = db.pendingChallenges.filter((c) => c.expiresAt > now);
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), { mode: 0o600 });
}

// --- Rate Limiter (In-Memory Sliding Window + Lockout) ---
const loginFailures = new Map();

function getRateKey(ip, email) {
  return `${ip}::${email || '*'}`;
}

function checkRateLimit(ip, email) {
  const now = Date.now();
  for (const key of [getRateKey(ip, email), getRateKey(ip, '*')]) {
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
  for (const [key, limit] of [
    [getRateKey(ip, email), MAX_LOGIN_FAILS],
    [getRateKey(ip, '*'), MAX_LOGIN_FAILS * 3],
  ]) {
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
}

// --- HTTP Utilities ---
function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

function parseCookies(req) {
  const header = req.headers.cookie;
  const out = Object.create(null);
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k && k !== '__proto__' && k !== 'constructor') {
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function isHttpsRequest(req) {
  return (
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(req.socket.encrypted)
  );
}

function buildSessionCookie(req, value, maxAgeSeconds) {
  const parts = [
    `sid=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    Pragma: 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=(self)',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      reject({ status: 415, message: 'Content-Type harus application/json.' });
      return;
    }

    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject({ status: 413, message: 'Payload terlalu besar.' });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject({ status: 400, message: 'Format JSON tidak valid.' });
          return;
        }
        // Strip prototype pollution keys
        delete parsed.__proto__;
        delete parsed.constructor;
        delete parsed.prototype;
        resolve(parsed);
      } catch {
        reject({ status: 400, message: 'Body JSON tidak dapat dibaca.' });
      }
    });
    req.on('error', () => reject({ status: 400, message: 'Gagal membaca request.' }));
  });
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin) return true; // non-browser or same-origin navigation without Origin
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

function authenticateRequest(req) {
  const cookies = parseCookies(req);
  const rawSid = cookies.sid;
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

function requireCsrf(req, session) {
  if (!isSameOrigin(req)) {
    return 'Origin tidak diizinkan.';
  }
  const headerToken = req.headers['x-csrf-token'];
  if (typeof headerToken !== 'string' || !safeEqualStrings(headerToken, session.csrfToken)) {
    return 'CSRF token tidak valid atau kedaluwarsa.';
  }
  return null;
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    totpEnabled: Boolean(user.totpEnabled),
  };
}

function createSessionForUser(req, user) {
  const rawSid = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  const ua = String(req.headers['user-agent'] || 'Browser').slice(0, 140);

  const session = {
    id: `ses_${crypto.randomBytes(8).toString('hex')}`,
    idHash: hashSessionId(rawSid),
    userId: user.id,
    csrfToken,
    ip: getClientIp(req),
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

// --- Request Router ---
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;
  const method = (req.method || 'GET').toUpperCase();

  try {
    // GET /api/auth/me
    if (method === 'GET' && pathname === '/api/auth/me') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Sesi tidak aktif.' });
        return;
      }
      const userSessionsCount = db.sessions.filter(
        (s) => s.userId === auth.user.id,
      ).length;
      sendJson(res, 200, {
        user: sanitizeUser(auth.user),
        csrfToken: auth.session.csrfToken,
        activeSessionsCount: userSessionsCount,
      });
      return;
    }

    // POST /api/auth/register
    if (method === 'POST' && pathname === '/api/auth/register') {
      if (!isSameOrigin(req)) {
        sendJson(res, 403, { error: 'Origin tidak diizinkan.' });
        return;
      }
      const body = await readJsonBody(req);
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
      const email = validateEmail(body.email);
      const passErr = validatePasswordInput(body.password);

      if (!name || name.length < 2) {
        sendJson(res, 400, { error: 'Nama minimal 2 karakter.' });
        return;
      }
      if (!email) {
        sendJson(res, 400, { error: 'Format email tidak valid.' });
        return;
      }
      if (passErr) {
        sendJson(res, 400, { error: passErr });
        return;
      }

      const exists = db.users.some((u) => u.email === email);
      if (exists) {
        // Run dummy scrypt to keep timing consistent
        await scryptAsync(body.password, DUMMY_SALT);
        sendJson(res, 409, { error: 'Pendaftaran tidak dapat diproses dengan email tersebut.' });
        return;
      }

      const passwordHash = await hashPassword(body.password);
      const user = {
        id: `usr_${crypto.randomBytes(8).toString('hex')}`,
        name,
        email,
        role: 'Member',
        passwordHash,
        totpEnabled: false,
        totpSecret: null,
        pendingTotpSecret: null,
        createdAt: Date.now(),
      };
      db.users.push(user);

      const { rawSid, session } = createSessionForUser(req, user);
      sendJson(
        res,
        201,
        {
          user: sanitizeUser(user),
          csrfToken: session.csrfToken,
          activeSessionsCount: 1,
        },
        { 'Set-Cookie': buildSessionCookie(req, rawSid, Math.floor(SESSION_TTL_MS / 1000)) },
      );
      return;
    }

    // POST /api/auth/login
    if (method === 'POST' && pathname === '/api/auth/login') {
      if (!isSameOrigin(req)) {
        sendJson(res, 403, { error: 'Origin tidak diizinkan.' });
        return;
      }
      const body = await readJsonBody(req);
      const email = validateEmail(body.email);
      const password = typeof body.password === 'string' ? body.password : '';
      const ip = getClientIp(req);

      const retryAfter = checkRateLimit(ip, email || '*');
      if (retryAfter > 0) {
        sendJson(
          res,
          429,
          {
            error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${retryAfter} detik.`,
            retryAfter,
          },
          { 'Retry-After': String(retryAfter) },
        );
        return;
      }

      if (!email || password.length < 1 || password.length > 128) {
        recordFailure(ip, email || '*');
        sendJson(res, 401, { error: 'Email atau kata sandi salah.' });
        return;
      }

      const user = db.users.find((u) => u.email === email);
      if (!user) {
        // Equalize timing against dummy hash (prevents user enumeration)
        await verifyPassword(password, await DUMMY_HASH_PROMISE);
        recordFailure(ip, email);
        sendJson(res, 401, { error: 'Email atau kata sandi salah.' });
        return;
      }

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        recordFailure(ip, email);
        sendJson(res, 401, { error: 'Email atau kata sandi salah.' });
        return;
      }

      clearFailure(ip, email);

      // Rotate out any prior session cookie (anti session-fixation)
      const cookies = parseCookies(req);
      if (cookies.sid) {
        const oldHash = hashSessionId(cookies.sid);
        db.sessions = db.sessions.filter((s) => s.idHash !== oldHash);
      }

      // If 2FA TOTP is enabled, issue a short-lived challenge token first
      if (user.totpEnabled && user.totpSecret) {
        const challengeToken = crypto.randomBytes(24).toString('base64url');
        db.pendingChallenges.push({
          tokenHash: hashSessionId(challengeToken),
          userId: user.id,
          expiresAt: Date.now() + 5 * 60 * 1000,
        });
        saveDb();
        sendJson(res, 200, {
          requiresTwoFactor: true,
          challengeToken,
        });
        return;
      }

      const { rawSid, session } = createSessionForUser(req, user);
      const userSessionsCount = db.sessions.filter((s) => s.userId === user.id).length;
      sendJson(
        res,
        200,
        {
          user: sanitizeUser(user),
          csrfToken: session.csrfToken,
          activeSessionsCount: userSessionsCount,
        },
        { 'Set-Cookie': buildSessionCookie(req, rawSid, Math.floor(SESSION_TTL_MS / 1000)) },
      );
      return;
    }

    // POST /api/auth/verify-2fa
    if (method === 'POST' && pathname === '/api/auth/verify-2fa') {
      if (!isSameOrigin(req)) {
        sendJson(res, 403, { error: 'Origin tidak diizinkan.' });
        return;
      }
      const body = await readJsonBody(req);
      const challengeToken =
        typeof body.challengeToken === 'string' ? body.challengeToken : '';
      const code = typeof body.code === 'string' ? body.code : '';
      const ip = getClientIp(req);

      const retryAfter = checkRateLimit(ip, '2fa');
      if (retryAfter > 0) {
        sendJson(
          res,
          429,
          { error: `Terlalu banyak percobaan 2FA. Tunggu ${retryAfter} detik.` },
          { 'Retry-After': String(retryAfter) },
        );
        return;
      }

      const chHash = hashSessionId(challengeToken);
      const ch = db.pendingChallenges.find(
        (c) => safeEqualStrings(c.tokenHash, chHash) && c.expiresAt > Date.now(),
      );
      if (!ch) {
        recordFailure(ip, '2fa');
        sendJson(res, 401, { error: 'Tantangan 2FA tidak valid atau sudah kedaluwarsa.' });
        return;
      }

      const user = db.users.find((u) => u.id === ch.userId);
      if (!user || !user.totpSecret || !verifyTotpCode(user.totpSecret, code)) {
        recordFailure(ip, '2fa');
        sendJson(res, 401, { error: 'Kode autentikator 6-digit salah.' });
        return;
      }

      clearFailure(ip, '2fa');
      db.pendingChallenges = db.pendingChallenges.filter((c) => c.tokenHash !== chHash);

      const { rawSid, session } = createSessionForUser(req, user);
      const userSessionsCount = db.sessions.filter((s) => s.userId === user.id).length;
      sendJson(
        res,
        200,
        {
          user: sanitizeUser(user),
          csrfToken: session.csrfToken,
          activeSessionsCount: userSessionsCount,
        },
        { 'Set-Cookie': buildSessionCookie(req, rawSid, Math.floor(SESSION_TTL_MS / 1000)) },
      );
      return;
    }

    // POST /api/auth/logout
    if (method === 'POST' && pathname === '/api/auth/logout') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': buildSessionCookie(req, '', 0) },
        );
        return;
      }
      const csrfErr = requireCsrf(req, auth.session);
      if (csrfErr) {
        sendJson(res, 403, { error: csrfErr });
        return;
      }
      db.sessions = db.sessions.filter((s) => s.id !== auth.session.id);
      saveDb();
      sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': buildSessionCookie(req, '', 0) },
      );
      return;
    }

    // POST /api/auth/logout-all
    if (method === 'POST' && pathname === '/api/auth/logout-all') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Sesi tidak aktif.' });
        return;
      }
      const csrfErr = requireCsrf(req, auth.session);
      if (csrfErr) {
        sendJson(res, 403, { error: csrfErr });
        return;
      }
      db.sessions = db.sessions.filter((s) => s.userId !== auth.user.id);
      saveDb();
      sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': buildSessionCookie(req, '', 0) },
      );
      return;
    }

    // GET /api/auth/sessions
    if (method === 'GET' && pathname === '/api/auth/sessions') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Sesi tidak aktif.' });
        return;
      }
      const list = db.sessions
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
      sendJson(res, 200, { sessions: list });
      return;
    }

    // DELETE /api/auth/sessions/:id
    if (method === 'DELETE' && pathname.startsWith('/api/auth/sessions/')) {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Sesi tidak aktif.' });
        return;
      }
      const csrfErr = requireCsrf(req, auth.session);
      if (csrfErr) {
        sendJson(res, 403, { error: csrfErr });
        return;
      }
      const targetId = pathname.slice('/api/auth/sessions/'.length);
      db.sessions = db.sessions.filter(
        (s) => !(s.userId === auth.user.id && s.id === targetId),
      );
      saveDb();
      const revokingSelf = targetId === auth.session.id;
      sendJson(
        res,
        200,
        { ok: true, revokedCurrent: revokingSelf },
        revokingSelf ? { 'Set-Cookie': buildSessionCookie(req, '', 0) } : {},
      );
      return;
    }

    // POST /api/auth/2fa/setup
    if (method === 'POST' && pathname === '/api/auth/2fa/setup') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Sesi tidak aktif.' });
        return;
      }
      const csrfErr = requireCsrf(req, auth.session);
      if (csrfErr) {
        sendJson(res, 403, { error: csrfErr });
        return;
      }
      const secret = generateBase32Secret(20);
      auth.user.pendingTotpSecret = secret;
      saveDb();

      const label = encodeURIComponent(`MyDashboard:${auth.user.email}`);
      const otpauthUrl = `otpauth://totp/${label}?secret=${secret}&issuer=MyDashboard&algorithm=SHA1&digits=6&period=30`;
      // Provide current live demo code ONLY for local self-enrollment verification helper or testing
      const previewCode = computeTotpAt(secret, Math.floor(Date.now() / 1000 / 30));

      sendJson(res, 200, {
        secret,
        otpauthUrl,
        previewCode,
      });
      return;
    }

    // POST /api/auth/2fa/enable
    if (method === 'POST' && pathname === '/api/auth/2fa/enable') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Sesi tidak aktif.' });
        return;
      }
      const csrfErr = requireCsrf(req, auth.session);
      if (csrfErr) {
        sendJson(res, 403, { error: csrfErr });
        return;
      }
      const body = await readJsonBody(req);
      const pending = auth.user.pendingTotpSecret;
      if (!pending || !verifyTotpCode(pending, body.code)) {
        sendJson(res, 400, { error: 'Kode verifikasi 2FA tidak valid.' });
        return;
      }
      auth.user.totpSecret = pending;
      auth.user.pendingTotpSecret = null;
      auth.user.totpEnabled = true;
      saveDb();
      sendJson(res, 200, { user: sanitizeUser(auth.user) });
      return;
    }

    // POST /api/auth/2fa/disable
    if (method === 'POST' && pathname === '/api/auth/2fa/disable') {
      const auth = authenticateRequest(req);
      if (!auth) {
        sendJson(res, 401, { error: 'Sesi tidak aktif.' });
        return;
      }
      const csrfErr = requireCsrf(req, auth.session);
      if (csrfErr) {
        sendJson(res, 403, { error: csrfErr });
        return;
      }
      const body = await readJsonBody(req);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!(await verifyPassword(password, auth.user.passwordHash))) {
        sendJson(res, 401, { error: 'Konfirmasi kata sandi salah.' });
        return;
      }
      auth.user.totpEnabled = false;
      auth.user.totpSecret = null;
      auth.user.pendingTotpSecret = null;
      saveDb();
      sendJson(res, 200, { user: sanitizeUser(auth.user) });
      return;
    }

    sendJson(res, 404, { error: 'Endpoint tidak ditemukan.' });
  } catch (err) {
    if (err && typeof err.status === 'number') {
      sendJson(res, err.status, { error: err.message });
      return;
    }
    sendJson(res, 500, { error: 'Terjadi kesalahan internal server.' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[auth-api] listening on http://${HOST}:${PORT}`);
});
