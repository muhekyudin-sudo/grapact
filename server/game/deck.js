/**
 * Deck - Card deck generation and cryptographic shuffling
 * Texas Hold'em 52-card standard deck
 */
const crypto = require('crypto');

const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

const RANK_VALUES = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  'J': 11,
  'Q': 12,
  'K': 13,
  'A': 14
};

/**
 * Creates a standard 52-card deck
 * @returns {Array<Object>} 52 cards
 */
function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        rank,
        suit,
        value: RANK_VALUES[rank]
      });
    }
  }
  return deck;
}

/**
 * Shuffles deck in-place using Fisher-Yates with crypto.randomInt
 * @param {Array<Object>} deck
 * @returns {Array<Object>} shuffled deck
 */
function shuffleDeck(deck) {
  for (let i = deck.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const temp = deck[i];
    deck[i] = deck[j];
    deck[j] = temp;
  }
  return deck;
}

/**
 * Draws specified number of cards from the top of the deck
 * @param {Array<Object>} deck
 * @param {number} count
 * @returns {Array<Object>} drawn cards
 */
function drawCards(deck, count) {
  if (deck.length < count) {
    throw new Error(`Cannot draw ${count} cards; only ${deck.length} remaining.`);
  }
  return deck.splice(0, count);
}

module.exports = {
  SUITS,
  RANKS,
  RANK_VALUES,
  createDeck,
  shuffleDeck,
  drawCards
};
