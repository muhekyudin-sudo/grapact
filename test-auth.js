const assert = require('node:assert/strict');
const test = require('node:test');
const {
  validateCredentials,
  hashPassword,
  verifyPassword,
  readSessionToken
} = require('./server/auth/authService');

test('validates account name and password requirements', () => {
  assert.equal(validateCredentials('Player_1', 'correct-horse'), null);
  assert.ok(validateCredentials('ab', 'correct-horse'));
  assert.ok(validateCredentials('Player One', 'correct-horse'));
  assert.ok(validateCredentials('Player_1', 'short'));
});

test('stores a password hash and verifies only the matching password', async () => {
  const hash = await hashPassword('correct-horse');
  assert.notEqual(hash, 'correct-horse');
  assert.equal(await verifyPassword('correct-horse', hash), true);
  assert.equal(await verifyPassword('incorrect-horse', hash), false);
  assert.equal(await verifyPassword('correct-horse', 'invalid'), false);
});

test('reads only a well-formed session token from cookies', () => {
  const token = 'a'.repeat(64);
  assert.equal(readSessionToken(`other=value; gp_session=${token}`), token);
  assert.equal(readSessionToken('gp_session=bad-token'), null);
  assert.equal(readSessionToken('other=value'), null);
});
