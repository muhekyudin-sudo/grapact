const crypto = require('crypto');
const { promisify } = require('util');
const { getPool } = require('../db/pool');

const scrypt = promisify(crypto.scrypt);
const SESSION_COOKIE = 'gp_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PASSWORD_KEY_LENGTH = 64;
const PASSWORD_SCRYPT_OPTIONS = {
  N: 32768,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024
};

function normalizeUsername(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function validateCredentials(name, password) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9_]{3,24}$/.test(name.trim())) {
    return 'Nama harus 3-24 karakter, hanya huruf, angka, atau garis bawah.';
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return 'Password harus 8–128 karakter.';
  }
  return null;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derivedKey = await scrypt(password, salt, PASSWORD_KEY_LENGTH, PASSWORD_SCRYPT_OPTIONS);
  return `scrypt$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return false;
  const [algorithm, saltHex, keyHex] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !saltHex || !keyHex) return false;

  const expectedKey = Buffer.from(keyHex, 'hex');
  if (expectedKey.length !== PASSWORD_KEY_LENGTH) return false;

  const derivedKey = await scrypt(
    password,
    Buffer.from(saltHex, 'hex'),
    PASSWORD_KEY_LENGTH,
    PASSWORD_SCRYPT_OPTIONS
  );
  return crypto.timingSafeEqual(derivedKey, expectedKey);
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function readSessionToken(cookieHeader) {
  if (!cookieHeader) return null;
  const sessionCookie = cookieHeader.split(';')
    .map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(`${SESSION_COOKIE}=`));
  if (!sessionCookie) return null;

  const token = sessionCookie.slice(SESSION_COOKIE.length + 1);
  return /^[a-f0-9]{64}$/.test(token) ? token : null;
}

function formatAccount(row) {
  const chips = Number(row.chips);
  if (!Number.isSafeInteger(chips) || chips < 0) {
    throw new Error(`Account ${row.id} has an invalid chip balance.`);
  }
  return {
    id: String(row.id),
    name: row.username,
    chips
  };
}

async function registerAccount(name, password) {
  const username = name.trim();
  const usernameNormalized = normalizeUsername(username);
  const passwordHash = await hashPassword(password);
  const pool = getPool();
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [result] = await connection.execute(
      `INSERT INTO players (username_normalized, display_name, password_hash, chips)
       VALUES (?, ?, ?, 10000)`,
      [usernameNormalized, username, passwordHash]
    );
    const accountId = String(result.insertId);
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = Date.now() + SESSION_TTL_MS;
    await connection.execute(
      'INSERT INTO auth_sessions (token_hash, player_id, expires_at) VALUES (?, ?, ?)',
      [hashSessionToken(token), accountId, expiresAt]
    );
    await connection.commit();
    return {
      account: { id: accountId, name: username, chips: 10000 },
      token
    };
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function authenticateAccount(name, password) {
  const [rows] = await getPool().execute(
    `SELECT player_id AS id, display_name AS username, password_hash, chips
     FROM players
     WHERE username_normalized = ?
     LIMIT 1`,
    [normalizeUsername(name)]
  );
  if (rows.length === 0 || !await verifyPassword(password, rows[0].password_hash)) {
    return null;
  }
  return formatAccount(rows[0]);
}

async function createSession(accountId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const pool = getPool();
  await pool.execute('DELETE FROM auth_sessions WHERE expires_at <= ?', [Date.now()]);
  await pool.execute(
    'INSERT INTO auth_sessions (token_hash, player_id, expires_at) VALUES (?, ?, ?)',
    [hashSessionToken(token), accountId, expiresAt]
  );
  return token;
}

async function getAccountForSession(token) {
  if (!token) return null;
  const [rows] = await getPool().execute(
    `SELECT p.player_id AS id, p.display_name AS username, p.chips
     FROM auth_sessions s
     JOIN players p ON p.player_id = s.player_id
     WHERE s.token_hash = ? AND s.expires_at > ?
     LIMIT 1`,
    [hashSessionToken(token), Date.now()]
  );
  return rows.length ? formatAccount(rows[0]) : null;
}

async function revokeSession(token) {
  if (!token) return;
  await getPool().execute(
    'DELETE FROM auth_sessions WHERE token_hash = ?',
    [hashSessionToken(token)]
  );
}

function setSessionCookie(response, token) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`
  );
}

function clearSessionCookie(response) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
  );
}

async function getAccountFromCookieHeader(cookieHeader) {
  return getAccountForSession(readSessionToken(cookieHeader));
}

module.exports = {
  SESSION_COOKIE,
  validateCredentials,
  hashPassword,
  verifyPassword,
  registerAccount,
  authenticateAccount,
  createSession,
  getAccountForSession,
  getAccountFromCookieHeader,
  revokeSession,
  readSessionToken,
  setSessionCookie,
  clearSessionCookie
};
