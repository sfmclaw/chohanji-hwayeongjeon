import { OFFICER_MAP } from '../data/officers';
import { getEffectiveStats } from './domesticEngine';
import type {
  DebateCard,
  DebateCardKind,
  DebateState,
  DebateSuit,
  DuelCommand,
  DuelState,
  OfficerProgress,
} from '../types/game';

// =========================================================================
// 코에이식 일기토(單騎接戰) — 5합 무력 수싸움 엔진
// 상성: 강공(heavy) > 방어(guard) > 견제(feint) > 강공(heavy) + 투지 필살 비기(arcane)
// =========================================================================
export function initDuel(
  allyId: string,
  enemyId: string,
  equippedTreasures: Record<string, string> = {},
  officerProgress: Record<string, OfficerProgress> = {},
): DuelState {
  const allyStats = getEffectiveStats(allyId, equippedTreasures, officerProgress);
  const enemyStats = getEffectiveStats(enemyId);
  const allyMaxHp = Math.round(90 + allyStats.war * 0.9);
  const enemyMaxHp = Math.round(90 + enemyStats.war * 0.9);
  const allyOff = OFFICER_MAP[allyId];
  const enemyOff = OFFICER_MAP[enemyId];
  return {
    allyId,
    enemyId,
    round: 1,
    maxRounds: 5,
    allyHp: allyMaxHp,
    allyMaxHp,
    enemyHp: enemyMaxHp,
    enemyMaxHp,
    allySpirit: 40,
    enemySpirit: 30,
    log: [`【일기토 개전】 ${allyOff.name}: "${allyOff.lines.duelStart}"`, `${enemyOff.name}: "${enemyOff.lines.duelStart}"`],
    finished: false,
  };
}

export const DUEL_CMD_LABEL: Record<DuelCommand, string> = {
  heavy: '강공(強攻)',
  guard: '방어(防禦)',
  feint: '견제(牽制)',
  arcane: '필살 비기(秘技)',
};

export function stepDuelRound(
  state: DuelState,
  allyCmd: DuelCommand,
  equippedTreasures: Record<string, string> = {},
  enemyCmdOverride?: DuelCommand,
  rng: () => number = Math.random,
  officerProgress: Record<string, OfficerProgress> = {},
): DuelState {
  if (state.finished) return state;
  const allyStats = getEffectiveStats(state.allyId, equippedTreasures, officerProgress);
  const enemyStats = getEffectiveStats(state.enemyId);
  const allyOff = OFFICER_MAP[state.allyId];
  const enemyOff = OFFICER_MAP[state.enemyId];

  const cmd = allyCmd === 'arcane' && state.allySpirit < 50 ? 'heavy' : allyCmd;
  const enemyChoices: DuelCommand[] = state.enemySpirit >= 50 ? ['heavy', 'guard', 'feint', 'arcane'] : ['heavy', 'guard', 'feint'];
  const enemyCmd = enemyCmdOverride ?? enemyChoices[Math.floor(rng() * enemyChoices.length)];

  const diff = (allyStats.war - enemyStats.war) * 0.35;
  let allyDmgDealt = 0;
  let enemyDmgDealt = 0;
  let nextAllySpirit = state.allySpirit + 25;
  let nextEnemySpirit = state.enemySpirit + 22;
  let outcomeText = '';

  if (cmd === 'arcane') {
    nextAllySpirit = state.allySpirit - 50;
    allyDmgDealt = Math.max(28, Math.round(42 + diff));
    enemyDmgDealt = enemyCmd === 'arcane' ? Math.max(20, Math.round(32 - diff)) : 8;
    outcomeText = `${allyOff.name}의 필살 비기가 작렬!`;
  } else if (enemyCmd === 'arcane') {
    nextEnemySpirit = state.enemySpirit - 50;
    enemyDmgDealt = Math.max(26, Math.round(38 - diff));
    allyDmgDealt = cmd === 'guard' ? 12 : 18;
    outcomeText = `${enemyOff.name}이(가) 비기를 터뜨렸다!`;
  } else if (cmd === enemyCmd) {
    allyDmgDealt = Math.max(12, Math.round(18 + diff * 0.6));
    enemyDmgDealt = Math.max(12, Math.round(18 - diff * 0.6));
    outcomeText = '서로의 병기가 정면으로 부딪쳐 불꽃이 튄다!';
  } else if (
    (cmd === 'heavy' && enemyCmd === 'guard') ||
    (cmd === 'guard' && enemyCmd === 'feint') ||
    (cmd === 'feint' && enemyCmd === 'heavy')
  ) {
    allyDmgDealt = Math.max(22, Math.round(30 + diff));
    enemyDmgDealt = Math.max(4, Math.round(8 - diff * 0.3));
    outcomeText = `${allyOff.name}의 수싸움이 완벽히 적중!`;
  } else {
    enemyDmgDealt = Math.max(20, Math.round(28 - diff));
    allyDmgDealt = Math.max(5, Math.round(9 + diff * 0.3));
    outcomeText = `${enemyOff.name}이(가) 빈틈을 파고들었다!`;
  }

  const nextAllyHp = Math.max(0, state.allyHp - enemyDmgDealt);
  const nextEnemyHp = Math.max(0, state.enemyHp - allyDmgDealt);
  const nextLog = [
    ...state.log,
    `[제${state.round}합] ${DUEL_CMD_LABEL[cmd]} vs ${DUEL_CMD_LABEL[enemyCmd]} — ${outcomeText} (적 -${allyDmgDealt} / 아군 -${enemyDmgDealt})`,
  ];

  let finished = false;
  let winner: DuelState['winner'];
  if (nextEnemyHp <= 0 && nextAllyHp <= 0) {
    finished = true;
    winner = 'draw';
    nextLog.push('양측이 모두 탈진하여 무승부로 갈라섰습니다!');
  } else if (nextEnemyHp <= 0) {
    finished = true;
    winner = 'ally';
    nextLog.push(`승리! ${allyOff.name}이(가) 일기토를 제압했습니다!`);
  } else if (nextAllyHp <= 0) {
    finished = true;
    winner = 'enemy';
    nextLog.push(`패배… ${enemyOff.name}의 기세에 밀려 물러납니다.`);
  } else if (state.round >= state.maxRounds) {
    finished = true;
    winner = nextEnemyHp < nextAllyHp ? 'ally' : nextAllyHp < nextEnemyHp ? 'enemy' : 'draw';
    nextLog.push(
      winner === 'ally'
        ? `5합 판정승! ${allyOff.name}이(가) 우세했습니다!`
        : winner === 'enemy'
          ? `5합 판정패… ${enemyOff.name}이(가) 조금 앞섰습니다.`
          : '5합 호각지세 무승부!',
    );
  }

  return {
    ...state,
    round: finished ? state.round : state.round + 1,
    allyHp: nextAllyHp,
    enemyHp: nextEnemyHp,
    allySpirit: Math.min(100, Math.max(0, nextAllySpirit)),
    enemySpirit: Math.min(100, Math.max(0, nextEnemySpirit)),
    log: nextLog,
    finished,
    winner,
  };
}

// =========================================================================
// 코에이식 설전(舌戰) — 도리·시세·실리 3상성 + 일갈·궤변·진정 특수 패
// =========================================================================
export const SUIT_LABEL: Record<DebateSuit, string> = {
  logic: '도리(道理)',
  momentum: '시세(時勢)',
  benefit: '실리(實利)',
};

export const KIND_LABEL: Record<DebateCardKind, string> = {
  normal: '논점',
  shout: '일갈(一喝)',
  sophistry: '궤변(詭辯)',
  calm: '진정(鎭靜)',
};

function drawDebateHand(rng: () => number): DebateCard[] {
  const suits: DebateSuit[] = ['logic', 'momentum', 'benefit'];
  const cards: DebateCard[] = [];
  for (let i = 0; i < 5; i++) {
    const suit = suits[Math.floor(rng() * suits.length)];
    const strength = (Math.floor(rng() * 3) + 1) as 1 | 2 | 3;
    const roll = rng();
    const kind: DebateCardKind =
      i === 4 && roll < 0.45
        ? 'shout'
        : i === 3 && roll < 0.35
          ? 'sophistry'
          : i === 2 && roll < 0.3
            ? 'calm'
            : 'normal';
    const baseName = `${SUIT_LABEL[suit].slice(0, 2)}·${strength === 3 ? '대' : strength === 2 ? '중' : '소'}`;
    cards.push({
      id: `card_${i}_${suit}_${strength}_${Math.floor(rng() * 9999)}`,
      label: kind === 'normal' ? baseName : `${KIND_LABEL[kind].slice(0, 2)}(${SUIT_LABEL[suit].slice(0, 2)})`,
      suit,
      strength,
      kind,
    });
  }
  return cards;
}

export function initDebate(
  allyId: string,
  enemyId: string,
  purpose: 'diplomacy' | 'battle' | 'prisoner',
  equippedTreasures: Record<string, string> = {},
  rng: () => number = Math.random,
  officerProgress: Record<string, OfficerProgress> = {},
): DebateState {
  const allyStats = getEffectiveStats(allyId, equippedTreasures, officerProgress);
  const enemyStats = getEffectiveStats(enemyId);
  const allyMaxMental = Math.round(70 + allyStats.int * 0.65 + allyStats.pol * 0.3);
  const enemyMaxMental = Math.round(70 + enemyStats.int * 0.65 + enemyStats.pol * 0.3);
  const allyOff = OFFICER_MAP[allyId];
  const enemyOff = OFFICER_MAP[enemyId];
  return {
    allyId,
    enemyId,
    round: 1,
    maxRounds: 5,
    allyMental: allyMaxMental,
    allyMaxMental,
    enemyMental: enemyMaxMental,
    enemyMaxMental,
    allyHand: drawDebateHand(rng),
    purpose,
    log: [`【설전 개시】 ${allyOff.name}: "${allyOff.lines.debateStart}"`, `${enemyOff.name}: "${enemyOff.lines.debateStart}"`],
    finished: false,
  };
}

function suitBeats(a: DebateSuit, b: DebateSuit): boolean {
  return (
    (a === 'logic' && b === 'momentum') ||
    (a === 'momentum' && b === 'benefit') ||
    (a === 'benefit' && b === 'logic')
  );
}

export function stepDebateRound(
  state: DebateState,
  cardIndex: number,
  equippedTreasures: Record<string, string> = {},
  rng: () => number = Math.random,
  officerProgress: Record<string, OfficerProgress> = {},
): DebateState {
  if (state.finished) return state;
  const allyCard = state.allyHand[cardIndex];
  if (!allyCard) return state;

  const suits: DebateSuit[] = ['logic', 'momentum', 'benefit'];
  const enemyCard: DebateCard = {
    id: `enemy_${state.round}`,
    suit: suits[Math.floor(rng() * 3)],
    strength: (Math.floor(rng() * 3) + 1) as 1 | 2 | 3,
    kind: rng() < 0.18 ? 'shout' : 'normal',
    label: '',
  };
  enemyCard.label = `${SUIT_LABEL[enemyCard.suit].slice(0, 2)}·${enemyCard.strength === 3 ? '대' : enemyCard.strength === 2 ? '중' : '소'}`;

  const allyStats = getEffectiveStats(state.allyId, equippedTreasures, officerProgress);
  const enemyStats = getEffectiveStats(state.enemyId);
  const intelDiff = (allyStats.int - enemyStats.int) * 0.35;

  let enemyLoss = 0;
  let allyLoss = 0;
  let nextAllyMental = state.allyMental;
  let msg = '';

  if (allyCard.kind === 'calm') {
    const heal = 22;
    nextAllyMental = Math.min(state.allyMaxMental, nextAllyMental + heal);
    enemyLoss = 8;
    msg = `진정! 심기를 가다듬어 아군 심리 +${heal} 회복!`;
  } else if (allyCard.kind === 'shout') {
    enemyLoss = Math.max(24, Math.round(30 + intelDiff + allyCard.strength * 4));
    msg = '일갈! 상대의 논지를 단숨에 파쇄했습니다!';
  } else {
    const aWinsSuit =
      allyCard.kind === 'sophistry'
        ? suitBeats(enemyCard.suit, allyCard.suit)
        : suitBeats(allyCard.suit, enemyCard.suit);
    const eWinsSuit =
      allyCard.kind === 'sophistry'
        ? suitBeats(allyCard.suit, enemyCard.suit)
        : suitBeats(enemyCard.suit, allyCard.suit);

    if (aWinsSuit) {
      enemyLoss = Math.max(18, Math.round(22 + allyCard.strength * 5 + intelDiff));
      allyLoss = 4;
      msg = allyCard.kind === 'sophistry' ? '궤변으로 상성을 뒤집어 논파!' : '상성 우위로 정통 논파!';
    } else if (eWinsSuit) {
      allyLoss = Math.max(14, Math.round(18 + enemyCard.strength * 4 - intelDiff));
      enemyLoss = 5;
      msg = '상대 논리에 밀려 흔들립니다…';
    } else if (allyCard.strength >= enemyCard.strength) {
      enemyLoss = Math.max(12, Math.round(16 + (allyCard.strength - enemyCard.strength) * 6 + intelDiff));
      allyLoss = 6;
      msg = '동일 계열 논쟁에서 기세로 앞섰습니다!';
    } else {
      allyLoss = Math.max(10, Math.round(14 + (enemyCard.strength - allyCard.strength) * 5 - intelDiff));
      enemyLoss = 7;
      msg = '동일 계열 논쟁에서 다소 밀렸습니다.';
    }
  }

  nextAllyMental = Math.max(0, nextAllyMental - allyLoss);
  const nextEnemyMental = Math.max(0, state.enemyMental - enemyLoss);
  const nextLog = [
    ...state.log,
    `[제${state.round}합] ${allyCard.label} vs ${enemyCard.label} — ${msg} (적 -${enemyLoss} / 아군 -${allyLoss})`,
  ];

  let finished = false;
  let winner: DebateState['winner'];
  if (nextEnemyMental <= 0) {
    finished = true;
    winner = 'ally';
    nextLog.push(`설전 완승! ${OFFICER_MAP[state.allyId].name}이(가) 천하의 명분을 세웠습니다!`);
  } else if (nextAllyMental <= 0) {
    finished = true;
    winner = 'enemy';
    nextLog.push(`설전 패배… ${OFFICER_MAP[state.enemyId].name}의 변설을 꺾지 못했습니다.`);
  } else if (state.round >= state.maxRounds) {
    finished = true;
    winner = nextEnemyMental < nextAllyMental ? 'ally' : nextAllyMental < nextEnemyMental ? 'enemy' : 'draw';
    nextLog.push(winner === 'ally' ? '5합 설전 판정승!' : winner === 'enemy' ? '5합 설전 판정패…' : '5합 무승부!');
  }

  return {
    ...state,
    round: finished ? state.round : state.round + 1,
    allyMental: nextAllyMental,
    enemyMental: nextEnemyMental,
    allyHand: drawDebateHand(rng),
    enemyCard,
    log: nextLog,
    finished,
    winner,
  };
}
