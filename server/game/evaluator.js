/**
 * Evaluator - Texas Hold'em Poker Hand Evaluator
 * Accurate ranking, kickers, tie-breakers, and 5-of-7 combinations.
 */

const HAND_RANKINGS = {
  HIGH_CARD: 1,
  ONE_PAIR: 2,
  TWO_PAIR: 3,
  THREE_OF_A_KIND: 4,
  STRAIGHT: 5,
  FLUSH: 6,
  FULL_HOUSE: 7,
  FOUR_OF_A_KIND: 8,
  STRAIGHT_FLUSH: 9,
  ROYAL_FLUSH: 10
};

const HAND_NAMES = {
  [HAND_RANKINGS.ROYAL_FLUSH]: 'Royal Flush',
  [HAND_RANKINGS.STRAIGHT_FLUSH]: 'Straight Flush',
  [HAND_RANKINGS.FOUR_OF_A_KIND]: 'Four of a Kind',
  [HAND_RANKINGS.FULL_HOUSE]: 'Full House',
  [HAND_RANKINGS.FLUSH]: 'Flush',
  [HAND_RANKINGS.STRAIGHT]: 'Straight',
  [HAND_RANKINGS.THREE_OF_A_KIND]: 'Three of a Kind',
  [HAND_RANKINGS.TWO_PAIR]: 'Two Pair',
  [HAND_RANKINGS.ONE_PAIR]: 'One Pair',
  [HAND_RANKINGS.HIGH_CARD]: 'High Card'
};

/**
 * Generates all combinations of size k from an array
 */
function combinations(arr, k) {
  const result = [];
  function backtrack(start, combo) {
    if (combo.length === k) {
      result.push([...combo]);
      return;
    }
    for (let i = start; i < arr.length; i++) {
      combo.push(arr[i]);
      backtrack(i + 1, combo);
      combo.pop();
    }
  }
  backtrack(0, []);
  return result;
}

/**
 * Evaluates an exact 5-card hand
 * @param {Array<Object>} cards 5 card objects { rank, suit, value }
 * @returns {Object} evaluation { rank, name, score: Array<number>, cards }
 */
function evaluate5Cards(cards) {
  if (cards.length !== 5) {
    throw new Error('evaluate5Cards requires exactly 5 cards');
  }

  // Sort descending by value
  const sorted = [...cards].sort((a, b) => b.value - a.value);

  // Group by suit and by rank value
  const suitCounts = {};
  const valueCounts = {};

  for (const c of sorted) {
    suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
    valueCounts[c.value] = (valueCounts[c.value] || 0) + 1;
  }

  const isFlush = Object.values(suitCounts).some(count => count === 5);

  // Check straight
  // Unique values in descending order
  const uniqueValues = [...new Set(sorted.map(c => c.value))];
  let isStraight = false;
  let straightHighCard = 0;

  if (uniqueValues.length === 5) {
    // Normal 5-consecutive cards
    if (uniqueValues[0] - uniqueValues[4] === 4) {
      isStraight = true;
      straightHighCard = uniqueValues[0];
    } else if (
      uniqueValues[0] === 14 &&
      uniqueValues[1] === 5 &&
      uniqueValues[2] === 4 &&
      uniqueValues[3] === 3 &&
      uniqueValues[4] === 2
    ) {
      // Wheel Straight (A-2-3-4-5), Ace acts as 1, highest is 5
      isStraight = true;
      straightHighCard = 5;
    }
  }

  // Count groups
  const groups = Object.entries(valueCounts).map(([val, count]) => ({
    value: Number(val),
    count
  }));

  // Sort groups primarily by count descending, secondarily by value descending
  groups.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return b.value - a.value;
  });

  // 1. Royal Flush & Straight Flush
  if (isFlush && isStraight) {
    if (straightHighCard === 14) {
      return {
        rank: HAND_RANKINGS.ROYAL_FLUSH,
        name: HAND_NAMES[HAND_RANKINGS.ROYAL_FLUSH],
        score: [HAND_RANKINGS.ROYAL_FLUSH, 14],
        cards: sorted
      };
    }
    return {
      rank: HAND_RANKINGS.STRAIGHT_FLUSH,
      name: HAND_NAMES[HAND_RANKINGS.STRAIGHT_FLUSH],
      score: [HAND_RANKINGS.STRAIGHT_FLUSH, straightHighCard],
      cards: sorted
    };
  }

  // 2. Four of a Kind
  if (groups[0].count === 4) {
    const quadVal = groups[0].value;
    const kickerVal = groups[1].value;
    return {
      rank: HAND_RANKINGS.FOUR_OF_A_KIND,
      name: HAND_NAMES[HAND_RANKINGS.FOUR_OF_A_KIND],
      score: [HAND_RANKINGS.FOUR_OF_A_KIND, quadVal, kickerVal],
      cards: sorted
    };
  }

  // 3. Full House (3 + 2)
  if (groups[0].count === 3 && groups[1].count === 2) {
    const tripVal = groups[0].value;
    const pairVal = groups[1].value;
    return {
      rank: HAND_RANKINGS.FULL_HOUSE,
      name: HAND_NAMES[HAND_RANKINGS.FULL_HOUSE],
      score: [HAND_RANKINGS.FULL_HOUSE, tripVal, pairVal],
      cards: sorted
    };
  }

  // 4. Flush
  if (isFlush) {
    return {
      rank: HAND_RANKINGS.FLUSH,
      name: HAND_NAMES[HAND_RANKINGS.FLUSH],
      score: [HAND_RANKINGS.FLUSH, ...sorted.map(c => c.value)],
      cards: sorted
    };
  }

  // 5. Straight
  if (isStraight) {
    return {
      rank: HAND_RANKINGS.STRAIGHT,
      name: HAND_NAMES[HAND_RANKINGS.STRAIGHT],
      score: [HAND_RANKINGS.STRAIGHT, straightHighCard],
      cards: sorted
    };
  }

  // 6. Three of a Kind
  if (groups[0].count === 3) {
    const tripVal = groups[0].value;
    const kickers = [groups[1].value, groups[2].value].sort((a, b) => b - a);
    return {
      rank: HAND_RANKINGS.THREE_OF_A_KIND,
      name: HAND_NAMES[HAND_RANKINGS.THREE_OF_A_KIND],
      score: [HAND_RANKINGS.THREE_OF_A_KIND, tripVal, ...kickers],
      cards: sorted
    };
  }

  // 7. Two Pair
  if (groups[0].count === 2 && groups[1].count === 2) {
    const highPair = Math.max(groups[0].value, groups[1].value);
    const lowPair = Math.min(groups[0].value, groups[1].value);
    const kicker = groups[2].value;
    return {
      rank: HAND_RANKINGS.TWO_PAIR,
      name: HAND_NAMES[HAND_RANKINGS.TWO_PAIR],
      score: [HAND_RANKINGS.TWO_PAIR, highPair, lowPair, kicker],
      cards: sorted
    };
  }

  // 8. One Pair
  if (groups[0].count === 2) {
    const pairVal = groups[0].value;
    const kickers = [groups[1].value, groups[2].value, groups[3].value].sort((a, b) => b - a);
    return {
      rank: HAND_RANKINGS.ONE_PAIR,
      name: HAND_NAMES[HAND_RANKINGS.ONE_PAIR],
      score: [HAND_RANKINGS.ONE_PAIR, pairVal, ...kickers],
      cards: sorted
    };
  }

  // 9. High Card
  return {
    rank: HAND_RANKINGS.HIGH_CARD,
    name: HAND_NAMES[HAND_RANKINGS.HIGH_CARD],
    score: [HAND_RANKINGS.HIGH_CARD, ...sorted.map(c => c.value)],
    cards: sorted
  };
}

/**
 * Compares two evaluated hands lexicographically by their score array.
 * @returns {number} positive if handA > handB, negative if handA < handB, 0 if tie
 */
function compareHands(handA, handB) {
  const len = Math.max(handA.score.length, handB.score.length);
  for (let i = 0; i < len; i++) {
    const a = handA.score[i] || 0;
    const b = handB.score[i] || 0;
    if (a !== b) {
      return a - b;
    }
  }
  return 0;
}

/**
 * Evaluates the best 5-card hand out of 5, 6, or 7 cards
 * @param {Array<Object>} cards 5 to 7 cards
 * @returns {Object} Best hand evaluation
 */
function evaluateHand(cards) {
  if (cards.length < 5) {
    throw new Error('Evaluating hand requires at least 5 cards');
  }

  if (cards.length === 5) {
    return evaluate5Cards(cards);
  }

  const all5Combos = combinations(cards, 5);
  let bestHand = null;

  for (const combo of all5Combos) {
    const currentEval = evaluate5Cards(combo);
    if (!bestHand || compareHands(currentEval, bestHand) > 0) {
      bestHand = currentEval;
    }
  }

  return bestHand;
}

module.exports = {
  HAND_RANKINGS,
  HAND_NAMES,
  evaluate5Cards,
  evaluateHand,
  compareHands
};
