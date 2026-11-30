# GRAPACT POKER

Online Multiplayer Texas Hold'em Poker Web Game.

## Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Backend:** Node.js, Express.js, Socket.IO

## Getting Started

### Prerequisites

- Node.js 18+ installed
- MySQL 8+ with a database named `grapact_db`

### Installation

```bash
npm install
```

Copy `.env.example` to `.env` and set your MySQL connection values. On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Run `server/db/schema.sql` once against `grapact_db` in MySQL Workbench. It upgrades the existing empty `players` table with login fields and creates the session table. Set `.env` to your MySQL credentials, then start the server:

```bash
npm start
```

Players register and log in with a unique account name and password. Account names use 3–24 letters, numbers, or underscores; passwords must be at least 8 characters. Passwords are stored as scrypt hashes. Chip balances are saved to MySQL after every completed round and when a tournament ends; chips wagered in an unfinished round remain in memory until that round settles. Players with zero chips cannot create or join a room. An administrator can refill a balance in MySQL with `UPDATE players SET chips = 10000 WHERE username_normalized = 'player_name';`; the player must log in again to refresh the balance.

Room members can use live chat in both the lobby and match. Messages are kept in memory for the lifetime of the room (up to the latest 100 messages) and are removed when the room is deleted.

Open `http://localhost:3000` in your browser.

Run the authentication unit tests with:

```bash
npm run test:auth
```

## Project Structure

```
grapact-poker/
├── client/          # Frontend (HTML, CSS, JS)
│   ├── index.html
│   ├── css/
│   ├── js/
│   └── assets/
├── server/          # Backend (Node.js)
│   ├── index.js
│   ├── socket/
│   ├── game/
│   └── utils/
└── package.json
```

## Development Phases

- [x] Phase 1 — Project Foundation
- [ ] Phase 2 — Poker Engine
- [ ] Phase 3 — Multiplayer
- [ ] Phase 4 — UI/UX
- [ ] Phase 5 — Testing
- [ ] Phase 6 — Deployment

## License

ISC
