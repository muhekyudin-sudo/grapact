/**
 * Voice Handler - Relays WebRTC signaling between players in the same room.
 */

const { rooms } = require('./roomHandler');

function setupVoiceHandler(io, socket) {
  socket.voiceJoined = false;

  socket.on('voice:join', () => {
    const roomId = socket.roomId;
    const room = roomId && rooms.get(roomId);
    const player = room && room.players.find(p => p.id === socket.id);

    if (!room || !player) {
      socket.emit('voice:error', { message: 'Join a room before starting voice chat.' });
      return;
    }

    const peers = room.players
      .filter(p => p.id !== socket.id && p.connected !== false && p.voiceJoined)
      .map(p => ({ id: p.id, name: p.name }));

    if (socket.voiceJoined) {
      socket.emit('voice:peers', { peers });
      return;
    }

    socket.voiceJoined = true;
    player.voiceJoined = true;

    socket.emit('voice:peers', { peers });
    socket.to(roomId).emit('voice:peerJoined', {
      peer: { id: socket.id, name: player.name }
    });
  });

  socket.on('voice:signal', ({ to, description, candidate } = {}) => {
    const roomId = socket.roomId;
    const room = roomId && rooms.get(roomId);
    const recipient = room && room.players.find(p => p.id === to && p.connected !== false);
    const hasValidDescription = description &&
      (description.type === 'offer' || description.type === 'answer') &&
      typeof description.sdp === 'string';

    if (
      !room ||
      !room.players.some(p => p.id === socket.id) ||
      !recipient ||
      !socket.voiceJoined ||
      !recipient.voiceJoined ||
      (!hasValidDescription && !candidate)
    ) {
      return;
    }

    io.to(to).emit('voice:signal', {
      from: socket.id,
      description: hasValidDescription ? description : undefined,
      candidate: candidate || undefined
    });
  });

  socket.on('voice:leave', leaveVoice);
  socket.on('disconnect', leaveVoice);

  function leaveVoice() {
    if (!socket.voiceJoined) return;

    const roomId = socket.roomId;
    const room = roomId && rooms.get(roomId);
    const player = room && room.players.find(p => p.id === socket.id);

    socket.voiceJoined = false;
    if (player) {
      player.voiceJoined = false;
    }

    if (room) {
      socket.to(roomId).emit('voice:peerLeft', { peerId: socket.id });
    }
  }
}

module.exports = { setupVoiceHandler };
