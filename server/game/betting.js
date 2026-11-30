/**
 * Betting - Texas Hold'em Betting System
 * Turn management, blind posting, action validation, and minimum raise rules.
 */

class BettingRound {
  constructor({
    players,
    dealerIndex,
    smallBlind = 50,
    bigBlind = 100
  }) {
    this.players = players; // Array of Player objects
    this.dealerIndex = dealerIndex;
    this.smallBlind = smallBlind;
    this.bigBlind = bigBlind;

    this.phase = 'preflop'; // preflop | flop | turn | river
    this.currentBet = 0; // Current highest bet in this betting round
    this.minRaise = bigBlind; // Minimum additional raise increment
    this.currentTurnIndex = -1;
    this.lastRaiserIndex = -1;
    this.actedPlayerIds = new Set();
  }

  /**
   * Initializes preflop betting: posts blinds and sets starting player
   */
  startPreflop() {
    this.phase = 'preflop';
    this.currentBet = 0;
    this.minRaise = this.bigBlind;
    this.actedPlayerIds.clear();

    const activePlayers = this.getActivePlayers();
    if (activePlayers.length < 2) return;

    let sbIndex, bbIndex, firstActIndex;

    if (activePlayers.length === 2) {
      // Heads-up: Dealer is Small Blind and acts first preflop
      sbIndex = this.dealerIndex;
      bbIndex = this.getNextActiveIndex(this.dealerIndex);
      firstActIndex = sbIndex;
    } else {
      // 3+ players: SB is clockwise from Dealer, BB is clockwise from SB
      sbIndex = this.getNextActiveIndex(this.dealerIndex);
      bbIndex = this.getNextActiveIndex(sbIndex);
      // Preflop UTG (first to act) is clockwise from BB
      firstActIndex = this.getNextActiveIndex(bbIndex);
    }

    // Post Small Blind
    this.postBlind(sbIndex, this.smallBlind);

    // Post Big Blind
    this.postBlind(bbIndex, this.bigBlind);

    this.currentBet = this.bigBlind;
    this.lastRaiserIndex = bbIndex;
    this.currentTurnIndex = firstActIndex;
  }

  /**
   * Initializes post-flop betting rounds (flop, turn, river)
   */
  startNewStreet(phase) {
    this.phase = phase;
    this.currentBet = 0;
    this.minRaise = this.bigBlind;
    this.actedPlayerIds.clear();
    this.lastRaiserIndex = -1;

    // Reset each player's round bet
    for (const p of this.players) {
      p.currentBet = 0;
    }

    // First active player clockwise from dealer button acts first postflop
    this.currentTurnIndex = this.getNextActiveIndex(this.dealerIndex);
  }

  /**
   * Posts a blind for a player
   */
  postBlind(playerIndex, amount) {
    const player = this.players[playerIndex];
    if (!player) return;

    const actual = Math.min(player.chips, amount);
    player.chips -= actual;
    player.currentBet = actual;
    player.totalBet = (player.totalBet || 0) + actual;

    if (player.chips === 0) {
      player.isAllIn = true;
    }
  }

  /**
   * Validates if an action is valid for the current player
   */
  validateAction(player, action, amount = 0) {
    if (!player || player.id !== this.getCurrentPlayer()?.id) {
      return { valid: false, message: 'Not your turn.' };
    }

    if (player.folded || player.isAllIn) {
      return { valid: false, message: 'Player cannot take action.' };
    }

    const toCall = this.currentBet - player.currentBet;

    switch (action) {
      case 'fold':
        return { valid: true };

      case 'check':
        if (toCall > 0) {
          return { valid: false, message: `Cannot check; must call ${toCall} or fold.` };
        }
        return { valid: true };

      case 'call':
        if (toCall <= 0) {
          return { valid: false, message: 'No bet to call; you can check.' };
        }
        return { valid: true, amount: Math.min(player.chips, toCall) };

      case 'raise': {
        if (player.chips <= toCall) {
          return { valid: false, message: 'Not enough chips to raise. Can only call or all-in.' };
        }

        const totalBet = Number(amount);
        if (isNaN(totalBet)) {
          return { valid: false, message: 'Invalid raise amount.' };
        }

        const additionalChipsNeeded = totalBet - player.currentBet;
        if (additionalChipsNeeded > player.chips) {
          return { valid: false, message: 'Raise amount exceeds player chips.' };
        }

        const minTotalBet = this.currentBet + this.minRaise;
        const isAllIn = additionalChipsNeeded === player.chips;

        if (totalBet < minTotalBet && !isAllIn) {
          return {
            valid: false,
            message: `Minimum raise total is ${minTotalBet}.`
          };
        }

        return { valid: true, totalBet, isAllIn };
      }

      default:
        return { valid: false, message: `Unknown action: ${action}` };
    }
  }

  /**
   * Executes a validated player action
   */
  executeAction(player, action, amount = 0) {
    const validation = this.validateAction(player, action, amount);
    if (!validation.valid) {
      throw new Error(validation.message);
    }

    this.actedPlayerIds.add(player.id);

    let actionDetails = { action, amount: 0 };

    switch (action) {
      case 'fold':
        player.folded = true;
        actionDetails.amount = 0;
        break;

      case 'check':
        actionDetails.amount = 0;
        break;

      case 'call': {
        const toCall = this.currentBet - player.currentBet;
        const callAmount = Math.min(player.chips, toCall);
        player.chips -= callAmount;
        player.currentBet += callAmount;
        player.totalBet = (player.totalBet || 0) + callAmount;
        if (player.chips === 0) player.isAllIn = true;
        actionDetails.amount = callAmount;
        break;
      }

      case 'raise': {
        const totalBet = validation.totalBet;
        const needed = totalBet - player.currentBet;
        player.chips -= needed;
        player.currentBet = totalBet;
        player.totalBet = (player.totalBet || 0) + needed;

        if (player.chips === 0) player.isAllIn = true;

        const raiseIncrement = totalBet - this.currentBet;
        if (raiseIncrement >= this.minRaise) {
          this.minRaise = raiseIncrement;
        }

        this.currentBet = totalBet;
        this.lastRaiserIndex = this.players.findIndex(p => p.id === player.id);

        // A raise resets who has acted, except for all-in and folded players
        this.actedPlayerIds.clear();
        this.actedPlayerIds.add(player.id);

        actionDetails.amount = totalBet;
        break;
      }
    }

    // Advance turn to next active player
    this.advanceTurn();

    return actionDetails;
  }

  /**
   * Advances turn to the next player who can act
   */
  advanceTurn() {
    if (this.isBettingComplete()) {
      this.currentTurnIndex = -1;
      return;
    }

    this.currentTurnIndex = this.getNextActionableIndex(this.currentTurnIndex);
  }

  /**
   * Checks if betting is complete for this street
   */
  isBettingComplete() {
    const nonFolded = this.players.filter(p => !p.folded);
    if (nonFolded.length <= 1) return true;

    // Players who can still take action (not folded and not all-in)
    const actionable = nonFolded.filter(p => !p.isAllIn);
    if (actionable.length === 0) return true;

    // If only 1 actionable player remains and all others are all-in or folded,
    // betting is complete if that player has matched the current bet or acted
    if (actionable.length === 1) {
      const p = actionable[0];
      if (this.actedPlayerIds.has(p.id) && p.currentBet === this.currentBet) {
        return true;
      }
    }

    // All actionable players must have acted AND their currentBet must equal currentBet
    return actionable.every(p => this.actedPlayerIds.has(p.id) && p.currentBet === this.currentBet);
  }

  getCurrentPlayer() {
    if (this.currentTurnIndex === -1) return null;
    return this.players[this.currentTurnIndex] || null;
  }

  getActivePlayers() {
    return this.players.filter(p => !p.folded);
  }

  getNextActiveIndex(fromIndex) {
    let count = 0;
    let idx = (fromIndex + 1) % this.players.length;
    while (count < this.players.length) {
      if (!this.players[idx].folded) {
        return idx;
      }
      idx = (idx + 1) % this.players.length;
      count++;
    }
    return fromIndex;
  }

  getNextActionableIndex(fromIndex) {
    let count = 0;
    let idx = (fromIndex + 1) % this.players.length;
    while (count < this.players.length) {
      const p = this.players[idx];
      if (!p.folded && !p.isAllIn) {
        return idx;
      }
      idx = (idx + 1) % this.players.length;
      count++;
    }
    return -1;
  }
}

module.exports = { BettingRound };
