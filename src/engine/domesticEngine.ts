import { getStageByChapter } from '../data/campaigns';
import { GARRISON_DEFS, GARRISON_MAP, getGarrisonName } from '../data/garrisons';
import { ALL_OFFICERS, OFFICER_MAP } from '../data/officers';
import {
  CLASS_PROMOTION_COSTS,
  CONSUMABLE_MAP,
  COURT_RANK_MAP,
  DUAL_SKILL_MAP,
  EQUIPMENT_MAP,
  FORGE_COSTS,
  getClassTierDef,
  getNextCourtRank,
  MAX_FORGE_LEVEL,
  WAR_DOCTRINE_MAP,
} from '../data/progression';
import { TREASURE_MAP } from '../data/treasures';
import type {
  BondState,
  ConsumableId,
  CouncilReportBanner,
  DifficultyId,
  DomesticState,
  GameState,
  GarrisonId,
  KoeiStats,
  OfficerProgress,
  PlayableFactionId,
  WarDoctrineId,
} from '../types/game';

export const BOND_LEVEL_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: '지면(知面)',
  2: '막역(莫逆)',
  3: '신뢰(信賴)',
  4: '천명지교(天命之交)',
};

export function computeMaxTroops(
  officerId: string,
  progress: Pick<OfficerProgress, 'level' | 'rankId' | 'classTier' | 'equipment' | 'armorForge'>,
  training = 55,
): number {
  const off = OFFICER_MAP[officerId];
  if (!off) return 3500;
  const rank = COURT_RANK_MAP[progress.rankId] ?? COURT_RANK_MAP.sima;
  const tierDef = getClassTierDef(off.unitClass, progress.classTier);
  const armorItem = progress.equipment.armor ? EQUIPMENT_MAP[progress.equipment.armor] : undefined;
  const base =
    rank.maxTroops +
    Math.round(off.stats.ldr * 6) +
    (progress.level - 1) * 110 +
    (armorItem?.troopBonus ?? 0) +
    progress.armorForge * 220 +
    tierDef.troopBonus +
    Math.round((training - 50) * 8);
  return Math.max(2500, Math.min(15000, base));
}

export function createDefaultOfficerProgress(officerId: string, training = 55): OfficerProgress {
  const draft: OfficerProgress = {
    officerId,
    level: 1,
    exp: 0,
    rankId: 'sima',
    classTier: 1,
    troops: 3500,
    maxTroops: 3500,
    equipment: {},
    weaponForge: 0,
    armorForge: 0,
  };
  const maxTroops = computeMaxTroops(officerId, draft, training);
  return { ...draft, troops: maxTroops, maxTroops };
}

export function createAllInitialProgress(training = 55): Record<string, OfficerProgress> {
  const map: Record<string, OfficerProgress> = {};
  for (const off of ALL_OFFICERS) {
    map[off.id] = createDefaultOfficerProgress(off.id, training);
  }
  return map;
}

export function getMountMoveBonus(progress?: OfficerProgress): number {
  if (!progress?.equipment.mount) return 0;
  return EQUIPMENT_MAP[progress.equipment.mount]?.moveBonus ?? 0;
}

export function getEffectiveStats(
  officerId: string,
  equippedTreasures: Record<string, string> = {},
  officerProgressMap: Record<string, OfficerProgress> = {},
  metaBonus?: { allStat?: number; ldrCha?: number },
): KoeiStats {
  const officer = OFFICER_MAP[officerId];
  if (!officer) {
    return { ldr: 50, war: 50, int: 50, pol: 50, cha: 50 };
  }
  const base = { ...officer.stats };

  // 전용 명보물 보너스
  const tId = equippedTreasures[officerId];
  const treasure = tId ? TREASURE_MAP[tId] : undefined;
  if (treasure) {
    if (treasure.bonus.ldr) base.ldr += treasure.bonus.ldr;
    if (treasure.bonus.war) base.war += treasure.bonus.war;
    if (treasure.bonus.int) base.int += treasure.bonus.int;
    if (treasure.bonus.pol) base.pol += treasure.bonus.pol;
    if (treasure.bonus.cha) base.cha += treasure.bonus.cha;
  }

  // 레벨 · 관직 · 대장간 장비 · 단조 보너스
  const prog = officerProgressMap[officerId];
  if (prog) {
    const lvBonus = Math.floor((prog.level - 1) * 0.8);
    base.ldr += lvBonus;
    base.war += lvBonus;
    base.int += lvBonus;
    base.pol += Math.floor((prog.level - 1) * 0.5);
    base.cha += Math.floor((prog.level - 1) * 0.5);

    const rank = COURT_RANK_MAP[prog.rankId];
    if (rank?.bonus) {
      if (rank.bonus.ldr) base.ldr += rank.bonus.ldr;
      if (rank.bonus.war) base.war += rank.bonus.war;
      if (rank.bonus.int) base.int += rank.bonus.int;
    }

    (['weapon', 'armor', 'mount'] as const).forEach((slot) => {
      const eqId = prog.equipment[slot];
      const eq = eqId ? EQUIPMENT_MAP[eqId] : undefined;
      if (!eq) return;
      if (eq.bonus.ldr) base.ldr += eq.bonus.ldr;
      if (eq.bonus.war) base.war += eq.bonus.war;
      if (eq.bonus.int) base.int += eq.bonus.int;
      if (eq.bonus.pol) base.pol += eq.bonus.pol;
      if (eq.bonus.cha) base.cha += eq.bonus.cha;
    });

    if (prog.weaponForge > 0) {
      base.war += prog.weaponForge * 3;
      base.int += prog.weaponForge * 2;
    }
    if (prog.armorForge > 0) {
      base.ldr += prog.armorForge * 3;
    }
  }

  if (metaBonus?.allStat) {
    base.ldr += metaBonus.allStat;
    base.war += metaBonus.allStat;
    base.int += metaBonus.allStat;
    base.pol += metaBonus.allStat;
    base.cha += metaBonus.allStat;
  }
  if (metaBonus?.ldrCha) {
    base.ldr += metaBonus.ldrCha;
    base.cha += metaBonus.ldrCha;
  }

  return {
    ldr: Math.min(130, base.ldr),
    war: Math.min(130, base.war),
    int: Math.min(130, base.int),
    pol: Math.min(130, base.pol),
    cha: Math.min(130, base.cha),
  };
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

  // 각 진영 소속 전용 명보물 기본 보유 및 장착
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
    gold: difficulty === 'story' ? 1800 : difficulty === 'koei' ? 1350 : 1000,
    food: difficulty === 'story' ? 2600 : difficulty === 'koei' ? 2000 : 1550,
    reserveTroops: difficulty === 'story' ? 5500 : difficulty === 'koei' ? 4200 : 3000,
    commerce: 48,
    agriculture: 50,
    order: 62,
    training: 55,
    actionPoints: 4,
    maxActionPoints: 4,
  };

  const stage1 = getStageByChapter(1);
  const initialDeploy = (faction === 'chu' ? stage1.chuAllies : stage1.hanAllies)
    .map((a) => a.officerId)
    .filter((id) => recruitedIds.includes(id));

  const officerProgress = createAllInitialProgress(domestic.training);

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
        ? '기원전 206년, 서초 패왕군이 함양 군막 본영을 열었습니다. 출진 편성과 대장간 정비 후 출진하십시오.'
        : '기원전 206년, 한 천명군이 패상 군막 본영을 열었습니다. 군량을 비축하고 정예 여걸들을 육성하십시오.',
    ],
    officerProgress,
    equipmentStock: { wpn_iron_blade: 1, arm_leather: 1 },
    consumables: {
      herb_pack: 2,
      clear_pill: 1,
      fire_oil: 1,
      field_ration: 1,
      promotion_seal: 1,
    },
    captives: [],
    deployRoster: initialDeploy.length > 0 ? initialDeploy : recruitedIds.slice(0, 7),
    swornDualIds: [],
    fastCombat: false,
    warDoctrine: 'vanguard_rush',
  };
}

export function sanitizeGarrisonAssignments(
  assignments: Partial<Record<GarrisonId, string>> | undefined,
  recruitedIds: string[],
  deployRoster: string[],
): Partial<Record<GarrisonId, string>> {
  const next: Partial<Record<GarrisonId, string>> = {};
  if (!assignments) return next;
  const used = new Set<string>();
  for (const def of GARRISON_DEFS) {
    const oid = assignments[def.id];
    if (!oid) continue;
    if (!OFFICER_MAP[oid]) continue;
    if (!recruitedIds.includes(oid)) continue;
    if (deployRoster.includes(oid)) continue;
    if (used.has(oid)) continue;
    next[def.id] = oid;
    used.add(oid);
  }
  return next;
}

/**
 * 구버전(v1) 세이브 안전 마이그레이션
 */
export function ensureGameStateV2(raw: Partial<GameState> & Pick<GameState, 'faction'>): GameState {
  const base = createInitialGameState(raw.faction, raw.difficulty ?? 'koei');
  const training = raw.domestic?.training ?? base.domestic.training;
  const mergedProgress = createAllInitialProgress(training);
  if (raw.officerProgress) {
    for (const [id, p] of Object.entries(raw.officerProgress)) {
      const def = mergedProgress[id] ?? createDefaultOfficerProgress(id, training);
      mergedProgress[id] = {
        ...def,
        ...p,
        equipment: p.equipment ?? {},
      };
      mergedProgress[id].maxTroops = computeMaxTroops(id, mergedProgress[id], training);
      mergedProgress[id].troops = Math.min(mergedProgress[id].maxTroops, Math.max(0, mergedProgress[id].troops));
    }
  }
  const recruitedIds = raw.recruitedIds ?? base.recruitedIds;
  const deployRoster =
    raw.deployRoster && raw.deployRoster.length > 0
      ? raw.deployRoster.filter((id) => recruitedIds.includes(id))
      : base.deployRoster.filter((id) => recruitedIds.includes(id));
  const safeDeploy = deployRoster.length > 0 ? deployRoster : recruitedIds.slice(0, 7);

  return {
    ...base,
    ...raw,
    domestic: { ...base.domestic, ...(raw.domestic ?? {}) },
    bonds: { ...base.bonds, ...(raw.bonds ?? {}) },
    officerProgress: mergedProgress,
    equipmentStock: raw.equipmentStock ?? base.equipmentStock,
    consumables: { ...base.consumables, ...(raw.consumables ?? {}) },
    captives: raw.captives ?? [],
    deployRoster: safeDeploy,
    swornDualIds: raw.swornDualIds ?? [],
    fastCombat: raw.fastCombat ?? false,
    warDoctrine: raw.warDoctrine ?? 'vanguard_rush',
    garrisonAssignments: sanitizeGarrisonAssignments(raw.garrisonAssignments, recruitedIds, safeDeploy),
    ngPlusCycle: raw.ngPlusCycle ?? 0,
    codexStatBonus: raw.codexStatBonus ?? 0,
    codexLeadChaBonus: raw.codexLeadChaBonus ?? 0,
  };
}

export type DomesticCommandId = 'commerce' | 'agriculture' | 'recruit' | 'order';

export interface DomesticBonuses {
  chapterTaxGold: number;
  shopDiscountPct: number;
  chapterHarvestFood: number;
  marchingFoodSavePct: number;
  moraleBonus: number;
  spiritBonus: number;
  chapterVolunteerTroops: number;
  trainingTroopBonus: number;
}

/**
 * 상업·개간·민심·훈련 수치가 실제 경제/전장에 미치는 실효 보너스 집계
 * 초기 commerce: 48일 때 shopDiscountPct는 0%로 기존 가격·테스트와 100% 호환
 */
export function computeDomesticBonuses(domestic: DomesticState): DomesticBonuses {
  return {
    chapterTaxGold: Math.round(domestic.commerce * 4.5),
    shopDiscountPct: domestic.commerce >= 90 ? 10 : domestic.commerce >= 70 ? 5 : 0,
    chapterHarvestFood: Math.round(domestic.agriculture * 7),
    marchingFoodSavePct: Math.min(20, Math.max(0, Math.floor((domestic.agriculture - 50) * 0.4))),
    moraleBonus: Math.max(0, Math.round((domestic.order - 55) * 0.32)),
    spiritBonus: domestic.order >= 85 ? 10 : domestic.order >= 70 ? 5 : 0,
    chapterVolunteerTroops: Math.round(domestic.order * 11),
    trainingTroopBonus: Math.round((domestic.training - 50) * 8),
  };
}

export function getDiscountedPrice(
  basePrice: number,
  commerce: number,
  extraDiscountPct = 0,
): number {
  const commercePct = commerce >= 90 ? 10 : commerce >= 70 ? 5 : 0;
  const pct = Math.min(20, Math.max(0, commercePct + extraDiscountPct));
  if (pct <= 0) return basePrice;
  return Math.max(10, Math.round((basePrice * (100 - pct)) / 100));
}

export interface DomesticPreview {
  command: DomesticCommandId;
  officerId: string;
  goldGain: number;
  foodGain: number;
  reserveTroopGain: number;
  statDelta: number;
  statLabel: string;
  aptitudeLabel?: string;
  greatSuccessChance: number; // 0.08 ~ 0.45
  score: number;
}

export interface DomesticResult {
  nextState: GameState;
  message: string;
}

function appendLog(state: GameState, message: string): string[] {
  return [message, ...state.tacticalLog].slice(0, 16);
}

function makeReport(speakerId: string, title: string, detail: string, isGreatSuccess = false): CouncilReportBanner {
  return {
    speakerId,
    title,
    detail,
    isGreatSuccess,
    timestamp: Date.now(),
  };
}

export function previewDomesticCommand(
  state: GameState,
  command: DomesticCommandId,
  officerId: string,
): DomesticPreview {
  const stats = getEffectiveStats(officerId, state.equippedTreasures, state.officerProgress);
  const sealOwned = state.ownedTreasureIds.includes('imperial_seal');
  const ledgerOwned = state.ownedTreasureIds.includes('cinnabar_ledger');
  const xiaoheBonus = officerId === 'xiaohe' ? 1.3 : 1;
  const lvzhiBonus = officerId === 'lvzhi' && (command === 'commerce' || command === 'order') ? 1.25 : 1;
  const sealMult = sealOwned ? 1.15 : 1;

  let aptitudeLabel: string | undefined;
  if (officerId === 'xiaohe') aptitudeLabel = '소하 국사무쌍 ×1.30';
  else if (officerId === 'lvzhi' && (command === 'commerce' || command === 'order')) {
    aptitudeLabel = '여치 황실내정 ×1.25';
  } else if (command === 'commerce' && officerId === 'baqinger') {
    aptitudeLabel = '파청아 단사상단 ×1.25';
  } else if (command === 'commerce' && officerId === 'huanchuji') {
    aptitudeLabel = '환초희 재무수완 ×1.22';
  } else if (command === 'agriculture' && officerId === 'boji') {
    aptitudeLabel = '박희 둔전특화 ×1.20';
  } else if (sealOwned) {
    aptitudeLabel = '전국옥새 위광 ×1.15';
  }

  const keyStat =
    command === 'commerce' || command === 'agriculture'
      ? stats.pol
      : command === 'recruit'
        ? Math.round(stats.cha * 0.65 + stats.ldr * 0.35)
        : Math.round(stats.cha * 0.5 + stats.pol * 0.5);
  const greatSuccessChance = Math.min(0.45, Math.max(0.08, 0.08 + Math.max(0, keyStat - 55) * 0.008));

  if (command === 'commerce') {
    const merchantMult = officerId === 'baqinger' ? 1.25 : officerId === 'huanchuji' ? 1.22 : 1;
    const ledgerMult = ledgerOwned ? 1.12 : 1;
    const goldGain = Math.floor((140 + stats.pol * 2.8) * sealMult * merchantMult * ledgerMult * xiaoheBonus * lvzhiBonus);
    const statDelta = Math.round(6 + stats.pol * 0.08);
    return {
      command,
      officerId,
      goldGain,
      foodGain: 0,
      reserveTroopGain: 0,
      statDelta,
      statLabel: `상업 +${statDelta}`,
      aptitudeLabel,
      greatSuccessChance,
      score: goldGain + statDelta * 12,
    };
  }

  if (command === 'agriculture') {
    const farmMult = officerId === 'boji' ? 1.2 : 1;
    const foodGain = Math.floor((240 + stats.pol * 3.5) * sealMult * farmMult * xiaoheBonus);
    const statDelta = Math.round(7 + stats.pol * 0.08);
    return {
      command,
      officerId,
      goldGain: 0,
      foodGain,
      reserveTroopGain: 0,
      statDelta,
      statLabel: `개간 +${statDelta}`,
      aptitudeLabel,
      greatSuccessChance,
      score: foodGain + statDelta * 14,
    };
  }

  if (command === 'recruit') {
    const reserveTroopGain = Math.floor((900 + stats.cha * 9.5) * sealMult);
    const statDelta = Math.round(7 + stats.ldr * 0.06);
    return {
      command,
      officerId,
      goldGain: 0,
      foodGain: 0,
      reserveTroopGain,
      statDelta,
      statLabel: `훈련 +${statDelta}`,
      aptitudeLabel,
      greatSuccessChance,
      score: reserveTroopGain + statDelta * 25,
    };
  }

  const orderGain = Math.round((8 + stats.cha * 0.1 + stats.pol * 0.08) * sealMult * lvzhiBonus);
  const goldGain = Math.floor((115 + stats.pol * 1.1 + stats.cha * 0.8) * sealMult * lvzhiBonus);
  const reserveTroopGain = Math.floor(200 + stats.cha * 3.2);
  return {
    command,
    officerId,
    goldGain,
    foodGain: 0,
    reserveTroopGain,
    statDelta: orderGain,
    statLabel: `민심 +${orderGain}`,
    aptitudeLabel,
    greatSuccessChance,
    score: orderGain * 28 + goldGain * 1.5 + reserveTroopGain * 0.4,
  };
}

export function recommendDomesticOfficers(
  state: GameState,
  command: DomesticCommandId,
): DomesticPreview[] {
  return state.recruitedIds
    .filter((id) => Boolean(OFFICER_MAP[id]))
    .map((id) => previewDomesticCommand(state, command, id))
    .sort((a, b) => b.score - a.score);
}

export function executeDomesticCommand(
  state: GameState,
  command: DomesticCommandId,
  officerId: string,
  rng: () => number = Math.random,
): DomesticResult {
  if (state.domestic.actionPoints <= 0) {
    return { nextState: state, message: '남은 명령서(AP)가 없습니다. 군막 정비 후 출진하십시오.' };
  }
  const officer = OFFICER_MAP[officerId];
  const preview = previewDomesticCommand(state, command, officerId);
  const isGreatSuccess = rng() < preview.greatSuccessChance;
  const mult = isGreatSuccess ? 1.45 : 1;
  const nextDomestic = { ...state.domestic, actionPoints: state.domestic.actionPoints - 1 };

  const goldGain = Math.round(preview.goldGain * mult);
  const foodGain = Math.round(preview.foodGain * mult);
  const troopGain = Math.round(preview.reserveTroopGain * mult);
  const statDelta = Math.round(preview.statDelta * mult);

  const tag = isGreatSuccess ? '【회심의 대성공! ×1.45】 ' : '';
  let title = '';
  let message = '';

  if (command === 'commerce') {
    nextDomestic.gold += goldGain;
    nextDomestic.commerce = Math.min(100, nextDomestic.commerce + statDelta);
    title = isGreatSuccess ? '상업 진흥 · 대성공!' : '상업 진흥 보고';
    message = `${tag}${officer?.name ?? officerId}이(가) 상업을 진흥해 군자금 +${goldGain.toLocaleString()}냥을 확보했습니다. (상업 ${nextDomestic.commerce})`;
  } else if (command === 'agriculture') {
    nextDomestic.food += foodGain;
    nextDomestic.agriculture = Math.min(100, nextDomestic.agriculture + statDelta);
    title = isGreatSuccess ? '둔전 개간 · 대성공!' : '둔전 개간 보고';
    message = `${tag}${officer?.name ?? officerId}이(가) 둔전을 개간해 군량 +${foodGain.toLocaleString()}석을 비축했습니다. (개간 ${nextDomestic.agriculture})`;
  } else if (command === 'recruit') {
    nextDomestic.reserveTroops += troopGain;
    nextDomestic.training = Math.min(100, nextDomestic.training + statDelta);
    title = isGreatSuccess ? '모병·훈련 · 대성공!' : '모병·훈련 보고';
    message = `${tag}${officer?.name ?? officerId}의 명망으로 예비병 +${troopGain.toLocaleString()}명 징병 · 훈련도 +${statDelta} 상승.`;
  } else {
    nextDomestic.order = Math.min(100, nextDomestic.order + statDelta);
    nextDomestic.gold += goldGain;
    nextDomestic.reserveTroops += troopGain;
    title = isGreatSuccess ? '치안 순찰 · 대성공!' : '치안 순찰 보고';
    message = `${tag}${officer?.name ?? officerId}이(가) 치안을 순찰해 민심 +${statDelta} · 세수 +${goldGain.toLocaleString()}냥 · 의용 예비병 +${troopGain.toLocaleString()}명을 거두었습니다.`;
  }

  return {
    nextState: {
      ...state,
      domestic: nextDomestic,
      lastCouncilReport: makeReport(officerId, title, message, isGreatSuccess),
      tacticalLog: appendLog(state, message),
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
  for (const [owner, tid] of Object.entries(nextEquipped)) {
    if (tid === treasureId) delete nextEquipped[owner];
  }
  nextEquipped[officerId] = treasureId;
  const t = TREASURE_MAP[treasureId];
  const o = OFFICER_MAP[officerId];
  return {
    ...state,
    equippedTreasures: nextEquipped,
    tacticalLog: appendLog(state, `${o?.name ?? officerId}에게 명보물 「${t?.name ?? treasureId}」을(를) 하사했습니다.`),
  };
}

/**
 * 자유 출진 슬롯 편성 토글 (최소 1인 유지)
 */
export function toggleDeployOfficer(state: GameState, officerId: string, maxSlots = 7): DomesticResult {
  if (!state.recruitedIds.includes(officerId)) {
    return { nextState: state, message: '아직 휘하에 합류하지 않은 무장입니다.' };
  }
  const offName = OFFICER_MAP[officerId]?.name ?? officerId;
  const exists = state.deployRoster.includes(officerId);
  if (exists) {
    if (state.deployRoster.length <= 1) {
      return { nextState: state, message: '최소 1개 부대는 출진 편성에 남아야 합니다.' };
    }
    const nextRoster = state.deployRoster.filter((id) => id !== officerId);
    const msg = `${offName} 부대를 출진 명단에서 대기 편성으로 돌렸습니다.`;
    return { nextState: { ...state, deployRoster: nextRoster, tacticalLog: appendLog(state, msg) }, message: msg };
  }
  if (state.deployRoster.length >= maxSlots) {
    return { nextState: state, message: `출진 슬롯이 가득 찼습니다. (최대 ${maxSlots}부대)` };
  }
  const nextRoster = [...state.deployRoster, officerId];
  const nextGarrisons = sanitizeGarrisonAssignments(state.garrisonAssignments, state.recruitedIds, nextRoster);
  const removedFromGarrison =
    Object.values(state.garrisonAssignments ?? {}).includes(officerId) &&
    !Object.values(nextGarrisons).includes(officerId);
  const msg = `${offName} 부대를 출진 선봉 명단에 편성했습니다! (${nextRoster.length}/${maxSlots})${removedFromGarrison ? ' (후방 태수 자동 해임)' : ''}`;
  return {
    nextState: {
      ...state,
      deployRoster: nextRoster,
      garrisonAssignments: nextGarrisons,
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

/**
 * 개별 무장 손실 병력 충원 (예비병 우선 소모: 100명당 금 8냥, 긴급 모병: 100명당 금 18냥)
 */
export function replenishOfficerTroops(state: GameState, officerId: string): DomesticResult {
  const prog = state.officerProgress[officerId] ?? createDefaultOfficerProgress(officerId, state.domestic.training);
  const maxTroops = computeMaxTroops(officerId, prog, state.domestic.training);
  const missing = maxTroops - prog.troops;
  if (missing <= 0) {
    return { nextState: state, message: `${OFFICER_MAP[officerId]?.name ?? officerId} 부대는 이미 만병 상태입니다.` };
  }
  const fromReserve = Math.min(missing, state.domestic.reserveTroops);
  const needGoldReserve = Math.ceil((fromReserve / 100) * 8);
  const emergencyNeeded = missing - fromReserve;
  const needGoldEmergency = Math.ceil((emergencyNeeded / 100) * 18);
  const totalCost = needGoldReserve + needGoldEmergency;

  let actualFill = missing;
  let usedReserve = fromReserve;
  let usedGold = totalCost;

  if (state.domestic.gold < totalCost) {
    // 가진 군자금 한도 내에서 부분 충원
    const maxReserveFill = Math.min(fromReserve, Math.floor((state.domestic.gold / 8) * 100));
    if (maxReserveFill > 0) {
      actualFill = maxReserveFill;
      usedReserve = maxReserveFill;
      usedGold = Math.ceil((maxReserveFill / 100) * 8);
    } else {
      const emerFill = Math.floor((state.domestic.gold / 18) * 100);
      if (emerFill <= 0) {
        return { nextState: state, message: '군자금이 부족하여 병력을 충원할 수 없습니다.' };
      }
      actualFill = Math.min(missing, emerFill);
      usedReserve = 0;
      usedGold = Math.ceil((actualFill / 100) * 18);
    }
  }

  const nextProg: OfficerProgress = {
    ...prog,
    maxTroops,
    troops: Math.min(maxTroops, prog.troops + actualFill),
  };
  const msg = `${OFFICER_MAP[officerId]?.name ?? officerId} 부대 +${actualFill.toLocaleString()}명 충원 (군자금 -${usedGold}냥${usedReserve > 0 ? `, 예비병 -${usedReserve.toLocaleString()}명` : ''}).`;
  return {
    nextState: {
      ...state,
      domestic: {
        ...state.domestic,
        gold: Math.max(0, state.domestic.gold - usedGold),
        reserveTroops: Math.max(0, state.domestic.reserveTroops - usedReserve),
      },
      officerProgress: {
        ...state.officerProgress,
        [officerId]: nextProg,
      },
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function replenishAllDeployedTroops(state: GameState): DomesticResult {
  let curr = state;
  let filledCount = 0;
  for (const oid of state.deployRoster) {
    const p = curr.officerProgress[oid];
    const maxT = p ? computeMaxTroops(oid, p, curr.domestic.training) : 3500;
    if (p && p.troops < maxT) {
      const res = replenishOfficerTroops(curr, oid);
      if (res.nextState !== curr) {
        curr = res.nextState;
        filledCount += 1;
      }
    }
  }
  const msg =
    filledCount > 0
      ? `출진 부대 ${filledCount}기를 일괄 충원 완료했습니다!`
      : '모든 출진 부대가 이미 만병이거나 군자금이 부족합니다.';
  return { nextState: { ...curr, tacticalLog: appendLog(curr, msg) }, message: msg };
}

/**
 * 대장간 장비 구매 / 장착 / +1~+5 담금질 강화
 */
export function buyEquipment(state: GameState, itemId: string): DomesticResult {
  const item = EQUIPMENT_MAP[itemId];
  if (!item) return { nextState: state, message: '존재하지 않는 장비입니다.' };
  const extraDisc = computeGarrisonEffects(state).extraShopDiscountPct;
  const price = getDiscountedPrice(item.price, state.domestic.commerce, extraDisc);
  if (state.domestic.gold < price) {
    return { nextState: state, message: `군자금이 부족합니다. (필요: ${price}냥)` };
  }
  const discountTag = price < item.price ? ` (상업·방면군 할인 -${item.price - price}냥)` : '';
  const msg = `대장간에서 「${item.name}」을(를) 구매했습니다. (군자금 -${price}냥)${discountTag}`;
  return {
    nextState: {
      ...state,
      domestic: { ...state.domestic, gold: state.domestic.gold - price },
      equipmentStock: {
        ...state.equipmentStock,
        [itemId]: (state.equipmentStock[itemId] ?? 0) + 1,
      },
      lastCouncilReport: makeReport(state.faction === 'chu' ? 'yuji' : 'lvzhi', '대장간 장비 조달', msg),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function buyAndEquipBlacksmithItem(
  state: GameState,
  officerId: string,
  itemId: string,
): DomesticResult {
  const item = EQUIPMENT_MAP[itemId];
  if (!item) return { nextState: state, message: '존재하지 않는 장비입니다.' };
  const stock = state.equipmentStock[itemId] ?? 0;
  if (stock > 0) {
    return equipBlacksmithItem(state, officerId, itemId);
  }
  const bought = buyEquipment(state, itemId);
  if (bought.nextState === state) return bought;
  return equipBlacksmithItem(bought.nextState, officerId, itemId);
}

export function equipBlacksmithItem(state: GameState, officerId: string, itemId: string): DomesticResult {
  const item = EQUIPMENT_MAP[itemId];
  if (!item) return { nextState: state, message: '존재하지 않는 장비입니다.' };
  if ((state.equipmentStock[itemId] ?? 0) <= 0) {
    return { nextState: state, message: '보유 중인 미장착 장비 재고가 없습니다.' };
  }
  const prog = state.officerProgress[officerId] ?? createDefaultOfficerProgress(officerId, state.domestic.training);
  const prevItemId = prog.equipment[item.slot];
  const nextStock = { ...state.equipmentStock, [itemId]: state.equipmentStock[itemId] - 1 };
  if (prevItemId) {
    nextStock[prevItemId] = (nextStock[prevItemId] ?? 0) + 1;
  }
  const nextEquip = { ...prog.equipment, [item.slot]: itemId };
  const nextProgDraft: OfficerProgress = {
    ...prog,
    equipment: nextEquip,
    weaponForge: item.slot === 'weapon' && prevItemId !== itemId ? 0 : prog.weaponForge,
    armorForge: item.slot === 'armor' && prevItemId !== itemId ? 0 : prog.armorForge,
  };
  const maxTroops = computeMaxTroops(officerId, nextProgDraft, state.domestic.training);
  nextProgDraft.maxTroops = maxTroops;
  if (nextProgDraft.troops > maxTroops) nextProgDraft.troops = maxTroops;

  const msg = `${OFFICER_MAP[officerId]?.name ?? officerId}에게 「${item.name}」을(를) 장착했습니다.`;
  return {
    nextState: {
      ...state,
      equipmentStock: nextStock,
      officerProgress: { ...state.officerProgress, [officerId]: nextProgDraft },
      lastCouncilReport: makeReport(officerId, '장비 장착 완료', msg),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function forgeOfficerEquipment(
  state: GameState,
  officerId: string,
  slot: 'weapon' | 'armor',
): DomesticResult {
  const prog = state.officerProgress[officerId] ?? createDefaultOfficerProgress(officerId, state.domestic.training);
  const eqId = prog.equipment[slot];
  if (!eqId) {
    return { nextState: state, message: `먼저 ${slot === 'weapon' ? '무기' : '갑옷'}를 장착해야 단조할 수 있습니다.` };
  }
  const currLv = slot === 'weapon' ? prog.weaponForge : prog.armorForge;
  if (currLv >= MAX_FORGE_LEVEL) {
    return { nextState: state, message: `이미 최고 단계(+${MAX_FORGE_LEVEL})까지 단조되었습니다.` };
  }
  const cost = FORGE_COSTS[currLv];
  if (state.domestic.gold < cost) {
    return { nextState: state, message: `단조 군자금이 부족합니다. (필요: ${cost}냥)` };
  }
  const nextProg: OfficerProgress = {
    ...prog,
    weaponForge: slot === 'weapon' ? currLv + 1 : prog.weaponForge,
    armorForge: slot === 'armor' ? currLv + 1 : prog.armorForge,
  };
  const maxTroops = computeMaxTroops(officerId, nextProg, state.domestic.training);
  nextProg.maxTroops = maxTroops;
  if (slot === 'armor') {
    nextProg.troops = Math.min(maxTroops, nextProg.troops + 220);
  }
  const item = EQUIPMENT_MAP[eqId];
  const msg = `${OFFICER_MAP[officerId]?.name ?? officerId}의 「${item?.name ?? eqId}」 담금질 성공! (+${currLv + 1}, 금 -${cost}냥)`;
  return {
    nextState: {
      ...state,
      domestic: { ...state.domestic, gold: state.domestic.gold - cost },
      officerProgress: { ...state.officerProgress, [officerId]: nextProg },
      lastCouncilReport: makeReport(officerId, `대장간 담금질 +${currLv + 1}`, msg, currLv + 1 >= 3),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function buyConsumable(state: GameState, consumableId: ConsumableId, qty = 1): DomesticResult {
  const def = CONSUMABLE_MAP[consumableId];
  const extraDisc = computeGarrisonEffects(state).extraShopDiscountPct;
  const unitPrice = getDiscountedPrice(def.price, state.domestic.commerce, extraDisc);
  const totalCost = unitPrice * qty;
  if (state.domestic.gold < totalCost) {
    return { nextState: state, message: `군자금이 부족합니다. (필요: ${totalCost}냥)` };
  }
  const discountTag = unitPrice < def.price ? ` (상업·방면군 할인 적용)` : '';
  const msg = `군수고에서 ${def.name} ${qty}개 구매 완료 (군자금 -${totalCost}냥).${discountTag}`;
  return {
    nextState: {
      ...state,
      domestic: { ...state.domestic, gold: state.domestic.gold - totalCost },
      consumables: {
        ...state.consumables,
        [consumableId]: (state.consumables[consumableId] ?? 0) + qty,
      },
      lastCouncilReport: makeReport(state.faction === 'chu' ? 'fanzeng' : 'xiaohe', '군수품 조달', msg),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function reorderDeployOfficer(
  state: GameState,
  officerId: string,
  dir: 'left' | 'right',
): DomesticResult {
  const idx = state.deployRoster.indexOf(officerId);
  if (idx < 0) return { nextState: state, message: '출진 명단에 없는 무장입니다.' };
  const targetIdx = dir === 'left' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= state.deployRoster.length) {
    return { nextState: state, message: '더 이상 순서를 이동할 수 없습니다.' };
  }
  const nextRoster = [...state.deployRoster];
  const [moved] = nextRoster.splice(idx, 1);
  nextRoster.splice(targetIdx, 0, moved);
  const msg = `${OFFICER_MAP[officerId]?.name ?? officerId} 부대를 ${targetIdx + 1}번 진용으로 이동했습니다.`;
  return {
    nextState: {
      ...state,
      deployRoster: nextRoster,
      lastCouncilReport: makeReport(officerId, '출진 진용 조정', msg),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function autoOptimizeDeployRoster(state: GameState, maxSlots = 7): DomesticResult {
  const lordId = state.faction === 'chu' ? 'xiangyu' : 'liubang';
  const scoreOfficer = (id: string) => {
    const st = getEffectiveStats(id, state.equippedTreasures, state.officerProgress);
    const p = state.officerProgress[id];
    const troopFactor = (p?.troops ?? 3500) / 1000;
    return st.ldr * 1.15 + st.war * 1.05 + st.int * 0.95 + st.cha * 0.4 + (p?.level ?? 1) * 8 + troopFactor * 5;
  };
  const frontClasses = new Set(['cavalry', 'spearman', 'swordmaiden']);
  const rangedClasses = new Set(['archer', 'pyromancer', 'mystic', 'strategist']);
  const supportClasses = new Set(['dancer', 'minstrel']);

  const pool = state.recruitedIds
    .filter((id) => Boolean(OFFICER_MAP[id]))
    .sort((a, b) => scoreOfficer(b) - scoreOfficer(a));

  const picked: string[] = [];
  if (pool.includes(lordId)) picked.push(lordId);

  const pickByPredicate = (pred: (id: string) => boolean, limit: number) => {
    let added = 0;
    for (const id of pool) {
      if (picked.length >= maxSlots || added >= limit) break;
      if (picked.includes(id)) continue;
      if (pred(id)) {
        picked.push(id);
        added += 1;
      }
    }
  };

  pickByPredicate((id) => frontClasses.has(OFFICER_MAP[id].unitClass), 3);
  pickByPredicate((id) => rangedClasses.has(OFFICER_MAP[id].unitClass), 2);
  pickByPredicate((id) => supportClasses.has(OFFICER_MAP[id].unitClass), 1);
  pickByPredicate(() => true, maxSlots);

  const nextGarrisons = sanitizeGarrisonAssignments(state.garrisonAssignments, state.recruitedIds, picked);
  const msg = `정예 균형 편성 완료! (${picked.map((id) => OFFICER_MAP[id]?.name ?? id).join(' · ')})`;
  return {
    nextState: {
      ...state,
      deployRoster: picked,
      garrisonAssignments: nextGarrisons,
      lastCouncilReport: makeReport(state.faction === 'chu' ? 'fanzeng' : 'zhangliang', '자동 정예 진용 편성', msg),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function setWarDoctrine(state: GameState, doctrineId: WarDoctrineId): DomesticResult {
  const def = WAR_DOCTRINE_MAP[doctrineId];
  if (!def) return { nextState: state, message: '알 수 없는 출진 군략입니다.' };
  const speakerId = state.faction === 'chu' ? 'fanzeng' : 'zhangliang';
  const msg = `출진 군략을 「${def.name}(${def.hanja})」으로 채택했습니다! (${def.shortEffect})`;
  return {
    nextState: {
      ...state,
      warDoctrine: doctrineId,
      lastCouncilReport: makeReport(speakerId, `군략 채택 · ${def.name}`, def.description),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

/**
 * 5단계 관직 승진 & 9병과 × 3단 전직
 */
export function promoteOfficerRank(state: GameState, officerId: string): DomesticResult {
  const prog = state.officerProgress[officerId] ?? createDefaultOfficerProgress(officerId, state.domestic.training);
  const nextRank = getNextCourtRank(prog.rankId);
  if (!nextRank) {
    return { nextState: state, message: '이미 최고 관직(대장군 · 대군사)에 올랐습니다.' };
  }
  if (prog.level < nextRank.minLevel) {
    return { nextState: state, message: `Lv.${nextRank.minLevel} 이상이어야 ${nextRank.title}(으)로 승진할 수 있습니다.` };
  }
  if (state.domestic.gold < nextRank.costGold) {
    return { nextState: state, message: `관직 하사 군자금이 부족합니다. (필요: ${nextRank.costGold}냥)` };
  }
  const nextProg: OfficerProgress = { ...prog, rankId: nextRank.id };
  const maxTroops = computeMaxTroops(officerId, nextProg, state.domestic.training);
  nextProg.maxTroops = maxTroops;
  nextProg.troops = Math.min(maxTroops, prog.troops + 600);
  const msg = `${OFFICER_MAP[officerId]?.name ?? officerId}이(가) 「${nextRank.title}」(으)로 승진! 최대 병력 ${maxTroops.toLocaleString()}명!`;
  return {
    nextState: {
      ...state,
      domestic: { ...state.domestic, gold: state.domestic.gold - nextRank.costGold },
      officerProgress: { ...state.officerProgress, [officerId]: nextProg },
      lastCouncilReport: makeReport(officerId, `관직 승진 · ${nextRank.title}`, msg, true),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function promoteOfficerClass(state: GameState, officerId: string): DomesticResult {
  const off = OFFICER_MAP[officerId];
  if (!off) return { nextState: state, message: '알 수 없는 무장입니다.' };
  const prog = state.officerProgress[officerId] ?? createDefaultOfficerProgress(officerId, state.domestic.training);
  if (prog.classTier >= 3) {
    return { nextState: state, message: '이미 3단 궁극 병과로 전직을 마쳤습니다.' };
  }
  const targetTier = (prog.classTier + 1) as 2 | 3;
  const req = CLASS_PROMOTION_COSTS[targetTier];
  if (prog.level < req.minLevel) {
    return { nextState: state, message: `${targetTier}단 전직에는 Lv.${req.minLevel} 이상이 필요합니다.` };
  }
  if ((state.consumables.promotion_seal ?? 0) < req.seals) {
    return { nextState: state, message: '전직인수가 부족합니다. 대장간·군수고나 연무장에서 획득하십시오.' };
  }
  if (state.domestic.gold < req.gold) {
    return { nextState: state, message: `전직 군자금이 부족합니다. (필요: ${req.gold}냥)` };
  }
  const nextTierDef = getClassTierDef(off.unitClass, targetTier);
  const nextProg: OfficerProgress = { ...prog, classTier: targetTier };
  const maxTroops = computeMaxTroops(officerId, nextProg, state.domestic.training);
  nextProg.maxTroops = maxTroops;
  nextProg.troops = Math.min(maxTroops, prog.troops + 500);
  const msg = `${off.name}, ${targetTier}단 병과 「${nextTierDef.name}」(으)로 전직 성공!`;
  return {
    nextState: {
      ...state,
      domestic: { ...state.domestic, gold: state.domestic.gold - req.gold },
      consumables: { ...state.consumables, promotion_seal: state.consumables.promotion_seal - req.seals },
      officerProgress: { ...state.officerProgress, [officerId]: nextProg },
      lastCouncilReport: makeReport(officerId, `${targetTier}단 전직 · ${nextTierDef.name}`, msg, true),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

/**
 * 2인 천명지교 합체 오의 서약
 */
export function swearDualBond(state: GameState, dualSkillId: string): DomesticResult {
  const skill = DUAL_SKILL_MAP[dualSkillId];
  if (!skill) return { nextState: state, message: '존재하지 않는 합체 오의입니다.' };
  if (state.swornDualIds.includes(dualSkillId)) {
    return { nextState: state, message: '이미 천명지교 서약을 맺은 페어입니다.' };
  }
  const [a, b] = skill.partners;
  if (!state.recruitedIds.includes(a) || !state.recruitedIds.includes(b)) {
    return { nextState: state, message: '두 무장 모두 휘하에 합류해야 서약할 수 있습니다.' };
  }
  if ((state.bonds[a]?.level ?? 1) < 4 || (state.bonds[b]?.level ?? 1) < 4) {
    return { nextState: state, message: '두 무장 모두 인연 Lv.4(천명지교)에 도달해야 서약 가능합니다.' };
  }
  const msg = `「${skill.name}」 천명지교 서약 성립! 전장에서 2인 합체 오의가 개방됩니다!`;
  return {
    nextState: {
      ...state,
      swornDualIds: [...state.swornDualIds, dualSkillId],
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

/**
 * 포로 심문옥 처분 (설전 승리 / 설전 패배 / 황금 예우 / 명예 석방)
 */
export function resolvePrisonerAction(
  state: GameState,
  officerId: string,
  action: 'debate_win' | 'debate_lose' | 'gold_gift' | 'release',
): DomesticResult {
  const cap = state.captives.find((c) => c.officerId === officerId);
  const off = OFFICER_MAP[officerId];
  if (!cap || !off) return { nextState: state, message: '해당 포로를 찾을 수 없습니다.' };

  if (action === 'debate_win') {
    const nextRecruited = state.recruitedIds.includes(officerId)
      ? state.recruitedIds
      : [...state.recruitedIds, officerId];
    const nextOwned = [...state.ownedTreasureIds];
    const nextEquipped = { ...state.equippedTreasures };
    if (off.treasureId && !nextOwned.includes(off.treasureId)) {
      nextOwned.push(off.treasureId);
      nextEquipped[officerId] = off.treasureId;
    }
    const msg = `심문옥 명분 설득 완승! ${off.name}이(가) 천명에 감복하여 휘하에 등용되었습니다!`;
    return {
      nextState: {
        ...state,
        recruitedIds: nextRecruited,
        ownedTreasureIds: nextOwned,
        equippedTreasures: nextEquipped,
        captives: state.captives.filter((c) => c.officerId !== officerId),
        bonds: addBondPoints(state.bonds, officerId, 20),
        tacticalLog: appendLog(state, msg),
      },
      message: msg,
    };
  }

  if (action === 'debate_lose') {
    const nextCaptives = state.captives.map((c) =>
      c.officerId === officerId ? { ...c, resistance: Math.max(15, c.resistance - 10) } : c,
    );
    const msg = `${off.name}의 기개에 설전이 결렬되었습니다. (저항도 -10 하락)`;
    return {
      nextState: { ...state, captives: nextCaptives, tacticalLog: appendLog(state, msg) },
      message: msg,
    };
  }

  if (action === 'gold_gift') {
    const cost = 320;
    if (state.domestic.gold < cost) {
      return { nextState: state, message: `황금 예우 비용이 부족합니다. (필요: ${cost}냥)` };
    }
    if (cap.resistance <= 65) {
      const nextRecruited = state.recruitedIds.includes(officerId)
        ? state.recruitedIds
        : [...state.recruitedIds, officerId];
      const nextOwned = [...state.ownedTreasureIds];
      const nextEquipped = { ...state.equippedTreasures };
      if (off.treasureId && !nextOwned.includes(off.treasureId)) {
        nextOwned.push(off.treasureId);
        nextEquipped[officerId] = off.treasureId;
      }
      const msg = `극진한 황금 예우(320냥)에 마음이 열려 ${off.name}이(가) 휘하에 귀순했습니다!`;
      return {
        nextState: {
          ...state,
          domestic: { ...state.domestic, gold: state.domestic.gold - cost },
          recruitedIds: nextRecruited,
          ownedTreasureIds: nextOwned,
          equippedTreasures: nextEquipped,
          captives: state.captives.filter((c) => c.officerId !== officerId),
          bonds: addBondPoints(state.bonds, officerId, 22),
          tacticalLog: appendLog(state, msg),
        },
        message: msg,
      };
    }
    const nextCaptives = state.captives.map((c) =>
      c.officerId === officerId ? { ...c, resistance: Math.max(10, c.resistance - 40) } : c,
    );
    const msg = `${off.name}이(가) 예우를 받으나 아직 망설입니다. (저항도 -40, 다음 예우 시 확정 귀순)`;
    return {
      nextState: {
        ...state,
        domestic: { ...state.domestic, gold: state.domestic.gold - cost },
        captives: nextCaptives,
        bonds: addBondPoints(state.bonds, officerId, 15),
        tacticalLog: appendLog(state, msg),
      },
      message: msg,
    };
  }

  // 명예 석방
  const msg = `${off.name}을(를) 명예롭게 석방했습니다. 답례 금 +160냥 · 민심 +8 · 인연 +25!`;
  return {
    nextState: {
      ...state,
      domestic: {
        ...state.domestic,
        gold: state.domestic.gold + 160,
        order: Math.min(100, state.domestic.order + 8),
      },
      captives: state.captives.filter((c) => c.officerId !== officerId),
      bonds: addBondPoints(state.bonds, officerId, 25),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

/**
 * 초보자 편의: 남은 명령서(AP)를 현재 국력 우선순위에 따라 최적 담당관으로 일괄 자동 집행
 */
export function autoExecuteDomesticTurn(
  state: GameState,
  rng: () => number = Math.random,
): DomesticResult {
  if (state.domestic.actionPoints <= 0) {
    return { nextState: state, message: '남은 명령서(AP)가 없습니다. 이제 출진 준비를 진행하십시오.' };
  }

  let curr = state;
  const startGold = state.domestic.gold;
  const startFood = state.domestic.food;
  const startReserve = state.domestic.reserveTroops;
  const startOrder = state.domestic.order;
  const executedCommands: string[] = [];
  let greatCount = 0;

  while (curr.domestic.actionPoints > 0) {
    const woundedCount = curr.deployRoster.filter((oid) => {
      const p = curr.officerProgress[oid];
      if (!p) return false;
      return p.troops < computeMaxTroops(oid, p, curr.domestic.training);
    }).length;

    let cmd: DomesticCommandId;
    if (curr.domestic.food < 1750) {
      cmd = 'agriculture';
    } else if (woundedCount > 0 && curr.domestic.reserveTroops < 2500) {
      cmd = 'recruit';
    } else if (curr.domestic.commerce < 70 && executedCommands.filter((c) => c === '상업').length < 2) {
      cmd = 'commerce';
    } else if (curr.domestic.order < 72 && !executedCommands.includes('치안')) {
      cmd = 'order';
    } else if (curr.domestic.agriculture < 70 && executedCommands.filter((c) => c === '둔전').length < 1) {
      cmd = 'agriculture';
    } else if (curr.domestic.reserveTroops < 4800 && !executedCommands.includes('모병')) {
      cmd = 'recruit';
    } else {
      cmd = 'commerce';
    }

    const topMinister = recommendDomesticOfficers(curr, cmd)[0]?.officerId ?? curr.recruitedIds[0];
    const res = executeDomesticCommand(curr, cmd, topMinister, rng);
    curr = res.nextState;
    if (curr.lastCouncilReport?.isGreatSuccess) greatCount += 1;
    executedCommands.push(
      cmd === 'commerce' ? '상업' : cmd === 'agriculture' ? '둔전' : cmd === 'recruit' ? '모병' : '치안',
    );
  }

  const dGold = curr.domestic.gold - startGold;
  const dFood = curr.domestic.food - startFood;
  const dReserve = curr.domestic.reserveTroops - startReserve;
  const dOrder = curr.domestic.order - startOrder;

  const summaryParts: string[] = [];
  if (dGold > 0) summaryParts.push(`군자금 +${dGold.toLocaleString()}냥`);
  if (dFood > 0) summaryParts.push(`군량 +${dFood.toLocaleString()}석`);
  if (dReserve > 0) summaryParts.push(`예비병 +${dReserve.toLocaleString()}명`);
  if (dOrder > 0) summaryParts.push(`민심 +${dOrder}`);

  const msg = `자동 내정 위임 완료! (${executedCommands.join('·')}) → ${summaryParts.join(', ')}${greatCount > 0 ? ` · 대성공 ${greatCount}회!` : ''}`;
  const speakerId = curr.faction === 'chu' ? 'fanzeng' : 'xiaohe';

  return {
    nextState: {
      ...curr,
      lastCouncilReport: makeReport(speakerId, '최적 담당관 자동 내정 완료', msg, greatCount > 0),
      tacticalLog: appendLog(curr, msg),
    },
    message: msg,
  };
}

/**
 * 초보자 편의: 보유 재고(equipmentStock) 중 빈 슬롯 또는 상위 등급 장비를 선택 무장에게 자동 장착
 */
export function autoEquipBestStock(state: GameState, officerId: string): DomesticResult {
  const off = OFFICER_MAP[officerId];
  if (!off) return { nextState: state, message: '대상 무장을 찾을 수 없습니다.' };

  let curr = state;
  const equippedNames: string[] = [];

  const scoreItem = (itemId: string | undefined) => {
    if (!itemId) return -1;
    const it = EQUIPMENT_MAP[itemId];
    if (!it) return -1;
    const statSum = Object.values(it.bonus).reduce((s, v) => s + (v ?? 0), 0);
    return statSum * 10 + (it.troopBonus ?? 0) * 0.04 + (it.moveBonus ?? 0) * 60;
  };

  for (const slot of ['weapon', 'armor', 'mount'] as const) {
    const prog = curr.officerProgress[officerId] ?? createDefaultOfficerProgress(officerId, curr.domestic.training);
    const currItemId = prog.equipment[slot];
    const currScore = scoreItem(currItemId);

    const bestCandidate = Object.entries(curr.equipmentStock)
      .filter(([id, qty]) => qty > 0 && EQUIPMENT_MAP[id]?.slot === slot)
      .map(([id]) => ({ id, score: scoreItem(id) }))
      .sort((a, b) => b.score - a.score)[0];

    if (bestCandidate && bestCandidate.score > currScore) {
      const res = equipBlacksmithItem(curr, officerId, bestCandidate.id);
      curr = res.nextState;
      equippedNames.push(EQUIPMENT_MAP[bestCandidate.id].name);
    }
  }

  if (equippedNames.length === 0) {
    return { nextState: state, message: `${off.name}에게 바로 장착할 상위 재고 장비가 없습니다.` };
  }

  const msg = `${off.name}에게 보유 재고 [${equippedNames.join(' · ')}] 자동 장착 완료!`;
  return {
    nextState: {
      ...curr,
      lastCouncilReport: makeReport(officerId, '보유 장비 자동 장착', msg),
      tacticalLog: appendLog(curr, msg),
    },
    message: msg,
  };
}

// =========================================================================
// v2.4.0 후방 거점 방면군 도독부(비출진 무장 태수 위임) 엔진
// =========================================================================
export interface GarrisonEffects {
  extraTaxGold: number;
  extraHarvestFood: number;
  extraVolunteerTroops: number;
  extraShopDiscountPct: number;
  extraFoodSavePct: number;
  enemyMoraleDrain: number;
  bonusConsumables: ConsumableId[];
  assignedOfficerIds: string[];
}

export function getAvailableGarrisonOfficers(state: GameState): string[] {
  return state.recruitedIds.filter((oid) => OFFICER_MAP[oid] && !state.deployRoster.includes(oid));
}

export function scoreGarrisonCandidate(
  state: GameState,
  garrisonId: GarrisonId,
  officerId: string,
): { score: number; isSpecialty: boolean } {
  const def = GARRISON_MAP[garrisonId];
  if (!def || !OFFICER_MAP[officerId]) return { score: 0, isSpecialty: false };
  const stats = getEffectiveStats(officerId, state.equippedTreasures, state.officerProgress, {
    allStat: state.codexStatBonus,
    ldrCha: state.codexLeadChaBonus,
  });
  const avg = def.statKeys.reduce((sum, key) => sum + stats[key], 0) / Math.max(1, def.statKeys.length);
  const isSpecialty = def.specialtyOfficerIds.includes(officerId);
  return {
    score: Math.round(avg * (isSpecialty ? 1.25 : 1)),
    isSpecialty,
  };
}

export function assignGarrisonCommander(
  state: GameState,
  garrisonId: GarrisonId,
  officerId: string | null,
): DomesticResult {
  const def = GARRISON_MAP[garrisonId];
  if (!def) return { nextState: state, message: '알 수 없는 후방 거점입니다.' };
  const garrisonName = getGarrisonName(garrisonId, state.faction);
  if (state.chapter < def.unlockChapter) {
    return { nextState: state, message: `「${garrisonName}」은(는) 제${def.unlockChapter}장에 개방됩니다.` };
  }

  const nextAssignments: Partial<Record<GarrisonId, string>> = {
    ...sanitizeGarrisonAssignments(state.garrisonAssignments, state.recruitedIds, state.deployRoster),
  };

  if (!officerId) {
    delete nextAssignments[garrisonId];
    const msg = `「${garrisonName}」 태수 파견을 해제했습니다.`;
    return {
      nextState: {
        ...state,
        garrisonAssignments: nextAssignments,
        tacticalLog: appendLog(state, msg),
      },
      message: msg,
    };
  }

  if (!state.recruitedIds.includes(officerId)) {
    return { nextState: state, message: '휘하에 없는 무장은 파견할 수 없습니다.' };
  }
  if (state.deployRoster.includes(officerId)) {
    return { nextState: state, message: '현재 출진 명단에 오른 무장은 후방 태수로 파견할 수 없습니다.' };
  }

  // 다른 거점에 파견 중이었다면 자리 이동
  for (const key of Object.keys(nextAssignments) as GarrisonId[]) {
    if (nextAssignments[key] === officerId && key !== garrisonId) {
      delete nextAssignments[key];
    }
  }
  nextAssignments[garrisonId] = officerId;

  const offName = OFFICER_MAP[officerId]?.name ?? officerId;
  const { score, isSpecialty } = scoreGarrisonCandidate(state, garrisonId, officerId);
  const msg = `${offName}을(를) 「${garrisonName}」 태수로 파견했습니다! (적성 ${score}${isSpecialty ? ' · 특화 ×1.25' : ''})`;
  return {
    nextState: {
      ...state,
      garrisonAssignments: nextAssignments,
      lastCouncilReport: makeReport(officerId, '후방 방면군 태수 임명', msg, isSpecialty),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function autoAssignGarrisons(state: GameState): DomesticResult {
  const unlocked = GARRISON_DEFS.filter((g) => state.chapter >= g.unlockChapter);
  const pool = [...getAvailableGarrisonOfficers(state)];
  if (pool.length === 0) {
    return { nextState: state, message: '파견 가능한 비출진 무장이 없습니다. (출진 외 무장을 영입하거나 편성을 조정하세요.)' };
  }

  const nextAssignments: Partial<Record<GarrisonId, string>> = {};
  const assignedLabels: string[] = [];
  const used = new Set<string>();

  for (const def of unlocked) {
    const best = pool
      .filter((oid) => !used.has(oid))
      .map((oid) => ({ oid, ...scoreGarrisonCandidate(state, def.id, oid) }))
      .sort((a, b) => b.score - a.score)[0];
    if (!best) continue;
    nextAssignments[def.id] = best.oid;
    used.add(best.oid);
    assignedLabels.push(`${getGarrisonName(def.id, state.faction)}→${OFFICER_MAP[best.oid]?.name}`);
  }

  const msg =
    assignedLabels.length > 0
      ? `비출진 무장 자동 파견 완료! (${assignedLabels.join(' / ')})`
      : '배정 가능한 거점이 없습니다.';

  return {
    nextState: {
      ...state,
      garrisonAssignments: nextAssignments,
      lastCouncilReport: makeReport(
        state.faction === 'chu' ? 'fanzeng' : 'xiaohe',
        '방면군 최적 자동 파견',
        msg,
        assignedLabels.length >= 2,
      ),
      tacticalLog: appendLog(state, msg),
    },
    message: msg,
  };
}

export function computeGarrisonEffects(state: GameState): GarrisonEffects {
  const clean = sanitizeGarrisonAssignments(state.garrisonAssignments, state.recruitedIds, state.deployRoster);
  let extraTaxGold = 0;
  let extraHarvestFood = 0;
  let extraVolunteerTroops = 0;
  let extraShopDiscountPct = 0;
  let extraFoodSavePct = 0;
  let enemyMoraleDrain = 0;
  const bonusConsumables: ConsumableId[] = [];
  const assignedOfficerIds: string[] = [];

  for (const def of GARRISON_DEFS) {
    if (state.chapter < def.unlockChapter) continue;
    const oid = clean[def.id];
    if (!oid) continue;
    assignedOfficerIds.push(oid);
    const { score } = scoreGarrisonCandidate(state, def.id, oid);
    const ratio = Math.min(1.4, Math.max(0.4, score / 90));

    if (def.id === 'rear_granary') {
      extraHarvestFood += Math.round(240 + 270 * ratio);
      extraFoodSavePct += 6;
    } else if (def.id === 'capital_market') {
      extraTaxGold += Math.round(180 + 215 * ratio);
      extraShopDiscountPct += 5;
    } else if (def.id === 'armory_fort') {
      extraVolunteerTroops += Math.round(450 + 460 * ratio);
      bonusConsumables.push('herb_pack');
    } else if (def.id === 'frontier_command') {
      extraVolunteerTroops += Math.round(500 + 500 * ratio);
      enemyMoraleDrain += 6;
    }
  }

  return {
    extraTaxGold,
    extraHarvestFood,
    extraVolunteerTroops,
    extraShopDiscountPct,
    extraFoodSavePct,
    enemyMoraleDrain,
    bonusConsumables,
    assignedOfficerIds,
  };
}

export function grantOfficerProgressExp(
  progress: OfficerProgress,
  officerId: string,
  gainedExp: number,
  training: number,
): OfficerProgress {
  let nextLevel = progress.level;
  let nextExp = progress.exp + gainedExp;
  while (nextExp >= 100 && nextLevel < 30) {
    nextExp -= 100;
    nextLevel += 1;
  }
  const updatedDraft: OfficerProgress = {
    ...progress,
    level: nextLevel,
    exp: nextLevel >= 30 ? 0 : nextExp,
  };
  const maxTroops = computeMaxTroops(officerId, updatedDraft, training);
  updatedDraft.maxTroops = maxTroops;
  if (nextLevel > progress.level) {
    updatedDraft.troops = Math.min(maxTroops, updatedDraft.troops + (nextLevel - progress.level) * 110);
  }
  return updatedDraft;
}


