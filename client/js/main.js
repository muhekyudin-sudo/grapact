document.addEventListener('DOMContentLoaded', async () => {
  console.log('[Grapact Poker] Initializing...');

  const user = await AuthManager.init();
  if (!user) return;

  initializeGame(user);
});

function initializeGame(user) {
  const socket = SocketManager.connect();
  let savedChips = user.chips;
  const savedAvatarColor = localStorage.getItem('gp_player_avatar_color') || '#155C3B';

  RoomChatManager.init(socket);
  LobbyManager.init(socket);
  GameManager.init(socket);
  VoiceChatManager.init(socket);

  document.querySelectorAll('.screen').forEach(screen => screen.classList.remove('active'));
  document.getElementById('screen-menu').classList.add('active');
  updateProfileUI();

  socket.on('account:balance', data => {
    if (!Number.isSafeInteger(data?.chips) || data.chips < 0) return;
    savedChips = data.chips;
    updateProfileUI();
  });

  const btnToggleSound = document.getElementById('btn-toggle-sound');
  const soundIcon = document.getElementById('sound-icon');
  updateSoundButtonUI();

  btnToggleSound.addEventListener('click', () => {
    const isMuted = SoundManager.toggleMute();
    updateSoundButtonUI();
    showToast(isMuted ? 'Sound muted' : 'Sound enabled', 'info');
  });

  function updateSoundButtonUI() {
    const isMuted = SoundManager.getIsMuted();
    soundIcon.textContent = isMuted ? '🔇' : '🔔';
    const settingsSoundBtn = document.getElementById('btn-settings-sound');
    if (settingsSoundBtn) {
      settingsSoundBtn.textContent = isMuted ? 'Disabled' : 'Enabled';
    }
  }

  const btnOpenSettings = document.getElementById('btn-open-settings');
  const modalSettings = document.getElementById('modal-settings');
  document.getElementById('btn-settings-close').addEventListener('click', () => {
    modalSettings.style.display = 'none';
  });
  btnOpenSettings.addEventListener('click', () => {
    modalSettings.style.display = 'flex';
  });
  document.getElementById('btn-settings-sound').addEventListener('click', () => {
    SoundManager.toggleMute();
    updateSoundButtonUI();
  });

  document.getElementById('btn-create-room').addEventListener('click', () => {
    LobbyManager.createRoom(socket);
  });

  const modalJoin = document.getElementById('modal-join');
  const inputJoinRoomId = document.getElementById('input-join-room-id');
  document.getElementById('btn-join-room').addEventListener('click', () => {
    modalJoin.style.display = 'flex';
    inputJoinRoomId.value = '';
    inputJoinRoomId.focus();
  });
  document.getElementById('btn-join-cancel').addEventListener('click', () => {
    modalJoin.style.display = 'none';
  });
  document.getElementById('btn-join-confirm').addEventListener('click', () => {
    const roomId = inputJoinRoomId.value.trim().toUpperCase();
    if (roomId.length !== 6) {
      showToast('Please enter a valid 6-character Room ID.', 'error');
      return;
    }
    modalJoin.style.display = 'none';
    LobbyManager.joinRoom(socket, roomId);
  });
  inputJoinRoomId.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      document.getElementById('btn-join-confirm').click();
    }
  });
  inputJoinRoomId.addEventListener('input', event => {
    event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });

  document.getElementById('btn-logout').addEventListener('click', async () => {
    const button = document.getElementById('btn-logout');
    button.disabled = true;
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        throw new Error('Could not log out. Please try again.');
      }
      sessionStorage.removeItem('gp_current_room');
      VoiceChatManager.leaveRoom();
      SocketManager.disconnect();
      window.location.reload();
    } catch (error) {
      console.error('[Auth] Logout failed:', error);
      showToast(error.message, 'error');
      button.disabled = false;
    }
  });

  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', event => {
      if (event.target === overlay) overlay.style.display = 'none';
    });
  });

  function updateProfileUI() {
    const nameEl = document.getElementById('menu-player-name');
    const avatarEl = document.getElementById('menu-avatar');
    const chipsEl = document.getElementById('menu-player-chips');
    if (nameEl) nameEl.textContent = user.name;
    if (avatarEl) {
      avatarEl.textContent = user.name.charAt(0).toUpperCase();
      avatarEl.style.background = savedAvatarColor;
    }
    if (chipsEl) chipsEl.textContent = savedChips.toLocaleString();
  }

  console.log('[Grapact Poker] Ready');
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(30px)';
    toast.style.transition = 'all 300ms ease';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}
