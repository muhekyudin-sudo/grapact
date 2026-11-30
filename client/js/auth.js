const AuthManager = (() => {
  let mode = 'login';
  let form;
  let nameInput;
  let passwordInput;
  let submitButton;
  let message;

  async function init() {
    const headerControls = document.querySelector('.header-controls');
    headerControls.hidden = true;
    form = document.getElementById('auth-form');
    nameInput = document.getElementById('auth-name');
    passwordInput = document.getElementById('auth-password');
    submitButton = document.getElementById('auth-submit');
    message = document.getElementById('auth-message');

    document.getElementById('auth-mode-login').addEventListener('click', () => setMode('login'));
    document.getElementById('auth-mode-register').addEventListener('click', () => setMode('register'));
    form.addEventListener('submit', submitCredentials);
    setMode('login');

    try {
      const response = await fetch('/api/auth/me');
      if (response.ok) {
        const data = await response.json();
        headerControls.hidden = false;
        return data.user;
      }
      if (response.status !== 401) {
        setMessage('Layanan akun belum tersedia. Periksa konfigurasi MySQL server.', 'error');
      }
    } catch (error) {
      console.error('[Auth] Could not check the current session:', error);
      setMessage('Tidak dapat terhubung ke server.', 'error');
    }

    return null;
  }

  function setMode(nextMode) {
    mode = nextMode;
    const isRegister = mode === 'register';
    document.getElementById('auth-mode-login').classList.toggle('active', !isRegister);
    document.getElementById('auth-mode-register').classList.toggle('active', isRegister);
    document.getElementById('auth-title').textContent = isRegister ? 'Buat Akun' : 'Masuk';
    submitButton.textContent = isRegister ? 'Daftar' : 'Masuk';
    passwordInput.autocomplete = isRegister ? 'new-password' : 'current-password';
    passwordInput.minLength = isRegister ? 8 : 1;
    setMessage('', 'info');
  }

  async function submitCredentials(event) {
    event.preventDefault();
    const name = nameInput.value.trim();
    const password = passwordInput.value;
    const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
    submitButton.disabled = true;
    setMessage(mode === 'register' ? 'Membuat akun...' : 'Memeriksa akun...', 'info');

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, password })
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.message || 'Permintaan gagal. Silakan coba lagi.', 'error');
        return;
      }
      window.location.reload();
    } catch (error) {
      console.error('[Auth] Authentication request failed:', error);
      setMessage('Tidak dapat terhubung ke server.', 'error');
    } finally {
      submitButton.disabled = false;
    }
  }

  function setMessage(text, type) {
    message.textContent = text;
    message.dataset.type = type;
  }

  return { init };
})();
