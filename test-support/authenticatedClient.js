require('dotenv').config();

const crypto = require('crypto');
const { io: ioClient } = require('socket.io-client');
const { getPool } = require('../server/db/pool');

const SERVER_URL = process.env.TEST_SERVER_URL || 'http://localhost:3000';
const testPlayerIds = new Set();

async function createClient(namePrefix = 'Test') {
  const prefix = namePrefix.replace(/[^A-Za-z0-9_]/g, '').slice(0, 10) || 'Test';
  const name = `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
  const response = await fetch(`${SERVER_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, password: 'test-password-123' })
  });
  if (!response.ok) {
    throw new Error(`Could not create test account (${response.status}): ${await response.text()}`);
  }

  const { user } = await response.json();
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  if (!cookie) throw new Error('Registration did not return a session cookie.');
  testPlayerIds.add(String(user.id));

  const client = createSocket(cookie);
  client.testUser = user;
  client.testCookie = cookie;
  setImmediate(() => client.connect());
  return client;
}

async function createReconnectClient(existingClient) {
  if (!existingClient.testCookie) {
    throw new Error('The original client does not have a test session.');
  }
  const client = createSocket(existingClient.testCookie);
  client.testUser = existingClient.testUser;
  client.testCookie = existingClient.testCookie;
  setImmediate(() => client.connect());
  return client;
}

function createSocket(cookie) {
  return ioClient(SERVER_URL, {
    autoConnect: false,
    forceNew: true,
    transports: ['websocket'],
    extraHeaders: { Cookie: cookie }
  });
}

async function cleanupTestAccounts() {
  if (testPlayerIds.size === 0) return;
  const pool = getPool();
  for (const playerId of testPlayerIds) {
    await pool.execute('DELETE FROM players WHERE player_id = ?', [playerId]);
  }
  testPlayerIds.clear();
}

module.exports = {
  createClient,
  createReconnectClient,
  cleanupTestAccounts
};
