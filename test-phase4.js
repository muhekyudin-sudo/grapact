/**
 * Phase 4 UI/UX Verification Test Suite
 * Validates design tokens, color palette, HTML elements, audio synthesizer, and static asset delivery.
 */

const fs = require('fs');
const path = require('path');
const http = require('http');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

async function runTests() {
  console.log('\n=======================================');
  console.log('   GRAPACT POKER - PHASE 4 TEST SUITE  ');
  console.log('=======================================\n');

  // --- Section 1: Color Palette & PRD Branding ---
  console.log('--- Section 1: Brand Identity & Design Tokens ---');
  const cssGlobal = fs.readFileSync(path.join(__dirname, 'client', 'css', 'style.css'), 'utf-8');

  assert(cssGlobal.includes('#101713'), 'Dark Background #101713 present in CSS');
  assert(cssGlobal.includes('#155C3B'), 'Table Green #155C3B present in CSS');
  assert(cssGlobal.includes('#0C3324'), 'Dark Green #0C3324 present in CSS');
  assert(cssGlobal.includes('#D6B15E'), 'Gold Accent #D6B15E present in CSS');
  assert(cssGlobal.includes('#FFFFFF'), 'White #FFFFFF present in CSS');
  assert(cssGlobal.includes('#A7B2AA'), 'Secondary Text #A7B2AA present in CSS');
  assert(cssGlobal.includes('#D94C4C'), 'Danger #D94C4C present in CSS');

  // --- Section 2: HTML UI Structure ---
  console.log('\n--- Section 2: UI Components & Markup ---');
  const html = fs.readFileSync(path.join(__dirname, 'client', 'index.html'), 'utf-8');
  const gameJs = fs.readFileSync(path.join(__dirname, 'client', 'js', 'game.js'), 'utf-8');
  const voiceJs = fs.readFileSync(path.join(__dirname, 'client', 'js', 'voice.js'), 'utf-8');
  const gameHandler = fs.readFileSync(path.join(__dirname, 'server', 'socket', 'gameHandler.js'), 'utf-8');
  const voiceHandler = fs.readFileSync(path.join(__dirname, 'server', 'socket', 'voiceHandler.js'), 'utf-8');
  const authJs = fs.readFileSync(path.join(__dirname, 'client', 'js', 'auth.js'), 'utf-8');
  const authService = fs.readFileSync(path.join(__dirname, 'server', 'auth', 'authService.js'), 'utf-8');
  const serverJs = fs.readFileSync(path.join(__dirname, 'server', 'index.js'), 'utf-8');
  const gameEngine = fs.readFileSync(path.join(__dirname, 'server', 'game', 'gameEngine.js'), 'utf-8');
  const lobbyJs = fs.readFileSync(path.join(__dirname, 'client', 'js', 'lobby.js'), 'utf-8');
  const lobbyCss = fs.readFileSync(path.join(__dirname, 'client', 'css', 'lobby.css'), 'utf-8');
  const menuCss = fs.readFileSync(path.join(__dirname, 'client', 'css', 'menu.css'), 'utf-8');
  const gameCss = fs.readFileSync(path.join(__dirname, 'client', 'css', 'game.css'), 'utf-8');

  assert(html.includes('GRAPACT POKER'), 'GRAPACT POKER branding in index.html');
  assert(lobbyJs.includes('player-chips') && lobbyJs.includes('p.chips.toLocaleString'), 'Lobby shows each player chip balance beside their name');
  assert(lobbyCss.includes('.player-name-row') && lobbyCss.includes('.player-chips'), 'Lobby aligns chip balance beside player name');
  assert(lobbyCss.includes('@media (max-width: 900px) and (orientation: landscape)') && lobbyCss.includes('padding: 60px 20px 12px'), 'Landscape lobby content clears the global navbar');
  assert(html.includes('btn-toggle-sound'), 'Sound toggle button in header');
  assert(html.includes('btn-toggle-mic'), 'Microphone toggle button in header');
  assert(html.includes('btn-toggle-speaker'), 'Speaker toggle button in header');
  assert(html.includes('js/voice.js'), 'Voice manager script is loaded');
  assert(voiceJs.includes('getUserMedia'), 'Microphone uses browser permission');
  assert(voiceJs.includes('RTCPeerConnection'), 'Voice chat uses WebRTC peer connections');
  assert(voiceHandler.includes('voice:signal'), 'Server relays room voice signaling');
  assert(html.includes('btn-open-settings'), 'Settings button in header');
  assert(html.includes('menu-profile-card'), 'Player profile card in main menu');
  assert(menuCss.includes('@media (max-width: 900px) and (orientation: landscape)') && menuCss.includes('width: 200px;'), 'Landscape main menu fits below the global navbar');
  assert(html.includes('screen-auth') && html.includes('auth-mode-register'), 'Login and registration screen is present');
  assert(html.includes('auth-name') && html.includes('auth-password'), 'Authentication asks only for name and password');
  assert(html.includes('js/auth.js'), 'Authentication client is loaded');
  assert(authJs.includes('/api/auth/me') && authJs.includes('/api/auth/register'), 'Client restores sessions and submits registrations');
  assert(authService.includes('crypto.scrypt') && authService.includes('timingSafeEqual'), 'Passwords are hashed and compared safely');
  assert(authService.includes('HttpOnly') && authService.includes('SameSite=Lax'), 'Session cookie uses protected cookie attributes');
  assert(serverJs.includes('io.use') && serverJs.includes('getAccountFromCookieHeader'), 'Socket.IO requires an authenticated session');
  assert(gameHandler.includes('UPDATE players SET chips = ?'), 'Tournament chip balances are persisted to MySQL');
  assert(gameEngine.includes('accountId: p.accountId'), 'Game state retains account ownership for chip settlement');
  assert(!html.includes('btn-settings-reset-chips'), 'Client-side chip reset control removed');
  assert(html.includes('modal-settings'), 'Settings modal dialog present');
  assert(html.includes('poker-table'), 'Poker table container present');
  assert(!html.includes('felt-watermark') && gameJs.includes('showSelfProfileBetweenCards') && gameJs.includes('seat-chips'), 'Player avatar and balance move between local player hole cards');
  assert(html.includes('community-cards'), 'Community cards container present');
  assert(html.includes('player-seats'), 'Player seats container present');
  assert(html.includes('quick-bets'), 'Quick bet multiplier buttons present');
  assert(html.includes('raise-slider'), 'Raise slider control present');
  assert(!html.includes('timer-bar-container'), 'Turn timer bar removed');
  assert(!gameJs.includes('game:turnTimer'), 'Client turn timer listener removed');
  assert(gameJs.includes('game:nextRoundWaiting'), 'Client handles next-round waiting state');
  assert(gameJs.includes('Menunggu pemain...'), 'Ready players see waiting message');
  assert(html.includes('btn-result-leave-table') && gameJs.includes('btnResultLeaveTable'), 'Result screen provides a Leave Table option');
  assert(lobbyJs.includes("getElementById('screen-result').style.display = 'none'"), 'Leaving the table hides the result overlay before showing the lobby');
  assert(gameCss.includes('#modal-confirm-leave') && gameCss.includes('z-index: 110'), 'Leave confirmation appears above result screen');
  assert(html.includes('rotate-device-overlay') && gameJs.includes('game-screen-active'), 'Game screen asks mobile players to rotate to landscape');
  assert(lobbyJs.includes("classList.add('game-screen-active')") && lobbyJs.includes("classList.remove('game-screen-active')"), 'Reconnects enable rotation guidance and leaving the game clears it');
  assert(gameCss.includes('(orientation: portrait)') && gameCss.includes('(orientation: landscape)'), 'Mobile game has portrait guidance and landscape layout');
  assert(gameCss.includes('transform: translate(-50%, -100%)') && html.includes('id="pot-display"'), 'Total pot is displayed above the table');
  assert(gameCss.includes('width: min(94vw, 180vh)') && gameCss.includes('.seat-avatar-container-self .seat-avatar') && gameCss.includes('width: 36px;'), 'Landscape mobile table is enlarged and the profile avatar keeps its size');
  assert(gameCss.includes('max-height: calc(100dvh - 12px)') && gameCss.includes('height: 52px;'), 'Landscape result cards and action buttons fit the phone screen');
  assert(!gameHandler.includes('TURN_TIMEOUT_SECONDS'), 'Server turn timeout removed');
  assert(html.includes('screen-result'), 'Showdown result screen overlay present');
  assert(html.includes('js/sound.js'), 'Sound manager script tag linked');

  // --- Section 3: Web Audio Synthesizer Verification ---
  console.log('\n--- Section 3: Web Audio Synthesizer Assets ---');
  const soundJs = fs.readFileSync(path.join(__dirname, 'client', 'js', 'sound.js'), 'utf-8');

  assert(soundJs.includes('playCardDeal'), 'playCardDeal function implemented');
  assert(soundJs.includes('playChipBet'), 'playChipBet function implemented');
  assert(soundJs.includes('playCheckKnock'), 'playCheckKnock function implemented');
  assert(soundJs.includes('playFold'), 'playFold function implemented');
  assert(soundJs.includes('playWinChime'), 'playWinChime function implemented');
  assert(soundJs.includes('toggleMute'), 'toggleMute function implemented');

  // --- Section 4: Live HTTP Endpoint Testing ---
  console.log('\n--- Section 4: Static File Serving over HTTP ---');

  function fetchUrl(urlPath) {
    return new Promise((resolve, reject) => {
      http.get(`http://localhost:3000${urlPath}`, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve({ statusCode: res.statusCode, body: data, headers: res.headers }));
      }).on('error', reject);
    });
  }

  const assetsToVerify = [
    '/',
    '/css/style.css',
    '/css/auth.css',
    '/css/menu.css',
    '/css/lobby.css',
    '/css/game.css',
    '/js/sound.js',
    '/js/auth.js',
    '/js/socket.js',
    '/js/voice.js',
    '/js/lobby.js',
    '/js/game.js',
    '/js/main.js'
  ];

  for (const asset of assetsToVerify) {
    try {
      const res = await fetchUrl(asset);
      assert(res.statusCode === 200, `Asset ${asset} serves with HTTP 200 (length: ${res.body.length})`);
    } catch (err) {
      assert(false, `Asset ${asset} failed to load: ${err.message}`);
    }
  }

  console.log('\n=======================================');
  console.log(`RESULTS: ${passed} passed, ${failed} failed`);
  console.log('=======================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
