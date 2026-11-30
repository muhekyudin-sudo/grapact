/**
 * Script to generate avatars and icons into client/assets/
 */

const fs = require('fs');
const path = require('path');

const AVATARS_DIR = path.join(__dirname, 'client', 'assets', 'avatars');
const ICONS_DIR = path.join(__dirname, 'client', 'assets', 'icons');

if (!fs.existsSync(AVATARS_DIR)) fs.mkdirSync(AVATARS_DIR, { recursive: true });
if (!fs.existsSync(ICONS_DIR)) fs.mkdirSync(ICONS_DIR, { recursive: true });

// 1. Generate 6 modern poker player avatars
const avatarConfigs = [
  { name: 'avatar_1.svg', bg: '#155C3B', color: '#D6B15E', symbol: '♠', title: 'Ace' },
  { name: 'avatar_2.svg', bg: '#8E2828', color: '#FFF', symbol: '♥', title: 'Heart' },
  { name: 'avatar_3.svg', bg: '#B8972E', color: '#101713', symbol: '♦', title: 'Diamond' },
  { name: 'avatar_4.svg', bg: '#0C3324', color: '#D6B15E', symbol: '♣', title: 'Club' },
  { name: 'avatar_5.svg', bg: '#284E8E', color: '#FFF', symbol: '★', title: 'Star' },
  { name: 'avatar_6.svg', bg: '#5B288E', color: '#D6B15E', symbol: '👑', title: 'Crown' }
];

for (const a of avatarConfigs) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">
  <defs>
    <radialGradient id="grad_${a.title}" cx="50%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.3"/>
    </radialGradient>
  </defs>
  <circle cx="50" cy="50" r="48" fill="${a.bg}" stroke="#D6B15E" stroke-width="2.5" />
  <circle cx="50" cy="50" r="48" fill="url(#grad_${a.title})" />
  <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="1.5" stroke-dasharray="4,3" />
  <text x="50" y="62" text-anchor="middle" font-family="'Inter', sans-serif" font-size="36" fill="${a.color}">${a.symbol}</text>
</svg>`;
  fs.writeFileSync(path.join(AVATARS_DIR, a.name), svg);
}

// 2. Generate core poker SVG icons
const chipSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#FCE192"/>
      <stop offset="50%" stop-color="#D6B15E"/>
      <stop offset="100%" stop-color="#9C7924"/>
    </linearGradient>
  </defs>
  <circle cx="32" cy="32" r="30" fill="#155C3B" stroke="url(#gold)" stroke-width="3"/>
  <circle cx="32" cy="32" r="22" fill="#0C3324" stroke="url(#gold)" stroke-width="1.5" stroke-dasharray="5,3"/>
  <text x="32" y="38" text-anchor="middle" font-family="'Inter', sans-serif" font-weight="900" font-size="16" fill="url(#gold)">GP</text>
</svg>`;
fs.writeFileSync(path.join(ICONS_DIR, 'chip.svg'), chipSvg);

const dealerSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <circle cx="32" cy="32" r="30" fill="#FFFFFF" stroke="#D6B15E" stroke-width="3"/>
  <circle cx="32" cy="32" r="24" fill="#F8FAFC" stroke="rgba(0,0,0,0.1)" stroke-width="1"/>
  <text x="32" y="42" text-anchor="middle" font-family="'Inter', sans-serif" font-weight="900" font-size="28" fill="#101713">D</text>
</svg>`;
fs.writeFileSync(path.join(ICONS_DIR, 'dealer.svg'), dealerSvg);

const trophySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <path d="M16 12 L48 12 L44 34 C44 42 36 46 32 46 C28 46 20 42 20 34 Z" fill="#D6B15E" stroke="#9C7924" stroke-width="2"/>
  <path d="M16 16 C10 16 6 22 6 28 C6 34 12 36 18 36" fill="none" stroke="#D6B15E" stroke-width="3" stroke-linecap="round"/>
  <path d="M48 16 C54 16 58 22 58 28 C58 34 52 36 46 36" fill="none" stroke="#D6B15E" stroke-width="3" stroke-linecap="round"/>
  <rect x="28" y="46" width="8" height="8" fill="#B8972E"/>
  <rect x="20" y="54" width="24" height="6" rx="2" fill="#9C7924"/>
</svg>`;
fs.writeFileSync(path.join(ICONS_DIR, 'trophy.svg'), trophySvg);

console.log('Successfully generated avatars and icons in client/assets/!');
