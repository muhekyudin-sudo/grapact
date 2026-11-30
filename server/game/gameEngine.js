/**
 * Game Engine - Texas Hold'em Authoritative Game State & Loop
 * Integrates Deck, Evaluator, Betting, and PotManager.
 */

const { createDeck, shuffleDeck, drawCards } = require('./deck');
const { evaluateHand } = require('./evaluator');
const { PotManager } = require('./potManager');
const { BettingRound } = require('./betting');

const PHASES = {
  WAITING: 'waiting',
  PREFLOP: 'preflop',
  FLOP: 'flop',
  TURN: 'turn',
  RIVER: 'river',
  SHOWDOWN: 'showdown',
  ROUND_ENDED: 'round_ended'
};

class GameEngine {
  constructor({
    roomId,
    smallBlind = 50,
    bigBlind = 100
  }) {
    this.roomId = roomId;
    this.smallBlind = smallBlind;
    this.bigBlind = bigBlind;

    this.players = []; // Array of Player objects
    this.deck = [];
    this.communityCards = [];
    this.phase = PHASES.WAITING;

    this.dealerIndex = 0;
    this.potManager = new PotManager();
    this.bettingRound = null;
    this.handWinners = null;
    this.handHistory = [];
  }

  /**
   * Initializes or updates player list in game engine
   */
  setPlayers(players) {
    this.players = players.map((p, idx) => ({
      id: p.id,
      accountId: p.accountId ? String(p.accountId) : null,
      name: p.name,
      chips: p.chips ?? 10000,
      seatIndex: p.seatIndex ?? idx,
      cards: [],
      currentBet: 0,
      totalBet: 0,
      folded: false,
      departed: Boolean(p.departed),
      isAllIn: false,
      isDealer: false,
      handEvaluation: null
    }));
  }

  /**
   * Starts a new poker round
   */
  startRound() {
    // Only players with chips > 0 participate
    const eligiblePlayers = this.players.filter(p => p.chips > 0 && !p.departed);
    if (eligiblePlayers.length < 2) {
      throw new Error('Need at least 2 players with chips to start a round.');
    }

    // Reset player round state
    for (const p of this.players) {
      p.cards = [];
      p.currentBet = 0;
      p.totalBet = 0;
      p.folded = p.chips <= 0 || p.departed;
      p.isAllIn = false;
      p.isDealer = false;
      p.handEvaluation = null;
    }

    // Advance dealer button to next eligible player
    this.advanceDealer();
    const dealerPlayer = this.players[this.dealerIndex];
    if (dealerPlayer) dealerPlayer.isDealer = true;

    // Reset deck and community cards
    this.deck = shuffleDeck(createDeck());
    this.communityCards = [];
    this.handWinners = null;
    this.potManager.reset();

    // Deal 2 cards to each active player
    for (const player of this.players) {
      if (!player.folded) {
        player.cards = drawCards(this.deck, 2);
      }
    }

    // Initialize betting round
    this.bettingRound = new BettingRound({
      players: this.players,
      dealerIndex: this.dealerIndex,
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind
    });

    this.bettingRound.startPreflop();
    this.phase = PHASES.PREFLOP;

    // Recalculate pots after blinds
    this.potManager.calculatePots(this.players);

    return this.getState();
  }

  /**
   * Rotates dealer button clockwise to next non-folded player
   */
  advanceDealer() {
    const active = this.players.filter(p => p.chips > 0 && !p.departed);
    if (active.length === 0) return;

    let next = (this.dealerIndex + 1) % this.players.length;
    while (this.players[next].chips <= 0 || this.players[next].departed) {
      next = (next + 1) % this.players.length;
    }
    this.dealerIndex = next;
  }

  /**
   * Handles a player action (fold, check, call, raise)
   */
  handleAction(playerId, action, amount = 0) {
    if (this.phase === PHASES.WAITING || this.phase === PHASES.SHOWDOWN || this.phase === PHASES.ROUND_ENDED) {
      throw new Error('No betting allowed in current phase.');
    }

    const player = this.players.find(p => p.id === playerId);
    if (!player) {
      throw new Error('Player not found in game.');
    }

    // Execute betting action
    const actionDetails = this.bettingRound.executeAction(player, action, amount);

    // Update pots
    this.potManager.calculatePots(this.players);

    // Check if only 1 player remains (all others folded)
    const remaining = this.players.filter(p => !p.folded);
    if (remaining.length === 1) {
      this.resolveUncontestedWin(remaining[0]);
      return { actionDetails, state: this.getState() };
    }

    // Check if betting is complete for this street
    if (this.bettingRound.isBettingComplete()) {
      this.advanceStreet();
    }

    return { actionDetails, state: this.getState() };
  }

  foldPlayer(playerId) {
    if (this.phase === PHASES.WAITING || this.phase === PHASES.SHOWDOWN || this.phase === PHASES.ROUND_ENDED) {
      throw new Error('No betting allowed in current phase.');
    }

    const player = this.players.find(candidate => candidate.id === playerId);
    if (!player) {
      throw new Error('Player not found in game.');
    }

    const wasCurrentPlayer = this.bettingRound.getCurrentPlayer()?.id === playerId;
    player.folded = true;
    player.departed = true;
    this.potManager.calculatePots(this.players);

    const remaining = this.players.filter(candidate => !candidate.folded);
    if (remaining.length === 1) {
      this.resolveUncontestedWin(remaining[0]);
    } else if (wasCurrentPlayer) {
      this.bettingRound.advanceTurn();
      if (this.bettingRound.isBettingComplete()) {
        this.advanceStreet();
      }
    }

    return {
      actionDetails: { action: 'fold', amount: 0 },
      state: this.getState()
    };
  }

  /**
   * Advances game to the next street (Flop, Turn, River, or Showdown)
   */
  advanceStreet() {
    // If all or all but 1 non-folded players are all-in, fast forward remaining community cards
    const nonFolded = this.players.filter(p => !p.folded);
    const actionable = nonFolded.filter(p => !p.isAllIn);

    if (actionable.length <= 1) {
      this.dealRemainingCards();
      this.resolveShowdown();
      return;
    }

    switch (this.phase) {
      case PHASES.PREFLOP:
        // Deal Flop (3 cards)
        this.communityCards.push(...drawCards(this.deck, 3));
        this.phase = PHASES.FLOP;
        this.bettingRound.startNewStreet('flop');
        break;

      case PHASES.FLOP:
        // Deal Turn (1 card)
        this.communityCards.push(...drawCards(this.deck, 1));
        this.phase = PHASES.TURN;
        this.bettingRound.startNewStreet('turn');
        break;

      case PHASES.TURN:
        // Deal River (1 card)
        this.communityCards.push(...drawCards(this.deck, 1));
        this.phase = PHASES.RIVER;
        this.bettingRound.startNewStreet('river');
        break;

      case PHASES.RIVER:
        // Showdown
        this.resolveShowdown();
        break;
    }
  }

  /**
   * Deals all remaining community cards up to 5 (when all-in occurs)
   */
  dealRemainingCards() {
    const needed = 5 - this.communityCards.length;
    if (needed > 0) {
      this.communityCards.push(...drawCards(this.deck, needed));
    }
  }

  /**
   * Resolves showdown when 2+ players reach the end
   */
  resolveShowdown() {
    this.phase = PHASES.SHOWDOWN;

    const contenders = this.players.filter(p => !p.folded);

    // Evaluate each contender's best 5-card hand
    for (const p of contenders) {
      const full7 = [...this.communityCards, ...p.cards];
      p.handEvaluation = evaluateHand(full7);
    }

    // Distribute pots
    const { payouts, potResults } = this.potManager.distributePots(contenders);

    // Credit payouts to players
    for (const [playerId, winAmount] of Object.entries(payouts)) {
      const p = this.players.find(player => player.id === playerId);
      if (p && winAmount > 0) {
        p.chips += winAmount;
      }
    }

    this.handWinners = {
      potResults,
      payouts,
      isUncontested: false
    };

    this.phase = PHASES.ROUND_ENDED;
  }

  /**
   * Resolves hand when all players except one fold
   */
  resolveUncontestedWin(winner) {
    const { payouts, potResults } = this.potManager.distributeUncontested(winner);
    winner.chips += payouts[winner.id] || 0;

    this.handWinners = {
      potResults,
      payouts,
      isUncontested: true,
      uncontestedWinner: { id: winner.id, name: winner.name, cards: winner.cards || [] }
    };

    this.phase = PHASES.ROUND_ENDED;
  }

  /**
   * Full authoritative state
   */
  getState() {
    return {
      roomId: this.roomId,
      phase: this.phase,
      communityCards: this.communityCards,
      pots: this.potManager.pots,
      totalPot: this.potManager.getTotalPot(),
      currentBet: this.bettingRound ? this.bettingRound.currentBet : 0,
      minRaise: this.bettingRound ? this.bettingRound.minRaise : this.bigBlind,
      dealerIndex: this.dealerIndex,
      currentTurnPlayerId: this.bettingRound?.getCurrentPlayer()?.id || null,
      handWinners: this.handWinners,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        chips: p.chips,
        seatIndex: p.seatIndex,
        currentBet: p.currentBet,
        totalBet: p.totalBet,
        folded: p.folded,
        isAllIn: p.isAllIn,
        isDealer: p.isDealer,
        cardCount: p.cards.length
      }))
    };
  }

  /**
   * Secure view for a specific player: hides opponent cards unless at showdown
   */
  getPlayerState(playerId) {
    const baseState = this.getState();
    const isShowdown = this.phase === PHASES.SHOWDOWN || this.phase === PHASES.ROUND_ENDED;

    baseState.players = this.players.map(p => {
      const isSelf = p.id === playerId;
      const revealCards = isSelf || (isShowdown && !p.folded && !this.handWinners?.isUncontested);

      return {
        id: p.id,
        name: p.name,
        chips: p.chips,
        seatIndex: p.seatIndex,
        currentBet: p.currentBet,
        totalBet: p.totalBet,
        folded: p.folded,
        isAllIn: p.isAllIn,
        isDealer: p.isDealer,
        cards: revealCards ? p.cards : p.cards.map(() => null), // null represents face-down card
        handEvaluation: (isSelf || isShowdown) ? p.handEvaluation : null
      };
    });

    return baseState;
  }
}

module.exports = {
  GameEngine,
  PHASES
};
