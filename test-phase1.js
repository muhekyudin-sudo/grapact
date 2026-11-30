/**
 * Phase 1 Test - Room System
 * Tests: create room, join room, ready toggle, leave room
 */
const {
  createClient,
  cleanupTestAccounts
} = require('./test-support/authenticatedClient');

const SERVER_URL = process.env.TEST_SERVER_URL || 'http://localhost:3000';
let passed = 0;
let failed = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  ✓ ${testName}`);
    passed++;
  } else {
    console.log(`  ✗ ${testName}`);
    failed++;
  }
}

async function runTests() {
  console.log('\n=== Phase 1: Room System Tests ===\n');

  // Test 1: Create Room
  console.log('Test 1: Create Room');
  const host = await createClient('HostPlayer');

  const createResult = await new Promise((resolve) => {
    host.on('connect', () => {
      host.emit('room:create', { playerName: 'ForgedName' });
    });
    host.on('room:created', (data) => resolve(data));
  });

  assert(createResult.roomId && createResult.roomId.length === 6, 'Room ID is 6 characters');
  assert(createResult.player.name === host.testUser.name, 'Player name comes from the authenticated account');
  assert(createResult.player.isHost === true, 'Player is host');
  assert(createResult.player.chips === 10000, 'Starting chips are 10000');
  assert(createResult.players.length === 1, '1 player in room');

  const roomId = createResult.roomId;

  // Test 2: Join Room
  console.log('\nTest 2: Join Room');
  const player2 = await createClient('Player2');

  const joinResult = await new Promise((resolve) => {
    player2.on('connect', () => {
      player2.emit('room:join', { roomId, playerName: 'ForgedName' });
    });
    player2.on('room:joined', (data) => resolve(data));
  });

  assert(joinResult.roomId === roomId, 'Joined correct room');
  assert(joinResult.player.name === player2.testUser.name, 'Player 2 name comes from the authenticated account');
  assert(joinResult.player.isHost === false, 'Player 2 is not host');
  assert(joinResult.players.length === 2, '2 players in room');

  // Test 3: Join invalid room
  console.log('\nTest 3: Join Invalid Room');
  const player3 = await createClient('Player3');

  const errorResult = await new Promise((resolve) => {
    player3.on('connect', () => {
      player3.emit('room:join', { roomId: 'XXXXXX', playerName: 'Player3' });
    });
    player3.on('room:error', (data) => resolve(data));
  });

  assert(errorResult.message === 'Room not found.', 'Error for invalid room');

  // Test 4: Toggle Ready
  console.log('\nTest 4: Toggle Ready');

  const readyResult = await new Promise((resolve) => {
    player2.on('room:playerUpdated', (data) => resolve(data));
    player2.emit('room:ready');
  });

  const p2Updated = readyResult.players.find(p => p.name === player2.testUser.name);
  assert(p2Updated.isReady === true, 'Player 2 is now ready');

  // Test 5: Client cannot spoof another account's room name
  console.log('\nTest 5: Authenticated Player Identity');
  const player4 = await createClient('Player4');

  const identityResult = await new Promise((resolve) => {
    player4.on('connect', () => {
      player4.emit('room:join', { roomId, playerName: player2.testUser.name });
    });
    player4.on('room:joined', (data) => resolve(data));
  });
  assert(identityResult.player.name === player4.testUser.name, 'Client-supplied player name is ignored');
  player4.emit('room:leave');
  await new Promise(resolve => setTimeout(resolve, 100));

  // Test 6: Leave Room
  console.log('\nTest 6: Leave Room');

  const leaveResult = await new Promise((resolve) => {
    host.on('room:playerLeft', (data) => resolve(data));
    player2.emit('room:leave');
  });

  assert(leaveResult.playerName === player2.testUser.name, 'Correct player left');
  assert(leaveResult.players.length === 1, '1 player remaining');

  // Test 7: Client-supplied name is ignored when creating a room
  console.log('\nTest 7: Authenticated Room Creation');
  const player5 = await createClient('Player5');

  const independentRoom = await new Promise((resolve) => {
    player5.on('connect', () => {
      player5.emit('room:create', { playerName: '' });
    });
    player5.on('room:created', (data) => resolve(data));
  });

  assert(independentRoom.player.name === player5.testUser.name, 'Room uses the authenticated account name');
  player5.emit('room:leave');

  // Test 8: Multiple players join (up to 6)
  console.log('\nTest 8: Multiple Players (up to 6)');
  const extraPlayers = [];
  
  // Host is already in, so we can add 5 more
  for (let i = 0; i < 5; i++) {
    const ep = await createClient(`Extra${i + 1}`);
    extraPlayers.push(ep);

    await new Promise((resolve) => {
      ep.on('connect', () => {
        ep.emit('room:join', { roomId, playerName: `Extra${i + 1}` });
      });
      ep.on('room:joined', (data) => resolve(data));
    });
  }

  assert(true, `5 extra players joined (total 6)`);

  // Test 9: Room full
  console.log('\nTest 9: Room Full');
  const overflow = await createClient('Overflow');

  const fullResult = await new Promise((resolve) => {
    overflow.on('connect', () => {
      overflow.emit('room:join', { roomId, playerName: 'Overflow' });
    });
    overflow.on('room:error', (data) => resolve(data));
  });

  assert(fullResult.message === 'Room is full.', '7th player rejected (room full)');

  // Cleanup
  console.log('\n--- Cleanup ---');
  [host, player2, player3, player4, player5, overflow, ...extraPlayers]
    .forEach(c => c.disconnect());

  // Wait for disconnect
  await new Promise(r => setTimeout(r, 500));
  await cleanupTestAccounts();

  // Summary
  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('Test error:', err);
  cleanupTestAccounts()
    .catch(cleanupError => console.error('Test account cleanup failed:', cleanupError))
    .finally(() => process.exit(1));
});
