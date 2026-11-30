require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { getPool } = require('./db/pool');
const { authRouter } = require('./auth/authRoutes');
const { getAccountFromCookieHeader } = require('./auth/authService');

const app = express();
const server = http.createServer(app);

// CORS configuration for Socket.IO
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || '*',
    methods: ['GET', 'POST']
  }
});

app.use(express.json({ limit: '10kb' }));
app.use('/api/auth', authRouter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.use('/api', (req, res) => {
  res.status(404).json({ message: 'API route not found.' });
});

// Serve static files from client directory
app.use(express.static(path.join(__dirname, '..', 'client')));

// Fallback to index.html for SPA routing
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
});

app.use((error, req, res, next) => {
  console.error('[HTTP] Request failed:', error);
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(500).json({ message: 'Server error. Please try again.' });
});

// Import socket handlers
const { setupRoomHandler } = require('./socket/roomHandler');
const { setupGameHandler } = require('./socket/gameHandler');
const { setupVoiceHandler } = require('./socket/voiceHandler');
const { setupChatHandler } = require('./socket/chatHandler');

io.use(async (socket, next) => {
  try {
    const account = await getAccountFromCookieHeader(socket.request.headers.cookie);
    if (!account) {
      next(new Error('Authentication required.'));
      return;
    }
    socket.user = account;
    next();
  } catch (error) {
    console.error('[Socket] Authentication failed:', error);
    next(new Error('Authentication service unavailable.'));
  }
});

// Socket.IO connection
io.on('connection', (socket) => {
  console.log(`[Socket] ${socket.user.name} connected: ${socket.id}`);

  setupRoomHandler(io, socket);
  setupGameHandler(io, socket);
  setupVoiceHandler(io, socket);
  setupChatHandler(io, socket);

  socket.on('disconnect', (reason) => {
    console.log(`[Socket] Player disconnected: ${socket.id} (${reason})`);
  });
});

// Server port
const PORT = process.env.PORT || 3000;

async function startServer() {
  const pool = getPool();
  await pool.query('SELECT 1 FROM players LIMIT 0');
  await pool.query('SELECT 1 FROM auth_sessions LIMIT 0');

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, resolve);
  });

  console.log(`[Server] Grapact Poker running on port ${PORT}`);
  console.log(`[Server] Open http://localhost:${PORT} in your browser`);
}

if (require.main === module) {
  startServer().catch(error => {
    console.error('[Server] Startup failed:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { app, io, server, startServer };
