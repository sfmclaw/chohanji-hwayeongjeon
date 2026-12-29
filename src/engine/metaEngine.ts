import { ALL_OFFICERS, OFFICER_MAP } from '../data/officers';
import { TREASURE_MAP } from '../data/treasures';
import type { GameState, PlayableFactionId } from '../types/game';

export const META_STORAGE_KEY = 'chohanji_hwayeongjeon_meta_v1';

export interface MetaProgressionState {
  clearCount: number;
  clearedFactions: PlayableFactionId[];
  unlockedOfficerIds: string[];
  unlockedTreasureIds: string[];
  maxBondLevels: Record<string, 1 | 2 | 3 | 4>;
  skirmishDrillCleared: boolean;
  bestGrades: Record<number, 'S' | 'A' | 'B'>;
}

export interface CodexCompletionBonuses {
  totalUnlocked: number;
  totalOfficers: number;
  femaleUnlocked: number;
  femaleTotal: number;
  tier20: boolean;
  allHeroines: boolean;
  all40: boolean;
  allStatBonus: number; // +0 / +2 / +5
  ldrChaBonus: number;  // 여걸 24인 완성 시 +3
  reserveBonus: number; // 40인 대성 시 +1500
  ifEndingUnlocked: boolean;
  unlockedTitles: string[];
}

export function createEmptyMetaProgression(): MetaProgressionState {
  return {
    clearCount: 0,
    clearedFactions: [],
    unlockedOfficerIds: [],
    unlockedTreasureIds: [],
    maxBondLevels: {},
    skirmishDrillCleared: false,
    bestGrades: {},
  };
}

let memoryMeta: MetaProgressionState = createEmptyMetaProgression();

const GRADE_RANK: Record<'S' | 'A' | 'B', number> = { B: 1, A: 2, S: 3 };

function normalizeMeta(raw: Partial<MetaProgressionState> | null | undefined): MetaProgressionState {
  if (!raw || typeof raw !== 'object') return createEmptyMetaProgression();
  const factions = Array.isArray(raw.clearedFactions)
    ? Array.from(new Set(raw.clearedFactions.filter((f): f is PlayableFactionId => f === 'chu' || f === 'han')))
    : [];
  const officers = Array.isArray(raw.unlockedOfficerIds)
    ? Array.from(new Set(raw.unlockedOfficerIds.filter((id) => Boolean(OFFICER_MAP[id]))))
    : [];
  const treasures = Array.isArray(raw.unlockedTreasureIds)
    ? Array.from(new Set(raw.unlockedTreasureIds.filter((id) => Boolean(TREASURE_MAP[id]))))
    : [];
  const maxBondLevels: Record<string, 1 | 2 | 3 | 4> = {};
  if (raw.maxBondLevels && typeof raw.maxBondLevels === 'object') {
    for (const [k, v] of Object.entries(raw.maxBondLevels)) {
      const lv = Math.min(4, Math.max(1, Number(v) || 1)) as 1 | 2 | 3 | 4;
      maxBondLevels[k] = lv;
    }
  }
  const bestGrades: Record<number, 'S' | 'A' | 'B'> = {};
  if (raw.bestGrades && typeof raw.bestGrades === 'object') {
    for (const [k, v] of Object.entries(raw.bestGrades)) {
      const ch = Number(k);
      if (Number.isFinite(ch) && (v === 'S' || v === 'A' || v === 'B')) {
        bestGrades[ch] = v;
      }
    }
  }
  return {
    clearCount: Math.max(0, Math.floor(Number(raw.clearCount) || 0)),
    clearedFactions: factions,
    unlockedOfficerIds: officers,
    unlockedTreasureIds: treasures,
    maxBondLevels,
    skirmishDrillCleared: Boolean(raw.skirmishDrillCleared),
    bestGrades,
  };
}

export function loadMetaProgression(): MetaProgressionState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return normalizeMeta(memoryMeta);
  }
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return createEmptyMetaProgression();
    const parsed = normalizeMeta(JSON.parse(raw) as Partial<MetaProgressionState>);
    memoryMeta = parsed;
    return normalizeMeta(parsed);
  } catch {
    return createEmptyMetaProgression();
  }
}

export function saveMetaProgression(meta: MetaProgressionState): MetaProgressionState {
  const normalized = normalizeMeta(meta);
  memoryMeta = normalized;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // 저장 공간 제한 환경 안전 무시
    }
  }
  return normalizeMeta(normalized);
}

export function resetMetaProgression(): MetaProgressionState {
  return saveMetaProgression(createEmptyMetaProgression());
}

/**
 * 진행 중인 캠페인의 영입 무장·보물·최고 인연·전역 최고 등급을 영구 메타에 누적 병합
 */
export function syncMetaFromGameState(
  meta: MetaProgressionState,
  state: GameState,
): MetaProgressionState {
  const officerSet = new Set([...meta.unlockedOfficerIds, ...state.recruitedIds]);
  const treasureSet = new Set([...meta.unlockedTreasureIds, ...state.ownedTreasureIds]);
  const maxBondLevels = { ...meta.maxBondLevels };
  for (const [oid, b] of Object.entries(state.bonds)) {
    const prev = maxBondLevels[oid] ?? 1;
    if (b.level > prev) maxBondLevels[oid] = b.level;
  }
  const bestGrades = { ...meta.bestGrades };
  for (const rec of state.clearedChapters) {
    const prev = bestGrades[rec.chapter];
    if (!prev || GRADE_RANK[rec.grade] > GRADE_RANK[prev]) {
      bestGrades[rec.chapter] = rec.grade;
    }
  }
  return saveMetaProgression({
    ...meta,
    unlockedOfficerIds: Array.from(officerSet),
    unlockedTreasureIds: Array.from(treasureSet),
    maxBondLevels,
    bestGrades,
  });
}

/**
 * 제6장 천하통일 달성 시 클리어 횟수 및 클리어 진영 영구 기록
 */
export function recordCampaignClear(
  meta: MetaProgressionState,
  state: GameState,
): MetaProgressionState {
  const synced = syncMetaFromGameState(meta, state);
  const clearedFactions = Array.from(new Set<PlayableFactionId>([...synced.clearedFactions, state.faction]));
  return saveMetaProgression({
    ...synced,
    clearCount: synced.clearCount + 1,
    clearedFactions,
  });
}

/**
 * 40인 열전 수집률 및 단계별 영구 특전 산출
 */
export function computeCodexCompletionBonuses(
  meta: MetaProgressionState,
  extraRecruitedIds: string[] = [],
): CodexCompletionBonuses {
  const unlockedSet = new Set([...meta.unlockedOfficerIds, ...extraRecruitedIds]);
  const totalOfficers = ALL_OFFICERS.length;
  const females = ALL_OFFICERS.filter((o) => o.gender === 'female');
  const totalUnlocked = ALL_OFFICERS.filter((o) => unlockedSet.has(o.id)).length;
  const femaleUnlocked = females.filter((o) => unlockedSet.has(o.id)).length;

  const tier20 = totalUnlocked >= 20;
  const allHeroines = femaleUnlocked >= females.length;
  const all40 = totalUnlocked >= totalOfficers;

  const allStatBonus = all40 ? 5 : tier20 ? 2 : 0;
  const ldrChaBonus = allHeroines ? 3 : 0;
  const reserveBonus = all40 ? 1500 : 0;

  const unlockedTitles: string[] = [];
  if (tier20) unlockedTitles.push('초한명감 (전 능력치 +2)');
  if (allHeroines) unlockedTitles.push('화영전 군방록 완성 (통솔·매력 +3 · IF 결말)');
  if (all40) unlockedTitles.push('천하영웅록 대성 (전 능력치 +5 · 예비병 +1,500)');

  return {
    totalUnlocked,
    totalOfficers,
    femaleUnlocked,
    femaleTotal: females.length,
    tier20,
    allHeroines,
    all40,
    allStatBonus,
    ldrChaBonus,
    reserveBonus,
    ifEndingUnlocked: allHeroines || meta.clearedFactions.length >= 2,
    unlockedTitles,
  };
}

/**
 * 다회차 계승(New Game+) 특전을 신규 캠페인 초기 상태에 반영
 */
export function applyNewGamePlusToState(
  baseState: GameState,
  meta: MetaProgressionState,
): GameState {
  const bonuses = computeCodexCompletionBonuses(meta, baseState.recruitedIds);
  const mergedTreasures = Array.from(
    new Set([
      ...baseState.ownedTreasureIds,
      ...meta.unlockedTreasureIds.filter((id) => Boolean(TREASURE_MAP[id])),
    ]),
  );

  // 계승된 명보물이 초기 무장의 전용 보물이고 빈 슬롯이면 자동 장착
  const nextEquipped = { ...baseState.equippedTreasures };
  for (const tid of mergedTreasures) {
    const tr = TREASURE_MAP[tid];
    if (!tr?.preferredOwnerId) continue;
    if (baseState.recruitedIds.includes(tr.preferredOwnerId) && !nextEquipped[tr.preferredOwnerId]) {
      nextEquipped[tr.preferredOwnerId] = tid;
    }
  }

  // 이전 회차 인연 Lv.2 이상 달성 무장은 최소 Lv.2(막역 · 35점)로 계승
  const nextBonds = { ...baseState.bonds };
  for (const [oid, prevBond] of Object.entries(nextBonds)) {
    const maxLv = meta.maxBondLevels[oid] ?? 1;
    if (maxLv >= 2 && prevBond.points < 35) {
      nextBonds[oid] = {
        ...prevBond,
        points: 35,
        level: 2,
      };
    }
  }

  const nextCycle = Math.max(1, meta.clearCount) + 1;
  const reserveGain = 1500 + bonuses.reserveBonus;
  const welcomeLog = `【다회차 계승 ${nextCycle}회차 개막!】 명보물 ${mergedTreasures.length}종 계승 · 군자금 +1,000냥 · 군량 +800석 · 예비병 +${reserveGain.toLocaleString()}명 · 전직인수 +2${bonuses.allStatBonus > 0 ? ` · 열전 특전 전능력치 +${bonuses.allStatBonus}` : ''}`;

  return {
    ...baseState,
    ownedTreasureIds: mergedTreasures,
    equippedTreasures: nextEquipped,
    bonds: nextBonds,
    ngPlusCycle: nextCycle,
    codexStatBonus: bonuses.allStatBonus,
    codexLeadChaBonus: bonuses.ldrChaBonus,
    domestic: {
      ...baseState.domestic,
      gold: baseState.domestic.gold + 1000,
      food: baseState.domestic.food + 800,
      reserveTroops: baseState.domestic.reserveTroops + reserveGain,
    },
    consumables: {
      ...baseState.consumables,
      promotion_seal: (baseState.consumables.promotion_seal ?? 0) + 2,
      herb_pack: (baseState.consumables.herb_pack ?? 0) + 2,
    },
    lastCouncilReport: {
      speakerId: baseState.faction === 'chu' ? 'fanzeng' : 'zhangliang',
      title: `다회차 계승 (${nextCycle}회차) 출진 준비 완료`,
      detail: welcomeLog,
      isGreatSuccess: true,
      timestamp: Date.now(),
    },
    tacticalLog: [welcomeLog, ...baseState.tacticalLog].slice(0, 16),
  };
}
