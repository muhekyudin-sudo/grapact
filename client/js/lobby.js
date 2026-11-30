/**
 * Lobby Manager - Handles lobby UI, room interactions, and reconnection
 */
const LobbyManager = (() => {
  let currentRoom = null;
  let currentPlayer = null;

  function init(socket) {
    // Listen for room events
    socket.on('room:created', onRoomCreated);
    socket.on('room:joined', onRoomJoined);
    socket.on('room:reconnected', onRoomReconnected);
    socket.on('room:reconnectFailed', onReconnectFailed);
    socket.on('room:playerJoined', onPlayerJoined);
    socket.on('room:playerLeft', onPlayerLeft);
    socket.on('room:playerUpdated', onPlayerUpdated);
    socket.on('room:playerDisconnected', onPlayerDisconnected);
    socket.on('room:playerReconnected', onPlayerReconnected);
    socket.on('room:returnedToLobby', onReturnedToLobby);
    socket.on('room:error', onRoomError);

    // UI event listeners
    document.getElementById('btn-leave-room').addEventListener('click', leaveRoom);
    document.getElementById('btn-copy-room-id').addEventListener('click', copyRoomId);
    document.getElementById('btn-ready').addEventListener('click', toggleReady);
    document.getElementById('btn-start-game').addEventListener('click', startGame);
  }

  function createRoom(socket) {
    socket.emit('room:create');
  }

  function joinRoom(socket, roomId) {
    socket.emit('room:join', { roomId: roomId.toUpperCase() });
  }

  // --- Socket Event Handlers ---

  function onRoomCreated(data) {
    currentRoom = {
      id: data.roomId,
      players: data.players
    };
    currentPlayer = data.player;

    sessionStorage.setItem('gp_current_room', data.roomId);
    showLobby();
    renderPlayers(data.players);
    showToast(`Room ${data.roomId} created!`, 'success');
  }

  function onRoomJoined(data) {
    currentRoom = {
      id: data.roomId,
      players: data.players
    };
    currentPlayer = data.player;

    sessionStorage.setItem('gp_current_room', data.roomId);
    showLobby();
    renderPlayers(data.players);
    showToast(`Joined room ${data.roomId}`, 'success');
  }

  function onRoomReconnected(data) {
    currentRoom = {
      id: data.roomId,
      players: data.players
    };
    currentPlayer = data.player;

    sessionStorage.setItem('gp_current_room', data.roomId);
    showToast(`Reconnected to room ${data.roomId}`, 'success');

    if (data.gameState && data.gameState.phase !== 'waiting') {
      // Game is active, switch to game screen
      document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
      document.getElementById('screen-game').classList.add('active');
      document.body.classList.add('game-screen-active');
    } else {
      showLobby();
      renderPlayers(data.players);
    }
  }

  function onReconnectFailed(data) {
    RoomChatManager.clearRoom();
    sessionStorage.removeItem('gp_current_room');
    currentRoom = null;
    currentPlayer = null;
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screen-menu').classList.add('active');
    document.body.classList.remove('game-screen-active');
    showToast(data.message || 'Could not reconnect to the previous room.', 'error');
  }

  function onPlayerJoined(data) {
    if (currentRoom) {
      currentRoom.players = data.players;
      renderPlayers(data.players);
      showToast(`${data.player.name} joined`, 'success');
    }
  }

  function onPlayerLeft(data) {
    if (currentRoom) {
      currentRoom.players = data.players;
      renderPlayers(data.players);
      showToast(`${data.playerName} left`, 'error');
    }
  }

  function onPlayerDisconnected(data) {
    showToast(`${data.playerName} disconnected (reconnecting...)`, 'error');
  }

  function onPlayerReconnected(data) {
    if (currentRoom) {
      currentRoom.players = data.players;
      renderPlayers(data.players);
    }
    showToast(`${data.player.name} reconnected!`, 'success');
  }

  function onPlayerUpdated(data) {
    if (currentRoom) {
      currentRoom.players = data.players;
      renderPlayers(data.players);
    }
  }

  function onReturnedToLobby(data) {
    returnToLobby(data.players);
    showToast('Returned to lobby. Ready for a new match!', 'info');
  }

  function returnToLobby(players) {
    if (currentRoom && players) {
      currentRoom.players = players;
    }
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screen-lobby').classList.add('active');
    document.getElementById('screen-result').style.display = 'none';
    document.body.classList.remove('game-screen-active');
    if (currentRoom) {
      document.getElementById('lobby-room-id').textContent = currentRoom.id;
      renderPlayers(currentRoom.players);
    }
  }

  function onRoomError(data) {
    showToast(data.message, 'error');
  }

  // --- UI Functions ---

  function showLobby() {
    // Switch to lobby screen
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screen-lobby').classList.add('active');

    // Update room ID display
    document.getElementById('lobby-room-id').textContent = currentRoom.id;

    // Show/hide start button based on host status
    updateStartButton();
  }

  function renderPlayers(players) {
    const list = document.getElementById('player-list');
    const myId = SocketManager.getId();

    list.innerHTML = players.map(p => {
      const isSelf = p.id === myId;
      const initial = p.name.charAt(0).toUpperCase();
      const chips = Number.isSafeInteger(p.chips) && p.chips >= 0
        ? p.chips.toLocaleString('id-ID')
        : '0';

      return `
        <div class="player-card ${isSelf ? 'is-self' : ''}">
          <div class="player-avatar">${initial}</div>
          <div class="player-info">
            <div class="player-name-row">
              <div class="player-name">${escapeHtml(p.name)}</div>
              <div class="player-chips" title="Jumlah chip">🪙 ${chips}</div>
            </div>
            <div class="player-badges">
              ${p.isHost ? '<span class="badge badge-host">Host</span>' : ''}
              ${isSelf ? '<span class="badge badge-you">You</span>' : ''}
            </div>
          </div>
          <div class="player-status">
            <div class="status-indicator">
              <div class="status-dot ${p.isReady ? 'ready' : ''}"></div>
              <span>${p.isReady ? 'Ready' : 'Not Ready'}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');

    // Update player count
    document.getElementById('player-count').textContent = `${players.length}/6 Players`;

    // Update current player state
    if (currentPlayer) {
      const updated = players.find(p => p.id === myId);
      if (updated) currentPlayer = updated;
    }

    updateStartButton();
    updateReadyButton();
  }

  function updateStartButton() {
    const startBtn = document.getElementById('btn-start-game');
    if (!currentPlayer || !currentRoom) return;

    if (currentPlayer.isHost) {
      startBtn.style.display = 'inline-flex';

      const playersWithChips = currentRoom.players.filter(player => player.chips > 0).length;
      const canStart = playersWithChips >= 2;
      startBtn.disabled = !canStart;
      if (!canStart) {
        startBtn.title = 'At least 2 players need chips to start.';
      } else {
        startBtn.title = 'Start Game';
      }
    } else {
      startBtn.style.display = 'none';
    }
  }

  function updateReadyButton() {
    const readyBtn = document.getElementById('btn-ready');
    if (!currentPlayer) return;

    if (currentPlayer.isHost) {
      readyBtn.style.display = 'none';
    } else {
      readyBtn.style.display = 'inline-flex';
      readyBtn.textContent = currentPlayer.isReady ? 'Not Ready' : 'Ready';
      readyBtn.className = currentPlayer.isReady
        ? 'btn btn-danger'
        : 'btn btn-secondary';
    }
  }

  function leaveRoom() {
    const socket = SocketManager.getSocket();
    if (socket) {
      VoiceChatManager.leaveRoom();
      socket.emit('room:leave');
    }

    RoomChatManager.clearRoom();
    sessionStorage.removeItem('gp_current_room');
    currentRoom = null;
    currentPlayer = null;
    document.getElementById('screen-result').style.display = 'none';
    document.body.classList.remove('game-screen-active');

    // Switch back to menu
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById('screen-menu').classList.add('active');
  }

  function copyRoomId() {
    if (!currentRoom) return;

    navigator.clipboard.writeText(currentRoom.id).then(() => {
      showToast('Room ID copied!', 'success');
    }).catch(() => {
      // Fallback: select text
      const el = document.getElementById('lobby-room-id');
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      showToast('Select and copy the Room ID', 'success');
    });
  }

  function toggleReady() {
    const socket = SocketManager.getSocket();
    if (socket) {
      socket.emit('room:ready');
    }
  }

  function startGame() {
    const socket = SocketManager.getSocket();
    if (socket) {
      socket.emit('game:start');
    }
  }

  // --- Helpers ---

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  return { init, createRoom, joinRoom, leaveRoom, returnToLobby };
})();
