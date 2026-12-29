import { OFFICER_MAP } from '../data/officers';
import { DUAL_BOND_SKILLS, getClassTierDef } from '../data/progression';
import {
  createDefaultOfficerProgress,
  getBondAssistRate,
  getEffectiveStats,
  getMountMoveBonus,
} from './domesticEngine';
import type {
  AttackAngleRelation,
  BondState,
  CombatPreview,
  DifficultyId,
  DualBondSkill,
  IsoDirection,
  OfficerProgress,
  TacticalStageDef,
  TacticalUnit,
  TerrainType,
  UnitClassId,
  WarDoctrineId,
} from '../types/game';

export interface TerrainMeta {
  name: string;
  glyph: string;
  moveCost: number;
  defBonus: number; // %
  evadeBonus: number; // %
  healTurn: boolean;
}

export const TERRAIN_META: Record<TerrainType, TerrainMeta> = {
  plain: { name: '평원', glyph: '平', moveCost: 1, defBonus: 0, evadeBonus: 0, healTurn: false },
  grass: { name: '초원', glyph: '草', moveCost: 1, defBonus: 5, evadeBonus: 5, healTurn: false },
  forest: { name: '삼림', glyph: '林', moveCost: 2, defBonus: 18, evadeBonus: 12, healTurn: false },
  mountain: { name: '산악', glyph: '山', moveCost: 3, defBonus: 28, evadeBonus: 15, healTurn: false },
  castle: { name: '성채', glyph: '城', moveCost: 1, defBonus: 32, evadeBonus: 10, healTurn: true },
  bridge: { name: '교량', glyph: '橋', moveCost: 1, defBonus: -5, evadeBonus: 0, healTurn: false },
  river: { name: '하천', glyph: '水', moveCost: 99, defBonus: 0, evadeBonus: 0, healTurn: false },
  depot: { name: '병참고', glyph: '倉', moveCost: 1, defBonus: 15, evadeBonus: 5, healTurn: true },
  fire: { name: '화염', glyph: '火', moveCost: 2, defBonus: -10, evadeBonus: -5, healTurn: false },
};

export interface ClassMeta {
  move: number;
  range: number;
  baseHp: number;
}

export const CLASS_META: Record<UnitClassId, ClassMeta> = {
  dancer: { move: 4, range: 1, baseHp: 3200 },
  swordmaiden: { move: 5, range: 1, baseHp: 3600 },
  pyromancer: { move: 3, range: 2, baseHp: 3000 },
  minstrel: { move: 4, range: 2, baseHp: 3100 },
  mystic: { move: 3, range: 2, baseHp: 3200 },
  cavalry: { move: 5, range: 1, baseHp: 4000 },
  spearman: { move: 4, range: 1, baseHp: 3900 },
  archer: { move: 3, range: 2, baseHp: 3300 },
  strategist: { move: 3, range: 2, baseHp: 3050 },
};

export type StratagemId = 'fire' | 'freeze' | 'cheer' | 'heal' | 'confuse';

export interface StratagemDef {
  id: StratagemId;
  name: string;
  mpCost: number;
  range: number;
  target: 'enemy' | 'ally';
  description: string;
}

export const STRATAGEMS: StratagemDef[] = [
  { id: 'fire', name: '화계', mpCost: 14, range: 3, target: 'enemy', description: '지력 기반 화염 피해 + 2턴 화상 부여' },
  { id: 'freeze', name: '빙계', mpCost: 16, range: 3, target: 'enemy', description: '냉기 피해 + 적 부대 1턴 이동·공격 동결' },
  { id: 'cheer', name: '격려무', mpCost: 18, range: 2, target: 'ally', description: '인접 아군 1부대 재행동 부여 + 사기 +15' },
  { id: 'heal', name: '청음치유', mpCost: 14, range: 3, target: 'ally', description: '아군 실병력 대폭 회복 + 모든 상태이상 정화' },
  { id: 'confuse', name: '경국매혹', mpCost: 15, range: 3, target: 'enemy', description: '매력·지력 기반 적 혼란(행동 봉쇄 1턴)' },
];

export const ISO_DIRECTION_LABEL: Record<IsoDirection, string> = {
  NE: '북동(NE)',
  SE: '남동(SE)',
  SW: '남서(SW)',
  NW: '북서(NW)',
};

export const ANGLE_LABEL: Record<AttackAngleRelation, string> = {
  front: '정면 교전',
  flank: '측면 기습!',
  back: '배후 기습!!',
};

/**
 * 격자 벡터 (dx, dy) -> 2.5D 아이소메트릭 4방향
 * gridToIsoScreen(screenX ~ x-y, screenY ~ x+y)와 100% 일치:
 * +x = SE, -x = NW, +y = SW, -y = NE
 */
export function vectorToIsoDirection(dx: number, dy: number): IsoDirection {
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'SE' : 'NW';
  }
  return dy >= 0 ? 'SW' : 'NE';
}

export function oppositeIsoDirection(dir: IsoDirection): IsoDirection {
  if (dir === 'NE') return 'SW';
  if (dir === 'SW') return 'NE';
  if (dir === 'SE') return 'NW';
  return 'SE';
}

/**
 * 공격자가 방어자의 정면 / 측면 / 배후 중 어느 쪽을 치는지 판정
 */
export function getAttackAngleRelation(
  attackerX: number,
  attackerY: number,
  defenderX: number,
  defenderY: number,
  defenderFacing: IsoDirection,
): AttackAngleRelation {
  const travelDir = vectorToIsoDirection(defenderX - attackerX, defenderY - attackerY);
  if (travelDir === defenderFacing) return 'back';
  if (travelDir === oppositeIsoDirection(defenderFacing)) return 'front';
  return 'flank';
}

export function getAngleDamageMult(angle: AttackAngleRelation): number {
  if (angle === 'back') return 1.35;
  if (angle === 'flank') return 1.2;
  return 1.0;
}

export function getElevationMult(attackerElev: number, defenderElev: number): number {
  const diff = attackerElev - defenderElev;
  if (diff > 0) return 1 + diff * 0.08;
  if (diff < 0) return Math.max(0.84, 1 + diff * 0.06);
  return 1.0;
}

export function getUnitEffectiveRange(unit: TacticalUnit): number {
  const off = OFFICER_MAP[unit.officerId];
  if (!off) return 1;
  return CLASS_META[off.unitClass].range + getClassTierDef(off.unitClass, unit.classTier).rangeBonus;
}

export function initBattleUnits(
  stage: TacticalStageDef,
  faction: 'chu' | 'han',
  difficulty: DifficultyId,
  training: number,
  equippedTreasures: Record<string, string>,
  enemyMoralePenalty = 0,
  officerProgressMap?: Record<string, OfficerProgress>,
  customDeployRoster?: string[],
  battleMods?: {
    order?: number;
    doctrine?: WarDoctrineId;
    garrisonMoraleDrain?: number;
    codexStatBonus?: number;
    codexLeadChaBonus?: number;
  },
): TacticalUnit[] {
  const defaultAllySpawns = faction === 'chu' ? stage.chuAllies : stage.hanAllies;
  const enemySpawns = faction === 'chu' ? stage.chuEnemies : stage.hanEnemies;
  const enemyTroopMult = stage.isTutorialSkirmish
    ? 1.0
    : difficulty === 'story'
      ? 0.85
      : difficulty === 'koei'
        ? 1.0
        : 1.18;
  const orderVal = battleMods?.order;
  const orderMoraleBonus = orderVal !== undefined ? Math.max(0, Math.round((orderVal - 55) * 0.32)) : 0;
  const orderSpiritBonus = orderVal !== undefined ? (orderVal >= 85 ? 10 : orderVal >= 70 ? 5 : 0) : 0;
  const doctrine = battleMods?.doctrine;
  const doctrineAllyMorale = doctrine === 'hearts_and_minds' ? 10 : 0;
  const doctrineAllySpirit = doctrine === 'vanguard_rush' ? 20 : 0;
  const doctrineEnemyMoralePenalty = doctrine === 'hearts_and_minds' ? 8 : 0;
  const garrisonMoraleDrain = battleMods?.garrisonMoraleDrain ?? 0;

  const units: TacticalUnit[] = [];

  const allyList =
    stage.isTutorialSkirmish
      ? defaultAllySpawns
      : customDeployRoster && customDeployRoster.length > 0
        ? defaultAllySpawns
            .map((slot, i) => ({ officerId: customDeployRoster[i], x: slot.x, y: slot.y }))
            .filter((item): item is { officerId: string; x: number; y: number } => Boolean(item.officerId))
        : defaultAllySpawns;

  allyList.forEach((sp, i) => {
    const off = OFFICER_MAP[sp.officerId];
    if (!off) return;
    const prog = officerProgressMap?.[sp.officerId] ?? createDefaultOfficerProgress(sp.officerId, training);
    const stats = getEffectiveStats(sp.officerId, equippedTreasures, officerProgressMap, {
      allStat: battleMods?.codexStatBonus,
      ldrCha: battleMods?.codexLeadChaBonus,
    });
    const tierDef = getClassTierDef(off.unitClass, prog.classTier);
    const maxTroops = Math.max(2500, prog.maxTroops);
    const startTroops = stage.isTutorialSkirmish
      ? maxTroops
      : Math.max(500, Math.min(maxTroops, prog.troops > 0 ? prog.troops : maxTroops));
    const maxMp = Math.max(40, Math.round(stats.int * 0.9) + tierDef.mpBonus);

    units.push({
      uid: `ally_${i}_${off.id}`,
      officerId: off.id,
      side: 'ally',
      x: sp.x,
      y: sp.y,
      hp: startTroops,
      maxHp: maxTroops,
      mp: maxMp,
      maxMp,
      morale: Math.min(120, 98 + Math.round(stats.cha * 0.12) + orderMoraleBonus + doctrineAllyMorale),
      spirit: stage.isTutorialSkirmish ? 100 : Math.min(100, 35 + orderSpiritBonus + doctrineAllySpirit),
      hasMoved: false,
      hasActed: false,
      statuses: {},
      facing: 'right',
      isoFacing: 'NE',
      level: prog.level,
      exp: prog.exp,
      classTier: prog.classTier,
      rankId: prog.rankId,
    });
  });

  const baseEnemyTroops = stage.isTraining ? 2600 : 3200 + stage.chapter * 650;
  const enemyLevel = stage.isTraining ? 2 : Math.max(1, stage.chapter * 2 - 1);

  enemySpawns.forEach((sp, i) => {
    const off = OFFICER_MAP[sp.officerId];
    if (!off) return;
    const stats = off.stats;
    const bossBonus = sp.boss ? 1600 : 0;
    const maxTroops = stage.isTutorialSkirmish
      ? sp.boss
        ? 2100
        : 1650
      : Math.round((baseEnemyTroops + stats.ldr * 8 + bossBonus) * enemyTroopMult);
    const maxMp = Math.max(36, Math.round(stats.int * 0.85));

    units.push({
      uid: `enemy_${i}_${off.id}`,
      officerId: off.id,
      side: 'enemy',
      x: sp.x,
      y: sp.y,
      hp: maxTroops,
      maxHp: maxTroops,
      mp: maxMp,
      maxMp,
      morale: Math.max(
        45,
        92 - enemyMoralePenalty - doctrineEnemyMoralePenalty - garrisonMoraleDrain + (difficulty === 'hegemon' ? 12 : 0),
      ),
      spirit: 25,
      hasMoved: false,
      hasActed: false,
      statuses: {},
      facing: 'left',
      // 교습전 선봉 교관은 NE를 보게 배치해 배후 기습 체험 유도
      isoFacing: stage.isTutorialSkirmish && !sp.boss ? 'NE' : 'SW',
      level: sp.boss ? enemyLevel + 2 : enemyLevel,
      exp: 0,
      classTier: stage.isTutorialSkirmish ? 1 : stage.chapter >= 5 ? 3 : stage.chapter >= 3 ? 2 : 1,
      rankId: stage.isTutorialSkirmish ? 'sima' : stage.chapter >= 5 ? 'sifang' : stage.chapter >= 3 ? 'zahao' : 'sima',
      boss: sp.boss,
    });
  });

  return units;
}

export function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * BFS 이동 가능 타일 · 비용 · 부모 노드 맵 계산 (지형 비용 + 전직/군마 이동력 + 적 ZOC, 검희는 ZOC 돌파)
 */
export function getReachablePathMap(
  unit: TacticalUnit,
  units: TacticalUnit[],
  grid: TerrainType[][],
  officerProgressMap?: Record<string, OfficerProgress>,
): {
  reachable: Array<{ x: number; y: number }>;
  costMap: Map<string, number>;
  parentMap: Map<string, string>;
} {
  const startKey = `${unit.x},${unit.y}`;
  const off = OFFICER_MAP[unit.officerId];
  const costMap = new Map<string, number>([[startKey, 0]]);
  const parentMap = new Map<string, string>();
  if (!off || unit.statuses.frozen || unit.statuses.confused) {
    return { reachable: [{ x: unit.x, y: unit.y }], costMap, parentMap };
  }
  const h = grid.length;
  const w = grid[0].length;
  const tierDef = getClassTierDef(off.unitClass, unit.classTier ?? 1);
  let maxMove =
    CLASS_META[off.unitClass].move +
    tierDef.moveBonus +
    (unit.side === 'ally' ? getMountMoveBonus(officerProgressMap?.[unit.officerId]) : 0);

  if (off.unitClass === 'cavalry' && (off.id === 'xiangying' || off.id === 'moduyanji')) {
    maxMove += 1;
  }

  const ignoreZoc = off.unitClass === 'swordmaiden';
  const occupiedByEnemy = new Set<string>();
  const occupiedByAlly = new Set<string>();
  const zocSet = new Set<string>();

  for (const u of units) {
    if (u.hp <= 0 || u.uid === unit.uid) continue;
    const key = `${u.x},${u.y}`;
    if (u.side !== unit.side) {
      occupiedByEnemy.add(key);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        zocSet.add(`${u.x + dx},${u.y + dy}`);
      }
    } else {
      occupiedByAlly.add(key);
    }
  }

  const queue: Array<{ x: number; y: number; cost: number }> = [{ x: unit.x, y: unit.y, cost: 0 }];
  const reachable: Array<{ x: number; y: number }> = [{ x: unit.x, y: unit.y }];
  const reachableSet = new Set<string>([startKey]);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currKey = `${curr.x},${curr.y}`;
    if (!ignoreZoc && (curr.x !== unit.x || curr.y !== unit.y) && zocSet.has(currKey)) {
      continue;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const key = `${nx},${ny}`;
      if (occupiedByEnemy.has(key)) continue;

      const t = grid[ny][nx];
      let stepCost = TERRAIN_META[t].moveCost;
      if (off.id === 'pengyue' && (t === 'forest' || t === 'grass')) stepCost = 1;
      if (off.id === 'xufu' && t === 'fire') stepCost = 1;
      if (stepCost >= 99) continue;

      const newCost = curr.cost + stepCost;
      if (newCost > maxMove) continue;

      const prev = costMap.get(key);
      if (prev === undefined || newCost < prev) {
        costMap.set(key, newCost);
        parentMap.set(key, currKey);
        queue.push({ x: nx, y: ny, cost: newCost });
        if (!occupiedByAlly.has(key) && !reachableSet.has(key)) {
          reachableSet.add(key);
          reachable.push({ x: nx, y: ny });
        }
      }
    }
  }
  return { reachable, costMap, parentMap };
}

/**
 * BFS 이동 가능 타일 계산 (기존 API 100% 호환)
 */
export function getReachableTiles(
  unit: TacticalUnit,
  units: TacticalUnit[],
  grid: TerrainType[][],
  officerProgressMap?: Record<string, OfficerProgress>,
): Array<{ x: number; y: number }> {
  return getReachablePathMap(unit, units, grid, officerProgressMap).reachable;
}

/**
 * parentMap 역추적을 통한 타일별 실제 직교 행군 경로 복원
 */
export function findMovePath(
  unit: TacticalUnit,
  targetX: number,
  targetY: number,
  units: TacticalUnit[],
  grid: TerrainType[][],
  officerProgressMap?: Record<string, OfficerProgress>,
): Array<{ x: number; y: number }> {
  if (unit.x === targetX && unit.y === targetY) {
    return [{ x: unit.x, y: unit.y }];
  }
  const { parentMap, costMap } = getReachablePathMap(unit, units, grid, officerProgressMap);
  const startKey = `${unit.x},${unit.y}`;
  const targetKey = `${targetX},${targetY}`;
  if (!costMap.has(targetKey)) {
    return [{ x: unit.x, y: unit.y }];
  }
  const path: Array<{ x: number; y: number }> = [];
  let cursor: string | undefined = targetKey;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const [xs, ys] = cursor.split(',');
    path.push({ x: Number(xs), y: Number(ys) });
    if (cursor === startKey) break;
    cursor = parentMap.get(cursor);
  }
  path.reverse();
  if (path.length === 0 || path[0].x !== unit.x || path[0].y !== unit.y) {
    return [{ x: unit.x, y: unit.y }];
  }
  return path;
}

/**
 * 중심 타일 기준 맨해튼 거리 마름모 사거리 타일 집합 계산
 */
export function getRangeDiamondTiles(
  centerX: number,
  centerY: number,
  minRange: number,
  maxRange: number,
  gridW: number,
  gridH: number,
): Set<string> {
  const result = new Set<string>();
  for (let dy = -maxRange; dy <= maxRange; dy++) {
    const rem = maxRange - Math.abs(dy);
    for (let dx = -rem; dx <= rem; dx++) {
      const dist = Math.abs(dx) + Math.abs(dy);
      if (dist < minRange) continue;
      const nx = centerX + dx;
      const ny = centerY + dy;
      if (nx >= 0 && ny >= 0 && nx < gridW && ny < gridH) {
        result.add(`${nx},${ny}`);
      }
    }
  }
  return result;
}

export function getAttackableTargets(
  unit: TacticalUnit,
  units: TacticalUnit[],
  overrideRange?: number,
): TacticalUnit[] {
  const range = overrideRange ?? getUnitEffectiveRange(unit);
  return units.filter(
    (other) =>
      other.hp > 0 &&
      other.side !== unit.side &&
      manhattan(unit.x, unit.y, other.x, other.y) <= range,
  );
}

/**
 * 병과 상성 계수 (기병 > 검·창병 > 궁병 > 기병)
 */
export function getClassMatchupMult(atkClass: UnitClassId, defClass: UnitClassId): number {
  const isAtkCav = atkClass === 'cavalry';
  const isDefCav = defClass === 'cavalry';
  const isAtkInf = atkClass === 'spearman' || atkClass === 'swordmaiden';
  const isDefInf = defClass === 'spearman' || defClass === 'swordmaiden';
  const isAtkArc = atkClass === 'archer';
  const isDefArc = defClass === 'archer';

  if (isAtkCav && isDefInf) return 1.22;
  if (isAtkInf && isDefArc) return 1.18;
  if (isAtkArc && isDefCav) return 1.18;
  if (isAtkInf && isDefCav) return 0.88;
  return 1.0;
}

export interface CombatCalcOptions {
  elevationGrid?: number[][];
  officerProgress?: Record<string, OfficerProgress>;
  isStarving?: boolean;
}

/**
 * 사전 교전 예측(CombatPreview) 계산 — resolveBasicAttack과 동일한 공식 보장
 */
export function computeCombatPreview(
  attacker: TacticalUnit,
  defender: TacticalUnit,
  _allUnits: TacticalUnit[],
  grid: TerrainType[][],
  equippedTreasures: Record<string, string>,
  _bonds: Record<string, BondState>,
  options: CombatCalcOptions = {},
): CombatPreview {
  const atkOff = OFFICER_MAP[attacker.officerId];
  const defOff = OFFICER_MAP[defender.officerId];
  const atkStats = getEffectiveStats(
    attacker.officerId,
    attacker.side === 'ally' ? equippedTreasures : {},
    attacker.side === 'ally' ? options.officerProgress : {},
  );
  const defStats = getEffectiveStats(
    defender.officerId,
    defender.side === 'ally' ? equippedTreasures : {},
    defender.side === 'ally' ? options.officerProgress : {},
  );

  const defTerrain = TERRAIN_META[grid[defender.y]?.[defender.x] ?? 'plain'];
  const classMult = getClassMatchupMult(atkOff.unitClass, defOff.unitClass);
  const atkTierDef = getClassTierDef(atkOff.unitClass, attacker.classTier ?? 1);
  const defTierDef = getClassTierDef(defOff.unitClass, defender.classTier ?? 1);

  const angle = getAttackAngleRelation(attacker.x, attacker.y, defender.x, defender.y, defender.isoFacing ?? 'SW');
  const angleMult = getAngleDamageMult(angle);

  const atkElev = options.elevationGrid?.[attacker.y]?.[attacker.x] ?? 0;
  const defElev = options.elevationGrid?.[defender.y]?.[defender.x] ?? 0;
  const elevationDiff = atkElev - defElev;
  const elevationMult = getElevationMult(atkElev, defElev);

  const nearRiver = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const nx = attacker.x + dx;
    const ny = attacker.y + dy;
    return ny >= 0 && ny < grid.length && nx >= 0 && nx < grid[0].length && grid[ny][nx] === 'river';
  });
  const backwaterBonus = atkOff.id === 'hanxin' && (attacker.hp / attacker.maxHp <= 0.6 || nearRiver) ? 1.25 : 1.0;

  const troopScale = 0.65 + 0.35 * Math.min(1.3, attacker.hp / 3800);
  const rawBase = (520 + atkStats.war * 8.2 + atkStats.ldr * 3.1 - defStats.ldr * 3.8) * troopScale;
  const moraleFactor = 0.78 + Math.min(1.2, attacker.morale / 100) * 0.25;
  const totalDefPct = Math.min(60, defTerrain.defBonus + defTierDef.defBonusPct);
  const terrainFactor = 1 - totalDefPct / 100;
  const starveFactor = attacker.side === 'ally' && options.isStarving ? 0.75 : 1.0;

  let expectedDamage = Math.max(
    260,
    Math.round(
      rawBase *
        classMult *
        atkTierDef.atkMult *
        angleMult *
        elevationMult *
        moraleFactor *
        terrainFactor *
        backwaterBonus *
        starveFactor,
    ),
  );
  if (defender.statuses.weakened) expectedDamage = Math.round(expectedDamage * 1.22);

  let critChance =
    (atkOff.unitClass === 'swordmaiden' ? 0.24 : 0.1) +
    atkTierDef.critBonus +
    (attacker.morale >= 105 ? 0.08 : 0);
  if (angle === 'flank') critChance += 0.1;
  if (angle === 'back') critChance = Math.min(0.85, critChance * 2);

  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const lethal = defender.hp - expectedDamage <= 0;
  const canCounter =
    !lethal &&
    angle !== 'back' &&
    !defender.statuses.frozen &&
    !defender.statuses.confused &&
    dist <= getUnitEffectiveRange(defender);

  const expectedCounter = canCounter
    ? Math.max(
        180,
        Math.round(
          (290 + defStats.war * 4.4 - atkStats.ldr * 2.5) *
            defTierDef.atkMult *
            (defOff.unitClass === 'swordmaiden' ? 1.15 : 1) *
            (defender.hp / Math.max(1, defender.maxHp) * 0.4 + 0.6),
        ),
      )
    : 0;

  const isMonarch = defender.officerId === 'xiangyu' || defender.officerId === 'liubang';
  const captureChance = lethal && !isMonarch ? (angle === 'back' ? 0.65 : 0.4) : 0;
  const expectedExp = (lethal ? 74 : 26) + (angle === 'back' ? 6 : 0);

  return {
    attackerUid: attacker.uid,
    defenderUid: defender.uid,
    expectedDamage,
    expectedCounter,
    angle,
    angleMult,
    elevationDiff,
    elevationMult,
    classMult,
    critChance,
    canCounter,
    expectedExp,
    lethal,
    captureChance,
  };
}

export interface AttackResult {
  damage: number;
  counterDamage: number;
  assistName?: string;
  isCritical: boolean;
  angle: AttackAngleRelation;
  elevationDiff: number;
  expGain: number;
  captured: boolean;
  summary: string;
}

export function resolveBasicAttack(
  attacker: TacticalUnit,
  defender: TacticalUnit,
  allUnits: TacticalUnit[],
  grid: TerrainType[][],
  equippedTreasures: Record<string, string>,
  bonds: Record<string, BondState>,
  rng: () => number = Math.random,
  options: CombatCalcOptions = {},
): AttackResult {
  const atkOff = OFFICER_MAP[attacker.officerId];
  const defOff = OFFICER_MAP[defender.officerId];
  const preview = computeCombatPreview(attacker, defender, allUnits, grid, equippedTreasures, bonds, options);

  const isCritical = rng() < preview.critChance;
  let damage = Math.round(preview.expectedDamage * (isCritical ? 1.35 : 1));

  // 인접 아군 인연 합심 추격타 판정
  let assistName: string | undefined;
  if (attacker.side === 'ally') {
    const adjAlly = allUnits.find(
      (u) =>
        u.hp > 0 &&
        u.side === 'ally' &&
        u.uid !== attacker.uid &&
        manhattan(u.x, u.y, defender.x, defender.y) <= 2,
    );
    if (adjAlly) {
      const b = bonds[adjAlly.officerId];
      const assistRate = getBondAssistRate(b?.level ?? 1) + (adjAlly.officerId === 'liubang' ? 0.1 : 0);
      if (assistRate > 0 && rng() < assistRate) {
        assistName = OFFICER_MAP[adjAlly.officerId]?.name;
        damage += 420;
      }
    }
  }

  const lethal = defender.hp - damage <= 0;
  const counterDamage = lethal ? 0 : preview.expectedCounter;
  const isMonarch = defender.officerId === 'xiangyu' || defender.officerId === 'liubang';
  const captured =
    attacker.side === 'ally' &&
    lethal &&
    !isMonarch &&
    rng() < (preview.angle === 'back' ? 0.65 : 0.4);
  const expGain = (lethal ? 74 : 26) + (preview.angle === 'back' ? 6 : 0);

  const parts = [`${atkOff.name} → ${defOff.name} 피해 ${damage.toLocaleString()}명`];
  if (preview.angle !== 'front') parts.push(`[${ANGLE_LABEL[preview.angle]}]`);
  if (preview.elevationDiff > 0) parts.push(`[고지대 +${preview.elevationDiff * 8}%]`);
  if (isCritical) parts.push('(치명타!)');
  if (assistName) parts.push(`[${assistName} 합심 추격 +420]`);
  if (counterDamage > 0) parts.push(`· 반격 ${counterDamage.toLocaleString()}명`);
  else if (preview.angle === 'back' && !lethal) parts.push('· 반격 봉쇄');
  if (captured) parts.push(`· 【${defOff.name} 생포!】`);

  return {
    damage,
    counterDamage,
    assistName,
    isCritical,
    angle: preview.angle,
    elevationDiff: preview.elevationDiff,
    expGain,
    captured,
    summary: parts.join(' '),
  };
}

/**
 * 실시간 EXP 부여 및 전장 내 즉각 레벨업
 */
export function grantUnitExp(
  unit: TacticalUnit,
  expGain: number,
): { updatedUnit: TacticalUnit; leveledUp: boolean } {
  if (unit.level >= 30 || expGain <= 0) {
    return { updatedUnit: unit, leveledUp: false };
  }
  let level = unit.level;
  let exp = unit.exp + expGain;
  let maxHp = unit.maxHp;
  let hp = unit.hp;
  let leveledUp = false;

  while (exp >= 100 && level < 30) {
    exp -= 100;
    level += 1;
    maxHp = Math.min(15000, maxHp + 110);
    hp = Math.min(maxHp, hp + 220);
    leveledUp = true;
  }
  return {
    updatedUnit: { ...unit, level, exp, maxHp, hp },
    leveledUp,
  };
}

export function applyStratagem(
  caster: TacticalUnit,
  target: TacticalUnit,
  stratagemId: StratagemId,
  grid: TerrainType[][],
  equippedTreasures: Record<string, string>,
  officerProgress?: Record<string, OfficerProgress>,
): { updatedTarget: TacticalUnit; log: string; nextGrid: TerrainType[][]; mpCost: number; amount: number; expGain: number } {
  const casterOff = OFFICER_MAP[caster.officerId];
  const targetOff = OFFICER_MAP[target.officerId];
  const cStats = getEffectiveStats(
    caster.officerId,
    caster.side === 'ally' ? equippedTreasures : {},
    caster.side === 'ally' ? officerProgress : {},
  );
  const tStats = getEffectiveStats(
    target.officerId,
    target.side === 'ally' ? equippedTreasures : {},
    target.side === 'ally' ? officerProgress : {},
  );
  const tierDef = getClassTierDef(casterOff.unitClass, caster.classTier ?? 1);
  const def = STRATAGEMS.find((s) => s.id === stratagemId)!;
  const nextGrid = grid.map((r) => [...r]);
  const updated = { ...target, statuses: { ...target.statuses } };
  let log = '';
  let amount = 0;
  let expGain = 24;

  if (stratagemId === 'fire') {
    const fireBonus = casterOff.id === 'xufu' ? 1.35 : casterOff.id === 'huangsulian' || casterOff.id === 'weitai' ? 1.2 : 1;
    const immune = targetOff.id === 'xufu';
    amount = immune
      ? 240
      : Math.max(600, Math.round((820 + (cStats.int - tStats.int * 0.4) * 14) * fireBonus * tierDef.stratagemMult));
    updated.hp = Math.max(0, updated.hp - amount);
    updated.statuses.burning = 2;
    if (nextGrid[target.y][target.x] !== 'river' && nextGrid[target.y][target.x] !== 'castle') {
      nextGrid[target.y][target.x] = 'fire';
    }
    if (updated.hp === 0) expGain = 70;
    log = `${casterOff.name}의 화계! ${targetOff.name}에게 업화 피해 ${amount.toLocaleString()}명 및 화상 부여.`;
  } else if (stratagemId === 'freeze') {
    const iceBonus = casterOff.id === 'lvzhi' || casterOff.id === 'jilan' || casterOff.id === 'tianliuer' ? 1.2 : 1;
    amount = Math.max(500, Math.round((680 + (cStats.int - tStats.int * 0.38) * 12) * iceBonus * tierDef.stratagemMult));
    updated.hp = Math.max(0, updated.hp - amount);
    updated.statuses.frozen = 1;
    updated.statuses.weakened = 2;
    if (updated.hp === 0) expGain = 70;
    log = `${casterOff.name}의 빙계! ${targetOff.name}에게 한기 피해 ${amount.toLocaleString()}명 · 1턴 동결!`;
  } else if (stratagemId === 'cheer') {
    updated.hasMoved = false;
    updated.hasActed = false;
    updated.morale = Math.min(120, updated.morale + 15);
    updated.statuses.rallied = 2;
    expGain = 28;
    log = `${casterOff.name}의 격려무! ${targetOff.name} 부대가 재행동 및 사기 +15를 얻었습니다!`;
  } else if (stratagemId === 'heal') {
    const healBonus = casterOff.id === 'qiji' ? 1.3 : casterOff.id === 'yulian' || casterOff.id === 'guanfuren' ? 1.25 : 1;
    amount = Math.round((950 + cStats.int * 9 + cStats.pol * 5) * healBonus * tierDef.healMult);
    updated.hp = Math.min(updated.maxHp, updated.hp + amount);
    delete updated.statuses.burning;
    delete updated.statuses.frozen;
    delete updated.statuses.confused;
    delete updated.statuses.weakened;
    expGain = 26;
    log = `${casterOff.name}의 청음치유! ${targetOff.name} 병력 +${amount.toLocaleString()}명 회복 및 정화.`;
  } else {
    amount = Math.max(300, Math.round((390 + (cStats.cha - tStats.int * 0.35) * 9) * tierDef.stratagemMult));
    updated.hp = Math.max(0, updated.hp - amount);
    updated.statuses.confused = 1;
    updated.morale = Math.max(20, updated.morale - 14);
    expGain = 28;
    log = `${casterOff.name}의 경국매혹! ${targetOff.name} 피해 ${amount.toLocaleString()}명 · 혼란 및 사기 -14!`;
  }

  return { updatedTarget: updated, log, nextGrid, mpCost: def.mpCost, amount, expGain };
}

export function executeUltimateSkill(
  caster: TacticalUnit,
  centerX: number,
  centerY: number,
  units: TacticalUnit[],
  grid: TerrainType[][],
  expMult = 1,
): { nextUnits: TacticalUnit[]; nextGrid: TerrainType[][]; log: string } {
  const off = OFFICER_MAP[caster.officerId];
  const ult = off.ultimate;
  if (!ult) return { nextUnits: units, nextGrid: grid, log: '전용 오의가 없습니다.' };

  const scaledPower = Math.round(ult.power * 26);
  const nextGrid = grid.map((r) => [...r]);
  const hitNames: string[] = [];

  const nextUnits = units.map((u) => {
    if (u.hp <= 0) return u;
    if (u.uid === caster.uid) {
      return grantUnitExp({ ...u, spirit: 0, hasActed: true }, Math.round(45 * expMult)).updatedUnit;
    }
    const dist = manhattan(u.x, u.y, centerX, centerY);
    if (dist > ult.radius) return u;

    const uOff = OFFICER_MAP[u.officerId];
    if (ult.kind === 'aoe_heal') {
      if (u.side === caster.side) {
        hitNames.push(uOff.name);
        return {
          ...u,
          hp: Math.min(u.maxHp, u.hp + scaledPower),
          morale: Math.min(120, u.morale + 14),
          statuses: { rallied: 2 },
        };
      }
      return { ...u, morale: Math.max(20, u.morale - 12), statuses: { ...u.statuses, weakened: 2 } };
    }

    if (u.side !== caster.side) {
      hitNames.push(uOff.name);
      const nextStatuses = { ...u.statuses };
      if (ult.kind === 'aoe_fire') {
        nextStatuses.burning = 2;
        if (nextGrid[u.y][u.x] !== 'river' && nextGrid[u.y][u.x] !== 'castle') {
          nextGrid[u.y][u.x] = 'fire';
        }
      } else if (ult.kind === 'aoe_freeze') {
        nextStatuses.frozen = 1;
        nextStatuses.weakened = 2;
      } else if (ult.kind === 'aoe_confuse') {
        nextStatuses.confused = 1;
      }
      return {
        ...u,
        hp: Math.max(0, u.hp - scaledPower),
        morale: Math.max(15, u.morale - 12),
        statuses: nextStatuses,
      };
    }
    return u;
  });

  return {
    nextUnits,
    nextGrid,
    log: `【오의 발동】 ${off.name} 『${ult.name}』! (위력 ${scaledPower.toLocaleString()}명) 대상: ${hitNames.join('·') || '범위 제압'}`,
  };
}

/**
 * 2인 인연 합체 연환 오의 가용 목록 조회 (거리 2 이내 + 천명지교 Lv.4 또는 서약 + 투지 조건)
 */
export function getAvailableDualSkills(
  unit: TacticalUnit,
  allUnits: TacticalUnit[],
  bonds: Record<string, BondState>,
  swornDualIds: string[] = [],
): Array<{ skill: DualBondSkill; partner: TacticalUnit }> {
  if (unit.side !== 'ally' || unit.hasActed || unit.spirit < 70) return [];
  const results: Array<{ skill: DualBondSkill; partner: TacticalUnit }> = [];
  for (const skill of DUAL_BOND_SKILLS) {
    const [a, b] = skill.partners;
    const partnerId = unit.officerId === a ? b : unit.officerId === b ? a : null;
    if (!partnerId) continue;
    const partner = allUnits.find(
      (u) => u.side === 'ally' && u.hp > 0 && u.officerId === partnerId && u.uid !== unit.uid,
    );
    if (!partner || partner.spirit < 50) continue;
    if (manhattan(unit.x, unit.y, partner.x, partner.y) > 2) continue;

    const isSworn = swornDualIds.includes(skill.id);
    const bondReady = (bonds[a]?.level ?? 1) >= 4 && (bonds[b]?.level ?? 1) >= 4;
    if (isSworn || bondReady) {
      results.push({ skill, partner });
    }
  }
  return results;
}

export function executeDualBondSkill(
  caster: TacticalUnit,
  partner: TacticalUnit,
  skill: DualBondSkill,
  centerX: number,
  centerY: number,
  units: TacticalUnit[],
  grid: TerrainType[][],
): { nextUnits: TacticalUnit[]; nextGrid: TerrainType[][]; log: string } {
  const nextGrid = grid.map((r) => [...r]);
  const hitNames: string[] = [];

  const nextUnits = units.map((u) => {
    if (u.hp <= 0) return u;
    if (u.uid === caster.uid) {
      return grantUnitExp({ ...u, spirit: Math.max(0, u.spirit - 70), hasActed: true }, 55).updatedUnit;
    }
    if (u.uid === partner.uid) {
      return grantUnitExp({ ...u, spirit: Math.max(0, u.spirit - 50) }, 45).updatedUnit;
    }
    const dist = manhattan(u.x, u.y, centerX, centerY);
    if (dist > skill.radius) return u;
    const uOff = OFFICER_MAP[u.officerId];

    if (skill.kind === 'aoe_heal') {
      if (u.side === caster.side) {
        hitNames.push(uOff.name);
        return {
          ...u,
          hp: Math.min(u.maxHp, u.hp + skill.powerTroops),
          morale: Math.min(120, u.morale + 18),
          statuses: { rallied: 2 },
        };
      }
      return u;
    }

    if (u.side !== caster.side) {
      hitNames.push(uOff.name);
      const nextStatuses = { ...u.statuses };
      if (skill.kind === 'aoe_fire') {
        nextStatuses.burning = 2;
        if (nextGrid[u.y][u.x] !== 'river' && nextGrid[u.y][u.x] !== 'castle') {
          nextGrid[u.y][u.x] = 'fire';
        }
      } else if (skill.kind === 'aoe_freeze') {
        nextStatuses.frozen = 1;
        nextStatuses.weakened = 2;
      } else if (skill.kind === 'aoe_confuse') {
        nextStatuses.confused = 1;
        nextStatuses.weakened = 2;
      } else {
        nextStatuses.weakened = 2;
      }
      return {
        ...u,
        hp: Math.max(0, u.hp - skill.powerTroops),
        morale: Math.max(10, u.morale - 18),
        statuses: nextStatuses,
      };
    }
    return u;
  });

  return {
    nextUnits,
    nextGrid,
    log: `【인연 합체 오의!!】 『${skill.name}』 작렬! (위력 ${skill.powerTroops.toLocaleString()}명) 대상: ${hitNames.join('·') || '적진 전체'}`,
  };
}

/**
 * 매 턴 행군 군량 차감 및 기아 상태 판정
 */
export function consumeTurnFood(
  currentFood: number,
  units: TacticalUnit[],
  options?: { agriculture?: number; doctrine?: WarDoctrineId; extraSavePct?: number },
): { nextFood: number; consumed: number; isStarving: boolean } {
  const baseConsumed = units
    .filter((u) => u.side === 'ally' && u.hp > 0)
    .reduce((sum, u) => sum + Math.max(18, Math.round(u.hp / 160)), 0);
  const agriSavePct =
    options?.agriculture !== undefined
      ? Math.min(20, Math.max(0, Math.floor((options.agriculture - 50) * 0.4)))
      : 0;
  const totalSavePct = Math.min(30, agriSavePct + (options?.extraSavePct ?? 0));
  const doctrineMult = options?.doctrine === 'supply_guard' ? 0.75 : 1;
  const consumed = Math.max(10, Math.round(baseConsumed * ((100 - totalSavePct) / 100) * doctrineMult));
  const nextFood = Math.max(0, currentFood - consumed);
  return { nextFood, consumed, isStarving: nextFood <= 0 };
}

/**
 * 인접 전용 단기접전 · 전장 회유 활성화 조건
 */
export function canTriggerAdjacentDuel(ally: TacticalUnit, enemy: TacticalUnit): boolean {
  return (
    ally.side === 'ally' &&
    enemy.side === 'enemy' &&
    ally.hp > 0 &&
    enemy.hp > 0 &&
    !ally.hasActed &&
    manhattan(ally.x, ally.y, enemy.x, enemy.y) === 1
  );
}

export function canTriggerFieldPersuade(
  ally: TacticalUnit,
  enemy: TacticalUnit,
  diplomacyTargetId?: string,
): boolean {
  if (
    ally.side !== 'ally' ||
    enemy.side !== 'enemy' ||
    ally.hp <= 0 ||
    enemy.hp <= 0 ||
    ally.hasActed ||
    enemy.boss ||
    manhattan(ally.x, ally.y, enemy.x, enemy.y) !== 1
  ) {
    return false;
  }
  return (
    enemy.officerId === diplomacyTargetId ||
    enemy.morale <= 75 ||
    enemy.hp / Math.max(1, enemy.maxHp) <= 0.45
  );
}

/**
 * 턴 개시 시 지형 보급(성채·병참고)·화상 피해·기아 사기 하락 처리
 */
export function processTurnStartEffects(
  units: TacticalUnit[],
  side: 'ally' | 'enemy',
  grid: TerrainType[][],
  isStarving = false,
): { nextUnits: TacticalUnit[]; logs: string[] } {
  const logs: string[] = [];
  const nextUnits = units.map((u) => {
    if (u.hp <= 0 || u.side !== side) return u;
    const off = OFFICER_MAP[u.officerId];
    const next = {
      ...u,
      hasMoved: false,
      hasActed: false,
      statuses: { ...u.statuses },
    };
    const terrain = grid[u.y][u.x];
    if (TERRAIN_META[terrain].healTurn && u.hp < u.maxHp && !(side === 'ally' && isStarving)) {
      const rec = Math.round(u.maxHp * 0.1);
      next.hp = Math.min(next.maxHp, next.hp + rec);
      logs.push(`${off.name}, ${TERRAIN_META[terrain].name} 보급으로 병력 +${rec.toLocaleString()}명 회복.`);
    }
    if ((terrain === 'fire' || next.statuses.burning) && off.id !== 'xufu') {
      const burn = 320;
      next.hp = Math.max(1, next.hp - burn);
      logs.push(`${off.name}, 화염 피해 -${burn.toLocaleString()}명.`);
    }
    if (side === 'ally' && isStarving) {
      next.morale = Math.max(20, next.morale - 15);
    }
    next.spirit = Math.min(100, next.spirit + 15);
    (['frozen', 'confused', 'burning', 'weakened', 'rallied'] as const).forEach((st) => {
      if (next.statuses[st]) {
        next.statuses[st]! -= 1;
        if (next.statuses[st]! <= 0) delete next.statuses[st];
      }
    });
    return next;
  });
  if (side === 'ally' && isStarving) {
    logs.unshift('【기아 경고!】 군량이 바닥나 아군 전 부대의 사기 -15 및 공격력이 급감했습니다!');
  }
  return { nextUnits, logs };
}

export interface AiTacticalProfile {
  backBonus: number;
  flankBonus: number;
  killBonus: number;
  elevWeight: number;
  matchupWeight: number;
  allowFreezeHeal: boolean;
  fireMpThreshold: number;
  smartFacing: boolean;
}

export function getAiTacticalProfile(difficulty: DifficultyId): AiTacticalProfile {
  if (difficulty === 'story') {
    return {
      backBonus: 0,
      flankBonus: 0,
      killBonus: 20,
      elevWeight: 4,
      matchupWeight: 10,
      allowFreezeHeal: false,
      fireMpThreshold: 26,
      smartFacing: false,
    };
  }
  if (difficulty === 'hegemon') {
    return {
      backBonus: 75,
      flankBonus: 44,
      killBonus: 150,
      elevWeight: 14,
      matchupWeight: 45,
      allowFreezeHeal: true,
      fireMpThreshold: 14,
      smartFacing: true,
    };
  }
  return {
    backBonus: 35,
    flankBonus: 22,
    killBonus: 70,
    elevWeight: 8,
    matchupWeight: 25,
    allowFreezeHeal: true,
    fireMpThreshold: 16,
    smartFacing: false,
  };
}

export function chooseBestDefensiveFacing(
  unit: { x: number; y: number; isoFacing: IsoDirection },
  opponents: Array<{ x: number; y: number; hp: number }>,
): IsoDirection {
  const alive = opponents.filter((o) => o.hp > 0);
  if (alive.length === 0) return unit.isoFacing;
  const closest = alive.reduce(
    (best, o) => {
      const d = manhattan(unit.x, unit.y, o.x, o.y);
      return d < best.d ? { d, o } : best;
    },
    { d: 999, o: alive[0] },
  );
  return vectorToIsoDirection(closest.o.x - unit.x, closest.o.y - unit.y);
}

export interface EnemyTurnStep {
  actorUid: string;
  officerId: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  path: Array<{ x: number; y: number }>;
  actionKind: 'none' | 'status_skip' | 'attack' | 'stratagem';
  stratagemId?: StratagemId;
  targetUid?: string;
  targetX?: number;
  targetY?: number;
  damage?: number;
  counterDamage?: number;
  amount?: number;
  angle?: AttackAngleRelation;
  isCritical?: boolean;
  targetDefeated?: boolean;
  actorDefeated?: boolean;
  alertBanner?: {
    title: string;
    subtitle: string;
    sfx: 'fire' | 'ice' | 'heal' | 'sword' | 'drum';
  };
  log?: string;
  unitsAfterStep: TacticalUnit[];
  gridAfterStep: TerrainType[][];
}

function cloneUnitsSnapshot(list: TacticalUnit[]): TacticalUnit[] {
  return list.map((u) => ({ ...u, statuses: { ...u.statuses } }));
}

function traceParentPath(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  costMap: Map<string, number>,
  parentMap: Map<string, string>,
): Array<{ x: number; y: number }> {
  if (startX === targetX && startY === targetY) {
    return [{ x: startX, y: startY }];
  }
  const startKey = `${startX},${startY}`;
  const targetKey = `${targetX},${targetY}`;
  if (!costMap.has(targetKey)) {
    return [{ x: startX, y: startY }];
  }
  const path: Array<{ x: number; y: number }> = [];
  let cursor: string | undefined = targetKey;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const [xs, ys] = cursor.split(',');
    path.push({ x: Number(xs), y: Number(ys) });
    if (cursor === startKey) break;
    cursor = parentMap.get(cursor);
  }
  path.reverse();
  if (path.length === 0 || path[0].x !== startX || path[0].y !== startY) {
    return [{ x: startX, y: startY }];
  }
  return path;
}

/**
 * 제병협동 난이도별 적 AI 1턴 순차 행동 플래너
 * - 각 적 부대의 실제 지형 우회 BFS 경로(path), 액션 세부 정보, 경보 배너, 스텝별 스냅샷을 반환
 */
export function planEnemyTurnSteps(
  units: TacticalUnit[],
  grid: TerrainType[][],
  equippedTreasures: Record<string, string>,
  bonds: Record<string, BondState>,
  elevationGrid?: number[][],
  difficulty: DifficultyId = 'koei',
  rng: () => number = Math.random,
): { steps: EnemyTurnStep[]; nextUnits: TacticalUnit[]; nextGrid: TerrainType[][]; logs: string[] } {
  const profile = getAiTacticalProfile(difficulty);
  const currUnits = cloneUnitsSnapshot(units);
  let currGrid = grid.map((r) => [...r]);
  const logs: string[] = [];
  const steps: EnemyTurnStep[] = [];

  const enemyIds = currUnits.filter((u) => u.side === 'enemy' && u.hp > 0).map((u) => u.uid);

  for (const eid of enemyIds) {
    const idx = currUnits.findIndex((u) => u.uid === eid);
    if (idx === -1) continue;
    const actor = currUnits[idx];
    if (actor.hp <= 0) continue;

    const actorOff = OFFICER_MAP[actor.officerId];
    if (actor.statuses.frozen || actor.statuses.confused) {
      const msg = `${actorOff.name}은(는) 상태이상으로 행동하지 못했습니다.`;
      logs.push(msg);
      steps.push({
        actorUid: actor.uid,
        officerId: actor.officerId,
        fromX: actor.x,
        fromY: actor.y,
        toX: actor.x,
        toY: actor.y,
        path: [{ x: actor.x, y: actor.y }],
        actionKind: 'status_skip',
        log: msg,
        unitsAfterStep: cloneUnitsSnapshot(currUnits),
        gridAfterStep: currGrid.map((r) => [...r]),
      });
      continue;
    }

    const aliveAllies = currUnits.filter((u) => u.side === 'ally' && u.hp > 0);
    if (aliveAllies.length === 0) break;

    const fromX = actor.x;
    const fromY = actor.y;
    const range = getUnitEffectiveRange(actor);
    const { reachable, costMap, parentMap } = getReachablePathMap(actor, currUnits, currGrid);

    // 최적 이동 타일 선택: 사거리 내 모든 아군 후보에 대해 킬각·배후·측면·병과 상성·고지대 채점
    let bestTile = { x: actor.x, y: actor.y };
    let bestScore = -9999;

    for (const tile of reachable) {
      const elevBonus = (elevationGrid?.[tile.y]?.[tile.x] ?? 0) * profile.elevWeight;
      const terrainDef = TERRAIN_META[currGrid[tile.y][tile.x]].defBonus * 0.4;
      const inRangeAllies = aliveAllies.filter((a) => manhattan(tile.x, tile.y, a.x, a.y) <= range);

      if (inRangeAllies.length === 0) {
        const minDist = aliveAllies.reduce((min, a) => Math.min(min, manhattan(tile.x, tile.y, a.x, a.y)), 999);
        const approachScore = -minDist * 10 + elevBonus + terrainDef;
        if (approachScore > bestScore) {
          bestScore = approachScore;
          bestTile = tile;
        }
        continue;
      }

      for (const target of inRangeAllies) {
        const angle = getAttackAngleRelation(tile.x, tile.y, target.x, target.y, target.isoFacing);
        const angleBonus = angle === 'back' ? profile.backBonus : angle === 'flank' ? profile.flankBonus : 0;
        const tOff = OFFICER_MAP[target.officerId];
        const matchupMult = getClassMatchupMult(actorOff.unitClass, tOff.unitClass);
        const matchupBonus = (matchupMult - 1) * profile.matchupWeight * 2;
        const hpRatio = target.hp / Math.max(1, target.maxHp);
        const hpPriority = (1 - hpRatio) * (difficulty === 'hegemon' ? 45 : 28);
        const killEst = hpRatio <= 0.38 ? profile.killBonus : 0;
        const score = 100 + angleBonus + matchupBonus + elevBonus + terrainDef + hpPriority + killEst;
        if (score > bestScore) {
          bestScore = score;
          bestTile = tile;
        }
      }
    }

    const movePath = traceParentPath(fromX, fromY, bestTile.x, bestTile.y, costMap, parentMap);
    const moveDir =
      bestTile.x !== fromX || bestTile.y !== fromY
        ? vectorToIsoDirection(bestTile.x - fromX, bestTile.y - fromY)
        : actor.isoFacing;

    currUnits[idx] = { ...actor, x: bestTile.x, y: bestTile.y, hasMoved: true, isoFacing: moveDir };
    const movedActor = currUnits[idx];

    let actionKind: EnemyTurnStep['actionKind'] = 'none';
    let stratagemId: StratagemId | undefined;
    let targetUid: string | undefined;
    let targetX: number | undefined;
    let targetY: number | undefined;
    let damage: number | undefined;
    let counterDamage: number | undefined;
    let amount: number | undefined;
    let angle: AttackAngleRelation | undefined;
    let isCritical: boolean | undefined;
    let targetDefeated: boolean | undefined;
    let actorDefeated: boolean | undefined;
    let alertBanner: EnemyTurnStep['alertBanner'];
    let stepLog: string | undefined;

    // 1) 치유 AI (koei/hegemon: 악사·현술사가 빈사 아군 지원)
    let didAct = false;
    if (
      profile.allowFreezeHeal &&
      (actorOff.unitClass === 'minstrel' || actorOff.unitClass === 'mystic') &&
      movedActor.mp >= 16
    ) {
      const injuredAlly = currUnits.find(
        (u) =>
          u.side === 'enemy' &&
          u.hp > 0 &&
          u.hp / Math.max(1, u.maxHp) <= 0.55 &&
          manhattan(movedActor.x, movedActor.y, u.x, u.y) <= 3,
      );
      if (injuredAlly) {
        const res = applyStratagem(movedActor, injuredAlly, 'heal', currGrid, equippedTreasures);
        const iIdx = currUnits.findIndex((u) => u.uid === injuredAlly.uid);
        currUnits[iIdx] = res.updatedTarget;
        currUnits[idx] = {
          ...movedActor,
          mp: movedActor.mp - res.mpCost,
          hasActed: true,
          spirit: Math.min(100, movedActor.spirit + 18),
        };
        actionKind = 'stratagem';
        stratagemId = 'heal';
        targetUid = injuredAlly.uid;
        targetX = injuredAlly.x;
        targetY = injuredAlly.y;
        amount = res.amount;
        stepLog = res.log;
        alertBanner = {
          title: `적군 지원 책략 · 청음치유`,
          subtitle: `${actorOff.name} → ${OFFICER_MAP[injuredAlly.officerId].name} (+${res.amount.toLocaleString()}명)`,
          sfx: 'heal',
        };
        logs.push(res.log);
        didAct = true;
      }
    }

    // 2) 공격 · 빙계 · 화계 AI
    if (!didAct) {
      const targets = getAttackableTargets(movedActor, currUnits);
      const freezeCandidate =
        profile.allowFreezeHeal &&
        (actorOff.unitClass === 'mystic' || actorOff.unitClass === 'strategist') &&
        movedActor.mp >= 16
          ? currUnits.find(
              (u) =>
                u.side === 'ally' &&
                u.hp > 0 &&
                !u.statuses.frozen &&
                manhattan(movedActor.x, movedActor.y, u.x, u.y) <= 3,
            )
          : undefined;

      if (targets.length > 0) {
        // 난이도별 표적 선정 점수(배후/킬각/상성 우선)
        const scoredTargets = targets
          .map((t) => {
            const ang = getAttackAngleRelation(movedActor.x, movedActor.y, t.x, t.y, t.isoFacing);
            const angB = ang === 'back' ? profile.backBonus : ang === 'flank' ? profile.flankBonus : 0;
            const matchB = (getClassMatchupMult(actorOff.unitClass, OFFICER_MAP[t.officerId].unitClass) - 1) * profile.matchupWeight * 2;
            const hpPct = t.hp / Math.max(1, t.maxHp);
            return { t, s: angB + matchB + (1 - hpPct) * 60 + (hpPct <= 0.35 ? profile.killBonus : 0) };
          })
          .sort((a, b) => b.s - a.s);
        const target = scoredTargets[0].t;
        const targetOff = OFFICER_MAP[target.officerId];
        const tIdx = currUnits.findIndex((u) => u.uid === target.uid);
        const aimDir = vectorToIsoDirection(target.x - movedActor.x, target.y - movedActor.y);
        const aimedActor = { ...movedActor, isoFacing: aimDir };

        targetUid = target.uid;
        targetX = target.x;
        targetY = target.y;

        if (
          (actorOff.unitClass === 'strategist' || actorOff.unitClass === 'pyromancer') &&
          aimedActor.mp >= profile.fireMpThreshold
        ) {
          const stratId: StratagemId =
            profile.allowFreezeHeal && actorOff.unitClass === 'strategist' && !target.statuses.frozen && aimedActor.mp >= 16
              ? 'freeze'
              : 'fire';
          const res = applyStratagem(aimedActor, target, stratId, currGrid, equippedTreasures);
          currUnits[tIdx] = res.updatedTarget;
          currUnits[idx] = {
            ...aimedActor,
            mp: aimedActor.mp - res.mpCost,
            hasActed: true,
            spirit: Math.min(100, aimedActor.spirit + 20),
          };
          currGrid = res.nextGrid;
          actionKind = 'stratagem';
          stratagemId = stratId;
          amount = res.amount;
          targetDefeated = res.updatedTarget.hp <= 0;
          stepLog = targetDefeated ? `${res.log} 【아군 ${targetOff.name} 부대 궤멸!】` : res.log;
          alertBanner = {
            title: stratId === 'freeze' ? '⚠ 적군 빙계 경보!' : '⚠ 적군 화계 경보!',
            subtitle: `${actorOff.name} → ${targetOff.name} (-${res.amount.toLocaleString()}명${targetDefeated ? ' · 궤멸!' : ''})`,
            sfx: stratId === 'freeze' ? 'ice' : 'fire',
          };
          logs.push(stepLog);
        } else {
          const res = resolveBasicAttack(aimedActor, target, currUnits, currGrid, equippedTreasures, bonds, rng, {
            elevationGrid,
          });
          const nextTargetHp = Math.max(0, target.hp - res.damage);
          const nextActorHp = Math.max(0, aimedActor.hp - res.counterDamage);
          currUnits[tIdx] = { ...target, hp: nextTargetHp };
          currUnits[idx] = {
            ...aimedActor,
            hp: nextActorHp,
            hasActed: true,
            spirit: Math.min(100, aimedActor.spirit + 20),
          };
          actionKind = 'attack';
          damage = res.damage;
          counterDamage = res.counterDamage;
          angle = res.angle;
          isCritical = res.isCritical;
          targetDefeated = nextTargetHp <= 0;
          actorDefeated = nextActorHp <= 0;
          stepLog = targetDefeated
            ? `${res.summary} 【아군 ${targetOff.name} 부대 전선 이탈!】`
            : res.summary;
          if (targetDefeated || res.isCritical || res.angle === 'back') {
            alertBanner = {
              title: targetDefeated
                ? `⚠ 아군 ${targetOff.name} 전선 이탈!`
                : res.angle === 'back'
                  ? '⚠ 적군 배후 기습!'
                  : '⚠ 적군 회심 치명타!',
              subtitle: `${actorOff.name} → ${targetOff.name} (-${res.damage.toLocaleString()}명)`,
              sfx: targetDefeated ? 'drum' : 'sword',
            };
          }
          logs.push(stepLog);
        }
      } else if (freezeCandidate) {
        const freezeOff = OFFICER_MAP[freezeCandidate.officerId];
        const res = applyStratagem(movedActor, freezeCandidate, 'freeze', currGrid, equippedTreasures);
        const fIdx = currUnits.findIndex((u) => u.uid === freezeCandidate.uid);
        currUnits[fIdx] = res.updatedTarget;
        currUnits[idx] = {
          ...movedActor,
          mp: movedActor.mp - res.mpCost,
          hasActed: true,
          spirit: Math.min(100, movedActor.spirit + 18),
        };
        actionKind = 'stratagem';
        stratagemId = 'freeze';
        targetUid = freezeCandidate.uid;
        targetX = freezeCandidate.x;
        targetY = freezeCandidate.y;
        amount = res.amount;
        targetDefeated = res.updatedTarget.hp <= 0;
        stepLog = targetDefeated ? `${res.log} 【아군 ${freezeOff.name} 부대 궤멸!】` : res.log;
        alertBanner = {
          title: '⚠ 적군 빙계 경보!',
          subtitle: `${actorOff.name} → ${freezeOff.name} (-${res.amount.toLocaleString()}명 · 빙결)`,
          sfx: 'ice',
        };
        logs.push(stepLog);
      }
    }

    // 3) 패왕 난이도 방어 시선 정렬 (배후 노출 최소화)
    if (profile.smartFacing && currUnits[idx].hp > 0) {
      currUnits[idx] = {
        ...currUnits[idx],
        isoFacing: chooseBestDefensiveFacing(currUnits[idx], aliveAllies),
      };
    }

    steps.push({
      actorUid: actor.uid,
      officerId: actor.officerId,
      fromX,
      fromY,
      toX: bestTile.x,
      toY: bestTile.y,
      path: movePath,
      actionKind,
      stratagemId,
      targetUid,
      targetX,
      targetY,
      damage,
      counterDamage,
      amount,
      angle,
      isCritical,
      targetDefeated,
      actorDefeated,
      alertBanner,
      log: stepLog,
      unitsAfterStep: cloneUnitsSnapshot(currUnits),
      gridAfterStep: currGrid.map((r) => [...r]),
    });
  }

  return { steps, nextUnits: currUnits, nextGrid: currGrid, logs };
}

/**
 * 제병협동 난이도별 적 AI 1턴 실행 (기존 시그니처 100% 호환 — planEnemyTurnSteps 위임)
 */
export function runEnemyTurnAll(
  units: TacticalUnit[],
  grid: TerrainType[][],
  equippedTreasures: Record<string, string>,
  bonds: Record<string, BondState>,
  elevationGrid?: number[][],
  difficulty: DifficultyId = 'koei',
  rng: () => number = Math.random,
): { nextUnits: TacticalUnit[]; nextGrid: TerrainType[][]; logs: string[] } {
  const { nextUnits, nextGrid, logs } = planEnemyTurnSteps(
    units,
    grid,
    equippedTreasures,
    bonds,
    elevationGrid,
    difficulty,
    rng,
  );
  return { nextUnits, nextGrid, logs };
}

/**
 * 적 전체의 이동 가능 타일 + 실제 유효 공격 사거리를 합산한 위험 구역 계산
 */
export function computeEnemyThreatTiles(
  units: TacticalUnit[],
  grid: TerrainType[][],
): Set<string> {
  const threat = new Set<string>();
  const h = grid.length;
  const w = grid[0]?.length ?? 0;

  for (const enemy of units) {
    if (enemy.side !== 'enemy' || enemy.hp <= 0) continue;
    const range = getUnitEffectiveRange(enemy);
    const reachable = getReachableTiles(enemy, units, grid);
    for (const tile of reachable) {
      for (let dy = -range; dy <= range; dy++) {
        const rem = range - Math.abs(dy);
        for (let dx = -rem; dx <= rem; dx++) {
          const nx = tile.x + dx;
          const ny = tile.y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
            threat.add(`${nx},${ny}`);
          }
        }
      }
    }
  }
  return threat;
}

const REINFORCEMENT_FALLBACK_POOL: Record<'chu' | 'han', string[]> = {
  han: ['zhonglimo', 'jibu', 'longju', 'xiangbo', 'zhanghan', 'fanling', 'xiangying'],
  chu: ['fankuai', 'caocan', 'pengyue', 'yingbu', 'xiaohe', 'lvxu', 'chenping'],
};

/**
 * 중반 적 증원 스폰 — 이미 아군에 합류했거나 전장에 생존 중인 무장은 반대 진영 예비 풀로 자동 대체
 */
export function spawnTurnReinforcements(
  stage: TacticalStageDef,
  nextTurn: number,
  playerFaction: 'chu' | 'han',
  currUnits: TacticalUnit[],
  recruitedIds: string[] = [],
): TacticalUnit[] {
  const reinf = (stage.reinforcements ?? []).find((r) => r.turn === nextTurn);
  if (!reinf) return [];

  const h = stage.grid.length;
  const w = stage.grid[0]?.length ?? 0;
  const occupied = new Set(
    currUnits.filter((u) => u.hp > 0).map((u) => `${u.x},${u.y}`),
  );
  const forbiddenIds = new Set<string>([
    ...recruitedIds,
    ...currUnits.filter((u) => u.hp > 0).map((u) => u.officerId),
  ]);
  const fallbackPool = REINFORCEMENT_FALLBACK_POOL[playerFaction] ?? [];
  const added: TacticalUnit[] = [];

  const findOpenTile = (prefX: number, prefY: number): { x: number; y: number } | null => {
    const candidates: Array<{ x: number; y: number; d: number }> = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (occupied.has(`${x},${y}`)) continue;
        const ter = stage.grid[y][x];
        if (TERRAIN_META[ter].moveCost >= 99) continue;
        candidates.push({ x, y, d: Math.abs(x - prefX) + Math.abs(y - prefY) });
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    return candidates[0] ? { x: candidates[0].x, y: candidates[0].y } : null;
  };

  reinf.spawns.forEach((sp, i) => {
    let officerId = sp.officerId;
    if (forbiddenIds.has(officerId)) {
      const replacement = fallbackPool.find((fid) => !forbiddenIds.has(fid) && OFFICER_MAP[fid]);
      if (!replacement) return;
      officerId = replacement;
    }
    const off = OFFICER_MAP[officerId];
    if (!off) return;

    const spot = findOpenTile(sp.x, sp.y);
    if (!spot) return;

    occupied.add(`${spot.x},${spot.y}`);
    forbiddenIds.add(officerId);
    const maxTroops = 3400 + stage.chapter * 520;

    added.push({
      uid: `enemy_reinf_${nextTurn}_${i}_${off.id}`,
      officerId: off.id,
      side: 'enemy',
      x: spot.x,
      y: spot.y,
      hp: maxTroops,
      maxHp: maxTroops,
      mp: Math.max(40, Math.round(off.stats.int * 0.85)),
      maxMp: Math.max(40, Math.round(off.stats.int * 0.85)),
      morale: 96,
      spirit: 40,
      hasMoved: false,
      hasActed: false,
      statuses: {},
      facing: 'left',
      isoFacing: 'SW',
      level: Math.max(2, stage.chapter * 2),
      exp: 0,
      classTier: stage.chapter >= 4 ? 2 : 1,
      rankId: 'zahao',
    });
  });

  return added;
}

