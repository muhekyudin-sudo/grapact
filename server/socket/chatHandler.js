const { rooms } = require('./roomHandler');

const MAX_MESSAGE_LENGTH = 500;
const MAX_HISTORY_LENGTH = 100;

function setupChatHandler(io, socket) {
  socket.on('room:chatSend', payload => {
    const message = payload && payload.message;
    const roomId = socket.roomId;
    const room = roomId && rooms.get(roomId);
    const player = room && room.players.find(
      candidate => candidate.id === socket.id && candidate.connected !== false
    );

    if (!room || !player) {
      socket.emit('room:chatError', { message: 'Join a room before sending a message.' });
      return;
    }

    if (typeof message !== 'string') {
      socket.emit('room:chatError', { message: 'Message must be text.' });
      return;
    }

    const text = message.trim();
    if (!text) {
      socket.emit('room:chatError', { message: 'Message cannot be empty.' });
      return;
    }
    if (text.length > MAX_MESSAGE_LENGTH) {
      socket.emit('room:chatError', { message: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.` });
      return;
    }

    const chatMessage = {
      sender: player.name,
      text,
      timestamp: Date.now()
    };
    room.chatHistory.push(chatMessage);
    if (room.chatHistory.length > MAX_HISTORY_LENGTH) {
      room.chatHistory.splice(0, room.chatHistory.length - MAX_HISTORY_LENGTH);
    }

    io.to(roomId).emit('room:chatMessage', chatMessage);
  });
}

module.exports = { setupChatHandler };
