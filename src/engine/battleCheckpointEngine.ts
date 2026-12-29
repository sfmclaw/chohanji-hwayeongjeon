import type { ConsumableId, DifficultyId, TacticalUnit, TerrainType } from '../types/game';

export const BATTLE_CHECKPOINT_KEY = 'chohanji_hwayeongjeon_battle_cp_v1';

export interface BattleTurnSnapshot {
  turn: number;
  units: TacticalUnit[];
  grid: TerrainType[][];
  battleFood: number;
  foodSpent: number;
  foodLooted: number;
  goldLooted: number;
  lootedChestIds: string[];
  lootedDepotKeys: string[];
  lootedConsumables: ConsumableId[];
  lootedEquipmentIds: string[];
  capturedOfficerIds: string[];
  logs: string[];
}

export interface BattleCheckpointData {
  stageChapter: number;
  faction: 'chu' | 'han';
  rewindsLeft: number;
  current: BattleTurnSnapshot;
  history: BattleTurnSnapshot[];
  savedAt: string;
}

let memoryCheckpoint: BattleCheckpointData | null = null;

export function getInitialRewindCharges(difficulty: DifficultyId): number {
  if (difficulty === 'story') return 5;
  if (difficulty === 'hegemon') return 2;
  return 3;
}

export function cloneTurnSnapshot(snap: BattleTurnSnapshot): BattleTurnSnapshot {
  return {
    turn: snap.turn,
    units: snap.units.map((u) => ({ ...u, statuses: { ...u.statuses } })),
    grid: snap.grid.map((row) => [...row]),
    battleFood: snap.battleFood,
    foodSpent: snap.foodSpent,
    foodLooted: snap.foodLooted,
    goldLooted: snap.goldLooted,
    lootedChestIds: [...snap.lootedChestIds],
    lootedDepotKeys: [...snap.lootedDepotKeys],
    lootedConsumables: [...snap.lootedConsumables],
    lootedEquipmentIds: [...snap.lootedEquipmentIds],
    capturedOfficerIds: [...snap.capturedOfficerIds],
    logs: [...snap.logs].slice(0, 26),
  };
}

export function pushTurnSnapshot(
  history: BattleTurnSnapshot[],
  snap: BattleTurnSnapshot,
  maxKeep = 5,
): BattleTurnSnapshot[] {
  const cloned = cloneTurnSnapshot(snap);
  const filtered = history.filter((h) => h.turn !== cloned.turn);
  return [...filtered, cloned].slice(-maxKeep);
}

/**
 * 시계 되감기 대상 스냅샷 선택:
 * - 현재 턴에 이미 움직였거나 행동한 아군이 있으면 현재 턴 시작 시점으로 복구
 * - 아무 행동도 하지 않았고 직전 턴 스냅샷이 있으면 직전 턴 시작 시점으로 되감기
 */
export function rewindToSnapshot(
  history: BattleTurnSnapshot[],
  currentTurn: number,
  anyUnitMovedOrActed: boolean,
): { target: BattleTurnSnapshot | null; remainingHistory: BattleTurnSnapshot[] } {
  if (history.length === 0) {
    return { target: null, remainingHistory: [] };
  }
  const sameTurnIdx = history.findIndex((h) => h.turn === currentTurn);
  if (anyUnitMovedOrActed && sameTurnIdx !== -1) {
    return {
      target: cloneTurnSnapshot(history[sameTurnIdx]),
      remainingHistory: history.slice(0, sameTurnIdx + 1),
    };
  }
  const prevEntries = history.filter((h) => h.turn < currentTurn);
  if (prevEntries.length > 0) {
    const target = cloneTurnSnapshot(prevEntries[prevEntries.length - 1]);
    return {
      target,
      remainingHistory: prevEntries,
    };
  }
  if (sameTurnIdx !== -1) {
    return {
      target: cloneTurnSnapshot(history[sameTurnIdx]),
      remainingHistory: history.slice(0, sameTurnIdx + 1),
    };
  }
  return { target: null, remainingHistory: history };
}

export function saveBattleCheckpoint(data: BattleCheckpointData): void {
  const cloned: BattleCheckpointData = {
    stageChapter: data.stageChapter,
    faction: data.faction,
    rewindsLeft: Math.max(0, data.rewindsLeft),
    current: cloneTurnSnapshot(data.current),
    history: data.history.map(cloneTurnSnapshot),
    savedAt: data.savedAt,
  };
  memoryCheckpoint = cloned;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(BATTLE_CHECKPOINT_KEY, JSON.stringify(cloned));
    } catch {
      // 저장 공간 제한 환경 안전 무시
    }
  }
}

export function loadBattleCheckpoint(): BattleCheckpointData | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return memoryCheckpoint
      ? {
          ...memoryCheckpoint,
          current: cloneTurnSnapshot(memoryCheckpoint.current),
          history: memoryCheckpoint.history.map(cloneTurnSnapshot),
        }
      : null;
  }
  try {
    const raw = window.localStorage.getItem(BATTLE_CHECKPOINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BattleCheckpointData;
    if (!parsed || !parsed.current || !Array.isArray(parsed.current.units)) return null;
    memoryCheckpoint = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function clearBattleCheckpoint(): void {
  memoryCheckpoint = null;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(BATTLE_CHECKPOINT_KEY);
    } catch {
      // 무시
    }
  }
}
