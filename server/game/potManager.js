/**
 * Pot Manager - Manages Main Pot, Side Pots, and Showdown Payouts
 */
const { compareHands } = require('./evaluator');

class PotManager {
  constructor() {
    this.reset();
  }

  reset() {
    // Array of { amount: number, eligiblePlayerIds: string[] }
    this.pots = [{ amount: 0, eligiblePlayerIds: [] }];
  }

  /**
   * Calculates pots and side pots based on each player's total chips invested in the hand.
   * @param {Array<Object>} players All players involved in the round.
   * Each player has: { id, totalBet, folded, isAllIn }
   */
  calculatePots(players) {
    // Only players who put chips into the pot
    const contributors = players.filter(p => p.totalBet > 0);
    if (contributors.length === 0) {
      this.pots = [{ amount: 0, eligiblePlayerIds: [] }];
      return this.pots;
    }

    // Get all unique positive bet levels from all-in or active players
    const betLevels = [...new Set(contributors.map(p => p.totalBet))].sort((a, b) => a - b);

    const pots = [];
    let prevLevel = 0;

    for (const level of betLevels) {
      const contributionPerPlayer = level - prevLevel;
      if (contributionPerPlayer <= 0) continue;

      let potAmount = 0;
      const eligiblePlayerIds = [];

      for (const player of contributors) {
        if (player.totalBet > prevLevel) {
          const contributed = Math.min(player.totalBet - prevLevel, contributionPerPlayer);
          potAmount += contributed;
        }

        // Eligible if they contributed at least up to this level and have NOT folded
        if (player.totalBet >= level && !player.folded) {
          eligiblePlayerIds.push(player.id);
        }
      }

      if (potAmount > 0) {
        // If an existing pot has the exact same eligible players, combine them
        if (
          pots.length > 0 &&
          arraysEqual(pots[pots.length - 1].eligiblePlayerIds, eligiblePlayerIds)
        ) {
          pots[pots.length - 1].amount += potAmount;
        } else {
          pots.push({
            amount: potAmount,
            eligiblePlayerIds
          });
        }
      }

      prevLevel = level;
    }

    this.pots = pots.length > 0 ? pots : [{ amount: 0, eligiblePlayerIds: [] }];
    return this.pots;
  }

  /**
   * Get the current total pot sum across all pots
   */
  getTotalPot() {
    return this.pots.reduce((sum, p) => sum + p.amount, 0);
  }

  /**
   * Distributes all pots to winners at showdown
   * @param {Array<Object>} players Showdown players with { id, name, handEvaluation, folded }
   * @returns {Object} { payouts: Map<playerId, amount>, potWinners: Array<Object> }
   */
  distributePots(players) {
    const payouts = {};
    for (const p of players) {
      payouts[p.id] = 0;
    }

    const potResults = [];

    // Evaluate each pot starting from main pot (index 0) to side pots
    for (let potIndex = 0; potIndex < this.pots.length; potIndex++) {
      const pot = this.pots[potIndex];
      if (pot.amount <= 0) continue;

      // Find eligible contenders who did not fold
      const contenders = players.filter(
        p => pot.eligiblePlayerIds.includes(p.id) && !p.folded && p.handEvaluation
      );

      if (contenders.length === 0) {
        // If no contenders (e.g. all eligible folded), give to any remaining non-folded player
        const remaining = players.filter(p => !p.folded);
        if (remaining.length > 0) {
          payouts[remaining[0].id] = (payouts[remaining[0].id] || 0) + pot.amount;
          potResults.push({
            potIndex,
            amount: pot.amount,
            winners: [{ id: remaining[0].id, name: remaining[0].name, won: pot.amount }]
          });
        }
        continue;
      }

      // Find best hand(s) among contenders
      let winningContenders = [contenders[0]];

      for (let i = 1; i < contenders.length; i++) {
        const candidate = contenders[i];
        const cmp = compareHands(candidate.handEvaluation, winningContenders[0].handEvaluation);
        if (cmp > 0) {
          winningContenders = [candidate];
        } else if (cmp === 0) {
          winningContenders.push(candidate);
        }
      }

      // Split pot among winners
      const splitShare = Math.floor(pot.amount / winningContenders.length);
      let remainder = pot.amount % winningContenders.length;

      const potWinners = [];
      for (const winner of winningContenders) {
        let winAmount = splitShare;
        if (remainder > 0) {
          winAmount += 1;
          remainder--;
        }
        payouts[winner.id] = (payouts[winner.id] || 0) + winAmount;
        potWinners.push({
          id: winner.id,
          name: winner.name,
          won: winAmount,
          handName: winner.handEvaluation.name,
          cards: winner.cards || [],
          winningCards: winner.handEvaluation.cards || []
        });
      }

      potResults.push({
        potIndex,
        amount: pot.amount,
        winners: potWinners
      });
    }

    return { payouts, potResults };
  }

  /**
   * Distributes pot when only 1 player remains (all others folded)
   * @param {Object} lastPlayer { id, name }
   * @returns {Object} { payouts, potResults }
   */
  distributeUncontested(lastPlayer) {
    const totalPot = this.getTotalPot();
    const payouts = { [lastPlayer.id]: totalPot };
    const potResults = [
      {
        potIndex: 0,
        amount: totalPot,
        winners: [{ id: lastPlayer.id, name: lastPlayer.name, won: totalPot, cards: lastPlayer.cards || [] }]
      }
    ];
    return { payouts, potResults };
  }
}

function arraysEqual(a, b) {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((val, index) => val === sortedB[index]);
}

module.exports = { PotManager };
