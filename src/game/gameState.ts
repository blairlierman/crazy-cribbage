import { Card, cardValue, createDeck, shuffle } from './cards';
import { scoreHand, scorePegging, ScoringElement } from './scoring';
import { UnlockedAbilities, hasAbility, abilityStacks } from './abilities';
import {
  WheelEffect,
  applyShowAbilityBonuses,
  getLastCardAbilityBonuses,
  getPeggingAbilityBonuses,
  rollWheelEffect,
} from './abilityScoring';
import {
  CardImprovements,
  getCardImprovement,
  getPeggingCard,
  getPeggingValue,
  getPlayablePeggingValues,
  stealRobberPoints,
} from './cardImprovements';

export type GamePhase =
  | 'deal'
  | 'discard'
  | 'peek_starter' // ability: see starter before discard
  | 'swap' // ability: swap a card
  | 'pegging'
  | 'show'
  | 'round_over';

export interface PlayerState {
  hand: Card[];
  discards: Card[]; // cards discarded to crib
  score: number;
}

export interface PeggingPlayedCard {
  card: Card;
  playedBy: 'player' | 'ai';
}

export interface PeggingState {
  pile: Card[];
  pileValues?: number[];
  playedCards: PeggingPlayedCard[]; // all cards played this hand (for display after pile resets)
  count: number; // sum of pile
  playerPassed: boolean;
  aiPassed: boolean;
  playerCards: Card[]; // cards still in hand during pegging
  aiCards: Card[];
  lastToPlay: 'player' | 'ai' | null;
  pileResetCount: number; // incremented each time the pile is reset after a go/31
}

export interface HandResult {
  playerPegging: number;
  aiPegging: number;
  playerHand: number;
  aiHand: number;
  crib: number;
  cribOwner: 'player' | 'ai';
  playerTotal: number;
  aiTotal: number;
  playerHandBreakdown: string[];
  aiHandBreakdown: string[];
  cribBreakdown: string[];
  playerHandElements?: ScoringElement[];
  aiHandElements?: ScoringElement[];
  cribElements?: ScoringElement[];
}

export interface GameState {
  deck: Card[];
  player: PlayerState;
  ai: PlayerState;
  crib: Card[];
  starter: Card | null;
  phase: GamePhase;
  dealer: 'player' | 'ai';
  pegging: PeggingState;
  handResult: HandResult | null;
  abilities: UnlockedAbilities;
  cardImprovements: CardImprovements;
  swapsLeft: number;
  luckyRerollAvailable: boolean;
  playerPeggingScored: boolean;
  wheelEffect: WheelEffect | null;
  targetScore: number;
  winner: 'player' | 'ai' | null;
  handNumber: number;
  peggingLog: string[];
}

export function canAdvanceFromRound(state: GameState): boolean {
  return !!state.winner || !!state.handResult;
}

export function createInitialGameState(
  abilities: UnlockedAbilities,
  targetScore: number,
  dealer: 'player' | 'ai' = 'player',
  cardImprovements: CardImprovements = {},
): GameState {
  return {
    deck: [],
    player: { hand: [], discards: [], score: 0 },
    ai: { hand: [], discards: [], score: 0 },
    crib: [],
    starter: null,
    phase: 'deal',
    dealer,
    pegging: {
      pile: [],
      pileValues: [],
      playedCards: [],
      count: 0,
      playerPassed: false,
      aiPassed: false,
      playerCards: [],
      aiCards: [],
      lastToPlay: null,
      pileResetCount: 0,
    },
    handResult: null,
    abilities,
    cardImprovements,
    swapsLeft: 0,
    luckyRerollAvailable: false,
    playerPeggingScored: false,
    wheelEffect: null,
    targetScore,
    winner: null,
    handNumber: 0,
    peggingLog: [],
  };
}

export function dealHands(state: GameState): GameState {
  const deck = shuffle(createDeck());
  const extraCard = hasAbility(state.abilities, 'extra_discard') ? 1 : 0;
  const handSize = 6 + extraCard; // normally 6 cards dealt
  const playerHand = deck.slice(0, handSize);
  const aiHand = deck.slice(handSize, handSize * 2);
  const remaining = deck.slice(handSize * 2);

  const phase: GamePhase = hasAbility(state.abilities, 'peek_starter') ? 'peek_starter' : 'discard';

  const starter = phase === 'peek_starter' ? remaining[0] : null;

  return {
    ...state,
    deck: remaining,
    player: { ...state.player, hand: playerHand, discards: [] },
    ai: { ...state.ai, hand: aiHand, discards: [] },
    crib: [],
    starter: starter,
    phase,
    pegging: {
      pile: [],
      pileValues: [],
      playedCards: [],
      count: 0,
      playerPassed: false,
      aiPassed: false,
      playerCards: [],
      aiCards: [],
      lastToPlay: null,
      pileResetCount: 0,
    },
    handResult: null,
    swapsLeft: abilityStacks(state.abilities, 'swap_one'),
    luckyRerollAvailable: hasAbility(state.abilities, 'lucky_cut'),
    playerPeggingScored: false,
    wheelEffect: hasAbility(state.abilities, 'wheel_of_fortune') ? rollWheelEffect() : null,
    peggingLog: [],
    handNumber: state.handNumber + 1,
  };
}

export function playerDiscard(state: GameState, cards: Card[]): GameState {
  const discardCount = hasAbility(state.abilities, 'extra_discard') ? 3 : 2;
  if (cards.length !== discardCount) return state;

  const newHand = state.player.hand.filter((c) => !cards.some((d) => d.id === c.id));

  const updated: GameState = {
    ...state,
    player: { ...state.player, hand: newHand, discards: cards },
  };

  if (hasAbility(state.abilities, 'swap_one')) {
    return { ...updated, phase: 'swap' };
  }

  return proceedToPegging(updated);
}

export function playerSwap(state: GameState, cardToSwap: Card | null): GameState {
  if (state.swapsLeft <= 0 || !cardToSwap) {
    return proceedToPegging(state);
  }

  const [newCard, ...remainingDeck] = state.deck;
  const newHand = state.player.hand.map((c) => (c.id === cardToSwap.id ? newCard : c));

  return proceedToPegging({
    ...state,
    player: { ...state.player, hand: newHand },
    deck: [...remainingDeck, cardToSwap],
    swapsLeft: state.swapsLeft - 1,
  });
}

export function rerollStarter(state: GameState): GameState {
  if (!state.luckyRerollAvailable || state.deck.length === 0) return state;
  const [newStarter, ...rest] = state.deck;
  return {
    ...state,
    starter: newStarter,
    deck: [...rest, state.starter!],
    luckyRerollAvailable: false,
  };
}

function proceedToPegging(state: GameState): GameState {
  // Cut the starter
  const starter = state.starter ?? state.deck[0];
  const deck = state.starter ? state.deck : state.deck.slice(1);

  // His heels (dealer gets 2 if starter is a Jack)
  let playerScore = state.player.score;
  let aiScore = state.ai.score;
  let log: string[] = [];

  if (starter.rank === 'J') {
    if (state.dealer === 'player') {
      playerScore += 2;
      log.push('His heels! Player gets 2 pts');
    } else {
      aiScore += 2;
      log.push('His heels! AI gets 2 pts');
    }
  }

  return {
    ...state,
    deck,
    starter,
    phase: 'pegging',
    player: { ...state.player, score: playerScore },
    ai: { ...state.ai, score: aiScore },
    pegging: {
      pile: [],
      pileValues: [],
      playedCards: [],
      count: 0,
      playerPassed: false,
      aiPassed: false,
      playerCards: [...state.player.hand],
      aiCards: [...state.ai.hand],
      lastToPlay: state.dealer,
      pileResetCount: 0,
    },
    peggingLog: log,
  };
}

export function playerPlayCard(state: GameState, card: Card, peggingValue?: number): GameState {
  const pegging = state.pegging;

  if (!pegging.playerCards.some((c) => c.id === card.id)) return state;
  const allowedValues = getPlayablePeggingValues(card, state.cardImprovements);
  const value = peggingValue ?? getPeggingValue(card, state.cardImprovements);
  if (!allowedValues.includes(value)) return state;
  if (pegging.count + value > 31) return state;

  const playedCard = getPeggingCard(card, state.cardImprovements);
  const newPile = [...pegging.pile, playedCard];
  const newPileValues = [...(pegging.pileValues ?? pegging.pile.map((c) => cardValue(c))), value];
  const newCount = pegging.count + value;
  const newPlayerCards = pegging.playerCards.filter((c) => c.id !== card.id);
  const newPlayedCards = [
    ...pegging.playedCards,
    { card: playedCard, playedBy: 'player' as const },
  ];

  const score = scorePegging(newPile, playedCard, state.cardImprovements, newPileValues);
  const stolen = stealRobberPoints(card, pegging.aiCards, state.ai.score, state.cardImprovements);
  const bonus = getPeggingAbilityBonuses(
    newPile,
    newCount,
    { ...score, total: score.total + stolen },
    state.abilities,
    !state.playerPeggingScored,
  );
  const pts = score.total + bonus.bonus;

  let log = [...state.peggingLog];
  if (score.details.length > 0 || bonus.descriptions.length > 0) {
    log.push(`Player: ${[...score.details, ...bonus.descriptions].join(', ')}`);
  }

  if (stolen > 0) log.push(`Robber steals ${stolen} point${stolen === 1 ? '' : 's'} from AI`);
  let playerScore = state.player.score + pts + stolen;
  let aiScore = state.ai.score - stolen;

  let newPegging: PeggingState = {
    ...pegging,
    pile: newPile,
    pileValues: newPileValues,
    playedCards: newPlayedCards,
    count: newCount,
    playerCards: newPlayerCards,
    playerPassed: false,
    lastToPlay: 'player',
  };

  // Check for 31 — reset current pile but keep playedCards for display
  if (newCount === 31) {
    log.push(`Player plays to 31! (already scored via scorePegging)`);
    newPegging = {
      ...newPegging,
      pile: [],
      pileValues: [],
      count: 0,
      playerPassed: false,
      aiPassed: false,
      lastToPlay: 'player',
      pileResetCount: newPegging.pileResetCount + 1,
    };
  }

  let s = {
    ...state,
    player: { ...state.player, score: playerScore },
    ai: { ...state.ai, score: aiScore },
    pegging: newPegging,
    peggingLog: log,
    playerPeggingScored: state.playerPeggingScored || pts + stolen > 0,
  };

  // Check win
  if (playerScore >= state.targetScore) {
    return { ...s, winner: 'player', phase: 'round_over' };
  }

  return s;
}

export function playerPass(state: GameState): GameState {
  const pegging = state.pegging;

  const newPegging: PeggingState = { ...pegging, playerPassed: true };
  return { ...state, pegging: newPegging };
}

export function awardGo(state: GameState, recipient: 'player' | 'ai'): GameState {
  const isPlayer = recipient === 'player';
  const lastCard = state.pegging.pile[state.pegging.pile.length - 1];
  const tenacious =
    lastCard && getCardImprovement(state.cardImprovements, lastCard)?.id === 'tenacious';
  const goBonus = isPlayer && hasAbility(state.abilities, 'go_bonus') ? 1 : 0;
  const bonus = getLastCardAbilityBonuses(
    isPlayer ? state.abilities : null,
    !state.playerPeggingScored,
  );
  const pts = 1 + goBonus + bonus.bonus + (tenacious ? 2 : 0);
  let log = [...state.peggingLog];
  log.push(
    `${recipient === 'player' ? 'Player' : 'AI'} gets go (+${pts})${bonus.descriptions.length ? `: ${bonus.descriptions.join(', ')}` : ''}${tenacious ? ' Tenacious (+2)' : ''}`,
  );

  if (recipient === 'player') {
    const playerScore = state.player.score + pts;
    if (playerScore >= state.targetScore) {
      return {
        ...state,
        player: { ...state.player, score: playerScore },
        playerPeggingScored: true,
        winner: 'player',
        phase: 'round_over',
        peggingLog: log,
      };
    }
    return {
      ...state,
      player: { ...state.player, score: playerScore },
      playerPeggingScored: true,
      peggingLog: log,
    };
  } else {
    const aiScore = state.ai.score + pts;
    if (aiScore >= state.targetScore) {
      return {
        ...state,
        ai: { ...state.ai, score: aiScore },
        winner: 'ai',
        phase: 'round_over',
        peggingLog: log,
      };
    }
    return { ...state, ai: { ...state.ai, score: aiScore }, peggingLog: log };
  }
}

// Reset the pegging pile after a go or 31. goRecipient is the player who received
// the go point; lastToPlay is set to them so the other player leads the next series.
export function resetPeggingPile(state: GameState, goRecipient: 'player' | 'ai'): GameState {
  return {
    ...state,
    pegging: {
      ...state.pegging,
      pile: [],
      pileValues: [],
      count: 0,
      playerPassed: false,
      aiPassed: false,
      lastToPlay: goRecipient,
      pileResetCount: state.pegging.pileResetCount + 1,
    },
  };
}

export function scoreShow(state: GameState): GameState {
  if (!state.starter) return state;

  const abilities = state.abilities;
  const cribThief = hasAbility(abilities, 'steal_crib');

  const cribOwner = state.dealer;
  const cribGoesToPlayer = cribOwner === 'player' || cribThief;
  const nonDealer: 'player' | 'ai' = state.dealer === 'player' ? 'ai' : 'player';
  const dealer: 'player' | 'ai' = state.dealer;

  let playerScore = state.player.score;
  let aiScore = state.ai.score;
  let playerHandPts = 0;
  let aiHandPts = 0;
  let cribPts = 0;
  let playerHandBreakdown: string[] = [];
  let aiHandBreakdown: string[] = [];
  let cribBreakdown: string[] = [];
  let playerHandElements: ScoringElement[] = [];
  let aiHandElements: ScoringElement[] = [];
  let cribElements: ScoringElement[] = [];
  let winner: 'player' | 'ai' | null = null;

  const scoreSideHand = (side: 'player' | 'ai') => {
    const hand = side === 'player' ? state.player.hand : state.ai.hand;
    const base = scoreHand(hand, state.starter!, false, state.cardImprovements);
    const scored = applyShowAbilityBonuses(
      base,
      hand,
      state.starter!,
      false,
      side === 'player' ? abilities : null,
      state.wheelEffect,
    );
    const pts = scored.total;
    const breakdown = scored.breakdown.map((b) => b.description);

    if (side === 'player') {
      playerHandPts = pts;
      playerHandBreakdown = breakdown;
      playerHandElements = scored.elements ?? [];
      playerScore += pts;
      if (playerScore >= state.targetScore) winner = 'player';
    } else {
      aiHandPts = pts;
      aiHandBreakdown = breakdown;
      aiHandElements = scored.elements ?? [];
      aiScore += pts;
      if (aiScore >= state.targetScore) winner = 'ai';
    }
  };

  scoreSideHand(nonDealer);
  if (!winner) {
    scoreSideHand(dealer);
  }

  if (!winner) {
    const baseCribScore = scoreHand(
      state.crib.slice(0, 4),
      state.starter,
      true,
      state.cardImprovements,
    );
    const scored = applyShowAbilityBonuses(
      baseCribScore,
      state.crib.slice(0, 4),
      state.starter,
      true,
      cribGoesToPlayer ? abilities : null,
      state.wheelEffect,
    );
    cribPts = scored.total;
    cribBreakdown = scored.breakdown.map((b) => b.description);
    cribElements = scored.elements ?? [];

    if (cribGoesToPlayer) {
      playerScore += cribPts;
      if (playerScore >= state.targetScore) winner = 'player';
    } else {
      aiScore += cribPts;
      if (aiScore >= state.targetScore) winner = 'ai';
    }
  }

  const handResult: HandResult = {
    playerPegging: 0, // already added during pegging
    aiPegging: 0,
    playerHand: playerHandPts,
    aiHand: aiHandPts,
    crib: cribPts,
    cribOwner: cribGoesToPlayer ? 'player' : 'ai',
    playerTotal: playerScore,
    aiTotal: aiScore,
    playerHandBreakdown,
    aiHandBreakdown,
    cribBreakdown,
    playerHandElements,
    aiHandElements,
    cribElements,
  };

  return {
    ...state,
    player: { ...state.player, score: playerScore },
    ai: { ...state.ai, score: aiScore },
    handResult,
    phase: winner ? 'round_over' : 'show',
    winner,
    dealer: state.dealer === 'player' ? 'ai' : 'player',
  };
}
