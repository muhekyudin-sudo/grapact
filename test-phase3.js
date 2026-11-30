/**
 * Phase 3 Multiplayer Integration Test Suite
 * Tests Socket.IO real-time gameplay, state synchronization, next-round readiness, and reconnection.
 */

const {
  createClient,
  createReconnectClient,
  cleanupTestAccounts
} = require('./test-support/authenticatedClient');
const { getPool } = require('./server/db/pool');
let passed = 0;
let failed = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  ✓ ${testName}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${testName}`);
    failed++;
  }
}

function waitForConnect(socket) {
  if (socket.connected) return Promise.resolve();
  return new Promise(resolve => socket.once('connect', resolve));
}

async function runTests() {
  console.log('\n=======================================');
  console.log('   GRAPACT POKER - PHASE 3 TEST SUITE  ');
  console.log('=======================================\n');

  // Test 1: Connect two clients
  console.log('--- Test 1: Socket Connections & Room Creation ---');
  const clientA = await createClient('Alice');
  const clientB = await createClient('Bob');

  let latestStateA = null;
  let latestStateB = null;

  clientA.on('game:state', s => { latestStateA = s; });
  clientB.on('game:state', s => { latestStateB = s; });

  function waitForStateA(predicate, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      if (latestStateA && predicate(latestStateA)) {
        return resolve(latestStateA);
      }
      const timer = setTimeout(() => {
        clientA.off('game:state', onState);
        reject(new Error(`Timeout waiting for state predicate. Current state: ${JSON.stringify(latestStateA?.phase)}`));
      }, timeoutMs);

      const onState = (state) => {
        if (predicate(state)) {
          clientA.off('game:state', onState);
          clearTimeout(timer);
          resolve(state);
        }
      };
      clientA.on('game:state', onState);
    });
  }

  await waitForConnect(clientA);
  await waitForConnect(clientB);

  const roomCreated = await new Promise((resolve) => {
    clientA.once('room:created', resolve);
    clientA.emit('room:create', { playerName: 'ForgedAlice' });
  });

  const roomId = roomCreated.roomId;
  assert(roomId && roomId.length === 6, `Room ${roomId} created by ${clientA.testUser.name}`);

  // Test 2: Client B joins
  const roomJoined = await new Promise((resolve) => {
    clientB.once('room:joined', resolve);
    clientB.emit('room:join', { roomId, playerName: 'ForgedBob' });
  });
  assert(roomJoined.players.length === 2, 'Second authenticated player joined the room');

  // Test voice signaling stays within the room
  console.log('\n--- Test 2: Room Voice Signaling ---');
  const alicePeersPromise = new Promise(resolve => clientA.once('voice:peers', resolve));
  clientA.emit('voice:join');
  const alicePeers = await alicePeersPromise;
  assert(alicePeers.peers.length === 0, 'First voice participant has no existing peers');

  const bobPeersPromise = new Promise(resolve => clientB.once('voice:peers', resolve));
  const bobJoinedPromise = new Promise(resolve => clientA.once('voice:peerJoined', resolve));
  clientB.emit('voice:join');
  const bobPeers = await bobPeersPromise;
  const bobJoined = await bobJoinedPromise;
  assert(bobPeers.peers.some(peer => peer.id === clientA.id), 'Second participant receives the room peer list');
  assert(bobJoined.peer.id === clientB.id, 'Existing participant is notified when a peer joins');

  const relayedSignalPromise = new Promise(resolve => clientB.once('voice:signal', resolve));
  clientA.emit('voice:signal', {
    to: clientB.id,
    description: { type: 'offer', sdp: 'test-offer' }
  });
  const relayedSignal = await relayedSignalPromise;
  assert(relayedSignal.from === clientA.id, 'Voice offer is relayed with its sender identity');
  assert(relayedSignal.description.sdp === 'test-offer', 'WebRTC signal is relayed to the same-room peer');

  // Test 3: Start game
  console.log('\n--- Test 3: Starting Game & Authoritative State Synchronization ---');

  clientA.emit('game:start');
  const startState = await waitForStateA(s => s.phase === 'preflop');
  while (!latestStateB || latestStateB.phase !== 'preflop') {
    await new Promise(r => setTimeout(r, 50));
  }

  assert(startState.phase === 'preflop', 'Game started in preflop phase');
  assert(startState.totalPot === 150, 'Pot is 150 from blinds');

  // Security Verification: each client only sees their own cards
  const aliceCardsInViewA = latestStateA.players.find(p => p.name === clientA.testUser.name).cards;
  const bobCardsInViewA = latestStateA.players.find(p => p.name === clientB.testUser.name).cards;
  const aliceCardsInViewB = latestStateB.players.find(p => p.name === clientA.testUser.name).cards;
  const bobCardsInViewB = latestStateB.players.find(p => p.name === clientB.testUser.name).cards;

  assert(aliceCardsInViewA[0] !== null, 'Alice sees her cards');
  assert(bobCardsInViewA[0] === null, 'Alice CANNOT see Bob cards (null-masked)');
  assert(bobCardsInViewB[0] !== null, 'Bob sees his cards');
  assert(aliceCardsInViewB[0] === null, 'Bob CANNOT see Alice cards (null-masked)');

  // Test 4: Real-time turn action execution
  console.log('\n--- Test 4: Real-Time Betting Round & Street Transitions ---');

  // Helper to act on current turn
  async function performAction(action, amount = 0) {
    const currentTurnId = latestStateA.currentTurnPlayerId;
    const actor = currentTurnId === clientA.id ? clientA : clientB;
    const prevTurnId = currentTurnId;

    actor.emit('game:action', { action, amount });
    // Wait for state to change or phase to change
    await new Promise(r => setTimeout(r, 100));
  }

  // Preflop: First player calls
  await performAction('call');
  const calledState = await waitForStateA(s => s.totalPot === 200);
  assert(calledState.totalPot === 200, 'Pot is 200 after call');

  // Preflop: Second player checks -> transitions to FLOP!
  await performAction('check');
  const flopState = await waitForStateA(s => s.phase === 'flop');
  assert(flopState.phase === 'flop', 'Advanced to FLOP phase');
  assert(flopState.communityCards.length === 3, '3 community cards dealt on FLOP');

  // Flop: Check, Check -> transitions to TURN!
  await performAction('check');
  await performAction('check');
  const turnState = await waitForStateA(s => s.phase === 'turn');
  assert(turnState.phase === 'turn', 'Advanced to TURN phase');
  assert(turnState.communityCards.length === 4, '4 community cards dealt on TURN');

  // Turn: Check, Check -> transitions to RIVER!
  await performAction('check');
  await performAction('check');
  const riverState = await waitForStateA(s => s.phase === 'river');
  assert(riverState.phase === 'river', 'Advanced to RIVER phase');
  assert(riverState.communityCards.length === 5, '5 community cards dealt on RIVER');

  // River: Check, Check -> SHOWDOWN!
  console.log('\n--- Test 5: Showdown Resolution & Pot Payout ---');
  const roundEndedPromise = new Promise((resolve) => {
    clientA.once('game:roundEnded', resolve);
  });

  await performAction('check');
  await performAction('check');

  const roundEndedData = await roundEndedPromise;
  assert(roundEndedData.handWinners !== null, 'game:roundEnded received with winners');
  assert(roundEndedData.communityCards.length === 5, 'Community cards confirmed at showdown');
  const [savedRoundBalances] = await getPool().execute(
    'SELECT player_id, chips FROM players WHERE player_id IN (?, ?)',
    [clientA.testUser.id, clientB.testUser.id]
  );
  const savedBalanceById = new Map(
    savedRoundBalances.map(account => [String(account.player_id), Number(account.chips)])
  );
  const aliceRoundBalance = latestStateA.players.find(player => player.id === clientA.id).chips;
  const bobRoundBalance = latestStateA.players.find(player => player.id === clientB.id).chips;
  assert(
    savedBalanceById.get(clientA.testUser.id) === aliceRoundBalance
      && savedBalanceById.get(clientB.testUser.id) === bobRoundBalance,
    'Round-end chip balances are saved before the result is shown'
  );

  // Test 5: Reconnection
  console.log('\n--- Test 6: Reconnection Handling ---');

  // Disconnect Bob
  clientB.disconnect();
  await new Promise(r => setTimeout(r, 200));

  // Connect a new socket using Bob's authenticated session
  const clientBRecon = await createReconnectClient(clientB);
  await waitForConnect(clientBRecon);

  const reconnectResult = await new Promise((resolve) => {
    clientBRecon.once('room:reconnected', resolve);
    clientBRecon.emit('room:reconnect', { roomId });
  });

  assert(reconnectResult.player.name === clientB.testUser.name, 'Player reconnected through the authenticated account');
  assert(reconnectResult.roomId === roomId, 'Reconnected to the same room');

  // Test 6: All active players must confirm before the next round starts
  console.log('\n--- Test 7: Next Round Readiness ---');
  const waitingPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      clientA.off('game:nextRoundWaiting', onWaiting);
      reject(new Error('Timed out waiting for next-round readiness update.'));
    }, 5000);
    const onWaiting = (data) => {
      clearTimeout(timer);
      resolve(data);
    };
    clientA.once('game:nextRoundWaiting', onWaiting);
  });
  clientA.emit('game:nextRound');

  const waitingData = await waitingPromise;
  assert(waitingData.readyPlayerIds.includes(clientA.id), 'Ready player is recorded');
  assert(latestStateA.phase === 'round_ended', 'Round remains stopped while Bob has not confirmed');

  const nextRoundStatePromise = waitForStateA(s => s.phase === 'preflop');
  clientBRecon.emit('game:nextRound');
  const nextRoundState = await nextRoundStatePromise;
  assert(nextRoundState.phase === 'preflop', 'Next round started in preflop');
  assert(nextRoundState.communityCards.length === 0, 'Community cards reset for new round');
  assert(nextRoundState.totalPot === 150, 'New round blinds posted (150 pot)');

  // Test 8: Leaving a heads-up match awards the pot and ends the tournament
  console.log('\n--- Test 8: Heads-Up Player Departure ---');
  const roundEndedAfterLeave = new Promise(resolve => clientA.once('game:roundEnded', resolve));
  const tournamentEndedAfterLeave = new Promise(resolve => clientA.once('game:tournamentEnded', resolve));
  const bobLeftRoom = new Promise(resolve => clientA.once('room:playerLeft', resolve));
  clientBRecon.emit('room:leave');

  const leaveRoundResult = await roundEndedAfterLeave;
  const tournamentResult = await tournamentEndedAfterLeave;
  const leaveRoomResult = await bobLeftRoom;
  assert(leaveRoundResult.handWinners.isUncontested, 'Leaving player folds and the hand ends uncontested');
  assert(leaveRoundResult.handWinners.payouts[clientA.id] === nextRoundState.totalPot, 'Remaining player receives the entire pot');
  assert(tournamentResult.winner.id === clientA.id, 'Remaining heads-up player wins the tournament');
  assert(leaveRoomResult.players.length === 1, 'Departed player is removed from the room');
  const [winnerBalances] = await getPool().execute(
    'SELECT chips FROM players WHERE player_id = ?',
    [clientA.testUser.id]
  );
  assert(Number(winnerBalances[0].chips) === tournamentResult.winner.chips, 'Winner chip balance is saved to MySQL immediately');

  // Cleanup
  clientA.disconnect();
  clientBRecon.disconnect();
  await cleanupTestAccounts();

  console.log('\n=======================================');
  console.log(`RESULTS: ${passed} passed, ${failed} failed`);
  console.log('=======================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(async err => {
  console.error('Test error:', err);
  try {
    await cleanupTestAccounts();
  } catch (cleanupError) {
    console.error('Test account cleanup failed:', cleanupError);
  }
  process.exit(1);
});
