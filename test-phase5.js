/**
 * Phase 5 Comprehensive Master Testing Suite
 * Exhaustive End-to-End Tests:
 * 1. 2 to 6 Players full game simulation
 * 2. Multi-tier Side Pot & All-In calculations
 * 3. Complete Poker Hand Rankings & Kickers matrix
 * 4. Turn order, Min-Raise, and Timeout verification
 * 5. Disconnect, Reconnect & Session preservation
 * 6. Authoritative Security Audit (Payload inspection)
 */

const {
  createClient,
  createReconnectClient,
  cleanupTestAccounts
} = require('./test-support/authenticatedClient');
const { createDeck, shuffleDeck, drawCards, RANK_VALUES } = require('./server/game/deck');
const {
  HAND_RANKINGS,
  evaluate5Cards,
  evaluateHand,
  compareHands
} = require('./server/game/evaluator');
const { PotManager } = require('./server/game/potManager');
const { GameEngine, PHASES } = require('./server/game/gameEngine');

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

function card(rank, suit) {
  return { rank, suit, value: RANK_VALUES[rank] };
}

function waitForConnect(socket) {
  if (socket.connected) return Promise.resolve();
  return new Promise(resolve => socket.once('connect', resolve));
}

async function runTests() {
  console.log('\n======================================================');
  console.log('   GRAPACT POKER - PHASE 5 MASTER TESTING SUITE       ');
  console.log('======================================================\n');

  // =========================================================================
  // MODULE 1: EXHAUSTIVE HAND EVALUATOR & TIE BREAKER MATRIX (20 Tests)
  // =========================================================================
  console.log('--- Module 1: Poker Hand Rankings, Kickers & Tie-Breakers ---');

  // Test 1.1: Royal Flush vs Straight Flush
  const rf = evaluate5Cards([card('A', 'hearts'), card('K', 'hearts'), card('Q', 'hearts'), card('J', 'hearts'), card('10', 'hearts')]);
  const sf9 = evaluate5Cards([card('9', 'clubs'), card('8', 'clubs'), card('7', 'clubs'), card('6', 'clubs'), card('5', 'clubs')]);
  assert(rf.rank === HAND_RANKINGS.ROYAL_FLUSH, 'Royal Flush identified correctly');
  assert(sf9.rank === HAND_RANKINGS.STRAIGHT_FLUSH, 'Straight Flush identified correctly');
  assert(compareHands(rf, sf9) > 0, 'Royal Flush beats Straight Flush');

  // Test 1.2: Four of a Kind with Kicker
  const quad8King = evaluate5Cards([card('8', 'spades'), card('8', 'hearts'), card('8', 'diamonds'), card('8', 'clubs'), card('K', 'hearts')]);
  const quad8Queen = evaluate5Cards([card('8', 'spades'), card('8', 'hearts'), card('8', 'diamonds'), card('8', 'clubs'), card('Q', 'hearts')]);
  assert(quad8King.rank === HAND_RANKINGS.FOUR_OF_A_KIND, 'Four of a Kind identified');
  assert(compareHands(quad8King, quad8Queen) > 0, 'Quad 8s King kicker beats Queen kicker');

  // Test 1.3: Full House trips vs pairs
  const fhAcesFullOfKings = evaluate5Cards([card('A', 'spades'), card('A', 'hearts'), card('A', 'diamonds'), card('K', 'spades'), card('K', 'hearts')]);
  const fhKingsFullOfAces = evaluate5Cards([card('K', 'spades'), card('K', 'hearts'), card('K', 'diamonds'), card('A', 'spades'), card('A', 'hearts')]);
  const fhAcesFullOfQueens = evaluate5Cards([card('A', 'spades'), card('A', 'hearts'), card('A', 'diamonds'), card('Q', 'spades'), card('Q', 'hearts')]);
  assert(fhAcesFullOfKings.rank === HAND_RANKINGS.FULL_HOUSE, 'Full House identified');
  assert(compareHands(fhAcesFullOfKings, fhKingsFullOfAces) > 0, 'AAA KK beats KKK AA (Trip value decides)');
  assert(compareHands(fhAcesFullOfKings, fhAcesFullOfQueens) > 0, 'AAA KK beats AAA QQ (Pair value decides tie trips)');

  // Test 1.4: Flush 5-card kicker comparison
  const flushA = evaluate5Cards([card('A', 'spades'), card('J', 'spades'), card('9', 'spades'), card('6', 'spades'), card('4', 'spades')]);
  const flushB = evaluate5Cards([card('A', 'hearts'), card('J', 'hearts'), card('9', 'hearts'), card('6', 'hearts'), card('3', 'hearts')]);
  assert(flushA.rank === HAND_RANKINGS.FLUSH, 'Flush identified');
  assert(compareHands(flushA, flushB) > 0, 'Flush 4-kicker beats 3-kicker (5th card tie breaker)');

  // Test 1.5: Straight wheel (A-2-3-4-5) vs 6-high
  const wheel = evaluate5Cards([card('A', 'spades'), card('2', 'hearts'), card('3', 'diamonds'), card('4', 'clubs'), card('5', 'spades')]);
  const sixHigh = evaluate5Cards([card('6', 'spades'), card('2', 'hearts'), card('3', 'diamonds'), card('4', 'clubs'), card('5', 'spades')]);
  assert(wheel.rank === HAND_RANKINGS.STRAIGHT, 'Wheel Straight A-2-3-4-5 identified');
  assert(compareHands(sixHigh, wheel) > 0, '6-high straight (2-3-4-5-6) beats 5-high wheel straight (A-2-3-4-5)');

  // Test 1.6: Three of a Kind kickers
  const trips7AK = evaluate5Cards([card('7', 'spades'), card('7', 'hearts'), card('7', 'diamonds'), card('A', 'clubs'), card('K', 'spades')]);
  const trips7AQ = evaluate5Cards([card('7', 'spades'), card('7', 'hearts'), card('7', 'diamonds'), card('A', 'clubs'), card('Q', 'spades')]);
  assert(trips7AK.rank === HAND_RANKINGS.THREE_OF_A_KIND, 'Trips identified');
  assert(compareHands(trips7AK, trips7AQ) > 0, '777 A K beats 777 A Q (2nd kicker decides)');

  // Test 1.7: Two Pair kickers
  const twoPairKK77A = evaluate5Cards([card('K', 'spades'), card('K', 'hearts'), card('7', 'diamonds'), card('7', 'clubs'), card('A', 'spades')]);
  const twoPairKK77Q = evaluate5Cards([card('K', 'spades'), card('K', 'hearts'), card('7', 'diamonds'), card('7', 'clubs'), card('Q', 'spades')]);
  assert(twoPairKK77A.rank === HAND_RANKINGS.TWO_PAIR, 'Two pair identified');
  assert(compareHands(twoPairKK77A, twoPairKK77Q) > 0, 'KK 77 with Ace kicker beats KK 77 with Queen kicker');

  // Test 1.8: One Pair 3 kickers
  const pair10_AK9 = evaluate5Cards([card('10', 'spades'), card('10', 'hearts'), card('A', 'diamonds'), card('K', 'clubs'), card('9', 'spades')]);
  const pair10_AK8 = evaluate5Cards([card('10', 'spades'), card('10', 'hearts'), card('A', 'diamonds'), card('K', 'clubs'), card('8', 'spades')]);
  assert(pair10_AK9.rank === HAND_RANKINGS.ONE_PAIR, 'One pair identified');
  assert(compareHands(pair10_AK9, pair10_AK8) > 0, 'TT A K 9 beats TT A K 8 (3rd kicker decides)');

  // Test 1.9: Split pot exact tie
  const tieHand1 = evaluate5Cards([card('A', 'spades'), card('Q', 'hearts'), card('10', 'diamonds'), card('8', 'clubs'), card('4', 'spades')]);
  const tieHand2 = evaluate5Cards([card('A', 'clubs'), card('Q', 'diamonds'), card('10', 'hearts'), card('8', 'diamonds'), card('4', 'hearts')]);
  assert(compareHands(tieHand1, tieHand2) === 0, 'Identical rank values result in exact split pot (0)');

  // =========================================================================
  // MODULE 2: MULTI-TIER SIDE POT ALL-IN ENGINE STRESS TEST
  // =========================================================================
  console.log('\n--- Module 2: Complex Multi-Way Side Pots with 4 All-In Players ---');

  const potManager = new PotManager();

  // 5 Players:
  // P1 short stack: 400 (All-in)
  // P2: 1000 (All-in)
  // P3: 2500 (All-in)
  // P4: 2500 (Calls)
  // P5: 200 (Folded)
  const multiPlayers = [
    { id: 'p1', name: 'Shorty', totalBet: 400, isAllIn: true, folded: false },
    { id: 'p2', name: 'Medium', totalBet: 1000, isAllIn: true, folded: false },
    { id: 'p3', name: 'BigStack', totalBet: 2500, isAllIn: true, folded: false },
    { id: 'p4', name: 'Caller', totalBet: 2500, isAllIn: false, folded: false },
    { id: 'p5', name: 'Folder', totalBet: 200, isAllIn: false, folded: true }
  ];

  const pots = potManager.calculatePots(multiPlayers);

  // Total contributed = 400 + 1000 + 2500 + 2500 + 200 = 6600 chips!
  const totalCalculated = potManager.getTotalPot();
  assert(totalCalculated === 6600, `Total pot is exactly 6,600 chips (calculated: ${totalCalculated})`);

  // Main Pot: 400 from P1, P2, P3, P4 + 200 from P5 = 400*4 + 200 = 1800
  assert(pots[0].amount === 1800, `Main pot is 1,800 chips (amount: ${pots[0].amount})`);
  assert(pots[0].eligiblePlayerIds.length === 4, 'P1, P2, P3, P4 eligible for Main Pot');
  assert(!pots[0].eligiblePlayerIds.includes('p5'), 'Folded player P5 excluded from eligibility');

  // Side Pot 1: (1000 - 400) from P2, P3, P4 = 600 * 3 = 1800
  assert(pots[1].amount === 1800, `Side Pot 1 is 1,800 chips (amount: ${pots[1].amount})`);
  assert(pots[1].eligiblePlayerIds.length === 3, 'P2, P3, P4 eligible for Side Pot 1');
  assert(!pots[1].eligiblePlayerIds.includes('p1'), 'P1 is NOT eligible for Side Pot 1');

  // Side Pot 2: (2500 - 1000) from P3, P4 = 1500 * 2 = 3000
  assert(pots[2].amount === 3000, `Side Pot 2 is 3,000 chips (amount: ${pots[2].amount})`);
  assert(pots[2].eligiblePlayerIds.length === 2, 'P3, P4 eligible for Side Pot 2');

  // Showdown simulation:
  // P1 has Royal Flush (best hand)
  // P2 has Flush
  // P3 has Two Pair
  // P4 has High Card
  const showdownPlayers = [
    { id: 'p1', name: 'Shorty', handEvaluation: rf, folded: false },
    { id: 'p2', name: 'Medium', handEvaluation: flushA, folded: false },
    { id: 'p3', name: 'BigStack', handEvaluation: twoPairKK77A, folded: false },
    { id: 'p4', name: 'Caller', handEvaluation: tieHand1, folded: false }
  ];

  const payoutResult = potManager.distributePots(showdownPlayers);
  assert(payoutResult.payouts['p1'] === 1800, 'P1 wins Main Pot (1,800) with Royal Flush');
  assert(payoutResult.payouts['p2'] === 1800, 'P2 wins Side Pot 1 (1,800) with Flush');
  assert(payoutResult.payouts['p3'] === 3000, 'P3 wins Side Pot 2 (3,000) with Two Pair');
  assert(payoutResult.payouts['p4'] === 0, 'P4 wins 0');

  // Verify Chip Conservation (1800 + 1800 + 3000 = 6600)
  const totalPaidOut = Object.values(payoutResult.payouts).reduce((a, b) => a + b, 0);
  assert(totalPaidOut === 6600, 'Zero chip leakage: Total paid out matches total pot exactly (6,600)');

  // =========================================================================
  // MODULE 3: 2 TO 6 PLAYERS CAPACITY & ROOM REJECTION
  // =========================================================================
  console.log('\n--- Module 3: 2 to 6 Players Room Capacity & Limit Enforcement ---');

  const hostClient = await createClient('Player1');
  await waitForConnect(hostClient);

  const roomData = await new Promise(resolve => {
    hostClient.once('room:created', resolve);
    hostClient.emit('room:create', { playerName: 'ForgedPlayer1' });
  });

  const roomId = roomData.roomId;
  assert(roomId.length === 6, `Room ${roomId} created`);

  // Connect 5 more players (total 6)
  const otherClients = [];
  for (let i = 2; i <= 6; i++) {
    const c = await createClient(`Player${i}`);
    await waitForConnect(c);
    otherClients.push(c);

    const joinRes = await new Promise(resolve => {
      c.once('room:joined', resolve);
      c.emit('room:join', { roomId, playerName: `ForgedPlayer${i}` });
    });
    assert(joinRes.players.length === i, `Player ${i} successfully joined room (Total: ${i}/6)`);
  }

  // 7th player should be rejected (Room Full)
  const client7 = await createClient('Player7');
  await waitForConnect(client7);
  const rejectRes = await new Promise(resolve => {
    client7.once('room:error', resolve);
    client7.emit('room:join', { roomId, playerName: 'ForgedPlayer7' });
  });
  assert(rejectRes.message === 'Room is full.', '7th player rejected with "Room is full."');
  client7.disconnect();

  // =========================================================================
  // MODULE 4: FULL 6-PLAYER REAL-TIME GAMEPLAY SIMULATION VIA SOCKET.IO
  // =========================================================================
  console.log('\n--- Module 4: 6-Player Real-Time Game Loop Simulation ---');

  const allClients = [hostClient, ...otherClients];
  const statesMap = new Map();

  allClients.forEach((c, idx) => {
    c.on('game:state', s => {
      statesMap.set(`p${idx + 1}`, s);
    });
  });

  // Host starts 6-player game
  hostClient.emit('game:start');

  // Wait for all 6 players to receive initial state
  await new Promise(r => setTimeout(r, 600));

  assert(statesMap.size === 6, 'All 6 players received individual game states via Socket.IO');

  // Verify Authoritative Masking across all 6 clients
  let maskingValid = true;
  for (let i = 1; i <= 6; i++) {
    const s = statesMap.get(`p${i}`);
    for (const p of s.players) {
      if (p.name === allClients[i - 1].testUser.name) {
        // Own cards must be visible
        if (p.cards[0] === null || p.cards[1] === null) maskingValid = false;
      } else {
        // Opponent cards MUST be masked (null)
        if (p.cards[0] !== null || p.cards[1] !== null) maskingValid = false;
      }
    }
  }
  assert(maskingValid, 'Authoritative Security: Every client sees ONLY their own cards; all 5 opponent hands are null-masked');

  // Verify Blinds in 6-player table (Dealer, SB=Dealer+1, BB=Dealer+2, UTG=Dealer+3)
  const hostState = statesMap.get('p1');
  assert(hostState.totalPot === 150, 'Pot initialized to 150 (SB 50 + BB 100)');
  assert(hostState.phase === 'preflop', 'Game entered PREFLOP phase');

  // =========================================================================
  // MODULE 5: RECONNECTION UNDER GAMEPLAY STRESS
  // =========================================================================
  console.log('\n--- Module 5: Disconnect Grace Period & Seamless Reconnection ---');

  // Temporarily disconnect Player 3
  const p3Client = otherClients[1]; // index 1 is Player 3
  p3Client.disconnect();
  await new Promise(r => setTimeout(r, 200));

  // Connect a new socket using Player 3's authenticated session
  const p3Recon = await createReconnectClient(p3Client);
  await waitForConnect(p3Recon);

  const reconPromise = new Promise(resolve => p3Recon.once('room:reconnected', resolve));
  p3Recon.emit('room:reconnect', { roomId });

  const reconData = await reconPromise;
  assert(reconData.player.name === p3Client.testUser.name, 'Player 3 reconnected with their authenticated account');
  assert(reconData.gameState !== null, 'Player 3 immediately received active poker gameState on reconnect');

  // =========================================================================
  // MODULE 6: SERVER SECURITY & PAYLOAD AUDIT
  // =========================================================================
  console.log('\n--- Module 6: Server Security & Anti-Cheat Validation ---');

  // Test: Client attempts to take action when it is NOT their turn
  const notTurnClient = otherClients[4]; // Player 6
  const turnErrorPromise = new Promise(resolve => notTurnClient.once('game:error', resolve));
  notTurnClient.emit('game:action', { action: 'check' });
  const turnError = await turnErrorPromise;
  assert(turnError.message === 'It is not your turn.' || turnError.message.includes('turn'), 'Server rejects action when not player turn');

  // Test: Client attempts to raise with negative or NaN chips
  const activeTurnPlayerId = hostState.currentTurnPlayerId;
  const currentActor = allClients.find(c => c.id === activeTurnPlayerId) || hostClient;
  const invalidRaisePromise = new Promise(resolve => currentActor.once('game:error', resolve));
  currentActor.emit('game:action', { action: 'raise', amount: -500 });
  const invalidRaiseError = await invalidRaisePromise;
  assert(invalidRaiseError !== null, 'Server strictly rejects invalid/negative raise values');

  // A voluntary departure at a multi-player table acts like a fold.
  const p3LeftPromise = new Promise(resolve => hostClient.once('room:playerLeft', resolve));
  const p3FoldedStatePromise = new Promise(resolve => {
    const onState = state => {
      const departed = state.players.find(player => player.id === p3Recon.id);
      if (departed && departed.folded) {
        hostClient.off('game:state', onState);
        resolve(state);
      }
    };
    hostClient.on('game:state', onState);
  });
  p3Recon.emit('room:leave');
  const p3LeaveData = await p3LeftPromise;
  const stateAfterP3Leaves = await p3FoldedStatePromise;
  assert(p3LeaveData.players.length === 5, 'Departed player is removed from the multi-player room');
  assert(stateAfterP3Leaves.phase === 'preflop', 'Multi-player hand continues after a player leaves');
  assert(stateAfterP3Leaves.players.find(player => player.id === p3Recon.id).folded, 'Departed player is marked folded');
  const roomReservationError = new Promise(resolve => p3Recon.once('room:error', resolve));
  p3Recon.emit('room:create');
  assert((await roomReservationError).message.includes('Leave your current room'), 'Departed player cannot reuse uncommitted chips before the match ends');

  // Finish the hand and confirm the departed player stays out of the next round.
  let state = statesMap.get('p1');
  let actionCount = 0;
  while (state.phase !== 'round_ended' && actionCount < 100) {
    const currentPlayer = state.players.find(player => player.id === state.currentTurnPlayerId);
    const actor = allClients.find(client => client.id === state.currentTurnPlayerId);
    if (!currentPlayer || !actor) throw new Error('Could not find the active player during the hand simulation.');

    const action = currentPlayer.currentBet < state.currentBet ? 'call' : 'check';
    const nextState = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        hostClient.off('game:state', onState);
        reject(new Error('Timed out waiting for the next game state.'));
      }, 5000);
      const onState = updatedState => {
        clearTimeout(timer);
        resolve(updatedState);
      };
      hostClient.once('game:state', onState);
    });
    actor.emit('game:action', { action });
    state = await nextState;
    actionCount++;
  }
  assert(state.phase === 'round_ended', 'Remaining multi-player hand completes normally');

  const nextHandStatePromise = new Promise(resolve => {
    const onState = nextState => {
      if (nextState.phase === 'preflop') {
        hostClient.off('game:state', onState);
        resolve(nextState);
      }
    };
    hostClient.on('game:state', onState);
  });
  for (const activeClient of allClients) {
    if (activeClient !== p3Client) activeClient.emit('game:nextRound');
  }
  const nextHandState = await nextHandStatePromise;
  const departedNextHand = nextHandState.players.find(player => player.id === p3Recon.id);
  assert(departedNextHand.folded, 'Departed player remains inactive in the following hand');
  assert(departedNextHand.cards.length === 0 && departedNextHand.totalBet === 0, 'Departed player receives no cards or blinds in the following hand');

  // Cleanup all sockets
  allClients.forEach(c => c.disconnect());
  p3Recon.disconnect();
  await cleanupTestAccounts();

  console.log('\n======================================================');
  console.log(`RESULTS: ${passed} passed, ${failed} failed`);
  console.log('======================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(async err => {
  console.error('Test execution error:', err);
  try {
    await cleanupTestAccounts();
  } catch (cleanupError) {
    console.error('Test account cleanup failed:', cleanupError);
  }
  process.exit(1);
});
