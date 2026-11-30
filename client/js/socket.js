/**
 * Socket Manager - Handles Socket.IO connection, token persistence, and events
 */
const SocketManager = (() => {
  let socket = null;
  const listeners = {};

  function connect() {
    // Connect to the server (auto-detects URL)
    socket = io({
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000
    });

    socket.on('connect', () => {
      console.log('[Socket] Connected:', socket.id);
      emit('connectionChange', { connected: true });

      // Auto-reconnect if previous room exists
      const savedRoomId = sessionStorage.getItem('gp_current_room');
      if (savedRoomId) {
        console.log(`[Socket] Attempting auto-reconnect to room ${savedRoomId}`);
        socket.emit('room:reconnect', { roomId: savedRoomId });
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
      emit('connectionChange', { connected: false, reason });
    });

    socket.on('connect_error', (err) => {
      console.error('[Socket] Connection error:', err.message);
    });

    return socket;
  }

  function getSocket() {
    return socket;
  }

  function getId() {
    return socket ? socket.id : null;
  }

  function disconnect() {
    if (socket) {
      socket.disconnect();
      socket = null;
    }
  }

  // Event emitter for internal app events
  function on(event, callback) {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(callback);
  }

  function off(event, callback) {
    if (!listeners[event]) return;
    listeners[event] = listeners[event].filter(cb => cb !== callback);
  }

  function emit(event, data) {
    if (!listeners[event]) return;
    listeners[event].forEach(cb => cb(data));
  }

  return { connect, disconnect, getSocket, getId, on, off };
})();
