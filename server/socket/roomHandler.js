/**
 * Room Handler - Manages room creation, joining, reconnection, and lobby state
 */

// In-memory room storage
const rooms = new Map();
const accountRooms = new Map();
const { getPool } = require('../db/pool');

function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id = '';
  for (let i = 0; i < 6; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

async function getAccount(socket) {
  const authenticatedAccount = socket.user;
  if (!authenticatedAccount || !authenticatedAccount.id) return null;
  const [rows] = await getPool().execute(
    'SELECT player_id AS id, display_name AS username, chips FROM players WHERE player_id = ? LIMIT 1',
    [authenticatedAccount.id]
  );
  if (!rows.length) return null;

  const account = {
    id: String(rows[0].id),
    name: rows[0].username,
    chips: Number(rows[0].chips)
  };
  if (!Number.isSafeInteger(account.chips) || account.chips < 0) {
    throw new Error(`Account ${account.id} has an invalid chip balance.`);
  }
  socket.user.chips = account.chips;
  return account;
}

function isAccountInAnotherRoom(accountId, roomId) {
  const currentRoomId = accountRooms.get(String(accountId));
  return currentRoomId && currentRoomId !== roomId;
}

function releaseAccountRoomReservation(accountId, roomId) {
  const normalizedId = String(accountId);
  if (accountRooms.get(normalizedId) !== roomId) return;
  const room = rooms.get(roomId);
  if (!room || !room.players.some(player => player.accountId === normalizedId)) {
    accountRooms.delete(normalizedId);
  }
}

function releaseRoomReservations(roomId) {
  for (const [accountId, mappedRoomId] of accountRooms) {
    if (mappedRoomId === roomId) accountRooms.delete(accountId);
  }
}

function attachAccountId(player, accountId) {
  Object.defineProperty(player, 'accountId', {
    value: String(accountId),
    writable: true,
    configurable: true
  });
}

function setupRoomHandler(io, socket) {
  // Create a new room
  socket.on('room:create', async () => {
    let account;
    try {
      account = await getAccount(socket);
    } catch (error) {
      console.error('[Room] Could not load account balance:', error);
      socket.emit('room:error', { message: 'Could not load your account balance.' });
      return;
    }
    if (!account) {
      socket.emit('room:error', { message: 'Your account could not be found.' });
      return;
    }
    if (account.chips === 0) {
      socket.emit('room:error', { message: 'Your chip balance is 0. Contact an administrator to refill it.' });
      return;
    }
    if (accountRooms.has(account.id)) {
      socket.emit('room:error', { message: 'Leave your current room before creating another one.' });
      return;
    }

    const roomId = generateRoomId();
    const player = {
      id: socket.id,
      name: account.name,
      isHost: true,
      isReady: false,
      chips: account.chips,
      seatIndex: 0,
      connected: true
    };
    attachAccountId(player, account.id);
    accountRooms.set(account.id, roomId);

    rooms.set(roomId, {
      id: roomId,
      players: [player],
      minPlayers: 2,
      maxPlayers: 6,
      state: 'waiting', // waiting | playing
      gameEngine: null,
      chatHistory: [],
      createdAt: Date.now()
    });

    socket.join(roomId);
    socket.roomId = roomId;
    socket.playerName = player.name;

    console.log(`[Room] ${player.name} created room ${roomId}`);

    socket.emit('room:created', {
      roomId,
      player,
      players: [player],
      chatHistory: rooms.get(roomId).chatHistory
    });
  });

  // Join an existing room
  socket.on('room:join', async ({ roomId } = {}) => {
    if (!roomId || typeof roomId !== 'string') {
      socket.emit('room:error', { message: 'Invalid Room ID.' });
      return;
    }

    const room = rooms.get(roomId.toUpperCase());
    if (!room) {
      socket.emit('room:error', { message: 'Room not found.' });
      return;
    }

    let account;
    try {
      account = await getAccount(socket);
    } catch (error) {
      console.error('[Room] Could not load account balance:', error);
      socket.emit('room:error', { message: 'Could not load your account balance.' });
      return;
    }
    if (!account) {
      socket.emit('room:error', { message: 'Your account could not be found.' });
      return;
    }
    if (account.chips === 0) {
      socket.emit('room:error', { message: 'Your chip balance is 0. Contact an administrator to refill it.' });
      return;
    }
    if (isAccountInAnotherRoom(account.id, room.id)) {
      socket.emit('room:error', { message: 'Leave your current room before joining another one.' });
      return;
    }

    if (room.players.length >= room.maxPlayers) {
      socket.emit('room:error', { message: 'Room is full.' });
      return;
    }

    if (room.state === 'playing') {
      socket.emit('room:error', { message: 'Game is already in progress.' });
      return;
    }

    if (room.players.some(p => p.accountId === String(account.id))) {
      socket.emit('room:error', { message: 'This account is already in the room.' });
      return;
    }

    // Find first available seat
    const takenSeats = new Set(room.players.map(p => p.seatIndex));
    let seatIndex = 0;
    while (takenSeats.has(seatIndex)) seatIndex++;

    const player = {
      id: socket.id,
      name: account.name,
      isHost: false,
      isReady: false,
      chips: account.chips,
      seatIndex,
      connected: true
    };
    attachAccountId(player, account.id);

    room.players.push(player);
    accountRooms.set(account.id, room.id);

    socket.join(roomId.toUpperCase());
    socket.roomId = roomId.toUpperCase();
    socket.playerName = player.name;

    console.log(`[Room] ${player.name} joined room ${roomId}`);

    socket.emit('room:joined', {
      roomId: roomId.toUpperCase(),
      player,
      players: room.players,
      chatHistory: room.chatHistory
    });

    // Notify other players
    socket.to(roomId.toUpperCase()).emit('room:playerJoined', {
      player,
      players: room.players
    });
  });

  // Reconnect to a room
  socket.on('room:reconnect', ({ roomId } = {}) => {
    if (!roomId || typeof roomId !== 'string') {
      socket.emit('room:reconnectFailed', { message: 'Room ID required.' });
      return;
    }

    const room = rooms.get(roomId.toUpperCase());
    if (!room) {
      socket.emit('room:reconnectFailed', { message: 'Room not found.' });
      return;
    }

    const player = room.players.find(p => p.accountId === String(socket.user.id));
    if (!player) {
      socket.emit('room:reconnectFailed', { message: 'Player record not found in room.' });
      return;
    }

    const oldSocketId = player.id;
    player.id = socket.id;
    player.connected = true;

    socket.join(roomId.toUpperCase());
    socket.roomId = roomId.toUpperCase();
    socket.playerName = player.name;

    // Update player in gameEngine if game is active
    if (room.gameEngine) {
      const enginePlayer = room.gameEngine.players.find(p => p.id === oldSocketId || p.name === player.name);
      if (enginePlayer) {
        enginePlayer.id = socket.id;
      }
    }

    console.log(`[Room] Player ${player.name} reconnected to room ${roomId.toUpperCase()} (new socket: ${socket.id})`);

    socket.emit('room:reconnected', {
      roomId: roomId.toUpperCase(),
      player,
      players: room.players,
      chatHistory: room.chatHistory,
      gameState: room.gameEngine ? room.gameEngine.getPlayerState(socket.id) : null
    });

    socket.to(roomId.toUpperCase()).emit('room:playerReconnected', {
      player,
      players: room.players
    });

    // If game is active, emit fresh player state to the reconnected socket
    if (room.gameEngine) {
      socket.emit('game:state', room.gameEngine.getPlayerState(socket.id));
    }
  });

  // Toggle ready status
  socket.on('room:ready', () => {
    const room = rooms.get(socket.roomId);
    if (!room) return;

    const player = room.players.find(p => p.id === socket.id);
    if (!player) return;

    player.isReady = !player.isReady;

    io.to(socket.roomId).emit('room:playerUpdated', {
      players: room.players
    });
  });

  // Return to lobby (e.g. after tournament ends)
  socket.on('room:returnToLobby', () => {
    const roomId = socket.roomId;
    if (!roomId) return;

    const room = rooms.get(roomId);
    if (!room) return;

    room.state = 'waiting';
    room.gameEngine = null;

    // Keep saved balances for the next tournament.
    for (const p of room.players) {
      p.isReady = false;
    }

    console.log(`[Room] Room ${roomId} returned to lobby`);

    io.to(roomId).emit('room:returnedToLobby', {
      roomId,
      players: room.players
    });
  });

  // Leave room
  socket.on('room:leave', async () => {
    await handlePlayerLeave(io, socket, rooms, true);
  });

  // Handle disconnect
  socket.on('disconnect', async () => {
    await handlePlayerLeave(io, socket, rooms, false);
  });
}

async function handlePlayerLeave(io, socket, rooms, isVoluntary = false) {
  const roomId = socket.roomId;
  if (!roomId) return;

  const room = rooms.get(roomId);
  if (!room) return;

  const playerIndex = room.players.findIndex(p => p.id === socket.id);
  if (playerIndex === -1) return;

  const player = room.players[playerIndex];

  // If game is active and disconnect is not voluntary, allow grace period for reconnection
  if (room.state === 'playing' && !isVoluntary) {
    player.connected = false;
    player.disconnectedAt = Date.now();
    console.log(`[Room] Player ${player.name} temporarily disconnected from room ${roomId}`);

    io.to(roomId).emit('room:playerDisconnected', {
      playerId: socket.id,
      playerName: player.name
    });

    // If it was this player's turn, auto-handle turn so game doesn't stall
    if (room.gameEngine && room.gameEngine.bettingRound?.getCurrentPlayer()?.id === socket.id) {
      const { handleDisconnectedPlayer } = require('./gameHandler');
      await handleDisconnectedPlayer(io, room, socket.id);
    }
    return;
  }

  // Voluntary leave or room is waiting: remove player
  room.players.splice(playerIndex, 1);
  if (room.state !== 'playing') {
    releaseAccountRoomReservation(player.accountId, roomId);
  }
  socket.leave(roomId);
  socket.roomId = null;
  socket.playerName = null;
  console.log(`[Room] ${player.name} permanently left room ${roomId}`);

  if (room.gameEngine) {
    const { handlePlayerLeaving } = require('./gameHandler');
    try {
      await handlePlayerLeaving(io, room, socket.id);
    } catch (error) {
      console.error(`[Game] Failed to settle departure in room ${roomId}:`, error);
      io.to(roomId).emit('game:error', {
        message: 'Could not save chip balances after a player left. Please try Next Round again.'
      });
    }
  }

  // If room is empty, delete it
  const connectedPlayers = room.players.filter(p => p.connected !== false);
  if (room.players.length === 0 || connectedPlayers.length === 0) {
    releaseRoomReservations(roomId);
    rooms.delete(roomId);
    console.log(`[Room] Room ${roomId} deleted (empty)`);
    return;
  }

  // If host left, assign new host
  if (player.isHost && room.players.length > 0) {
    room.players[0].isHost = true;
    console.log(`[Room] New host: ${room.players[0].name}`);
  }

  // Notify remaining players
  io.to(roomId).emit('room:playerLeft', {
    playerId: socket.id,
    playerName: player.name,
    players: room.players
  });
}

module.exports = {
  setupRoomHandler,
  rooms,
  releaseAccountRoomReservation
};
