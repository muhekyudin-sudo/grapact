/**
 * Phase 2 Comprehensive Test Suite
 * Tests: Deck, Evaluator, PotManager, Betting, GameEngine, Security
 */

const { createDeck, shuffleDeck, drawCards, RANK_VALUES } = require('./server/game/deck');
const {
  HAND_RANKINGS,
  HAND_NAMES,
  evaluate5Cards,
  evaluateHand,
  compareHands
} = require('./server/game/evaluator');
const { PotManager } = require('./server/game/potManager');
const { BettingRound } = require('./server/game/betting');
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

async function runTests() {
  console.log('\n=======================================');
  console.log('   GRAPACT POKER - PHASE 2 TEST SUITE  ');
  console.log('=======================================\n');

  // ==========================================
  // SECTION 1: DECK TESTS
  // ==========================================
  console.log('--- Section 1: Deck & Shuffling ---');
  const deck = createDeck();
  assert(deck.length === 52, 'createDeck creates exactly 52 cards');

  const uniqueCards = new Set(deck.map(c => `${c.rank}_${c.suit}`));
  assert(uniqueCards.size === 52, 'All 52 cards are unique');

  const shuffled = shuffleDeck([...deck]);
  assert(shuffled.length === 52, 'Shuffled deck still has 52 cards');
  // Check that order actually changed
  let differences = 0;
  for (let i = 0; i < 52; i++) {
    if (shuffled[i].rank !== deck[i].rank || shuffled[i].suit !== deck[i].suit) {
      differences++;
    }
  }
  assert(differences > 40, `Shuffle produces high permutation (differences: ${differences}/52)`);

  const drawn = drawCards(shuffled, 5);
  assert(drawn.length === 5, 'drawCards draws requested 5 cards');
  assert(shuffled.length === 47, 'drawCards removes cards from the deck');

  // ==========================================
  // SECTION 2: HAND EVALUATOR TESTS
  // ==========================================
  console.log('\n--- Section 2: Hand Evaluator Rankings & Tie Breakers ---');

  // 1. Royal Flush
  const royalFlush = evaluate5Cards([
    card('A', 'spades'),
    card('K', 'spades'),
    card('Q', 'spades'),
    card('J', 'spades'),
    card('10', 'spades')
  ]);
  assert(royalFlush.rank === HAND_RANKINGS.ROYAL_FLUSH, 'Royal Flush identified correctly');

  // 2. Straight Flush (King high)
  const kingStraightFlush = evaluate5Cards([
    card('K', 'hearts'),
    card('Q', 'hearts'),
    card('J', 'hearts'),
    card('10', 'hearts'),
    card('9', 'hearts')
  ]);
  assert(kingStraightFlush.rank === HAND_RANKINGS.STRAIGHT_FLUSH, 'Straight Flush identified');
  assert(compareHands(royalFlush, kingStraightFlush) > 0, 'Royal Flush beats King-high Straight Flush');

  // 3. Wheel Straight Flush (5-4-3-2-A)
  const wheelStraightFlush = evaluate5Cards([
    card('5', 'diamonds'),
    card('4', 'diamonds'),
    card('3', 'diamonds'),
    card('2', 'diamonds'),
    card('A', 'diamonds')
  ]);
  assert(wheelStraightFlush.rank === HAND_RANKINGS.STRAIGHT_FLUSH, 'Wheel Straight Flush (5-4-3-2-A) identified');
  assert(compareHands(kingStraightFlush, wheelStraightFlush) > 0, 'King-high SF beats Wheel SF');

  // 4. Four of a Kind with kicker
  const quadsAces = evaluate5Cards([
    card('A', 'spades'),
    card('A', 'hearts'),
    card('A', 'diamonds'),
    card('A', 'clubs'),
    card('K', 'spades')
  ]);
  const quadsAcesLowKicker = evaluate5Cards([
    card('A', 'spades'),
    card('A', 'hearts'),
    card('A', 'diamonds'),
    card('A', 'clubs'),
    card('Q', 'spades')
  ]);
  const quadsKings = evaluate5Cards([
    card('K', 'spades'),
    card('K', 'hearts'),
    card('K', 'diamonds'),
    card('K', 'clubs'),
    card('A', 'spades')
  ]);
  assert(quadsAces.rank === HAND_RANKINGS.FOUR_OF_A_KIND, 'Four of a Kind identified');
  assert(compareHands(quadsAces, quadsKings) > 0, 'Four Aces beats Four Kings');
  assert(compareHands(quadsAces, quadsAcesLowKicker) > 0, 'Four Aces K kicker beats Q kicker');

  // 5. Full House
  const fullHouseAcesOverKings = evaluate5Cards([
    card('A', 'spades'),
    card('A', 'hearts'),
    card('A', 'diamonds'),
    card('K', 'clubs'),
    card('K', 'spades')
  ]);
  const fullHouseAcesOverQueens = evaluate5Cards([
    card('A', 'spades'),
    card('A', 'hearts'),
    card('A', 'diamonds'),
    card('Q', 'clubs'),
    card('Q', 'spades')
  ]);
  const fullHouseKingsOverAces = evaluate5Cards([
    card('K', 'spades'),
    card('K', 'hearts'),
    card('K', 'diamonds'),
    card('A', 'clubs'),
    card('A', 'spades')
  ]);
  assert(fullHouseAcesOverKings.rank === HAND_RANKINGS.FULL_HOUSE, 'Full House identified');
  assert(compareHands(fullHouseAcesOverKings, fullHouseKingsOverAces) > 0, 'Aces full of Kings beats Kings full of Aces');
  assert(compareHands(fullHouseAcesOverKings, fullHouseAcesOverQueens) > 0, 'Aces full of Kings beats Aces full of Queens');

  // 6. Flush
  const flushAceHigh = evaluate5Cards([
    card('A', 'clubs'),
    card('10', 'clubs'),
    card('7', 'clubs'),
    card('6', 'clubs'),
    card('2', 'clubs')
  ]);
  const flushKingHigh = evaluate5Cards([
    card('K', 'clubs'),
    card('Q', 'clubs'),
    card('J', 'clubs'),
    card('9', 'clubs'),
    card('7', 'clubs')
  ]);
  assert(flushAceHigh.rank === HAND_RANKINGS.FLUSH, 'Flush identified');
  assert(compareHands(flushAceHigh, flushKingHigh) > 0, 'Ace-high Flush beats King-high Flush');

  // 7. Straight (Broadway vs 9-high vs Wheel 5-high)
  const broadwayStraight = evaluate5Cards([
    card('A', 'spades'),
    card('K', 'hearts'),
    card('Q', 'diamonds'),
    card('J', 'clubs'),
    card('10', 'spades')
  ]);
  const nineStraight = evaluate5Cards([
    card('9', 'spades'),
    card('8', 'hearts'),
    card('7', 'diamonds'),
    card('6', 'clubs'),
    card('5', 'spades')
  ]);
  const sixStraight = evaluate5Cards([
    card('6', 'spades'),
    card('5', 'hearts'),
    card('4', 'diamonds'),
    card('3', 'clubs'),
    card('2', 'spades')
  ]);
  const wheelStraight = evaluate5Cards([
    card('5', 'hearts'),
    card('4', 'diamonds'),
    card('3', 'clubs'),
    card('2', 'spades'),
    card('A', 'hearts')
  ]);
  assert(broadwayStraight.rank === HAND_RANKINGS.STRAIGHT, 'Broadway Straight identified');
  assert(wheelStraight.rank === HAND_RANKINGS.STRAIGHT, 'Wheel Straight (A-2-3-4-5) identified');
  assert(compareHands(broadwayStraight, nineStraight) > 0, 'Broadway beats 9-high Straight');
  assert(compareHands(sixStraight, wheelStraight) > 0, '6-high Straight beats 5-high Wheel Straight');

  // 8. Three of a Kind with kickers
  const tripsQueens = evaluate5Cards([
    card('Q', 'spades'),
    card('Q', 'hearts'),
    card('Q', 'diamonds'),
    card('A', 'clubs'),
    card('10', 'spades')
  ]);
  const tripsQueensLowerKicker = evaluate5Cards([
    card('Q', 'spades'),
    card('Q', 'hearts'),
    card('Q', 'diamonds'),
    card('K', 'clubs'),
    card('10', 'spades')
  ]);
  assert(tripsQueens.rank === HAND_RANKINGS.THREE_OF_A_KIND, 'Three of a kind identified');
  assert(compareHands(tripsQueens, tripsQueensLowerKicker) > 0, 'Trips Q with Ace kicker beats Trips Q with King kicker');

  // 9. Two Pair
  const twoPairAcesAndKings = evaluate5Cards([
    card('A', 'spades'),
    card('A', 'hearts'),
    card('K', 'diamonds'),
    card('K', 'clubs'),
    card('Q', 'spades')
  ]);
  const twoPairAcesAndTens = evaluate5Cards([
    card('A', 'clubs'),
    card('A', 'diamonds'),
    card('10', 'hearts'),
    card('10', 'spades'),
    card('Q', 'clubs')
  ]);
  const twoPairAcesAndKingsLowerKicker = evaluate5Cards([
    card('A', 'spades'),
    card('A', 'hearts'),
    card('K', 'diamonds'),
    card('K', 'clubs'),
    card('J', 'spades')
  ]);
  assert(twoPairAcesAndKings.rank === HAND_RANKINGS.TWO_PAIR, 'Two pair identified');
  assert(compareHands(twoPairAcesAndKings, twoPairAcesAndTens) > 0, 'AA KK beats AA TT');
  assert(compareHands(twoPairAcesAndKings, twoPairAcesAndKingsLowerKicker) > 0, 'AA KK with Q kicker beats J kicker');

  // 10. One Pair
  const pairTensAceKicker = evaluate5Cards([
    card('10', 'spades'),
    card('10', 'hearts'),
    card('A', 'diamonds'),
    card('K', 'clubs'),
    card('9', 'spades')
  ]);
  const pairTensKingKicker = evaluate5Cards([
    card('10', 'clubs'),
    card('10', 'diamonds'),
    card('K', 'hearts'),
    card('Q', 'clubs'),
    card('9', 'hearts')
  ]);
  assert(pairTensAceKicker.rank === HAND_RANKINGS.ONE_PAIR, 'One pair identified');
  assert(compareHands(pairTensAceKicker, pairTensKingKicker) > 0, 'Pair 10s Ace kicker beats King kicker');

  // 11. High Card
  const highCardAce = evaluate5Cards([
    card('A', 'spades'),
    card('K', 'hearts'),
    card('J', 'diamonds'),
    card('8', 'clubs'),
    card('4', 'spades')
  ]);
  const highCardKing = evaluate5Cards([
    card('K', 'spades'),
    card('Q', 'hearts'),
    card('J', 'diamonds'),
    card('8', 'clubs'),
    card('4', 'spades')
  ]);
  assert(highCardAce.rank === HAND_RANKINGS.HIGH_CARD, 'High card identified');
  assert(compareHands(highCardAce, highCardKing) > 0, 'Ace high beats King high');

  // 12. Tie condition (split pot)
  const handA = evaluate5Cards([
    card('A', 'spades'),
    card('K', 'spades'),
    card('Q', 'hearts'),
    card('J', 'diamonds'),
    card('9', 'clubs')
  ]);
  const handB = evaluate5Cards([
    card('A', 'clubs'),
    card('K', 'diamonds'),
    card('Q', 'clubs'),
    card('J', 'hearts'),
    card('9', 'diamonds')
  ]);
  assert(compareHands(handA, handB) === 0, 'Identical rank values result in exact tie (0)');

  // 13. Best 5 of 7 evaluation
  const bestOf7 = evaluateHand([
    card('A', 'spades'),
    card('K', 'spades'),
    // Community:
    card('Q', 'spades'),
    card('J', 'spades'),
    card('10', 'spades'),
    card('2', 'hearts'),
    card('3', 'diamonds')
  ]);
  assert(bestOf7.rank === HAND_RANKINGS.ROYAL_FLUSH, 'evaluateHand picks Royal Flush out of 7 cards');

  // ==========================================
  // SECTION 3: POT MANAGER & SIDE POTS
  // ==========================================
  console.log('\n--- Section 3: Pot Manager & Side Pots ---');

  const potMgr = new PotManager();

  // Test: Standard 3-player pot (100 each)
  const equalPlayers = [
    { id: 'p1', totalBet: 100, folded: false },
    { id: 'p2', totalBet: 100, folded: false },
    { id: 'p3', totalBet: 100, folded: false }
  ];
  const pots1 = potMgr.calculatePots(equalPlayers);
  assert(pots1.length === 1, 'Single pot created for equal bets');
  assert(pots1[0].amount === 300, 'Pot total is 300');
  assert(pots1[0].eligiblePlayerIds.length === 3, 'All 3 players are eligible');

  // Test: Side Pot with All-In
  // P1 all-in for 100
  // P2 calls/raises to 300
  // P3 calls 300
  // Main Pot: 100 * 3 = 300 (P1, P2, P3 eligible)
  // Side Pot 1: (300 - 100) * 2 = 400 (P2, P3 eligible)
  const allInPlayers = [
    { id: 'p1', totalBet: 100, folded: false, isAllIn: true },
    { id: 'p2', totalBet: 300, folded: false, isAllIn: false },
    { id: 'p3', totalBet: 300, folded: false, isAllIn: false }
  ];
  const sidePots = potMgr.calculatePots(allInPlayers);
  assert(sidePots.length === 2, '2 pots created (Main Pot + 1 Side Pot)');
  assert(sidePots[0].amount === 300, 'Main pot is 300');
  assert(sidePots[0].eligiblePlayerIds.length === 3, 'P1, P2, P3 eligible for Main Pot');
  assert(sidePots[1].amount === 400, 'Side pot is 400');
  assert(sidePots[1].eligiblePlayerIds.length === 2, 'Only P2 and P3 eligible for Side Pot');
  assert(!sidePots[1].eligiblePlayerIds.includes('p1'), 'All-in player P1 is NOT eligible for Side Pot');

  // Test: Showdown Payout with Side Pots
  // Suppose P1 (short stack) has Royal Flush (best hand)
  // P2 has Pair of Aces
  // P3 has High Card
  const showdownContenders = [
    { id: 'p1', name: 'Shorty', handEvaluation: royalFlush, folded: false },
    { id: 'p2', name: 'Stacker', handEvaluation: pairTensAceKicker, folded: false },
    { id: 'p3', name: 'Caller', handEvaluation: highCardKing, folded: false }
  ];

  const distribution = potMgr.distributePots(showdownContenders);
  assert(distribution.payouts['p1'] === 300, 'P1 wins Main Pot (300) with best hand');
  assert(distribution.payouts['p2'] === 400, 'P2 wins Side Pot (400) against P3, even though P1 had better hand');
  assert(distribution.payouts['p3'] === 0, 'P3 loses both pots (0 won)');

  // Test: Split Pot
  potMgr.calculatePots([
    { id: 'p1', totalBet: 200, folded: false },
    { id: 'p2', totalBet: 200, folded: false }
  ]);
  const splitContenders = [
    { id: 'p1', name: 'Player1', handEvaluation: handA, folded: false },
    { id: 'p2', name: 'Player2', handEvaluation: handB, folded: false }
  ];
  const splitDist = potMgr.distributePots(splitContenders);
  assert(splitDist.payouts['p1'] === 200 && splitDist.payouts['p2'] === 200, 'Tied hands split pot 50/50 (200 each)');

  // ==========================================
  // SECTION 4: GAME ENGINE & BETTING LOOP
  // ==========================================
  console.log('\n--- Section 4: Game Engine & Full Game Loop ---');

  const engine = new GameEngine({ roomId: 'TEST01', smallBlind: 50, bigBlind: 100 });
  engine.setPlayers([
    { id: 'user1', name: 'Alice', chips: 10000, seatIndex: 0 },
    { id: 'user2', name: 'Bob', chips: 10000, seatIndex: 1 }
  ]);

  // Start Round
  const startState = engine.startRound();
  assert(engine.phase === PHASES.PREFLOP, 'Round starts in PREFLOP phase');
  assert(engine.communityCards.length === 0, 'No community cards in preflop');
  assert(engine.players[0].cards.length === 2, 'Alice has 2 hole cards');
  assert(engine.players[1].cards.length === 2, 'Bob has 2 hole cards');

  // Verify Blinds posted (Heads up: Dealer posts SB 50, other posts BB 100)
  const dealer = engine.players[engine.dealerIndex];
  const nonDealer = engine.players[(engine.dealerIndex + 1) % 2];
  assert(dealer.currentBet === 50, 'Dealer posted Small Blind (50)');
  assert(nonDealer.currentBet === 100, 'Non-dealer posted Big Blind (100)');
  assert(engine.potManager.getTotalPot() === 150, 'Pot is 150 after blinds');

  // Turn preflop: Dealer acts first in heads-up
  const turnPlayerId = engine.bettingRound.getCurrentPlayer().id;
  assert(turnPlayerId === dealer.id, 'Dealer acts first preflop in heads-up');

  // Preflop: Dealer calls 100 (needs 50 more)
  engine.handleAction(dealer.id, 'call');
  assert(dealer.currentBet === 100, 'Dealer called to 100');

  // Non-dealer checks
  engine.handleAction(nonDealer.id, 'check');

  // Should automatically advance to FLOP!
  assert(engine.phase === PHASES.FLOP, 'Advances to FLOP after preflop bets settled');
  assert(engine.communityCards.length === 3, '3 community cards dealt on FLOP');
  assert(engine.players[0].currentBet === 0, 'Bets reset to 0 on FLOP');

  // Postflop turn: Non-dealer acts first
  const flopTurnId = engine.bettingRound.getCurrentPlayer().id;
  assert(flopTurnId === nonDealer.id, 'Non-dealer acts first post-flop');

  // Flop betting: Check, Check
  engine.handleAction(nonDealer.id, 'check');
  engine.handleAction(dealer.id, 'check');

  // Should advance to TURN!
  assert(engine.phase === PHASES.TURN, 'Advances to TURN after flop checks');
  assert(engine.communityCards.length === 4, '4 community cards dealt on TURN');

  // Turn betting: Check, Check
  engine.handleAction(nonDealer.id, 'check');
  engine.handleAction(dealer.id, 'check');

  // Should advance to RIVER!
  assert(engine.phase === PHASES.RIVER, 'Advances to RIVER after turn checks');
  assert(engine.communityCards.length === 5, '5 community cards dealt on RIVER');

  // River betting: Non-dealer checks, Dealer checks -> SHOWDOWN!
  engine.handleAction(nonDealer.id, 'check');
  engine.handleAction(dealer.id, 'check');

  assert(engine.phase === PHASES.ROUND_ENDED, 'Game completes with ROUND_ENDED');
  assert(engine.handWinners !== null, 'Hand winners calculated');
  assert(engine.players[0].chips + engine.players[1].chips === 20000, 'Total chips conserved (20000)');

  // ==========================================
  // SECTION 4B: PLAYER DEPARTURE
  // ==========================================
  console.log('\n--- Section 4B: Player Departure & Next-Hand Eligibility ---');

  const departureEngine = new GameEngine({ roomId: 'DEPART', smallBlind: 50, bigBlind: 100 });
  departureEngine.setPlayers([
    { id: 'remainA', name: 'RemainA', chips: 1000, seatIndex: 0 },
    { id: 'remainB', name: 'RemainB', chips: 1000, seatIndex: 1 },
    { id: 'departed', name: 'Departed', chips: 1000, seatIndex: 2 }
  ]);
  departureEngine.startRound();
  departureEngine.foldPlayer('departed');
  assert(departureEngine.phase === PHASES.PREFLOP, 'Multi-player departure does not end a hand with two players remaining');
  assert(departureEngine.players.find(player => player.id === 'departed').folded, 'Departing player is folded');

  departureEngine.startRound();
  const headsUpDealer = departureEngine.players[departureEngine.dealerIndex];
  assert(headsUpDealer.id === 'remainA', 'Dealer button skips a departed player');
  assert(departureEngine.bettingRound.getCurrentPlayer().id === headsUpDealer.id, 'Next hand uses heads-up preflop turn order');
  assert(headsUpDealer.currentBet === 50, 'Next hand posts the heads-up small blind correctly');
  assert(departureEngine.players.find(player => player.id === 'departed').cards.length === 0, 'Departed player receives no cards in the next hand');

  // ==========================================
  // SECTION 5: SECURITY (HOLE CARD MASKING)
  // ==========================================
  console.log('\n--- Section 5: Authoritative Server Security ---');

  // Reset a game to preflop to test private card protection
  const secEngine = new GameEngine({ roomId: 'SECURE', smallBlind: 50, bigBlind: 100 });
  secEngine.setPlayers([
    { id: 'playerA', name: 'Alice', chips: 10000, seatIndex: 0 },
    { id: 'playerB', name: 'Bob', chips: 10000, seatIndex: 1 }
  ]);
  secEngine.startRound();

  const aliceView = secEngine.getPlayerState('playerA');
  const bobView = secEngine.getPlayerState('playerB');

  // In Alice's view:
  const aliceInAliceView = aliceView.players.find(p => p.id === 'playerA');
  const bobInAliceView = aliceView.players.find(p => p.id === 'playerB');

  assert(aliceInAliceView.cards[0] !== null, 'Alice sees her own cards');
  assert(bobInAliceView.cards[0] === null, 'Alice CANNOT see Bob cards (masked with null)');
  assert(bobInAliceView.cards[1] === null, 'Alice CANNOT see Bob 2nd card (masked with null)');

  // In Bob's view:
  const bobInBobView = bobView.players.find(p => p.id === 'playerB');
  const aliceInBobView = bobView.players.find(p => p.id === 'playerA');

  assert(bobInBobView.cards[0] !== null, 'Bob sees his own cards');
  assert(aliceInBobView.cards[0] === null, 'Bob CANNOT see Alice cards (masked with null)');

  // Uncontested win test (Current turn player folds, other wins uncontested without revealing cards)
  const currentToAct = secEngine.bettingRound.getCurrentPlayer().id;
  const otherPlayer = currentToAct === 'playerA' ? 'playerB' : 'playerA';

  secEngine.handleAction(currentToAct, 'fold');
  assert(secEngine.phase === PHASES.ROUND_ENDED, 'Folding ends round immediately');
  assert(secEngine.handWinners.isUncontested === true, 'Winner marked uncontested');
  assert(secEngine.handWinners.uncontestedWinner.id === otherPlayer, `${otherPlayer} won uncontested`);

  // In uncontested end, opponent cards should remain hidden
  const postFoldView = secEngine.getPlayerState(currentToAct);
  const otherAfterFold = postFoldView.players.find(p => p.id === otherPlayer);
  assert(otherAfterFold.cards[0] === null, 'Winner cards remain hidden on fold win');

  // ==========================================
  // SUMMARY
  // ==========================================
  console.log('\n=======================================');
  console.log(`RESULTS: ${passed} passed, ${failed} failed`);
  console.log('=======================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
