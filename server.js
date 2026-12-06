/**
 * ============================================================================
 * GRAND ROYAL PALACE - CENTRAL DATABASE SERVER & REST API
 * MySQL-backed database server with a JSON-file fallback
 * ============================================================================
 */

require('dotenv').config();

if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12) {
  console.error('[Configuration Error] Set a private ADMIN_PASSWORD of at least 12 characters in .env before starting the server.');
  process.exit(1);
}

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const DB_FILE = path.join(__dirname, 'hotel_database.json');
const ADMIN_CREDENTIAL_FILE = path.join(__dirname, 'hotel_admin_credentials.json');
const MENU_IMAGE_DIR = path.join(__dirname, 'uploads', 'menu-images');
const MAX_MENU_IMAGE_BYTES = 3 * 1024 * 1024;
const ADMIN_CREDENTIAL_PERSISTENCE_DISABLED = process.env.DISABLE_ADMIN_CREDENTIAL_PERSISTENCE === 'true';
const ADMIN_CREDENTIAL_PERSISTENCE_ERROR =
  'Administrator credential changes are disabled on this no-disk host. Update ADMIN_USERNAME and ADMIN_PASSWORD in the hosting environment settings.';
const configuredCorsOrigins = process.env.CORS_ORIGINS || process.env.ALLOWED_CORS_ORIGINS || '';
const ALLOWED_CORS_ORIGINS = new Set([
  ...(configuredCorsOrigins.split(',').map(origin => origin.trim()).filter(Boolean)),
  'http://localhost:5500',
  'http://127.0.0.1:5500'
]);
const COLLECTIONS = ['rooms', 'bookings', 'orders', 'staff', 'partners', 'menu'];
const CUSTOMER_SESSION_COOKIE = 'hotel_customer_session';
const ADMIN_SESSION_COOKIE = 'hotel_admin_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const CUSTOMER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MYSQL_COLLECTION_TABLES = {
  rooms: 'hotel_rooms',
  bookings: 'hotel_bookings',
  orders: 'hotel_orders',
  staff: 'hotel_staff',
  partners: 'hotel_partners',
  menu: 'hotel_menu'
};
let mysqlPool = null;
let mailTransport = null;
let saveQueue = Promise.resolve();
const sessions = new Map();
const loginAttempts = new Map();
const pendingCustomerEmails = new Set();
let adminCredentialOverride = loadAdminCredentialOverride();
let adminPasswordReset = null;
let adminPasswordResetRequestedAt = 0;

// MIME types for static assets
const MIME_TYPES = {
  '.html': 'text/html; charset=UTF-8',
  '.css': 'text/css; charset=UTF-8',
  '.js': 'application/javascript; charset=UTF-8',
  '.json': 'application/json; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Initial Database Template
function getInitialDatabase() {
  return {
    version: '3.0',
    createdAt: new Date().toISOString(),
    lastModified: new Date().toISOString(),
    settings: {
      hotelName: 'Grand Royal Palace Hotel & Resort',
      gstin: '07AAAAA0000A1Z5',
      address: 'Palace Road, Marine Bay Boulevard, Mumbai - 400001',
      phone: '+91 22 8899 7700',
      email: 'concierge@grandroyalpalace.com'
    },
    rooms: [],
    bookings: [],
    orders: [],
    staff: [],
    partners: [],
    menu: [],
    customerAccounts: [],
    roomReviews: []
  };
}

// Load or Initialize JSON fallback database
function loadDatabase() {
  if (!fs.existsSync(DB_FILE)) {
    console.log('[Database] hotel_database.json not found. Initializing new database file...');
    const initialDb = getInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initialDb, null, 2), 'utf8');
    return initialDb;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('[Database Error] Failed to read database, creating fresh backup:', err);
    const backupDb = getInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(backupDb, null, 2), 'utf8');
    return backupDb;
  }
}

function hasStoredRecords(data) {
  return COLLECTIONS.some(collection => Array.isArray(data[collection]) && data[collection].length > 0);
}

async function initializeMySql() {
  if (!process.env.MYSQL_HOST) return null;
  if (!process.env.MYSQL_DATABASE || !process.env.MYSQL_USER) {
    throw new Error('MYSQL_DATABASE and MYSQL_USER are required when MYSQL_HOST is set.');
  }

  const mysql = require('mysql2/promise');
  mysqlPool = mysql.createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit: 10,
    charset: 'utf8mb4',
    ...(process.env.MYSQL_SSL === 'true'
      ? { ssl: process.env.MYSQL_SSL_CA ? { ca: process.env.MYSQL_SSL_CA.replace(/\\n/g, '\n') } : {} }
      : {})
  });

  for (const table of Object.values(MYSQL_COLLECTION_TABLES)) {
    await mysqlPool.query(
      `CREATE TABLE IF NOT EXISTS \`${table}\` (
        record_key VARCHAR(191) NOT NULL PRIMARY KEY,
        payload JSON NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    );
  }
  await mysqlPool.query(
    `CREATE TABLE IF NOT EXISTS hotel_settings (
      setting_key VARCHAR(64) NOT NULL PRIMARY KEY,
      payload JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );
  await mysqlPool.query(
    `CREATE TABLE IF NOT EXISTS hotel_metadata (
      metadata_key VARCHAR(64) NOT NULL PRIMARY KEY,
      metadata_value VARCHAR(255) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );
  await mysqlPool.query(
    `CREATE TABLE IF NOT EXISTS hotel_customer_accounts (
      record_key VARCHAR(191) NOT NULL PRIMARY KEY,
      email_normalized VARCHAR(191) NOT NULL UNIQUE,
      payload JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );
  await mysqlPool.query(
    `CREATE TABLE IF NOT EXISTS hotel_room_reviews (
      record_key VARCHAR(191) NOT NULL PRIMARY KEY,
      payload JSON NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  );

  const loaded = getInitialDatabase();
  for (const [collection, table] of Object.entries(MYSQL_COLLECTION_TABLES)) {
    const [rows] = await mysqlPool.query(`SELECT payload FROM \`${table}\``);
    loaded[collection] = rows.map(row => typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload);
  }
  const [settingsRows] = await mysqlPool.query(
    'SELECT payload FROM hotel_settings WHERE setting_key = ?',
    ['hotelConfig']
  );
  if (settingsRows.length) {
    const value = settingsRows[0].payload;
    loaded.settings = typeof value === 'string' ? JSON.parse(value) : value;
  }
  const [metadataRows] = await mysqlPool.query(
    'SELECT metadata_value FROM hotel_metadata WHERE metadata_key = ?',
    ['lastModified']
  );
  if (metadataRows.length) loaded.lastModified = metadataRows[0].metadata_value;
  const [customerRows] = await mysqlPool.query('SELECT payload FROM hotel_customer_accounts');
  loaded.customerAccounts = customerRows.map(row => typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload);
  const [reviewRows] = await mysqlPool.query('SELECT payload FROM hotel_room_reviews');
  loaded.roomReviews = reviewRows.map(row => typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload);

  if (!hasStoredRecords(loaded)) {
    if (fs.existsSync(DB_FILE)) {
      const legacyData = loadDatabase();
      if (hasStoredRecords(legacyData)) {
        const customerAccounts = loaded.customerAccounts;
        const roomReviews = loaded.roomReviews;
        Object.assign(loaded, legacyData);
        loaded.customerAccounts = customerAccounts;
        loaded.roomReviews = roomReviews;
        console.log('[Database] Importing existing JSON data into MySQL.');
        await saveDatabase(loaded);
      }
    }
  }

  console.log(`[Database] Connected to MySQL database "${process.env.MYSQL_DATABASE}".`);
  return loaded;
}

async function persistMySql(data) {
  const connection = await mysqlPool.getConnection();
  try {
    await connection.beginTransaction();
    for (const [collection, table] of Object.entries(MYSQL_COLLECTION_TABLES)) {
      await connection.query(`DELETE FROM \`${table}\``);
      const records = data[collection] || [];
      if (records.length) {
        const values = records.map(record => [
          String(collection === 'rooms' ? record.room_no : record.id),
          JSON.stringify(record)
        ]);
        await connection.query(
          `INSERT INTO \`${table}\` (record_key, payload) VALUES ?`,
          [values]
        );
      }
    }
    await connection.query(
      'INSERT INTO hotel_settings (setting_key, payload) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload)',
      ['hotelConfig', JSON.stringify(data.settings || {})]
    );
    await connection.query('DELETE FROM hotel_customer_accounts');
    const accounts = data.customerAccounts || [];
    if (accounts.length) {
    await connection.query(
      'INSERT INTO hotel_customer_accounts (record_key, email_normalized, payload) VALUES ?',
      [accounts.map(account => [String(account.id), account.emailNormalized, JSON.stringify(account)])]
    );
    }
    await connection.query('DELETE FROM hotel_room_reviews');
    const reviews = data.roomReviews || [];
    if (reviews.length) {
    await connection.query(
      'INSERT INTO hotel_room_reviews (record_key, payload) VALUES ?',
      [reviews.map(review => [String(review.id), JSON.stringify(review)])]
    );
    }
    await connection.query(
      'INSERT INTO hotel_metadata (metadata_key, metadata_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE metadata_value = VALUES(metadata_value)',
      ['lastModified', data.lastModified]
    );
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

// Persist each complete snapshot atomically to the configured storage engine.
function saveDatabase(data) {
  data.lastModified = new Date().toISOString();
  const snapshot = JSON.parse(JSON.stringify(data));
  const persist = async () => {
    if (mysqlPool) {
      await persistMySql(snapshot);
    } else {
      fs.writeFileSync(DB_FILE, JSON.stringify(snapshot, null, 2), 'utf8');
    }
    console.log(`[Database] Changes saved at ${snapshot.lastModified}`);
  };
  saveQueue = saveQueue.catch(() => {}).then(persist);
  return saveQueue;
}

// In-Memory DB Cache
let database = getInitialDatabase();
const databaseReady = initializeMySql().then(mysqlDatabase => {
  database = mysqlDatabase || loadDatabase();
  if (!Array.isArray(database.customerAccounts)) database.customerAccounts = [];
  if (!Array.isArray(database.roomReviews)) database.roomReviews = [];
});

// Parse Request Body Helper
function parseBody(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    let bytes = 0;
    let tooLarge = false;
    req.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        tooLarge = true;
        return;
      }
      body += chunk.toString();
    });
    req.on('end', () => {
      if (tooLarge) {
        const error = new Error('Request body is too large');
        error.statusCode = 413;
        return reject(error);
      }
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

// Send JSON Response Helper
function sendJson(res, statusCode, data, headers = {}) {
  res.writeHead(statusCode, {
    ...headers,
    'Content-Type': 'application/json; charset=UTF-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

function getCookies(req) {
  return (req.headers.cookie || '').split(';').reduce((cookies, part) => {
    const separator = part.indexOf('=');
    if (separator > 0) cookies[part.slice(0, separator).trim()] = decodeURIComponent(part.slice(separator + 1).trim());
    return cookies;
  }, {});
}

function getSession(req, requiredRole = null) {
  const cookies = getCookies(req);
  for (const cookieName of [ADMIN_SESSION_COOKIE, CUSTOMER_SESSION_COOKIE]) {
    const token = cookies[cookieName];
    const session = token && sessions.get(token);
    if (session && session.expiresAt > Date.now()) {
      if (!requiredRole || session.role === requiredRole) return { token, ...session };
      continue;
    }
    if (token) sessions.delete(token);
  }
  return null;
}

function setSessionCookie(req, res, cookieName, token, maxAge) {
  const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  const crossOrigin = req.headers.origin && !isSameRequestOrigin(req, req.headers.origin);
  const sameSite = crossOrigin ? 'None' : 'Strict';
  res.setHeader('Set-Cookie', `${cookieName}=${encodeURIComponent(token)}; HttpOnly; SameSite=${sameSite}; Path=/api; Max-Age=${maxAge}${secure || crossOrigin ? '; Secure' : ''}`);
}

function clearSessionCookie(req, res, cookieName) {
  const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', `${cookieName}=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0${secure ? '; Secure' : ''}`);
}

function isSameRequestOrigin(req, origin) {
  try {
    const protocol = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
    return new URL(origin).origin === `${protocol}://${req.headers.host}`;
  } catch {
    return false;
  }
}

function requestHasSameOrigin(req) {
  const origin = req.headers.origin;
  return !origin || isSameRequestOrigin(req, origin) || ALLOWED_CORS_ORIGINS.has(origin);
}

function addCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_CORS_ORIGINS.has(origin) && !isSameRequestOrigin(req, origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
}
function allowLoginAttempt(req, res, key, limit = 10) {
  const now = Date.now();
  const ip = req.socket.remoteAddress || 'unknown';
  const attemptKey = `${ip}:${key}`;
  const entry = loginAttempts.get(attemptKey);
  if (entry && entry.resetAt > now && entry.count >= limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    const retryAfterMinutes = Math.ceil(retryAfterSeconds / 60);
    sendJson(res, 429, {
      error: `Too many attempts. Please try again in ${retryAfterMinutes} ${retryAfterMinutes === 1 ? 'minute' : 'minutes'}.`
    }, { 'Retry-After': String(retryAfterSeconds) });
    return false;
  }
  return true;
}

function timingSafeStringEqual(first, second) {
  const firstBuffer = Buffer.from(String(first));
  const secondBuffer = Buffer.from(String(second));
  return firstBuffer.length === secondBuffer.length && crypto.timingSafeEqual(firstBuffer, secondBuffer);
}

function loadAdminCredentialOverride() {
  if (!fs.existsSync(ADMIN_CREDENTIAL_FILE)) return null;
  const credentials = JSON.parse(fs.readFileSync(ADMIN_CREDENTIAL_FILE, 'utf8'));
  if (!credentials || ![1, 2].includes(credentials.version) ||
      !/^[a-f0-9]{32}$/.test(credentials.salt) ||
      !/^[a-f0-9]{128}$/.test(credentials.passwordHash) ||
      (credentials.version === 2 && !isValidAdminUsername(credentials.username))) {
    throw new Error('Stored administrator credentials are invalid. Remove or restore hotel_admin_credentials.json.');
  }
  return credentials;
}

function isValidAdminUsername(username) {
  return typeof username === 'string' &&
    username.length >= 3 &&
    username.length <= 64 &&
    username.trim() === username &&
    !/[\s\u0000-\u001f\u007f]/.test(username);
}

function getAdminUsername() {
  return adminCredentialOverride && adminCredentialOverride.username ||
    process.env.ADMIN_USERNAME || 'admin';
}

function hashPassword(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, derivedKey) =>
      error ? reject(error) : resolve(derivedKey.toString('hex'))
    );
  });
}

async function verifyAdminPassword(password) {
  if (!adminCredentialOverride) {
    return process.env.ADMIN_PASSWORD.length >= 12 &&
      timingSafeStringEqual(password, process.env.ADMIN_PASSWORD);
  }
  const actualHash = await hashPassword(password, adminCredentialOverride.salt);
  return timingSafeStringEqual(actualHash, adminCredentialOverride.passwordHash);
}

async function saveAdminCredentialOverride(password, username = getAdminUsername()) {
  const salt = crypto.randomBytes(16).toString('hex');
  const credentials = {
    version: 2,
    username,
    salt,
    passwordHash: await hashPassword(password, salt)
  };
  const temporaryPath = `${ADMIN_CREDENTIAL_FILE}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.promises.writeFile(temporaryPath, JSON.stringify(credentials), { flag: 'wx', mode: 0o600 });
    await fs.promises.rename(temporaryPath, ADMIN_CREDENTIAL_FILE);
    adminCredentialOverride = credentials;
  } catch (error) {
    try {
      await fs.promises.unlink(temporaryPath);
    } catch (cleanupError) {
      if (cleanupError.code !== 'ENOENT') console.error('[Admin credential cleanup failed]', cleanupError);
    }
    throw error;
  }
}

function getEmailVerificationConfig() {
  const { SMTP_HOST, SMTP_FROM } = process.env;
  const publicBaseUrl = process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL;
  if (!SMTP_HOST || !SMTP_FROM || !publicBaseUrl) return null;

  let baseUrl;
  try {
    baseUrl = new URL(publicBaseUrl);
  } catch {
    return null;
  }
  const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(baseUrl.hostname);
  if ((baseUrl.protocol !== 'https:' && !isLocalHost) || baseUrl.username || baseUrl.password) return null;

  if (!mailTransport) {
    const port = Number(process.env.SMTP_PORT || 587);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    const auth = process.env.SMTP_USER && process.env.SMTP_PASSWORD
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined;
    if ((process.env.SMTP_USER && !process.env.SMTP_PASSWORD) ||
        (!process.env.SMTP_USER && process.env.SMTP_PASSWORD)) return null;
    mailTransport = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === 'true',
      ...(auth ? { auth } : {})
    });
  }
  return { baseUrl: baseUrl.origin, transport: mailTransport };
}

async function sendCustomerVerificationEmail(account, token) {
  const config = getEmailVerificationConfig();
  if (!config) {
    const error = new Error('Email verification is not configured. Set SMTP and PUBLIC_BASE_URL in .env.');
    error.statusCode = 503;
    throw error;
  }
  const verificationUrl = new URL('/guest.html', config.baseUrl);
  verificationUrl.searchParams.set('verify', token);
  await config.transport.sendMail({
    from: process.env.SMTP_FROM,
    to: account.email,
    subject: 'Verify your hotel guest account',
    text: `Hello ${account.name},\n\nVerify your email address to activate your hotel account:\n${verificationUrl.href}\n\nThis link expires in 30 minutes. If you did not request this account, you can ignore this message.`,
    html: `<p>Hello ${escapeHtml(account.name)},</p><p>Verify your email address to activate your hotel account:</p><p><a href="${escapeHtml(verificationUrl.href)}">Verify email address</a></p><p>This link expires in 30 minutes. If you did not request this account, you can ignore this message.</p>`
  });
}

async function sendAdminPasswordResetEmail(token) {
  const config = getEmailVerificationConfig();
  const recipient = process.env.ADMIN_EMAIL;
  if (!config || !recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    const error = new Error('Password reset email is not configured. Set ADMIN_EMAIL, SMTP, and PUBLIC_BASE_URL in .env.');
    error.statusCode = 503;
    throw error;
  }
  const resetUrl = new URL('/', config.baseUrl);
  resetUrl.hash = new URLSearchParams({ 'admin-reset': token }).toString();
  await config.transport.sendMail({
    from: process.env.SMTP_FROM,
    to: recipient,
    subject: 'Reset your hotel administrator password',
    text: `A password reset was requested for the hotel administrator account.\n\nUse this one-time link within 30 minutes:\n${resetUrl.href}\n\nIf you did not request this change, ignore this email.`,
    html: `<p>A password reset was requested for the hotel administrator account.</p><p><a href="${escapeHtml(resetUrl.href)}">Reset administrator password</a></p><p>This one-time link expires in 30 minutes. If you did not request this change, ignore this email.</p>`
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function recordLoginFailure(req, key) {
  const now = Date.now();
  const ip = req.socket.remoteAddress || 'unknown';
  const attemptKey = `${ip}:${key}`;
  const entry = loginAttempts.get(attemptKey);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(attemptKey, { count: 1, resetAt: now + 15 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearLoginFailures(req, key) {
  const ip = req.socket.remoteAddress || 'unknown';
  loginAttempts.delete(`${ip}:${key}`);
}

function publicCustomer(account) {
  return {
    id: account.id,
    customerNumber: account.customerNumber || '',
    name: account.name,
    email: account.email,
    phone: account.phone
  };
}

function generateCustomerNumber() {
  const existingNumbers = new Set((database.customerAccounts || []).map(account => account.customerNumber));
  let customerNumber;
  do {
    customerNumber = `GRP-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  } while (existingNumbers.has(customerNumber));
  return customerNumber;
}

function safeRoom(room) {
  return {
    room_no: room.room_no,
    type: room.type,
    price: room.price,
    photos: Array.isArray(room.photos) ? room.photos : [],
    floor: room.floor,
    size: room.size,
    bed: room.bed,
    features: Array.isArray(room.features) ? room.features : [],
    status: room.status
  };
}

function getRoomRatingSummary(reviews) {
  const summary = reviews.reduce((items, review) => {
    const key = String(review.room);
    if (!items[key]) items[key] = { count: 0, total: 0 };
    items[key].count += 1;
    items[key].total += review.rating;
    return items;
  }, {});
  for (const item of Object.values(summary)) {
    item.average = Math.round(item.total / item.count * 10) / 10;
    delete item.total;
  }
  return summary;
}

// Create HTTP Server
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method;

  // Handle CORS Pre-flight
  if (method === 'OPTIONS') {
    if (!requestHasSameOrigin(req)) {
      res.writeHead(403);
      return res.end();
    }
    addCorsHeaders(req, res);
    if (res.hasHeader('Access-Control-Allow-Origin')) {
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    res.writeHead(204);
    return res.end();
  }

  // ================= REST API ROUTES =================
  if (pathname.startsWith('/api/')) {
    try {
      if (!requestHasSameOrigin(req)) return sendJson(res, 403, { error: 'Cross-origin requests are not allowed.' });
      addCorsHeaders(req, res);
      await databaseReady;

      if (pathname === '/api/status' && method === 'GET') {
        const stats = mysqlPool ? null : fs.statSync(DB_FILE);
        return sendJson(res, 200, {
          status: 'online',
          databaseEngine: mysqlPool ? 'MySQL Database (Transactional Persistence)' : 'JSON File Database (Disk Persistence)',
          databaseFile: mysqlPool ? null : path.basename(DB_FILE),
          databaseName: mysqlPool ? process.env.MYSQL_DATABASE : null,
          sizeBytes: stats ? stats.size : null,
          lastModified: database.lastModified,
          tables: {
            rooms: (database.rooms || []).length,
            bookings: (database.bookings || []).length,
            orders: (database.orders || []).length,
            staff: (database.staff || []).length,
            partners: (database.partners || []).length,
            menu: (database.menu || []).length,
            customers: (database.customerAccounts || []).length,
            roomRatings: (database.roomReviews || []).length
          }
        });
      }

      if (pathname === '/api/admin/customers' && method === 'GET') {
        const adminSession = getSession(req, 'admin');
        if (!adminSession) return sendJson(res, 401, { error: 'Administrator sign-in is required.' });
        const accounts = (database.customerAccounts || []).map(account => {
          const email = String(account.emailNormalized || account.email || '').toLowerCase();
          const linkedBookings = (database.bookings || []).filter(booking =>
            String(booking.email || '').toLowerCase() === email
          );
          return {
            id: account.id,
            customerNumber: account.customerNumber || '',
            name: account.name || '',
            email,
            phone: account.phone || '',
            emailVerified: Boolean(account.emailVerified),
            createdAt: account.createdAt || '',
            linkedBookingCount: linkedBookings.length,
            completedStayCount: linkedBookings.filter(booking =>
              ['settled', 'checked-out', 'completed'].includes(String(booking.status || '').toLowerCase())
            ).length
          };
        });
        return sendJson(res, 200, { customers: accounts });
      }

      if (pathname === '/api/public/rooms' && method === 'GET') {
        return sendJson(res, 200, (database.rooms || []).map(safeRoom));
      }
      if (pathname === '/api/public/settings' && method === 'GET') {
        const settings = database.settings || {};
        return sendJson(res, 200, {
          hotelName: settings.hotelName || '',
          phone: settings.phone || '',
          email: settings.email || '',
          whatsappNumber: settings.whatsappNumber || '',
          customerRegistrationEnabled: Boolean(getEmailVerificationConfig())
        });
      }
      if (pathname === '/api/public/room-ratings' && method === 'GET') {
        return sendJson(res, 200, getRoomRatingSummary(database.roomReviews || []));
      }

      if (pathname === '/api/admin/password-reset/request' && method === 'POST') {
        if (ADMIN_CREDENTIAL_PERSISTENCE_DISABLED) {
          return sendJson(res, 503, { error: ADMIN_CREDENTIAL_PERSISTENCE_ERROR });
        }
        if (!allowLoginAttempt(req, res, 'admin-password-reset', 5)) return;
        if (Date.now() - adminPasswordResetRequestedAt < 60 * 1000) {
          return sendJson(res, 429, { error: 'A reset link was sent recently. Check the administrator email before requesting another.' });
        }
        recordLoginFailure(req, 'admin-password-reset');
        const token = crypto.randomBytes(32).toString('hex');
        const resetState = {
          tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
          expiresAt: Date.now() + 30 * 60 * 1000
        };
        adminPasswordResetRequestedAt = Date.now();
        try {
          await sendAdminPasswordResetEmail(token);
        } catch (error) {
          console.error('[Administrator password reset email failed]', error.message);
          return sendJson(res, error.statusCode || 502, { error: error.message });
        }
        adminPasswordReset = resetState;
        return sendJson(res, 200, { success: true, message: 'A reset link has been sent to the configured administrator email.' });
      }

      if (pathname === '/api/admin/password-reset/complete' && method === 'POST') {
        if (ADMIN_CREDENTIAL_PERSISTENCE_DISABLED) {
          return sendJson(res, 503, { error: ADMIN_CREDENTIAL_PERSISTENCE_ERROR });
        }
        if (!allowLoginAttempt(req, res, 'admin-password-reset-complete', 10)) return;
        recordLoginFailure(req, 'admin-password-reset-complete');
        const payload = await parseBody(req, 4096);
        const token = typeof payload.token === 'string' ? payload.token : '';
        const password = typeof payload.password === 'string' ? payload.password : '';
        const tokenHash = /^[a-f0-9]{64}$/.test(token)
          ? crypto.createHash('sha256').update(token).digest('hex')
          : '';
        if (!adminPasswordReset || adminPasswordReset.expiresAt <= Date.now()) {
          adminPasswordReset = null;
          return sendJson(res, 400, { error: 'This password reset link is invalid or has expired. Request a new link.' });
        }
        if (!timingSafeStringEqual(tokenHash, adminPasswordReset.tokenHash)) {
          return sendJson(res, 400, { error: 'This password reset link is invalid or has expired. Request a new link.' });
        }
        if (password.length < 10 || password.length > 128) {
          return sendJson(res, 400, { error: 'Choose a password between 10 and 128 characters.' });
        }
        const resetState = adminPasswordReset;
        adminPasswordReset = null;
        try {
          await saveAdminCredentialOverride(password);
        } catch (error) {
          adminPasswordReset = resetState;
          throw error;
        }
        for (const [sessionToken, session] of sessions) {
          if (session.role === 'admin') sessions.delete(sessionToken);
        }
        clearLoginFailures(req, 'admin-password-reset-complete');
        return sendJson(res, 200, { success: true });
      }

      if (pathname === '/api/admin/login' && method === 'POST') {
        if (!allowLoginAttempt(req, res, 'admin')) return;
        const payload = await parseBody(req, 4096);
        const username = getAdminUsername();
        const suppliedUsername = String(payload.username || '');
        const suppliedPassword = String(payload.password || '');
        const validUsername = timingSafeStringEqual(suppliedUsername, username);
        const validPassword = await verifyAdminPassword(suppliedPassword);
        if (!validUsername || !validPassword) {
          recordLoginFailure(req, 'admin');
          return sendJson(res, 401, { error: 'Invalid administrator credentials.' });
        }
        clearLoginFailures(req, 'admin');
        const token = crypto.randomBytes(32).toString('hex');
        sessions.set(token, { role: 'admin', expiresAt: Date.now() + SESSION_TTL_MS });
        setSessionCookie(req, res, ADMIN_SESSION_COOKIE, token, Math.floor(SESSION_TTL_MS / 1000));
        return sendJson(res, 200, { success: true });
      }
      if (pathname === '/api/admin/me' && method === 'GET') {
        const adminSession = getSession(req, 'admin');
        if (!adminSession) return sendJson(res, 401, { error: 'Administrator sign-in is required.' });
        return sendJson(res, 200, { username: getAdminUsername() });
      }
      if (pathname === '/api/admin/credentials' && method === 'POST') {
        if (ADMIN_CREDENTIAL_PERSISTENCE_DISABLED) {
          return sendJson(res, 503, { error: ADMIN_CREDENTIAL_PERSISTENCE_ERROR });
        }
        const adminSession = getSession(req, 'admin');
        if (!adminSession) return sendJson(res, 401, { error: 'Administrator sign-in is required.' });
        if (!allowLoginAttempt(req, res, 'admin-credentials', 10)) return;
        recordLoginFailure(req, 'admin-credentials');

        const payload = await parseBody(req, 4096);
        const currentPassword = typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
        const requestedUsername = typeof payload.username === 'string' ? payload.username.trim() : '';
        const newPassword = typeof payload.newPassword === 'string' ? payload.newPassword : '';
        const username = requestedUsername || getAdminUsername();
        if (!currentPassword || currentPassword.length > 128 ||
            !(await verifyAdminPassword(currentPassword))) {
          return sendJson(res, 401, { error: 'The current administrator password is incorrect.' });
        }
        if (!isValidAdminUsername(username)) {
          return sendJson(res, 400, { error: 'Choose a username between 3 and 64 characters with no spaces.' });
        }
        if (!requestedUsername && !newPassword) {
          return sendJson(res, 400, { error: 'Enter a new username or a new password.' });
        }
        if (newPassword && (newPassword.length < 10 || newPassword.length > 128)) {
          return sendJson(res, 400, { error: 'Choose a password between 10 and 128 characters.' });
        }

        await saveAdminCredentialOverride(newPassword || currentPassword, username);
        for (const [sessionToken, session] of sessions) {
          if (session.role === 'admin' && sessionToken !== adminSession.token) sessions.delete(sessionToken);
        }
        clearLoginFailures(req, 'admin-credentials');
        return sendJson(res, 200, { success: true, username });
      }
      if (pathname === '/api/admin/logout' && method === 'POST') {
        const session = getSession(req, 'admin');
        if (session && session.role === 'admin') sessions.delete(session.token);
        clearSessionCookie(req, res, ADMIN_SESSION_COOKIE);
        return sendJson(res, 200, { success: true });
      }
      if (pathname === '/api/customer/register' && method === 'POST') {
        if (!allowLoginAttempt(req, res, 'register', 5)) return;
        recordLoginFailure(req, 'register');
        const payload = await parseBody(req, 8192);
        const name = typeof payload.name === 'string' ? payload.name.trim() : '';
        const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
        const phone = typeof payload.phone === 'string' ? payload.phone.trim() : '';
        const password = typeof payload.password === 'string' ? payload.password : '';
        if (!payload.privacyConsent || name.length < 1 || name.length > 120 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 191 ||
            !/^[+\d\s().-]{7,24}$/.test(phone) || password.length < 10 || password.length > 128) {
          return sendJson(res, 400, { error: 'Provide a valid name, email, phone number, password (at least 10 characters), and privacy consent.' });
        }
        if (!getEmailVerificationConfig()) {
          return sendJson(res, 503, { error: 'Email verification is not configured. Please contact the hotel.' });
        }
        const existing = database.customerAccounts.find(account => account.emailNormalized === email);
        if (pendingCustomerEmails.has(email) || (existing && existing.emailVerified)) {
          return sendJson(res, 409, { error: 'An account could not be created with those details. Please sign in or use another email.' });
        }
        pendingCustomerEmails.add(email);
        try {
          const salt = crypto.randomBytes(16).toString('hex');
          const hash = await new Promise((resolve, reject) => {
            crypto.scrypt(password, salt, 64, (error, derivedKey) => error ? reject(error) : resolve(derivedKey.toString('hex')));
          });
          const verificationToken = crypto.randomBytes(32).toString('hex');
          const previousAccount = existing ? { ...existing } : null;
          const account = existing || {
            id: crypto.randomUUID(),
            email,
            emailNormalized: email,
            createdAt: new Date().toISOString()
          };
          Object.assign(account, {
            customerNumber: account.customerNumber || generateCustomerNumber(),
            name,
            phone,
            passwordSalt: salt,
            passwordHash: hash,
            emailVerified: false,
            verificationTokenHash: crypto.createHash('sha256').update(verificationToken).digest('hex'),
            verificationExpiresAt: Date.now() + 30 * 60 * 1000
          });
          if (!existing) database.customerAccounts.push(account);
          try {
            await saveDatabase(database);
          } catch (error) {
            if (previousAccount) Object.assign(account, previousAccount);
            else database.customerAccounts = database.customerAccounts.filter(item => item.id !== account.id);
            throw error;
          }
          try {
            await sendCustomerVerificationEmail(account, verificationToken);
          } catch (error) {
            console.error('[Email verification delivery failed]', error.message);
            return sendJson(res, error.statusCode || 502, { error: 'The verification email could not be sent. Check the email address or request another email shortly.' });
          }
          clearLoginFailures(req, 'register');
          return sendJson(res, 201, {
            verificationRequired: true,
            customerNumber: account.customerNumber
          });
        } finally {
          pendingCustomerEmails.delete(email);
        }
      }
      if (pathname === '/api/customer/verification/resend' && method === 'POST') {
        if (!allowLoginAttempt(req, res, 'verification-resend', 5)) return;
        recordLoginFailure(req, 'verification-resend');
        const payload = await parseBody(req, 4096);
        const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
        const account = database.customerAccounts.find(item => item.emailNormalized === email);
        if (account && !account.emailVerified && getEmailVerificationConfig()) {
          const verificationToken = crypto.randomBytes(32).toString('hex');
          account.verificationTokenHash = crypto.createHash('sha256').update(verificationToken).digest('hex');
          account.verificationExpiresAt = Date.now() + 30 * 60 * 1000;
          await saveDatabase(database);
          try {
            await sendCustomerVerificationEmail(account, verificationToken);
          } catch (error) {
            console.error('[Email verification delivery failed]', error.message);
            return sendJson(res, error.statusCode || 502, { error: 'The verification email could not be sent. Please try again later.' });
          }
        }
        clearLoginFailures(req, 'verification-resend');
        return sendJson(res, 200, { success: true, message: 'If an unverified account exists for that email, a verification message has been sent.' });
      }
      if (pathname === '/api/customer/verify' && method === 'POST') {
        if (!allowLoginAttempt(req, res, 'email-verify', 10)) return;
        const payload = await parseBody(req, 4096);
        const token = typeof payload.token === 'string' ? payload.token : '';
        const tokenHash = /^[a-f0-9]{64}$/.test(token)
          ? crypto.createHash('sha256').update(token).digest('hex')
          : '';
        const account = tokenHash && database.customerAccounts.find(item =>
          item.verificationTokenHash === tokenHash && item.verificationExpiresAt > Date.now()
        );
        if (!account) {
          recordLoginFailure(req, 'email-verify');
          return sendJson(res, 400, { error: 'This verification link is invalid or has expired. Request a new email and try again.' });
        }
        account.emailVerified = true;
        delete account.verificationTokenHash;
        delete account.verificationExpiresAt;
        await saveDatabase(database);
        clearLoginFailures(req, 'email-verify');
        return sendJson(res, 200, { success: true });
      }
      if (pathname === '/api/customer/login' && method === 'POST') {
        const payload = await parseBody(req, 4096);
        const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
        const rateKey = `customer:${email.slice(0, 191)}`;
        if (!allowLoginAttempt(req, res, rateKey)) return;
        const account = database.customerAccounts.find(item => item.emailNormalized === email);
        const salt = account ? account.passwordSalt : '00000000000000000000000000000000';
        const expectedHash = account ? account.passwordHash : '0'.repeat(128);
        const password = typeof payload.password === 'string' ? payload.password : '';
        const actualHash = await new Promise((resolve, reject) => {
          crypto.scrypt(password, salt, 64, (error, derivedKey) => error ? reject(error) : resolve(derivedKey.toString('hex')));
        });
        const validPassword = actualHash.length === expectedHash.length &&
          crypto.timingSafeEqual(Buffer.from(actualHash), Buffer.from(expectedHash));
        if (!account || !validPassword || !account.emailVerified) {
          recordLoginFailure(req, rateKey);
          return sendJson(res, 401, { error: 'Email or password is incorrect, or the email address has not been verified.' });
        }
        clearLoginFailures(req, rateKey);
        const token = crypto.randomBytes(32).toString('hex');
        sessions.set(token, { role: 'customer', customerId: account.id, expiresAt: Date.now() + CUSTOMER_SESSION_TTL_MS });
        setSessionCookie(req, res, CUSTOMER_SESSION_COOKIE, token, Math.floor(CUSTOMER_SESSION_TTL_MS / 1000));
        return sendJson(res, 200, { customer: publicCustomer(account) });
      }
      if (pathname === '/api/customer/logout' && method === 'POST') {
        const session = getSession(req, 'customer');
        if (session && session.role === 'customer') sessions.delete(session.token);
        clearSessionCookie(req, res, CUSTOMER_SESSION_COOKIE);
        return sendJson(res, 200, { success: true });
      }

      const session = getSession(req, 'customer');
      if (pathname.startsWith('/api/customer/')) {
        if (!session || session.role !== 'customer') return sendJson(res, 401, { error: 'Please sign in to continue.' });
        const account = database.customerAccounts.find(item => item.id === session.customerId);
        if (!account) return sendJson(res, 401, { error: 'Customer account is no longer available. Please sign in again.' });
        if (pathname === '/api/customer/me' && method === 'GET') {
          const bookings = (database.bookings || [])
            .filter(booking => String(booking.email || '').trim().toLowerCase() === account.emailNormalized)
            .map(({ id, room, type, checkIn, checkOut, status }) => ({ id, room, type, checkIn, checkOut, status }));
          const eligibleRooms = [...new Set((database.bookings || [])
            .filter(booking => String(booking.email || '').trim().toLowerCase() === account.emailNormalized && booking.status === 'Checked-Out')
            .map(booking => Number(booking.room)))];
          const customerRatings = (database.roomReviews || [])
            .filter(review => review.customerId === account.id)
            .reduce((ratings, review) => {
              ratings[String(review.room)] = review.rating;
              return ratings;
            }, {});
          return sendJson(res, 200, { customer: publicCustomer(account), bookings, eligibleRooms, customerRatings });
        }
        if (pathname === '/api/customer/reviews' && method === 'POST') {
          const payload = await parseBody(req, 4096);
          const roomNo = Number(payload.room);
          const rating = Number(payload.rating);
          const hasCompletedStay = (database.bookings || []).some(booking =>
            String(booking.email || '').trim().toLowerCase() === account.emailNormalized &&
            Number(booking.room) === roomNo && booking.status === 'Checked-Out'
          );
          if (!Number.isInteger(roomNo) || !Number.isInteger(rating) || rating < 1 || rating > 5 || !hasCompletedStay) {
            return sendJson(res, 403, { error: 'A rating is available only after a completed stay in that room.' });
          }
          const existing = database.roomReviews.find(review => review.customerId === account.id && Number(review.room) === roomNo);
          if (existing) {
            existing.rating = rating;
            existing.updatedAt = new Date().toISOString();
          } else {
            database.roomReviews.push({
              id: crypto.randomUUID(),
              customerId: account.id,
              room: roomNo,
              rating,
              createdAt: new Date().toISOString()
            });
          }
          await saveDatabase(database);
          return sendJson(res, 200, { success: true, ratings: getRoomRatingSummary(database.roomReviews) });
        }
        return sendJson(res, 404, { error: 'Customer route not found.' });
      }

      const adminSession = getSession(req, 'admin');
      if (!adminSession) return sendJson(res, 401, { error: 'Administrator sign-in is required.' });

      // Full database sync (GET all / POST all)
      if (pathname === '/api/data' && method === 'GET') {
        const { customerAccounts, roomReviews, ...adminData } = database;
        return sendJson(res, 200, adminData);
      }

      if (pathname === '/api/data' && method === 'POST') {
        const payload = await parseBody(req);
        if (payload && (payload.rooms || payload.bookings)) {
          for (const collection of [...COLLECTIONS, 'settings']) {
            if (Object.prototype.hasOwnProperty.call(payload, collection)) database[collection] = payload[collection];
          }
          await saveDatabase(database);
          return sendJson(res, 200, { success: true, message: 'Database successfully synced & persisted to disk!' });
        }
        return sendJson(res, 400, { error: 'Invalid payload structure' });
      }

      // 3. Rooms
      if (pathname === '/api/rooms' && method === 'GET') {
        return sendJson(res, 200, database.rooms || []);
      }
      if (pathname === '/api/rooms' && method === 'PUT') {
        const updatedRooms = await parseBody(req);
        if (Array.isArray(updatedRooms)) {
          database.rooms = updatedRooms;
          await saveDatabase(database);
          return sendJson(res, 200, { success: true, count: updatedRooms.length });
        }
        return sendJson(res, 400, { error: 'Expected array of rooms' });
      }

      // 4. Bookings
      if (pathname === '/api/bookings' && method === 'GET') {
        return sendJson(res, 200, database.bookings || []);
      }
      if (pathname === '/api/bookings' && method === 'POST') {
        const newBooking = await parseBody(req);
        if (!database.bookings) database.bookings = [];
        database.bookings.unshift(newBooking);
        await saveDatabase(database);
        return sendJson(res, 201, { success: true, booking: newBooking });
      }

      // 5. Dining Orders
      if (pathname === '/api/orders' && method === 'GET') {
        return sendJson(res, 200, database.orders || []);
      }
      if (pathname === '/api/orders' && method === 'POST') {
        const newOrder = await parseBody(req);
        if (!database.orders) database.orders = [];
        database.orders.unshift(newOrder);
        await saveDatabase(database);
        return sendJson(res, 201, { success: true, order: newOrder });
      }

      // 6. Staff
      if (pathname === '/api/staff' && method === 'GET') {
        return sendJson(res, 200, database.staff || []);
      }
      if (pathname === '/api/staff' && method === 'PUT') {
        const staffList = await parseBody(req);
        if (!Array.isArray(staffList)) return sendJson(res, 400, { error: 'Expected array of staff' });
        database.staff = staffList;
        await saveDatabase(database);
        return sendJson(res, 200, { success: true });
      }

      // 7. Partners
      if (pathname === '/api/partners' && method === 'GET') {
        return sendJson(res, 200, database.partners || []);
      }
      if (pathname === '/api/partners' && method === 'PUT') {
        const partnersList = await parseBody(req);
        if (!Array.isArray(partnersList)) return sendJson(res, 400, { error: 'Expected array of partners' });
        database.partners = partnersList;
        await saveDatabase(database);
        return sendJson(res, 200, { success: true });
      }

      // 8. Menu
      if (pathname === '/api/menu' && method === 'GET') {
        return sendJson(res, 200, database.menu || []);
      }
      if (pathname === '/api/menu' && method === 'PUT') {
        const menuList = await parseBody(req);
        if (!Array.isArray(menuList)) return sendJson(res, 400, { error: 'Expected array of menu items' });
        database.menu = menuList;
        await saveDatabase(database);
        return sendJson(res, 200, { success: true });
      }

      if (pathname === '/api/menu-image' && method === 'POST') {
        const payload = await parseBody(req, Math.ceil(MAX_MENU_IMAGE_BYTES * 4 / 3) + 1024);
        const match = typeof payload.image === 'string'
          ? payload.image.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/)
          : null;
        if (!match) return sendJson(res, 400, { error: 'Expected a JPEG, PNG, or WebP image as a base64 data URL' });

        const imageBuffer = Buffer.from(match[2], 'base64');
        if (imageBuffer.length === 0 || imageBuffer.length > MAX_MENU_IMAGE_BYTES) {
          return sendJson(res, 413, { error: 'Menu images must be smaller than 3 MB' });
        }

        const isJpeg = match[1] === 'jpeg' && imageBuffer[0] === 0xff && imageBuffer[1] === 0xd8;
        const isPng = match[1] === 'png' && imageBuffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
        const isWebp = match[1] === 'webp' && imageBuffer.toString('ascii', 0, 4) === 'RIFF' &&
          imageBuffer.toString('ascii', 8, 12) === 'WEBP';
        if (!isJpeg && !isPng && !isWebp) {
          return sendJson(res, 400, { error: 'Image data does not match the declared format' });
        }

        if (process.env.MENU_IMAGE_STORAGE === 'inline') {
          return sendJson(res, 201, { success: true, imageUrl: payload.image });
        }

        const extension = match[1] === 'jpeg' ? 'jpg' : match[1];
        const fileName = `${crypto.randomUUID()}.${extension}`;
        await fs.promises.mkdir(MENU_IMAGE_DIR, { recursive: true });
        await fs.promises.writeFile(path.join(MENU_IMAGE_DIR, fileName), imageBuffer, { flag: 'wx' });
        return sendJson(res, 201, { success: true, imageUrl: `/uploads/menu-images/${fileName}` });
      }

      // 9. Reset Database Endpoint
      if (pathname === '/api/reset' && method === 'POST') {
        const customerAccounts = database.customerAccounts;
        const roomReviews = database.roomReviews;
        database = getInitialDatabase();
        database.customerAccounts = customerAccounts;
        database.roomReviews = roomReviews;
        await saveDatabase(database);
        return sendJson(res, 200, { success: true, message: 'Database reset to default template.' });
      }

      return sendJson(res, 404, { error: 'API route not found' });
    } catch (err) {
      console.error('[API Server Error]', err);
      if (res.headersSent || res.destroyed) {
        res.destroy(err);
        return;
      }
      return sendJson(res, err.statusCode || 500, { error: err.message || 'Internal Server Error' });
    }
  }

  // ================= STATIC FILE SERVING =================
  const staticFiles = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/guest.html': 'guest.html',
    '/style.css': 'style.css',
    '/app-config.js': 'app-config.js',
    '/script.js': 'script.js',
    '/guest.js': 'guest.js'
  };
  let filePath = staticFiles[pathname] ? path.join(__dirname, staticFiles[pathname]) : null;
  const menuImageMatch = pathname.match(/^\/uploads\/menu-images\/([a-f0-9-]{36}\.(?:jpg|png|webp))$/);
  if (!filePath && menuImageMatch) filePath = path.join(MENU_IMAGE_DIR, menuImageMatch[1]);
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
    return res.end('404 Not Found: ' + pathname);
  }
  const ext = path.extname(filePath).toLowerCase();

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=UTF-8' });
      return res.end('404 Not Found: ' + pathname);
    }

    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    });

    const readStream = fs.createReadStream(filePath);
    readStream.pipe(res);
  });
});

// Start Server
databaseReady.then(() => {
  server.listen(PORT, HOST, () => {
    console.log('================================================================');
    console.log(`👑 GRAND ROYAL PALACE - HOTEL MANAGEMENT DATABASE SERVER`);
    console.log(`📡 Server running at: http://localhost:${PORT}`);
    console.log(mysqlPool
      ? `🗄️ MySQL database: ${process.env.MYSQL_DATABASE}`
      : `🗄️ Database storage file: ${DB_FILE}`);
    console.log(`🌐 Open http://localhost:${PORT} in your web browser`);
    console.log('================================================================');
  });
}).catch(err => {
  console.error('[Database Error] Failed to initialize configured database:', err);
  process.exitCode = 1;
});
