/**
 * Room Chat Manager - Keeps room chat visible across the lobby and match screens.
 */
const RoomChatManager = (() => {
  const MAX_RENDERED_MESSAGES = 100;
  let socket = null;
  let messages = [];
  let isOpen = false;
  let unreadCount = 0;

  function init(s) {
    socket = s;

    socket.on('room:created', onRoomEntered);
    socket.on('room:joined', onRoomEntered);
    socket.on('room:reconnected', onRoomEntered);
    socket.on('room:reconnectFailed', clearRoom);
    socket.on('room:chatMessage', onChatMessage);
    socket.on('room:chatError', data => showToast(data.message, 'error'));

    document.getElementById('room-chat-toggle').addEventListener('click', openChat);
    document.getElementById('room-chat-close').addEventListener('click', closeChat);
    document.getElementById('room-chat-form').addEventListener('submit', sendMessage);
  }

  function onRoomEntered(data) {
    messages = Array.isArray(data.chatHistory) ? data.chatHistory.slice(-MAX_RENDERED_MESSAGES) : [];
    unreadCount = 0;
    isOpen = false;
    document.getElementById('room-chat-room-id').textContent = `Room ${data.roomId}`;
    document.getElementById('room-chat-toggle').hidden = false;
    document.getElementById('room-chat-panel').hidden = true;
    document.getElementById('room-chat-toggle').setAttribute('aria-expanded', 'false');
    renderMessages();
    renderUnreadCount();
  }

  function clearRoom() {
    messages = [];
    unreadCount = 0;
    isOpen = false;
    document.getElementById('room-chat-toggle').hidden = true;
    document.getElementById('room-chat-panel').hidden = true;
    document.getElementById('room-chat-toggle').setAttribute('aria-expanded', 'false');
    renderMessages();
    renderUnreadCount();
  }

  function onChatMessage(message) {
    if (!message || typeof message.sender !== 'string' || typeof message.text !== 'string') return;

    messages.push(message);
    if (messages.length > MAX_RENDERED_MESSAGES) messages.shift();
    renderMessages();

    if (isOpen) {
      scrollToLatest();
    } else {
      unreadCount++;
      renderUnreadCount();
    }
  }

  function sendMessage(event) {
    event.preventDefault();
    const input = document.getElementById('room-chat-input');
    const message = input.value.trim();
    if (!message || !socket) return;

    socket.emit('room:chatSend', { message });
    input.value = '';
  }

  function openChat() {
    isOpen = true;
    unreadCount = 0;
    document.getElementById('room-chat-panel').hidden = false;
    document.getElementById('room-chat-toggle').setAttribute('aria-expanded', 'true');
    renderUnreadCount();
    scrollToLatest();
    document.getElementById('room-chat-input').focus();
  }

  function closeChat() {
    isOpen = false;
    document.getElementById('room-chat-panel').hidden = true;
    document.getElementById('room-chat-toggle').setAttribute('aria-expanded', 'false');
  }

  function renderMessages() {
    const container = document.getElementById('room-chat-messages');
    container.replaceChildren();

    messages.forEach(message => {
      const item = document.createElement('article');
      item.className = 'room-chat-message';

      const header = document.createElement('div');
      header.className = 'room-chat-message-header';

      const sender = document.createElement('strong');
      sender.textContent = message.sender;
      const time = document.createElement('time');
      const date = new Date(message.timestamp);
      time.dateTime = date.toISOString();
      time.textContent = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      const text = document.createElement('p');
      text.textContent = message.text;

      header.append(sender, time);
      item.append(header, text);
      container.append(item);
    });

    scrollToLatest();
  }

  function renderUnreadCount() {
    const badge = document.getElementById('room-chat-unread');
    badge.hidden = unreadCount === 0;
    badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
  }

  function scrollToLatest() {
    const container = document.getElementById('room-chat-messages');
    container.scrollTop = container.scrollHeight;
  }

  return { init, clearRoom };
})();
