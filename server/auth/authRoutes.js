const express = require('express');
const {
  validateCredentials,
  registerAccount,
  authenticateAccount,
  createSession,
  getAccountFromCookieHeader,
  readSessionToken,
  revokeSession,
  setSessionCookie,
  clearSessionCookie
} = require('./authService');

const router = express.Router();

router.post('/register', async (request, response, next) => {
  const { name, password } = request.body || {};
  const validationError = validateCredentials(name, password);
  if (validationError) {
    response.status(400).json({ message: validationError });
    return;
  }

  try {
    const { account, token } = await registerAccount(name.trim(), password);
    setSessionCookie(response, token);
    response.status(201).json({ user: account });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      response.status(409).json({ message: 'Nama akun sudah digunakan.' });
      return;
    }
    next(error);
  }
});

router.post('/login', async (request, response, next) => {
  const { name, password } = request.body || {};
  const validationError = validateCredentials(name, password);
  if (validationError) {
    response.status(400).json({ message: validationError });
    return;
  }

  try {
    const account = await authenticateAccount(name, password);
    if (!account) {
      response.status(401).json({ message: 'Nama atau password salah.' });
      return;
    }
    const token = await createSession(account.id);
    setSessionCookie(response, token);
    response.json({ user: account });
  } catch (error) {
    next(error);
  }
});

router.get('/me', async (request, response, next) => {
  try {
    const account = await getAccountFromCookieHeader(request.headers.cookie);
    if (!account) {
      response.status(401).json({ message: 'Silakan login.' });
      return;
    }
    response.json({ user: account });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', async (request, response, next) => {
  try {
    await revokeSession(readSessionToken(request.headers.cookie));
    clearSessionCookie(response);
    response.status(204).end();
  } catch (error) {
    next(error);
  }
});

module.exports = { authRouter: router };
