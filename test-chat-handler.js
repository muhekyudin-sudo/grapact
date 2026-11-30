const assert = require('node:assert/strict');
const test = require('node:test');
const { rooms, setupRoomHandler } = require('./server/socket/roomHandler');
const { setupChatHandler } = require('./server/socket/chatHandler');

function createSocket(id, roomId) {
  const handlers = {};
  const emitted = [];
  const socket = {
    id,
    roomId,
    emitted,
    on(event, handler) {
      handlers[event] = handler;
    },
    emit(event, data) {
      emitted.push({ event, data });
    },
    leave() {
      socket.roomId = null;
    }
  };
  return { socket, handlers };
}

test('room chat broadcasts authenticated messages and keeps bounded room history', () => {
  const roomId = 'CHAT01';
  const room = {
    id: roomId,
    players: [{ id: 'socket-1', name: 'Alice', connected: true }],
    chatHistory: []
  };
  rooms.set(roomId, room);

  try {
    const broadcast = [];
    const io = {
      to(targetRoomId) {
        return {
          emit(event, data) {
            broadcast.push({ targetRoomId, event, data });
          }
        };
      }
    };
    const { socket, handlers } = createSocket('socket-1', roomId);
    setupChatHandler(io, socket);

    handlers['room:chatSend']({ message: '  hello room  ' });
    assert.equal(room.chatHistory[0].sender, 'Alice');
    assert.equal(room.chatHistory[0].text, 'hello room');
    assert.equal(broadcast[0].targetRoomId, roomId);
    assert.equal(broadcast[0].event, 'room:chatMessage');

    handlers['room:chatSend'](null);
    assert.equal(socket.emitted.at(-1).data.message, 'Message must be text.');

    for (let i = 0; i < 101; i++) {
      handlers['room:chatSend']({ message: `message ${i}` });
    }
    assert.equal(room.chatHistory.length, 100);
    assert.equal(room.chatHistory[0].text, 'message 1');
  } finally {
    rooms.delete(roomId);
  }
});

test('room chat rejects empty, oversized, and non-member messages', () => {
  const roomId = 'CHAT02';
  rooms.set(roomId, {
    id: roomId,
    players: [{ id: 'member', name: 'Alice', connected: true }],
    chatHistory: []
  });

  try {
    const io = { to: () => ({ emit() { throw new Error('Rejected message was broadcast.'); } }) };
    const { socket, handlers } = createSocket('outsider', roomId);
    setupChatHandler(io, socket);

    handlers['room:chatSend']({ message: 'hello' });
    assert.equal(socket.emitted.at(-1).event, 'room:chatError');

    socket.id = 'member';
    handlers['room:chatSend']({ message: '   ' });
    assert.equal(socket.emitted.at(-1).data.message, 'Message cannot be empty.');

    handlers['room:chatSend']({ message: 'x'.repeat(501) });
    assert.match(socket.emitted.at(-1).data.message, /500 characters/);
    assert.equal(rooms.get(roomId).chatHistory.length, 0);
  } finally {
    rooms.delete(roomId);
  }
});

test('room deletion removes its in-memory chat history', async () => {
  const roomId = 'CHAT03';
  const room = {
    id: roomId,
    players: [{ id: 'socket-3', name: 'Alice', accountId: 'account-3', connected: true }],
    chatHistory: [{ sender: 'Alice', text: 'temporary', timestamp: Date.now() }],
    state: 'waiting'
  };
  rooms.set(roomId, room);

  try {
    const io = { to: () => ({ emit() {} }) };
    const { socket, handlers } = createSocket('socket-3', roomId);
    setupRoomHandler(io, socket);
    await handlers['room:leave']();

    assert.equal(rooms.has(roomId), false);
  } finally {
    rooms.delete(roomId);
  }
});
