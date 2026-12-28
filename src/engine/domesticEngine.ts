import { ALL_OFFICERS, OFFICER_MAP } from '../data/officers';
import { TREASURE_MAP } from '../data/treasures';
import type {
  BondState,
  DifficultyId,
  DomesticState,
  GameState,
  KoeiStats,
  PlayableFactionId,
} from '../types/game';

export const BOND_LEVEL_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: '지면(知面)',
  2: '막역(莫逆)',
  3: '신뢰(信賴)',
  4: '천명지교(天命之交)',
};

export function getEffectiveStats(
  officerId: string,
  equippedTreasures: Record<string, string> = {},
): KoeiStats {
  const officer = OFFICER_MAP[officerId];
  if (!officer) {
    return { ldr: 50, war: 50, int: 50, pol: 50, cha: 50 };
  }
  const base = { ...officer.stats };
  const tId = equippedTreasures[officerId];
  const treasure = tId ? TREASURE_MAP[tId] : undefined;
  if (treasure) {
    if (treasure.bonus.ldr) base.ldr = Math.min(115, base.ldr + treasure.bonus.ldr);
    if (treasure.bonus.war) base.war = Math.min(115, base.war + treasure.bonus.war);
    if (treasure.bonus.int) base.int = Math.min(115, base.int + treasure.bonus.int);
    if (treasure.bonus.pol) base.pol = Math.min(115, base.pol + treasure.bonus.pol);
    if (treasure.bonus.cha) base.cha = Math.min(115, base.cha + treasure.bonus.cha);
  }
  return base;
}

export function getBondLevel(points: number): 1 | 2 | 3 | 4 {
  if (points >= 90) return 4;
  if (points >= 60) return 3;
  if (points >= 30) return 2;
  return 1;
}

export function getBondAssistRate(level: 1 | 2 | 3 | 4): number {
  if (level >= 4) return 0.4;
  if (level === 3) return 0.28;
  if (level === 2) return 0.18;
  return 0;
}

export function addBondPoints(
  bonds: Record<string, BondState>,
  officerId: string,
  delta: number,
): Record<string, BondState> {
  const prev = bonds[officerId] ?? { officerId, points: 10, level: 1, conversationsDone: 0 };
  const nextPoints = Math.max(0, Math.min(100, prev.points + delta));
  return {
    ...bonds,
    [officerId]: {
      officerId,
      points: nextPoints,
      level: getBondLevel(nextPoints),
      conversationsDone: prev.conversationsDone + 1,
    },
  };
}

export function createInitialGameState(
  faction: PlayableFactionId,
  difficulty: DifficultyId = 'koei',
): GameState {
  const initialOfficers = ALL_OFFICERS.filter((o) => o.faction === faction);
  const recruitedIds = initialOfficers.map((o) => o.id);

  // 각 진영 소속 전용 보물 기본 보유 및 장착
  const ownedTreasureIds: string[] = [];
  const equippedTreasures: Record<string, string> = {};
  for (const off of initialOfficers) {
    if (off.treasureId && TREASURE_MAP[off.treasureId]) {
      if (!ownedTreasureIds.includes(off.treasureId)) {
        ownedTreasureIds.push(off.treasureId);
      }
      equippedTreasures[off.id] = off.treasureId;
    }
  }

  const bonds: Record<string, BondState> = {};
  for (const off of ALL_OFFICERS) {
    const startPts = off.faction === faction ? 18 : 5;
    bonds[off.id] = {
      officerId: off.id,
      points: startPts,
      level: getBondLevel(startPts),
      conversationsDone: 0,
    };
  }

  const domestic: DomesticState = {
    gold: difficulty === 'story' ? 1200 : difficulty === 'koei' ? 900 : 720,
    food: difficulty === 'story' ? 1600 : difficulty === 'koei' ? 1200 : 950,
    reserveTroops: difficulty === 'story' ? 2800 : difficulty === 'koei' ? 2200 : 1800,
    commerce: 48,
    agriculture: 50,
    order: 62,
    training: 55,
    actionPoints: 4,
    maxActionPoints: 4,
  };

  return {
    faction,
    difficulty,
    chapter: 1,
    phase: 'council',
    domestic,
    recruitedIds,
    ownedTreasureIds,
    equippedTreasures,
    bonds,
    clearedChapters: [],
    enemyMoralePenaltyNext: 0,
    diplomacyDoneChapter: [],
    tacticalLog: [
      faction === 'chu'
        ? '기원전 206년, 서초 패왕군이 함양과 홍문연의 주도권을 쥐기 위해 정청을 열었습니다.'
        : '기원전 206년, 한 천명군이 패상에서 백성의 민심을 모아 새 제국의 기틀을 다집니다.',
    ],
  };
}

export type DomesticCommandId = 'commerce' | 'agriculture' | 'recruit' | 'order';

export interface DomesticResult {
  nextState: GameState;
  message: string;
}

export function executeDomesticCommand(
  state: GameState,
  command: DomesticCommandId,
  officerId: string,
): DomesticResult {
  if (state.domestic.actionPoints <= 0) {
    return { nextState: state, message: '남은 명령서(AP)가 없습니다. 출진하거나 다음 장을 진행하세요.' };
  }
  const officer = OFFICER_MAP[officerId];
  const stats = getEffectiveStats(officerId, state.equippedTreasures);
  const sealOwned = state.ownedTreasureIds.includes('imperial_seal');
  const ledgerOwned = state.ownedTreasureIds.includes('cinnabar_ledger');
  const xiaoheBonus = officerId === 'xiaohe' ? 1.3 : 1;
  const lvzhiBonus = officerId === 'lvzhi' && (command === 'commerce' || command === 'order') ? 1.25 : 1;
  const sealMult = sealOwned ? 1.15 : 1;
  const nextDomestic = { ...state.domestic, actionPoints: state.domestic.actionPoints - 1 };

  let message = '';
  if (command === 'commerce') {
    const merchantMult = officerId === 'baqinger' ? 1.25 : officerId === 'huanchuji' ? 1.22 : 1;
    const ledgerMult = ledgerOwned ? 1.12 : 1;
    const goldGain = Math.floor((120 + stats.pol * 2.4) * sealMult * merchantMult * ledgerMult * xiaoheBonus * lvzhiBonus);
    nextDomestic.gold += goldGain;
    nextDomestic.commerce = Math.min(100, nextDomestic.commerce + Math.round(6 + stats.pol * 0.08));
    message = `${officer?.name ?? officerId}이(가) 상업을 개발해 군자금 +${goldGain}냥을 확보했습니다.`;
  } else if (command === 'agriculture') {
    const farmMult = officerId === 'boji' ? 1.2 : 1;
    const foodGain = Math.floor((180 + stats.pol * 2.8) * sealMult * farmMult * xiaoheBonus);
    nextDomestic.food += foodGain;
    nextDomestic.agriculture = Math.min(100, nextDomestic.agriculture + Math.round(7 + stats.pol * 0.08));
    message = `${officer?.name ?? officerId}이(가) 둔전을 개간해 군량 +${foodGain}석을 비축했습니다.`;
  } else if (command === 'recruit') {
    const troopGain = Math.floor((250 + stats.cha * 3.5) * sealMult);
    nextDomestic.reserveTroops += troopGain;
    nextDomestic.training = Math.min(100, nextDomestic.training + Math.round(8 + stats.ldr * 0.07));
    message = `${officer?.name ?? officerId}의 명망으로 예비병 +${troopGain}명 징병 · 훈련도가 상승했습니다.`;
  } else {
    const orderGain = Math.round((8 + stats.cha * 0.1 + stats.pol * 0.08) * sealMult * lvzhiBonus);
    nextDomestic.order = Math.min(100, nextDomestic.order + orderGain);
    nextDomestic.gold += 80;
    message = `${officer?.name ?? officerId}이(가) 치안을 순찰해 민심 +${orderGain} · 세수 +80냥을 거두었습니다.`;
  }

  return {
    nextState: {
      ...state,
      domestic: nextDomestic,
      tacticalLog: [message, ...state.tacticalLog].slice(0, 12),
    },
    message,
  };
}

export function equipTreasure(
  state: GameState,
  officerId: string,
  treasureId: string,
): GameState {
  if (!state.ownedTreasureIds.includes(treasureId)) return state;
  const nextEquipped = { ...state.equippedTreasures };
  // 다른 무장이 이미 착용 중이면 해제 후 이전
  for (const [owner, tid] of Object.entries(nextEquipped)) {
    if (tid === treasureId) delete nextEquipped[owner];
  }
  nextEquipped[officerId] = treasureId;
  const t = TREASURE_MAP[treasureId];
  const o = OFFICER_MAP[officerId];
  return {
    ...state,
    equippedTreasures: nextEquipped,
    tacticalLog: [
      `${o?.name ?? officerId}에게 명보물 「${t?.name ?? treasureId}」을(를) 하사했습니다.`,
      ...state.tacticalLog,
    ].slice(0, 12),
  };
}
