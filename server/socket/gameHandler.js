/**
 * Game Handler - Real-Time Socket.IO Game Synchronization
 * Authoritative Poker Engine coordination and secure state distribution.
 */

const { rooms, releaseAccountRoomReservation } = require('./roomHandler');
const { GameEngine, PHASES } = require('../game/gameEngine');
const { getPool } = require('../db/pool');

function setupGameHandler(io, socket) {
  // Start Game (Host only, min 2 players)
  socket.on('game:start', () => {
    const roomId = socket.roomId;
    if (!roomId) {
      socket.emit('game:error', { message: 'You are not in a room.' });
      return;
    }

    const room = rooms.get(roomId);
    if (!room) {
      socket.emit('game:error', { message: 'Room not found.' });
      return;
    }

    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.isHost) {
      socket.emit('game:error', { message: 'Only the host can start the game.' });
      return;
    }

    if (room.players.length < (room.minPlayers || 2)) {
      socket.emit('game:error', { message: 'Minimal 2 pemain untuk memulai permainan.' });
      return;
    }

    if (room.players.filter(roomPlayer => roomPlayer.chips > 0).length < 2) {
      socket.emit('game:error', { message: 'At least 2 players need chips to start.' });
      return;
    }

    console.log(`[Game] Starting game in room ${roomId} with ${room.players.length} players`);

    room.state = 'playing';
    room.gameEngine = new GameEngine({
      roomId,
      smallBlind: 50,
      bigBlind: 100
    });

    // Initialize players into game engine
    room.gameEngine.setPlayers(room.players);
    room.nextRoundReadyPlayerIds = new Set();

    try {
      room.gameEngine.startRound();
    } catch (err) {
      console.error(`[Game] Failed to start round:`, err);
      socket.emit('game:error', { message: err.message });
      return;
    }

    // Broadcast started event and secure individual state to each player
    io.to(roomId).emit('game:started', { roomId });
    broadcastGameState(io, room);
  });

  // Player Game Action (fold, check, call, raise)
  socket.on('game:action', async ({ action, amount }) => {
    const roomId = socket.roomId;
    if (!roomId) {
      socket.emit('game:error', { message: 'You are not in a room.' });
      return;
    }

    const room = rooms.get(roomId);
    if (!room || !room.gameEngine) {
      socket.emit('game:error', { message: 'Game is not active in this room.' });
      return;
    }

    const player = room.players.find(p => p.id === socket.id);
    if (!player) {
      socket.emit('game:error', { message: 'Player not recognized in this room.' });
      return;
    }

    const currentPlayerId = room.gameEngine.bettingRound?.getCurrentPlayer()?.id;
    if (socket.id !== currentPlayerId) {
      socket.emit('game:error', { message: 'It is not your turn.' });
      return;
    }

    try {
      const { actionDetails, state } = room.gameEngine.handleAction(socket.id, action, amount);

      // Sync updated chips back to room.players
      for (const ep of room.gameEngine.players) {
        const rp = room.players.find(p => p.id === ep.id);
        if (rp) {
          rp.chips = ep.chips;
        }
      }

      // Broadcast action announcement to everyone in room
      io.to(roomId).emit('game:actionTaken', {
        playerId: socket.id,
        playerName: player.name,
        action,
        amount: actionDetails.amount
      });

      // Broadcast authoritative player-specific state
      broadcastGameState(io, room);

      // Check if round ended
      if (room.gameEngine.phase === PHASES.ROUND_ENDED) {
        await handleRoundEnded(io, room);
      }
    } catch (err) {
      console.error(`[Game] Action error:`, err.message);
      socket.emit('game:error', { message: err.message });
    }
  });

  // Next Round Request
  socket.on('game:nextRound', async () => {
    const roomId = socket.roomId;
    if (!roomId) return;

    const room = rooms.get(roomId);
    if (!room || !room.gameEngine) return;

    if (room.gameEngine.phase !== PHASES.ROUND_ENDED) {
      socket.emit('game:error', { message: 'Current round has not ended yet.' });
      return;
    }

    const balancesSettled = await ensureRoundBalancesSettled(io, room);
    if (!balancesSettled) return;

    const activeWithChips = room.gameEngine.players.filter(
      p => p.chips > 0 && room.players.some(roomPlayer => roomPlayer.id === p.id)
    );
    if (!activeWithChips.some(player => player.id === socket.id)) {
      socket.emit('game:error', { message: 'Only active players can continue to the next round.' });
      return;
    }

    room.nextRoundReadyPlayerIds.add(socket.id);
    const readyPlayerIds = activeWithChips
      .filter(player => room.nextRoundReadyPlayerIds.has(player.id))
      .map(player => player.id);

    if (readyPlayerIds.length < activeWithChips.length) {
      io.to(roomId).emit('game:nextRoundWaiting', { readyPlayerIds });
      return;
    }

    room.nextRoundReadyPlayerIds.clear();

    if (activeWithChips.length < 2) {
      // Game over, we have a tournament winner!
      const winner = activeWithChips[0] || room.players[0];
      try {
        await finishTournament(io, room, winner);
      } catch (error) {
        console.error(`[Game] Failed to save chips for room ${roomId}:`, error);
        io.to(roomId).emit('game:nextRoundWaiting', { readyPlayerIds: [] });
        socket.emit('game:error', {
          message: 'Could not save chip balances. Please try Next Round again.'
        });
        return;
      }
      return;
    }

    console.log(`[Game] Starting next round in room ${roomId}`);

    try {
      room.gameEngine.startRound();
      broadcastGameState(io, room);
    } catch (err) {
      console.error(`[Game] Failed to start next round:`, err);
      io.to(roomId).emit('game:nextRoundWaiting', { readyPlayerIds: [] });
      socket.emit('game:error', { message: err.message });
    }
  });
}

async function handlePlayerLeaving(io, room, playerId) {
  if (!room?.gameEngine) return;

  const gamePlayer = room.gameEngine.players.find(player => player.id === playerId);
  if (!gamePlayer) return;

  if (room.gameEngine.phase !== PHASES.ROUND_ENDED) {
    const { actionDetails } = room.gameEngine.foldPlayer(playerId);
    io.to(room.id).emit('game:actionTaken', {
      playerId,
      playerName: gamePlayer.name,
      action: 'fold',
      amount: actionDetails.amount
    });

    for (const enginePlayer of room.gameEngine.players) {
      const roomPlayer = room.players.find(player => player.id === enginePlayer.id);
      if (roomPlayer) roomPlayer.chips = enginePlayer.chips;
    }

    broadcastGameState(io, room);
    if (room.gameEngine.phase === PHASES.ROUND_ENDED) {
      await handleRoundEnded(io, room);
    }
  } else {
    gamePlayer.folded = true;
    gamePlayer.departed = true;
  }

  const readyPlayerIds = room.nextRoundReadyPlayerIds;
  readyPlayerIds?.delete(playerId);
  if (room.gameEngine.phase !== PHASES.ROUND_ENDED) return;

  if (!await ensureRoundBalancesSettled(io, room)) return;

  const activeWithChips = room.gameEngine.players.filter(
    player => player.chips > 0 && room.players.some(roomPlayer => roomPlayer.id === player.id)
  );
  const winner = activeWithChips[0] || room.players[0];
  if (!winner) return;
  if (activeWithChips.length < 2) {
    await finishTournament(io, room, winner);
    return;
  }

  if (!readyPlayerIds) return;
  const readyIds = activeWithChips
    .filter(player => readyPlayerIds.has(player.id))
    .map(player => player.id);
  if (readyIds.length < activeWithChips.length) {
    io.to(room.id).emit('game:nextRoundWaiting', { readyPlayerIds: readyIds });
    return;
  }

  readyPlayerIds.clear();
  try {
    room.gameEngine.startRound();
    broadcastGameState(io, room);
  } catch (error) {
    console.error(`[Game] Failed to start next round after a player left in room ${room.id}:`, error);
    io.to(room.id).emit('game:nextRoundWaiting', { readyPlayerIds: [] });
    io.to(room.id).emit('game:error', { message: error.message });
  }
}

async function finishTournament(io, room, winner) {
  await persistTournamentBalances(io, room);
  room.chipSettlementPending = false;
  io.to(room.id).emit('game:tournamentEnded', {
    winner: { id: winner.id, name: winner.name, chips: winner.chips }
  });
  room.state = 'waiting';
  room.gameEngine = null;
  room.nextRoundReadyPlayerIds?.clear();
  for (const player of room.players) {
    player.isReady = false;
  }
}

async function persistTournamentBalances(io, room) {
  await persistChipBalances(io, room, true);
}

async function persistRoundBalances(io, room) {
  await persistChipBalances(io, room, false);
}

async function persistChipBalances(io, room, releaseDepartedReservations) {
  const gamePlayers = room.gameEngine.players;
  const connection = await getPool().getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;
    for (const player of gamePlayers) {
      if (!player.accountId) {
        throw new Error(`Missing account ID for player ${player.name}.`);
      }
      const [accounts] = await connection.execute(
        'SELECT player_id FROM players WHERE player_id = ? FOR UPDATE',
        [player.accountId]
      );
      if (accounts.length === 0) {
        throw new Error(`Account ${player.accountId} no longer exists.`);
      }
      await connection.execute(
        'UPDATE players SET chips = ? WHERE player_id = ?',
        [player.chips, player.accountId]
      );
    }
    await connection.commit();
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  for (const player of gamePlayers) {
    const roomPlayer = room.players.find(candidate => candidate.id === player.id);
    if (roomPlayer) roomPlayer.chips = player.chips;
    if (releaseDepartedReservations) {
      releaseAccountRoomReservation(player.accountId, room.id);
    }

    const playerSocket = io.sockets.sockets.get(player.id);
    if (playerSocket) {
      playerSocket.user.chips = player.chips;
      playerSocket.emit('account:balance', { chips: player.chips });
    }
  }
}

/**
 * Broadcasts player-specific secure state to every connected socket in room
 */
function broadcastGameState(io, room) {
  if (!room || !room.gameEngine) return;

  for (const player of room.players) {
    if (player.id) {
      const playerState = room.gameEngine.getPlayerState(player.id);
      io.to(player.id).emit('game:state', playerState);
    }
  }
}

/**
 * Advances play when the active player disconnects.
 */
async function handleDisconnectedPlayer(io, room, playerId) {
  if (!room || !room.gameEngine) return;

  const currentPlayer = room.gameEngine.bettingRound?.getCurrentPlayer();
  if (!currentPlayer || currentPlayer.id !== playerId) return;

  console.log(`[Game] Handling disconnected player ${currentPlayer.name} in room ${room.id}`);

  // If player can check for free, auto-check; otherwise auto-fold
  const toCall = (room.gameEngine.bettingRound.currentBet || 0) - (currentPlayer.currentBet || 0);
  const autoAction = toCall <= 0 ? 'check' : 'fold';

  try {
    const { actionDetails } = room.gameEngine.handleAction(playerId, autoAction);

    io.to(room.id).emit('game:actionTaken', {
      playerId,
      playerName: currentPlayer.name,
      action: autoAction,
      amount: actionDetails.amount
    });

    broadcastGameState(io, room);

    if (room.gameEngine.phase === PHASES.ROUND_ENDED) {
      await handleRoundEnded(io, room);
    }
  } catch (err) {
    console.error(`[Game] Auto action error after disconnect:`, err);
  }
}

/**
 * Handles round conclusion (showdown or uncontested)
 */
async function handleRoundEnded(io, room) {
  room.chipSettlementPending = true;
  const settlement = persistRoundBalances(io, room)
    .then(() => {
      room.chipSettlementPending = false;
    })
    .catch(error => {
      console.error(`[Game] Failed to save round chip balances for room ${room.id}:`, error);
      io.to(room.id).emit('game:error', {
        message: 'Could not save chip balances. Please try Next Round again.'
      });
    });

  room.balanceSettlementPromise = settlement;
  await settlement;
  room.balanceSettlementPromise = null;

  io.to(room.id).emit('game:roundEnded', {
    handWinners: room.gameEngine.handWinners,
    communityCards: room.gameEngine.communityCards
  });
}

async function ensureRoundBalancesSettled(io, room) {
  if (room.balanceSettlementPromise) {
    await room.balanceSettlementPromise;
  }
  if (!room.chipSettlementPending) return true;

  try {
    await persistRoundBalances(io, room);
    room.chipSettlementPending = false;
    return true;
  } catch (error) {
    console.error(`[Game] Failed to retry round chip settlement for room ${room.id}:`, error);
    io.to(room.id).emit('game:error', {
      message: 'Could not save chip balances. Please try Next Round again.'
    });
    return false;
  }
}

module.exports = {
  setupGameHandler,
  broadcastGameState,
  handleDisconnectedPlayer,
  handlePlayerLeaving,
  persistTournamentBalances
};
