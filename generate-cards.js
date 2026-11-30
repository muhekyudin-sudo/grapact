/**
 * Script to generate high-resolution SVG playing cards for Grapact Poker
 * Generates 52 cards + 1 card back into client/assets/cards/
 */

const fs = require('fs');
const path = require('path');

const OUTPUT_DIR = path.join(__dirname, 'client', 'assets', 'cards');
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const SUITS = [
  { name: 'spades', symbol: '♠', color: '#101713', secondaryColor: '#2D3748' },
  { name: 'hearts', symbol: '♥', color: '#D94C4C', secondaryColor: '#E53E3E' },
  { name: 'diamonds', symbol: '♦', color: '#D94C4C', secondaryColor: '#E53E3E' },
  { name: 'clubs', symbol: '♣', color: '#101713', secondaryColor: '#2D3748' }
];

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

function generateCardBackSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 200" width="140" height="200">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#082117" />
      <stop offset="50%" stop-color="#155C3B" />
      <stop offset="100%" stop-color="#0C3324" />
    </linearGradient>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FCE192" />
      <stop offset="50%" stop-color="#D6B15E" />
      <stop offset="100%" stop-color="#9C7924" />
    </linearGradient>
    <pattern id="lattice" width="16" height="16" patternUnits="userSpaceOnUse">
      <path d="M0 8 L8 0 L16 8 L8 16 Z" fill="none" stroke="rgba(214, 177, 94, 0.18)" stroke-width="1"/>
      <circle cx="8" cy="8" r="1.5" fill="rgba(214, 177, 94, 0.3)"/>
    </pattern>
  </defs>
  <!-- Card base -->
  <rect x="2" y="2" width="136" height="196" rx="10" ry="10" fill="url(#bgGrad)" stroke="url(#goldGrad)" stroke-width="2.5" />
  <!-- Inner border -->
  <rect x="7" y="7" width="126" height="186" rx="7" ry="7" fill="none" stroke="rgba(214, 177, 94, 0.4)" stroke-width="1" />
  <!-- Lattice pattern -->
  <rect x="10" y="10" width="120" height="180" rx="6" ry="6" fill="url(#lattice)" />
  <!-- Center emblem -->
  <circle cx="70" cy="100" r="26" fill="#0C3324" stroke="url(#goldGrad)" stroke-width="2" />
  <circle cx="70" cy="100" r="22" fill="none" stroke="rgba(214, 177, 94, 0.4)" stroke-width="1" stroke-dasharray="3,2" />
  <text x="70" y="109" text-anchor="middle" font-family="'Inter', sans-serif" font-size="26" fill="url(#goldGrad)">♠</text>
  <text x="70" y="142" text-anchor="middle" font-family="'Inter', sans-serif" font-weight="800" font-size="7" fill="url(#goldGrad)" letter-spacing="2">GRAPACT</text>
</svg>`;
}

function generateFaceArtwork(rank, suit) {
  if (rank === 'A') {
    return `<g transform="translate(70, 100)">
      <circle cx="0" cy="0" r="30" fill="none" stroke="${suit.color}" stroke-width="1" opacity="0.15" />
      <text x="0" y="16" text-anchor="middle" font-family="'Inter', sans-serif" font-size="52" fill="${suit.color}">${suit.symbol}</text>
    </g>`;
  }

  if (rank === 'K') {
    return `<g transform="translate(70, 100)">
      <circle cx="0" cy="0" r="32" fill="#F8FAFC" stroke="${suit.color}" stroke-width="1.5" opacity="0.8" />
      <!-- Stylized Crown -->
      <path d="M-18 -8 L-14 8 L14 8 L18 -8 L6 0 L0 -12 L-6 0 Z" fill="#D6B15E" stroke="#9C7924" stroke-width="1" />
      <text x="0" y="24" text-anchor="middle" font-family="'Inter', sans-serif" font-weight="900" font-size="16" fill="${suit.color}">KING</text>
      <text x="0" y="4" text-anchor="middle" font-family="'Inter', sans-serif" font-size="14" fill="${suit.color}">${suit.symbol}</text>
    </g>`;
  }

  if (rank === 'Q') {
    return `<g transform="translate(70, 100)">
      <circle cx="0" cy="0" r="32" fill="#F8FAFC" stroke="${suit.color}" stroke-width="1.5" opacity="0.8" />
      <!-- Queen Tiara -->
      <path d="M-16 6 L-12 -6 L-4 0 L0 -10 L4 0 L12 -6 L16 6 Z" fill="#D6B15E" stroke="#9C7924" stroke-width="1" />
      <text x="0" y="24" text-anchor="middle" font-family="'Inter', sans-serif" font-weight="900" font-size="15" fill="${suit.color}">QUEEN</text>
      <text x="0" y="4" text-anchor="middle" font-family="'Inter', sans-serif" font-size="14" fill="${suit.color}">${suit.symbol}</text>
    </g>`;
  }

  if (rank === 'J') {
    return `<g transform="translate(70, 100)">
      <circle cx="0" cy="0" r="32" fill="#F8FAFC" stroke="${suit.color}" stroke-width="1.5" opacity="0.8" />
      <!-- Jack Helmet / Shield -->
      <path d="M-12 -10 L12 -10 L14 2 L0 12 L-14 2 Z" fill="#D6B15E" stroke="#9C7924" stroke-width="1" opacity="0.8" />
      <text x="0" y="24" text-anchor="middle" font-family="'Inter', sans-serif" font-weight="900" font-size="16" fill="${suit.color}">JACK</text>
      <text x="0" y="2" text-anchor="middle" font-family="'Inter', sans-serif" font-size="14" fill="${suit.color}">${suit.symbol}</text>
    </g>`;
  }

  // Number cards (2 - 10)
  return `<g transform="translate(70, 100)">
    <text x="0" y="14" text-anchor="middle" font-family="'Inter', sans-serif" font-size="44" fill="${suit.color}" opacity="0.9">${suit.symbol}</text>
  </g>`;
}

function generateCardSVG(rank, suit) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 200" width="140" height="200">
  <defs>
    <filter id="cardShadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="rgba(0,0,0,0.15)"/>
    </filter>
  </defs>
  <!-- Card Background -->
  <rect x="2" y="2" width="136" height="196" rx="10" ry="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.5" />
  
  <!-- Subtle inner decorative border -->
  <rect x="6" y="6" width="128" height="188" rx="7" ry="7" fill="none" stroke="rgba(0,0,0,0.04)" stroke-width="1" />

  <!-- Top Left Corner Rank & Suit -->
  <g transform="translate(14, 26)">
    <text x="0" y="0" font-family="'Inter', sans-serif" font-weight="900" font-size="20" fill="${suit.color}" text-anchor="middle">${rank}</text>
    <text x="0" y="16" font-family="'Inter', sans-serif" font-size="16" fill="${suit.color}" text-anchor="middle">${suit.symbol}</text>
  </g>

  <!-- Center Artwork -->
  ${generateFaceArtwork(rank, suit)}

  <!-- Bottom Right Corner Rank & Suit (Rotated 180) -->
  <g transform="translate(126, 174) rotate(180)">
    <text x="0" y="0" font-family="'Inter', sans-serif" font-weight="900" font-size="20" fill="${suit.color}" text-anchor="middle">${rank}</text>
    <text x="0" y="16" font-family="'Inter', sans-serif" font-size="16" fill="${suit.color}" text-anchor="middle">${suit.symbol}</text>
  </g>
</svg>`;
}

// Generate all cards
console.log('Generating cards in:', OUTPUT_DIR);

let count = 0;
for (const suit of SUITS) {
  for (const rank of RANKS) {
    const filename = `${suit.name}_${rank}.svg`;
    const filepath = path.join(OUTPUT_DIR, filename);
    fs.writeFileSync(filepath, generateCardSVG(rank, suit));
    count++;
  }
}

// Generate card back
const backPath = path.join(OUTPUT_DIR, 'card_back.svg');
fs.writeFileSync(backPath, generateCardBackSVG());
count++;

console.log(`Successfully generated ${count} card assets in client/assets/cards/!`);
