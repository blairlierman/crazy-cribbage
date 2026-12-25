import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import BoardView from '../components/BoardView';
import CardView from '../components/CardView';
import CountLabel from '../components/CountLabel';
import { useHandCounting } from '../hooks/useHandCounting';
import CardImprovementPicker from '../components/CardImprovementPicker';
import WheelOfFortune from '../components/WheelOfFortune';
import { ALL_ABILITIES, UnlockedAbilities, hasAbility } from '../game/abilities';
import { BoardState } from '../game/boards';
import { Card, sortCards } from '../game/cards';
import {
  CardImprovementId,
  CardImprovements,
  canPlayPeggingCard,
  getCardImprovement,
  getPlayablePeggingValues,
  rollCardImprovementChoices,
} from '../game/cardImprovements';
import { GameMode, RoundConfig } from '../game/modes';
import {
  TwoHandGameState,
  TwoHandSeat,
  awardGoTwoHands,
  canSeatPlay,
  dealTwoHands,
  discardForSeat,
  getActivePeggingSeat,
  getDiscardCount,
  isTwoHandPeggingComplete,
  passPegging,
  playPeggingCard,
  rerollTwoHandStarter,
  resetTwoHandPegging,
  scoreTwoHandShow,
  swapForSeat,
} from '../game/twoHandState';
import { RoundResult } from '../store/runState';
import {
  createTwoHandGameStateForE2E,
  getTwoHandE2EScenarioFromLocation,
  shouldDisableTwoHandBoardModalForE2E,
} from '../testing/twoHandE2EScenarios';

interface TwoHandGameScreenProps {
  abilities: UnlockedAbilities;
  cardImprovements: CardImprovements;
  onChooseCardImprovement: (card: Card, improvementId: CardImprovementId) => void;
  roundIndex: number;
  round: RoundConfig;
  mode: GameMode;
  onRoundComplete: (result: RoundResult) => void;
  onTrace: (type: string, details?: object) => void;
}

interface AbilityTooltipState {
  name: string;
  description: string;
}

export default function TwoHandGameScreen({
  abilities,
  cardImprovements,
  onChooseCardImprovement,
  roundIndex,
  round,
  mode,
  onRoundComplete,
  onTrace,
}: TwoHandGameScreenProps) {
  const { width } = useWindowDimensions();
  const compactHand = width < 600;
  const compactCardWidth = Math.min(60, (width - 24) / 6 - 2);
  const scenario = getTwoHandE2EScenarioFromLocation();
  const autoOpenBoardModal = !shouldDisableTwoHandBoardModalForE2E();
  const [game, setGame] = useState<TwoHandGameState>(() =>
    createTwoHandGameStateForE2E(
      abilities,
      round.targetScore,
      round.boardId!,
      round.handsLimit!,
      scenario,
      cardImprovements,
    ),
  );
  const [selectedCards, setSelectedCards] = useState<string[]>([]);
  const [swapSelected, setSwapSelected] = useState<string | null>(null);
  const [handSortOrder, setHandSortOrder] = useState<'suit' | 'rank'>('rank');
  const [boardPreview, setBoardPreview] = useState<BoardState>(() => cloneBoard(game.board));
  const [boardAnimating, setBoardAnimating] = useState(false);
  const [boardSpotlight, setBoardSpotlight] = useState(false);
  const [showBoardModal, setShowBoardModal] = useState(false);
  const [boardModalManual, setBoardModalManual] = useState(false);
  const boardModalManualRef = useRef(false);
  boardModalManualRef.current = boardModalManual;
  const [showRoundIntro, setShowRoundIntro] = useState(true);
  const [abilityTooltip, setAbilityTooltip] = useState<AbilityTooltipState | null>(null);
  const [midpointRewardShown, setMidpointRewardShown] = useState(false);
  const [midpointRewardPending, setMidpointRewardPending] = useState(false);
  const [midpointRewardCards, setMidpointRewardCards] = useState<Card[]>([]);
  const [showMidpointReward, setShowMidpointReward] = useState(false);
  const [pendingBlackjackCard, setPendingBlackjackCard] = useState<Card | null>(null);
  const [wheelDismissedHand, setWheelDismissedHand] = useState(0);
  const previousProgressRef = useRef(game.board.totalProgress);
  const midpointRewardPendingRef = useRef(false);
  const animationRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spotlightRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousBoardRef = useRef<BoardState>(cloneBoard(game.board));

  const discardCount = getDiscardCount(game);
  const activePeggingSeat = game.phase === 'pegging' ? getActivePeggingSeat(game) : null;
  const combinedScore = game.top.score + game.bottom.score;
  const handsLabel = `${game.handNumber}/${round.handsLimit}`;
  const wheelPending = !!game.wheelEffect && wheelDismissedHand !== game.handNumber;
  const topCards = useMemo(
    () =>
      sortCards(game.phase === 'pegging' ? game.pegging.topCards : game.top.hand, handSortOrder),
    [game, handSortOrder],
  );
  const bottomCards = useMemo(
    () =>
      sortCards(
        game.phase === 'pegging' ? game.pegging.bottomCards : game.bottom.hand,
        handSortOrder,
      ),
    [game, handSortOrder],
  );
  const abilityTokens = useMemo(
    () =>
      ALL_ABILITIES.flatMap((ability) =>
        Array.from({ length: game.abilities[ability.id] ?? 0 }, (_, index) => ({
          id: `${ability.id}-${index}`,
          name: ability.name,
          description: ability.description,
          emoji: ability.emoji,
        })),
      ),
    [game.abilities],
  );

  useEffect(() => {
    const progress = game.board.totalProgress;
    const crossedHalfway =
      previousProgressRef.current < round.targetScore / 2 && progress >= round.targetScore / 2;
    previousProgressRef.current = progress;
    if (crossedHalfway && !midpointRewardShown) setMidpointRewardPending(true);
    if (
      showRoundIntro ||
      wheelPending ||
      (!crossedHalfway && !midpointRewardPending) ||
      midpointRewardShown
    )
      return;

    setMidpointRewardShown(true);
    setMidpointRewardPending(false);
    const choices = rollCardImprovementChoices(cardImprovements);
    midpointRewardPendingRef.current = choices.length > 0;
    setMidpointRewardCards(choices);
    setShowMidpointReward(choices.length > 0);
  }, [
    cardImprovements,
    game.board.totalProgress,
    midpointRewardPending,
    midpointRewardShown,
    round.targetScore,
    showRoundIntro,
    wheelPending,
  ]);

  useEffect(() => {
    const previousBoard = previousBoardRef.current;
    const boardChanged =
      previousBoard.totalProgress !== game.board.totalProgress ||
      previousBoard.peg.position !== game.board.peg.position ||
      previousBoard.trailPosition !== game.board.trailPosition;

    previousBoardRef.current = cloneBoard(game.board);

    if (!boardChanged) {
      setBoardPreview(cloneBoard(game.board));
      return;
    }

    if (animationRef.current) clearTimeout(animationRef.current);
    if (spotlightRef.current) clearTimeout(spotlightRef.current);

    setBoardAnimating(true);
    setBoardSpotlight(true);
    if (!showRoundIntro && autoOpenBoardModal) {
      setBoardModalManual(false);
      setShowBoardModal(true);
    }
    setBoardPreview(cloneBoard(previousBoard));

    let currentPosition = previousBoard.peg.position;
    const targetPosition = game.board.peg.position;

    const step = () => {
      if (currentPosition === targetPosition) {
        setBoardPreview(cloneBoard(game.board));
        setBoardAnimating(false);
        if (!boardModalManualRef.current) {
          setTimeout(() => {
            if (!boardModalManualRef.current) setShowBoardModal(false);
          }, 600);
        }
        spotlightRef.current = setTimeout(() => setBoardSpotlight(false), 1400);
        return;
      }

      const nextPosition = currentPosition + Math.sign(targetPosition - currentPosition);
      setBoardPreview((current) => ({
        ...current,
        trailPosition: currentPosition,
        peg: { ...current.peg, position: nextPosition },
        totalProgress: nextPosition,
      }));
      currentPosition = nextPosition;
      animationRef.current = setTimeout(step, 60);
    };

    animationRef.current = setTimeout(step, 120);

    return () => {
      if (animationRef.current) clearTimeout(animationRef.current);
    };
  }, [autoOpenBoardModal, game.board, showRoundIntro]);

  const countingActive =
    !!game.handResult && (game.phase === 'show' || game.phase === 'round_over');
  // The dealer rotates when the show is scored, so game.dealer is this hand's non-dealer.
  const nonDealerSeat: TwoHandSeat = game.dealer;
  const dealerSeat: TwoHandSeat = game.dealer === 'top' ? 'bottom' : 'top';
  const seatElements = (seat: TwoHandSeat) =>
    seat === 'top' ? game.handResult?.topHandElements : game.handResult?.bottomHandElements;
  const counting = useHandCounting(
    [
      { key: nonDealerSeat, elements: seatElements(nonDealerSeat) },
      { key: dealerSeat, elements: seatElements(dealerSeat) },
      { key: 'crib', elements: game.handResult?.cribElements },
    ],
    countingActive,
    game.handResult,
  );
  const countLabelFor = (key: string) =>
    counting.current?.sectionKey === key ? (
      <CountLabel label={counting.current.element.label} />
    ) : null;

  useEffect(() => {
    if (game.handResult || game.phase === 'round_over') setShowBoardModal(false);
  }, [game.handResult, game.phase]);

  useEffect(() => {
    if (wheelPending || midpointRewardPendingRef.current || showMidpointReward) return;
    if (game.phase !== 'pegging' || game.winner !== null || !isTwoHandPeggingComplete(game)) return;
    const withLastCard =
      game.pegging.count > 0 ? awardGoTwoHands(game, game.pegging.lastToPlay ?? 'top') : game;
    setGame(withLastCard.phase === 'round_over' ? withLastCard : scoreTwoHandShow(withLastCard));
  }, [game, showMidpointReward, wheelPending]);

  useEffect(() => {
    return () => {
      if (animationRef.current) clearTimeout(animationRef.current);
      if (spotlightRef.current) clearTimeout(spotlightRef.current);
    };
  }, []);

  const toggleSelectCard = (cardId: string) => {
    onTrace('card_selection', { phase: game.phase, cardId, seat: game.discardSeat });
    setSelectedCards((prev) => {
      if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
      if (prev.length >= discardCount) return prev;
      return [...prev, cardId];
    });
  };

  const toggleSortOrder = () => {
    onTrace('sort_hand', { order: handSortOrder === 'suit' ? 'rank' : 'suit' });
    setHandSortOrder((prev) => (prev === 'suit' ? 'rank' : 'suit'));
  };

  const deal = () => {
    onTrace('deal_hand', { handNumber: game.handNumber + 1 });
    setGame((current) => dealTwoHands(current));
    setSelectedCards([]);
    setSwapSelected(null);
  };

  const confirmDiscard = () => {
    const seat = game.discardSeat;
    const cards = game[seat].hand.filter((card) => selectedCards.includes(card.id));
    if (cards.length !== discardCount) return;
    onTrace('discard', { seat, cards: cards.map((card) => card.id) });
    setGame((current) => discardForSeat(current, seat, cards));
    setSelectedCards([]);
  };

  const confirmSwap = () => {
    if (!game.swapSeat) return;
    const seat = game.swapSeat;
    const card = game[seat].hand.find((item) => item.id === swapSelected) ?? null;
    onTrace('swap', { seat, cardId: card?.id ?? null });
    setGame((current) => swapForSeat(current, seat, card));
    setSwapSelected(null);
  };

  const playCard = (seat: TwoHandSeat, card: Card, blackjackValue?: number) => {
    if (game.phase !== 'pegging' || game.winner !== null || activePeggingSeat !== seat) return;
    if (!canPlayPeggingCard(card, game.pegging.count, cardImprovements)) return;
    if (
      blackjackValue === undefined &&
      getPlayablePeggingValues(card, cardImprovements).length > 1
    ) {
      setPendingBlackjackCard(card);
      return;
    }
    onTrace('pegging_choice', { seat, cardId: card.id, count: game.pegging.count });
    setGame((current) => playPeggingCard(current, seat, card, blackjackValue));
  };

  const handlePass = () => {
    if (game.phase !== 'pegging' || game.winner !== null || !activePeggingSeat) return;
    onTrace('pegging_pass', { seat: activePeggingSeat, count: game.pegging.count });
    setGame((current) => {
      const otherSeat: TwoHandSeat = activePeggingSeat === 'top' ? 'bottom' : 'top';
      if (!canSeatPlay(current, otherSeat)) {
        const recipient =
          current.pegging.playedCards[current.pegging.playedCards.length - 1]?.playedBy ??
          otherSeat;
        return resetTwoHandPegging(awardGoTwoHands(current, recipient), recipient);
      }
      return passPegging(current, activePeggingSeat);
    });
  };

  const handleNext = () => {
    if (game.phase === 'round_over') {
      const result: RoundResult = {
        mode,
        roundIndex,
        targetScore: round.targetScore,
        playerWon: !!game.winner,
        playerFinalScore: game.board.totalProgress,
        opponentFinalScore: 0,
        boardId: round.boardId,
        handsUsed: game.handNumber,
        handsLimit: round.handsLimit,
        boardProgress: game.board.totalProgress,
      };
      onTrace('round_complete', result);
      onRoundComplete(result);
      return;
    }

    deal();
  };

  const completeMidpointReward = (card: Card, improvementId: CardImprovementId) => {
    setGame((current) => ({
      ...current,
      cardImprovements: { ...current.cardImprovements, [card.id]: improvementId },
    }));
    onChooseCardImprovement(card, improvementId);
    midpointRewardPendingRef.current = false;
    setShowMidpointReward(false);
  };

  const chooseBlackjackValue = (value: number) => {
    if (pendingBlackjackCard && activePeggingSeat) {
      playCard(activePeggingSeat, pendingBlackjackCard, value);
    }
    setPendingBlackjackCard(null);
  };

  const renderSeat = (seat: TwoHandSeat, title: string, cards: Card[]) => {
    const isDiscardSeat = game.discardSeat === seat;
    const isSwapSeat = game.swapSeat === seat;
    const isActiveSeat = activePeggingSeat === seat;
    const isDealer = game.dealer === seat;
    const seatPassed = seat === 'top' ? game.pegging.topPassed : game.pegging.bottomPassed;
    const seatCanPass =
      game.phase === 'pegging' && game.winner === null && isActiveSeat && !canSeatPlay(game, seat);

    return (
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderMain}>
            <Text style={[styles.sectionLabel, styles.sectionLabelFlex]}>
              {title} {isDealer ? '👑' : ''}
              {game.phase === 'discard' || game.phase === 'peek_starter'
                ? isDiscardSeat
                  ? ` — discard ${discardCount}`
                  : ' — waiting'
                : game.phase === 'swap'
                  ? isSwapSeat
                    ? ' — swap or skip'
                    : ' — ready'
                  : game.phase === 'pegging'
                    ? seatPassed
                      ? ' — Go!'
                      : isActiveSeat
                        ? ` — your turn (${game.pegging.count})`
                        : ' — waiting'
                    : ''}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={
                handSortOrder === 'suit' ? 'Sort hands by suit first' : 'Sort hands by rank first'
              }
              style={styles.sortToggle}
              onPress={toggleSortOrder}
            >
              <Text style={styles.sortToggleText}>{handSortOrder === 'suit' ? '♠️' : '🔢'}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.sectionControls}>
            {seatCanPass && (
              <TouchableOpacity
                accessible
                accessibilityRole="button"
                accessibilityLabel="Go!"
                style={styles.inlineGoBtn}
                onPress={handlePass}
              >
                <Text style={styles.inlineGoBtnText}>Go!</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={[styles.row, styles.handRow]}>
          {cards.map((card) => (
            <CardView
              key={`${seat}-${card.id}`}
              card={card}
              improvement={getCardImprovement(cardImprovements, card)}
              compact={compactHand}
              compactWidth={compactCardWidth}
              countingStep={counting.stepIndex}
              counting={counting.countingIds.has(card.id)}
              selected={selectedCards.includes(card.id) || swapSelected === card.id}
              disabled={
                game.phase === 'discard' || game.phase === 'peek_starter'
                  ? game.discardSeat !== seat
                  : game.phase === 'swap'
                    ? game.swapSeat !== seat
                    : game.phase === 'pegging'
                      ? activePeggingSeat !== seat ||
                        !canPlayPeggingCard(card, game.pegging.count, cardImprovements)
                      : true
              }
              onPress={
                game.phase === 'discard' || game.phase === 'peek_starter'
                  ? game.discardSeat === seat
                    ? () => toggleSelectCard(card.id)
                    : undefined
                  : game.phase === 'swap'
                    ? game.swapSeat === seat
                      ? () => setSwapSelected((prev) => (prev === card.id ? null : card.id))
                      : undefined
                    : game.phase === 'pegging'
                      ? activePeggingSeat === seat
                        ? () => playCard(seat, card)
                        : undefined
                      : undefined
              }
            />
          ))}
        </View>

        {game.handResult &&
        (game.phase === 'show' || game.phase === 'round_over') &&
        (seat === 'top'
          ? game.handResult.topHandBreakdown.length > 0
          : game.handResult.bottomHandBreakdown.length > 0) ? (
          <Text style={styles.handBreakdown}>
            {(seat === 'top'
              ? game.handResult.topHandBreakdown
              : game.handResult.bottomHandBreakdown
            ).join(', ')}
          </Text>
        ) : null}
        {countLabelFor(seat)}
      </View>
    );
  };

  const displayedBoard = boardAnimating ? boardPreview : game.board;

  const resultsVisible =
    !showRoundIntro &&
    !wheelPending &&
    !showMidpointReward &&
    (!!game.handResult || game.phase === 'round_over');
  const resultBox = (
    <View style={styles.resultBox}>
      <Text style={styles.resultTitle}>Hand Results</Text>
      {game.handResult ? (
        <>
          <Text style={styles.resultLine}>Top hand: +{game.handResult.topHand} pts</Text>
          <Text style={styles.resultLine}>Bottom hand: +{game.handResult.bottomHand} pts</Text>
          <Text style={styles.resultLine}>Crib: +{game.handResult.crib} pts</Text>
          <Text style={styles.resultLine}>
            Combined this hand: +{game.handResult.combinedTotal} pts
          </Text>
        </>
      ) : (
        <Text style={styles.resultLine}>
          The round ended during pegging at {game.board.totalProgress}/{round.targetScore}.
        </Text>
      )}

      {game.phase === 'round_over' && (
        <Text style={[styles.winnerText, game.winner ? styles.playerWon : styles.aiWon]}>
          {game.winner
            ? '🎉 Round cleared!'
            : `💀 Out of hands. Finished at ${game.board.totalProgress}/${round.targetScore}.`}
        </Text>
      )}

      {!counting.done && (
        <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={counting.skip}>
          <Text style={styles.btnText}>Skip counting</Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity style={styles.btn} onPress={handleNext}>
        <Text style={styles.btnText}>
          {game.phase === 'round_over' ? 'Continue →' : 'Next Hand →'}
        </Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.handsBadge}>
            <Text style={styles.handsBadgeLabel}>Hands</Text>
            <Text style={styles.handsBadgeValue}>{handsLabel}</Text>
          </View>

          <View style={styles.headerCenter}>
            <Text
              style={styles.roundLabel}
            >{`Twin Hands • Round ${roundIndex + 1} (to ${round.targetScore})`}</Text>
            <Text style={styles.subLabel}>
              {game.board.totalProgress}/{round.targetScore} board progress
            </Text>
          </View>

          <View style={styles.scoreBadge}>
            <Text style={styles.scoreBadgeLabel}>Combined</Text>
            <Text style={styles.scoreBadgeValue}>{combinedScore}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.progressRow}
          onPress={() => {
            setBoardModalManual(true);
            setShowBoardModal(true);
          }}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Open board progress"
          accessibilityHint="Shows the full board and current peg position"
        >
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, (combinedScore / round.targetScore) * 100)}%` },
              ]}
            />
          </View>
          <Text style={styles.progressTarget}>/ {round.targetScore}</Text>
        </TouchableOpacity>

        {abilityTokens.length > 0 && (
          <View style={styles.abilityRow}>
            {abilityTokens.map((token) => (
              <TouchableOpacity
                key={token.id}
                style={styles.abilityToken}
                onPress={() =>
                  setAbilityTooltip({ name: token.name, description: token.description })
                }
                onLongPress={() =>
                  setAbilityTooltip({ name: token.name, description: token.description })
                }
                accessibilityRole="button"
                accessibilityLabel={`${token.name}: ${token.description}${token.id.startsWith('wheel_of_fortune-') && !wheelPending && game.wheelEffect ? ` Current effect: ${game.wheelEffect.name} — ${game.wheelEffect.description}` : ''}`}
                accessibilityHint="Tap or long press to view ability description"
              >
                <Text style={styles.abilityEmoji}>{token.emoji}</Text>
                {token.id.startsWith('wheel_of_fortune-') && !wheelPending && game.wheelEffect && (
                  <Text style={styles.abilityEffect}>
                    {game.wheelEffect.name} — {game.wheelEffect.description}
                  </Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {renderSeat('top', 'Top Hand 🔵', topCards)}

        <View style={styles.middleRow}>
          <View style={styles.starterPanel}>
            <Text style={styles.sectionLabel}>Starter</Text>
            <View style={styles.starterInlineRow}>
              {game.starter ? (
                <CardView
                  card={game.starter}
                  improvement={getCardImprovement(cardImprovements, game.starter)}
                  countingStep={counting.stepIndex}
                  counting={counting.countingIds.has(game.starter.id)}
                  small
                />
              ) : (
                <View style={styles.starterPlaceholder}>
                  <Text style={styles.placeholderText}>?</Text>
                </View>
              )}
              {game.luckyRerollAvailable && game.starter && hasAbility(abilities, 'lucky_cut') && (
                <TouchableOpacity
                  style={styles.smallBtn}
                  onPress={() => setGame((current) => rerollTwoHandStarter(current))}
                >
                  <Text style={styles.smallBtnText}>🎲</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          <View style={styles.cribPanel}>
            <Text style={styles.sectionLabel}>
              Crib {game.dealer === 'top' ? '(Top owns it)' : '(Bottom owns it)'}
            </Text>
            <View style={styles.row}>
              {game.crib.length === 0 ? (
                <Text style={styles.emptyPanelText}>Empty</Text>
              ) : (
                game.crib.map((card) => (
                  <CardView
                    key={`crib-${card.id}`}
                    card={card}
                    improvement={getCardImprovement(cardImprovements, card)}
                    countingStep={counting.stepIndex}
                    counting={counting.countingIds.has(card.id)}
                    small
                    faceDown={game.phase === 'swap' || game.phase === 'pegging'}
                  />
                ))
              )}
            </View>
            {game.handResult?.cribBreakdown.length ? (
              <Text style={styles.handBreakdown}>{game.handResult.cribBreakdown.join(', ')}</Text>
            ) : null}
            {countLabelFor('crib')}
          </View>

          <View style={[styles.logBox, styles.logBoxFlex]}>
            <Text style={styles.sectionLabel}>History</Text>
            {game.peggingLog.length === 0 ? (
              <Text style={styles.emptyPanelText}>No scoring yet.</Text>
            ) : (
              game.peggingLog.slice(-6).map((line, index) => (
                <Text key={index} style={styles.logLine}>
                  {line}
                </Text>
              ))
            )}
          </View>
        </View>

        {game.phase === 'pegging' && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              Pegging Pile — Count {game.pegging.count} • Active:{' '}
              {activePeggingSeat === 'top' ? 'Top' : 'Bottom'}
            </Text>
            <View style={styles.row}>
              {game.pegging.pile.length === 0 ? (
                <Text style={styles.placeholderText}>Empty</Text>
              ) : (
                game.pegging.pile.map((card, index) => (
                  <CardView
                    key={`pile-${card.id}-${index}`}
                    card={card}
                    improvement={getCardImprovement(cardImprovements, card)}
                    small
                  />
                ))
              )}
            </View>
          </View>
        )}

        {renderSeat('bottom', 'Bottom Hand 🟡', bottomCards)}

        <View style={styles.actions}>
          {(game.phase === 'discard' || game.phase === 'peek_starter') && (
            <TouchableOpacity
              style={[styles.btn, selectedCards.length !== discardCount && styles.btnDisabled]}
              disabled={selectedCards.length !== discardCount}
              onPress={confirmDiscard}
            >
              <Text style={styles.btnText}>
                Confirm {game.discardSeat === 'top' ? 'Top' : 'Bottom'} discard (
                {selectedCards.length}/{discardCount})
              </Text>
            </TouchableOpacity>
          )}

          {game.phase === 'swap' && (
            <>
              <TouchableOpacity
                style={[styles.btn, !swapSelected && styles.btnDisabled]}
                disabled={!swapSelected}
                onPress={confirmSwap}
              >
                <Text style={styles.btnText}>
                  Swap {game.swapSeat === 'top' ? 'Top' : 'Bottom'} card
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.btnSecondary]}
                onPress={() => setGame((current) => swapForSeat(current, current.swapSeat!, null))}
              >
                <Text style={styles.btnText}>Skip Swap</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>

      <Modal
        transparent
        animationType="fade"
        visible={
          showRoundIntro || (showBoardModal && !game.handResult && game.phase !== 'round_over')
        }
        onRequestClose={() => {
          if (!showRoundIntro) setShowBoardModal(false);
        }}
      >
        <Pressable
          style={styles.tooltipOverlay}
          onPress={() => {
            if (!showRoundIntro && boardModalManual) setShowBoardModal(false);
          }}
        >
          <View style={styles.boardModalBox}>
            <Text style={styles.boardModalTitle}>
              {showRoundIntro ? 'Round Board Preview' : 'Board Progress'}
            </Text>
            {showRoundIntro && (
              <Text style={styles.boardModalText}>
                Reach {round.targetScore} board progress on this board within {round.handsLimit}{' '}
                hand{round.handsLimit === 1 ? '' : 's'}.
              </Text>
            )}
            <ScrollView style={styles.boardModalScroll}>
              <BoardView board={displayedBoard} targetScore={round.targetScore} />
            </ScrollView>
            {(showRoundIntro || boardModalManual) && (
              <TouchableOpacity
                accessible
                accessibilityRole="button"
                style={styles.boardModalBtn}
                onPress={() => {
                  if (showRoundIntro) {
                    setShowRoundIntro(false);
                  } else {
                    setShowBoardModal(false);
                  }
                }}
              >
                <Text style={styles.boardModalBtnText}>
                  {showRoundIntro ? 'Continue to Play' : 'Close'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </Pressable>
      </Modal>

      {game.wheelEffect && wheelPending && (
        <WheelOfFortune
          handNumber={game.handNumber}
          effect={game.wheelEffect}
          visible={!showRoundIntro}
          onContinue={() => setWheelDismissedHand(game.handNumber)}
        />
      )}

      {resultsVisible && !counting.done && (
        <View pointerEvents="box-none" style={styles.countingResultDock}>
          {resultBox}
        </View>
      )}
      <Modal
        transparent
        animationType="fade"
        visible={resultsVisible && counting.done}
        onRequestClose={() => undefined}
      >
        <View style={styles.resultModalOverlay}>{resultBox}</View>
      </Modal>

      {abilityTooltip && (
        <Modal transparent animationType="fade" onRequestClose={() => setAbilityTooltip(null)}>
          <Pressable style={styles.tooltipOverlay} onPress={() => setAbilityTooltip(null)}>
            <View style={styles.tooltipBox}>
              <Text style={styles.tooltipName}>{abilityTooltip.name}</Text>
              <Text style={styles.tooltipDesc}>{abilityTooltip.description}</Text>
            </View>
          </Pressable>
        </Modal>
      )}
      <Modal
        transparent
        animationType="fade"
        visible={showMidpointReward}
        onRequestClose={() => undefined}
      >
        <View style={styles.rewardModal}>
          <CardImprovementPicker
            cards={midpointRewardCards}
            title="Halfway Reward"
            subtitle="Choose a card and one improvement for the rest of this run."
            onChoose={completeMidpointReward}
          />
        </View>
      </Modal>
      <Modal
        transparent
        animationType="fade"
        visible={pendingBlackjackCard !== null}
        onRequestClose={() => setPendingBlackjackCard(null)}
      >
        <Pressable style={styles.blackjackOverlay}>
          <View style={styles.blackjackBox}>
            <Text style={styles.blackjackTitle}>
              {pendingBlackjackCard &&
                getCardImprovement(cardImprovements, pendingBlackjackCard)?.name}
            </Text>
            <Text style={styles.blackjackDescription}>Choose this card's value for pegging.</Text>
            {(pendingBlackjackCard
              ? getPlayablePeggingValues(pendingBlackjackCard, cardImprovements)
              : []
            ).map((value) => (
              <TouchableOpacity
                key={value}
                style={[styles.btn, game.pegging.count + value > 31 && styles.btnDisabled]}
                disabled={game.pegging.count + value > 31}
                onPress={() => chooseBlackjackValue(value)}
              >
                <Text style={styles.btnText}>Count as {value}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[styles.btn, styles.btnSecondary]}
              onPress={() => setPendingBlackjackCard(null)}
            >
              <Text style={styles.btnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

function cloneBoard(board: BoardState): BoardState {
  return {
    ...board,
    peg: { ...board.peg },
    lastEffects: [...board.lastEffects],
  };
}

const styles = StyleSheet.create({
  rewardModal: {
    flex: 1,
    backgroundColor: '#0d1b2a',
  },
  blackjackOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 24,
  },
  blackjackBox: {
    backgroundColor: '#1a237e',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  blackjackTitle: {
    color: '#FFD700',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 8,
  },
  blackjackDescription: {
    color: '#E3F2FD',
    marginBottom: 12,
  },
  container: {
    flex: 1,
    backgroundColor: '#1B5E20',
  },
  header: {
    backgroundColor: '#1a237e',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  handsBadge: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 88,
  },
  handsBadgeLabel: {
    color: '#90CAF9',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  handsBadgeValue: {
    color: '#fff',
    fontSize: 28,
    fontWeight: '800',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  roundLabel: {
    color: '#90CAF9',
    fontSize: 12,
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  subLabel: {
    color: '#E3F2FD',
    fontSize: 12,
    marginTop: 2,
    textAlign: 'center',
  },
  scoreBadge: {
    alignItems: 'flex-end',
    minWidth: 88,
    marginRight: 44,
  },
  scoreBadgeLabel: {
    color: '#90CAF9',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  scoreBadgeValue: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '800',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#4CAF50',
  },
  progressTarget: {
    color: '#90CAF9',
    fontSize: 14,
    fontWeight: '700',
  },
  abilityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 4,
    marginTop: 8,
  },
  abilityToken: {
    padding: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  abilityEmoji: {
    fontSize: 20,
  },
  abilityEffect: {
    color: '#FFD700',
    fontSize: 12,
    fontWeight: '700',
  },
  scroll: {
    padding: 12,
    paddingBottom: 40,
    gap: 12,
  },
  section: {
    marginBottom: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  sectionHeaderMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionLabelFlex: {
    flexShrink: 1,
  },
  sectionControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionLabel: {
    color: '#A5D6A7',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 1,
    fontWeight: '600',
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  handRow: {
    flexWrap: 'nowrap',
  },
  sortToggle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  sortToggleText: {
    fontSize: 12,
  },
  inlineGoBtn: {
    backgroundColor: '#1565C0',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineGoBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  middleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
    gap: 12,
    marginBottom: 12,
  },
  starterPanel: {
    minWidth: 120,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 10,
    padding: 10,
  },
  cribPanel: {
    minWidth: 190,
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 10,
    padding: 10,
  },
  starterInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  starterPlaceholder: {
    width: 44,
    height: 62,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    margin: 2,
  },
  placeholderText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 24,
  },
  emptyPanelText: {
    color: '#E8F5E9',
    fontSize: 13,
    marginTop: 6,
  },
  logBox: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 10,
    padding: 10,
  },
  logBoxFlex: {
    flex: 1,
    minWidth: 220,
  },
  logLine: {
    color: '#C8E6C9',
    fontSize: 12,
    marginTop: 4,
  },
  smallBtn: {
    backgroundColor: '#F57F17',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    margin: 4,
  },
  smallBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 8,
  },
  btn: {
    backgroundColor: '#2E7D32',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
    flex: 1,
  },
  btnSecondary: {
    backgroundColor: '#1565C0',
  },
  btnDisabled: {
    opacity: 0.4,
  },
  btnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  resultBox: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12,
    padding: 16,
    gap: 6,
    width: '100%',
    maxWidth: 420,
  },
  countingResultDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    padding: 8,
  },
  resultModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  resultTitle: {
    color: '#FFD700',
    fontSize: 18,
    fontWeight: '700',
  },
  resultLine: {
    color: '#E8F5E9',
    fontSize: 14,
  },
  handBreakdown: {
    color: '#A5D6A7',
    fontSize: 11,
    marginTop: 2,
    fontStyle: 'italic',
  },
  winnerText: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginVertical: 8,
  },
  playerWon: {
    color: '#66BB6A',
  },
  aiWon: {
    color: '#EF5350',
  },
  tooltipOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooltipBox: {
    backgroundColor: '#1a237e',
    borderRadius: 10,
    padding: 16,
    marginHorizontal: 32,
    borderWidth: 1,
    borderColor: '#90CAF9',
    maxWidth: 320,
  },
  tooltipName: {
    color: '#FFD700',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 6,
  },
  tooltipDesc: {
    color: '#E3F2FD',
    fontSize: 14,
  },
  boardModalBox: {
    backgroundColor: '#1a237e',
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 20,
    borderWidth: 1,
    borderColor: '#90CAF9',
    maxHeight: '85%',
    gap: 12,
  },
  boardModalTitle: {
    color: '#FFD700',
    fontSize: 18,
    fontWeight: '700',
  },
  boardModalText: {
    color: '#E8F5E9',
    fontSize: 14,
    lineHeight: 20,
  },
  boardModalBtn: {
    alignSelf: 'flex-end',
    backgroundColor: '#2E7D32',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  boardModalBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  boardModalScroll: {
    maxHeight: '100%',
  },
});
