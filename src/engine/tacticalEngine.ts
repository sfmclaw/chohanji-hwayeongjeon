import { OFFICER_MAP } from '../data/officers';
import { getBondAssistRate, getEffectiveStats } from './domesticEngine';
import type {
  BondState,
  DifficultyId,
  TacticalStageDef,
  TacticalUnit,
  TerrainType,
  UnitClassId,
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
  dancer: { move: 4, range: 1, baseHp: 110 },
  swordmaiden: { move: 5, range: 1, baseHp: 130 },
  pyromancer: { move: 3, range: 2, baseHp: 105 },
  minstrel: { move: 4, range: 2, baseHp: 108 },
  mystic: { move: 3, range: 2, baseHp: 112 },
  cavalry: { move: 5, range: 1, baseHp: 145 },
  spearman: { move: 4, range: 1, baseHp: 140 },
  archer: { move: 3, range: 2, baseHp: 115 },
  strategist: { move: 3, range: 2, baseHp: 106 },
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
  { id: 'heal', name: '청음치유', mpCost: 14, range: 3, target: 'ally', description: '아군 병력 대폭 회복 + 모든 상태이상 정화' },
  { id: 'confuse', name: '경국매혹', mpCost: 15, range: 3, target: 'enemy', description: '매력·지력 기반 적 혼란(행동 봉쇄 1턴)' },
];

export function initBattleUnits(
  stage: TacticalStageDef,
  faction: 'chu' | 'han',
  difficulty: DifficultyId,
  training: number,
  equippedTreasures: Record<string, string>,
  enemyMoralePenalty = 0,
): TacticalUnit[] {
  const allySpawns = faction === 'chu' ? stage.chuAllies : stage.hanAllies;
  const enemySpawns = faction === 'chu' ? stage.chuEnemies : stage.hanEnemies;
  const enemyHpMult = difficulty === 'story' ? 0.85 : difficulty === 'koei' ? 1.0 : 1.18;
  const allyHpBonus = Math.round((training - 50) * 0.6);

  const units: TacticalUnit[] = [];

  allySpawns.forEach((sp, i) => {
    const off = OFFICER_MAP[sp.officerId];
    if (!off) return;
    const stats = getEffectiveStats(sp.officerId, equippedTreasures);
    const cm = CLASS_META[off.unitClass];
    const maxHp = Math.max(95, cm.baseHp + Math.round(stats.ldr * 0.5) + allyHpBonus);
    const maxMp = Math.max(40, Math.round(stats.int * 0.9));
    units.push({
      uid: `ally_${i}_${off.id}`,
      officerId: off.id,
      side: 'ally',
      x: sp.x,
      y: sp.y,
      hp: maxHp,
      maxHp,
      mp: maxMp,
      maxMp,
      morale: Math.min(120, 96 + Math.round(stats.cha * 0.12)),
      spirit: 35,
      hasMoved: false,
      hasActed: false,
      statuses: {},
      facing: 'right',
    });
  });

  enemySpawns.forEach((sp, i) => {
    const off = OFFICER_MAP[sp.officerId];
    if (!off) return;
    const stats = off.stats;
    const cm = CLASS_META[off.unitClass];
    const bossBonus = sp.boss ? 42 : 0;
    const maxHp = Math.round((cm.baseHp + Math.round(stats.ldr * 0.45) + bossBonus) * enemyHpMult);
    const maxMp = Math.max(36, Math.round(stats.int * 0.85));
    units.push({
      uid: `enemy_${i}_${off.id}`,
      officerId: off.id,
      side: 'enemy',
      x: sp.x,
      y: sp.y,
      hp: maxHp,
      maxHp,
      mp: maxMp,
      maxMp,
      morale: Math.max(55, 92 - enemyMoralePenalty + (difficulty === 'hegemon' ? 12 : 0)),
      spirit: 25,
      hasMoved: false,
      hasActed: false,
      statuses: {},
      facing: 'left',
    });
  });

  return units;
}

export function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

/**
 * BFS 이동 가능 타일 계산 (지형 이동 비용 + 적 ZOC 진입 시 정지, 단 검희는 ZOC 통과)
 */
export function getReachableTiles(
  unit: TacticalUnit,
  units: TacticalUnit[],
  grid: TerrainType[][],
): Array<{ x: number; y: number }> {
  const off = OFFICER_MAP[unit.officerId];
  if (!off || unit.statuses.frozen || unit.statuses.confused) {
    return [{ x: unit.x, y: unit.y }];
  }
  const h = grid.length;
  const w = grid[0].length;
  let maxMove = CLASS_META[off.unitClass].move;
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

  const bestCost = new Map<string, number>();
  bestCost.set(`${unit.x},${unit.y}`, 0);
  const queue: Array<{ x: number; y: number; cost: number }> = [{ x: unit.x, y: unit.y, cost: 0 }];
  const reachable: Array<{ x: number; y: number }> = [{ x: unit.x, y: unit.y }];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    // 출발지가 아닌 적 ZOC 진입 시 더 이상 확장 불가 (검희 제외)
    if (!ignoreZoc && (curr.x !== unit.x || curr.y !== unit.y) && zocSet.has(`${curr.x},${curr.y}`)) {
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

      const prev = bestCost.get(key);
      if (prev === undefined || newCost < prev) {
        bestCost.set(key, newCost);
        queue.push({ x: nx, y: ny, cost: newCost });
        if (!occupiedByAlly.has(key)) {
          reachable.push({ x: nx, y: ny });
        }
      }
    }
  }
  return reachable;
}

export function getAttackableTargets(
  unit: TacticalUnit,
  units: TacticalUnit[],
  overrideRange?: number,
): TacticalUnit[] {
  const off = OFFICER_MAP[unit.officerId];
  const range = overrideRange ?? (off ? CLASS_META[off.unitClass].range : 1);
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

export interface AttackResult {
  damage: number;
  counterDamage: number;
  assistName?: string;
  isCritical: boolean;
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
): AttackResult {
  const atkOff = OFFICER_MAP[attacker.officerId];
  const defOff = OFFICER_MAP[defender.officerId];
  const atkStats = getEffectiveStats(attacker.officerId, attacker.side === 'ally' ? equippedTreasures : {});
  const defStats = getEffectiveStats(defender.officerId, defender.side === 'ally' ? equippedTreasures : {});
  const defTerrain = TERRAIN_META[grid[defender.y][defender.x]];
  const matchup = getClassMatchupMult(atkOff.unitClass, defOff.unitClass);

  // 배수진(한신 HP 60% 이하 or 하천 인접 시 +25%)
  const nearRiver = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const nx = attacker.x + dx;
    const ny = attacker.y + dy;
    return ny >= 0 && ny < grid.length && nx >= 0 && nx < grid[0].length && grid[ny][nx] === 'river';
  });
  const backwaterBonus = atkOff.id === 'hanxin' && (attacker.hp / attacker.maxHp <= 0.6 || nearRiver) ? 1.25 : 1.0;

  const baseDmg = 24 + atkStats.war * 0.42 + atkStats.ldr * 0.14 - defStats.ldr * 0.22;
  const moraleFactor = 0.78 + Math.min(1.2, attacker.morale / 100) * 0.25;
  const terrainFactor = 1 - defTerrain.defBonus / 100;
  const critChance =
    (atkOff.unitClass === 'swordmaiden' ? 0.28 : 0.12) + (attacker.morale >= 105 ? 0.08 : 0);
  const isCritical = rng() < critChance;

  let damage = Math.max(
    12,
    Math.round(baseDmg * matchup * moraleFactor * terrainFactor * backwaterBonus * (isCritical ? 1.38 : 1)),
  );
  if (defender.statuses.weakened) damage = Math.round(damage * 1.22);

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
        damage += 18;
      }
    }
  }

  // 근접 반격 판정 (동결/혼란/원거리 제외)
  let counterDamage = 0;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  if (
    defender.hp - damage > 0 &&
    !defender.statuses.frozen &&
    !defender.statuses.confused &&
    dist <= CLASS_META[defOff.unitClass].range
  ) {
    counterDamage = Math.max(
      6,
      Math.round((12 + defStats.war * 0.22 - atkStats.ldr * 0.14) * (defOff.unitClass === 'swordmaiden' ? 1.15 : 1)),
    );
  }

  const parts = [`${atkOff.name} → ${defOff.name} 피해 ${damage}`];
  if (isCritical) parts.push('(치명타!)');
  if (assistName) parts.push(`[${assistName} 합심 추격 +18]`);
  if (counterDamage > 0) parts.push(`· 반격 ${counterDamage}`);

  return { damage, counterDamage, assistName, isCritical, summary: parts.join(' ') };
}

export function applyStratagem(
  caster: TacticalUnit,
  target: TacticalUnit,
  stratagemId: StratagemId,
  grid: TerrainType[][],
  equippedTreasures: Record<string, string>,
): { updatedTarget: TacticalUnit; log: string; nextGrid: TerrainType[][]; mpCost: number } {
  const casterOff = OFFICER_MAP[caster.officerId];
  const targetOff = OFFICER_MAP[target.officerId];
  const cStats = getEffectiveStats(caster.officerId, caster.side === 'ally' ? equippedTreasures : {});
  const tStats = getEffectiveStats(target.officerId, target.side === 'ally' ? equippedTreasures : {});
  const def = STRATAGEMS.find((s) => s.id === stratagemId)!;
  const nextGrid = grid.map((r) => [...r]);
  const updated = { ...target, statuses: { ...target.statuses } };
  let log = '';

  if (stratagemId === 'fire') {
    const fireBonus = casterOff.id === 'xufu' ? 1.35 : casterOff.id === 'huangsulian' || casterOff.id === 'weitai' ? 1.2 : 1;
    const immune = targetOff.id === 'xufu';
    const dmg = immune ? 10 : Math.max(20, Math.round((30 + (cStats.int - tStats.int * 0.45) * 0.55) * fireBonus));
    updated.hp = Math.max(0, updated.hp - dmg);
    updated.statuses.burning = 2;
    if (nextGrid[target.y][target.x] !== 'river' && nextGrid[target.y][target.x] !== 'castle') {
      nextGrid[target.y][target.x] = 'fire';
    }
    log = `${casterOff.name}의 화계! ${targetOff.name}에게 업화 피해 ${dmg} 및 화상 부여.`;
  } else if (stratagemId === 'freeze') {
    const iceBonus = casterOff.id === 'lvzhi' || casterOff.id === 'jilan' || casterOff.id === 'tianliuer' ? 1.2 : 1;
    const dmg = Math.max(16, Math.round((24 + (cStats.int - tStats.int * 0.4) * 0.5) * iceBonus));
    updated.hp = Math.max(0, updated.hp - dmg);
    updated.statuses.frozen = 1;
    updated.statuses.weakened = 2;
    log = `${casterOff.name}의 빙계! ${targetOff.name}에게 한기 피해 ${dmg} · 1턴 동결 봉쇄!`;
  } else if (stratagemId === 'cheer') {
    updated.hasMoved = false;
    updated.hasActed = false;
    updated.morale = Math.min(120, updated.morale + 15);
    updated.statuses.rallied = 2;
    log = `${casterOff.name}의 격려무! ${targetOff.name} 부대가 재행동 및 사기 +15를 얻었습니다!`;
  } else if (stratagemId === 'heal') {
    const healBonus = casterOff.id === 'qiji' ? 1.3 : casterOff.id === 'yulian' || casterOff.id === 'guanfuren' ? 1.25 : 1;
    const heal = Math.round((38 + cStats.int * 0.35 + cStats.pol * 0.2) * healBonus);
    updated.hp = Math.min(updated.maxHp, updated.hp + heal);
    delete updated.statuses.burning;
    delete updated.statuses.frozen;
    delete updated.statuses.confused;
    delete updated.statuses.weakened;
    log = `${casterOff.name}의 청음치유! ${targetOff.name} 병력 +${heal} 회복 및 상태이상 정화.`;
  } else {
    const dmg = Math.max(10, Math.round(14 + (cStats.cha - tStats.int * 0.35) * 0.4));
    updated.hp = Math.max(0, updated.hp - dmg);
    updated.statuses.confused = 1;
    updated.morale = Math.max(20, updated.morale - 14);
    log = `${casterOff.name}의 경국매혹! ${targetOff.name} 혼란 부여 및 사기 -14!`;
  }

  return { updatedTarget: updated, log, nextGrid, mpCost: def.mpCost };
}

export function executeUltimateSkill(
  caster: TacticalUnit,
  centerX: number,
  centerY: number,
  units: TacticalUnit[],
  grid: TerrainType[][],
): { nextUnits: TacticalUnit[]; nextGrid: TerrainType[][]; log: string } {
  const off = OFFICER_MAP[caster.officerId];
  const ult = off.ultimate;
  if (!ult) return { nextUnits: units, nextGrid: grid, log: '전용 오의가 없습니다.' };

  const nextGrid = grid.map((r) => [...r]);
  const hitNames: string[] = [];

  const nextUnits = units.map((u) => {
    if (u.hp <= 0) return u;
    if (u.uid === caster.uid) {
      return { ...u, spirit: 0, hasActed: true };
    }
    const dist = manhattan(u.x, u.y, centerX, centerY);
    if (dist > ult.radius) return u;

    const uOff = OFFICER_MAP[u.officerId];
    if (ult.kind === 'aoe_heal') {
      if (u.side === caster.side) {
        hitNames.push(uOff.name);
        return {
          ...u,
          hp: Math.min(u.maxHp, u.hp + ult.power),
          morale: Math.min(120, u.morale + 12),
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
        hp: Math.max(0, u.hp - ult.power),
        morale: Math.max(15, u.morale - 10),
        statuses: nextStatuses,
      };
    }
    return u;
  });

  return {
    nextUnits,
    nextGrid,
    log: `【오의 발동】 ${off.name} 『${ult.name}』! 대상: ${hitNames.join('·') || '범위 제압'}`,
  };
}

/**
 * 턴 개시 시 지형 회복(성채·병참고) 및 화염/화상 피해, 상태이상 차감
 */
export function processTurnStartEffects(
  units: TacticalUnit[],
  side: 'ally' | 'enemy',
  grid: TerrainType[][],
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
    if (TERRAIN_META[terrain].healTurn && u.hp < u.maxHp) {
      const rec = Math.round(u.maxHp * 0.12);
      next.hp = Math.min(next.maxHp, next.hp + rec);
      logs.push(`${off.name}, ${TERRAIN_META[terrain].name} 보급으로 병력 +${rec} 회복.`);
    }
    if ((terrain === 'fire' || next.statuses.burning) && off.id !== 'xufu') {
      const burn = 12;
      next.hp = Math.max(1, next.hp - burn);
      logs.push(`${off.name}, 화염 피해 -${burn}.`);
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
  return { nextUnits, logs };
}

/**
 * 제병협동 적 AI 1턴 실행 (가까운/취약 아군 표적, 이동 및 공격·책략 연계)
 */
export function runEnemyTurnAll(
  units: TacticalUnit[],
  grid: TerrainType[][],
  equippedTreasures: Record<string, string>,
  bonds: Record<string, BondState>,
): { nextUnits: TacticalUnit[]; nextGrid: TerrainType[][]; logs: string[] } {
  let currUnits = units.map((u) => ({ ...u, statuses: { ...u.statuses } }));
  let currGrid = grid.map((r) => [...r]);
  const logs: string[] = [];

  const enemyIds = currUnits.filter((u) => u.side === 'enemy' && u.hp > 0).map((u) => u.uid);

  for (const eid of enemyIds) {
    const idx = currUnits.findIndex((u) => u.uid === eid);
    if (idx === -1) continue;
    const actor = currUnits[idx];
    if (actor.hp <= 0 || actor.statuses.frozen || actor.statuses.confused) {
      if (actor.statuses.frozen || actor.statuses.confused) {
        logs.push(`${OFFICER_MAP[actor.officerId].name}은(는) 상태이상으로 행동하지 못했습니다.`);
      }
      continue;
    }

    const aliveAllies = currUnits.filter((u) => u.side === 'ally' && u.hp > 0);
    if (aliveAllies.length === 0) break;

    const reachable = getReachableTiles(actor, currUnits, currGrid);
    const actorOff = OFFICER_MAP[actor.officerId];
    const range = CLASS_META[actorOff.unitClass].range;

    // 최적 이동 타일 선택: 사거리 내 공격 가능한 타일 중 약한 아군을 노리는 곳 우선
    let bestTile = { x: actor.x, y: actor.y };
    let bestScore = -9999;

    for (const tile of reachable) {
      const closest = aliveAllies.reduce((best, a) => {
        const d = manhattan(tile.x, tile.y, a.x, a.y);
        return d < best.d ? { d, u: a } : best;
      }, { d: 999, u: aliveAllies[0] });

      const inRange = closest.d <= range;
      const terrainDef = TERRAIN_META[currGrid[tile.y][tile.x]].defBonus;
      const hpPriority = (1 - closest.u.hp / closest.u.maxHp) * 30;
      const score = (inRange ? 100 : -closest.d * 10) + terrainDef * 0.4 + hpPriority;
      if (score > bestScore) {
        bestScore = score;
        bestTile = tile;
      }
    }

    currUnits[idx] = { ...actor, x: bestTile.x, y: bestTile.y, hasMoved: true };
    const movedActor = currUnits[idx];

    const targets = getAttackableTargets(movedActor, currUnits);
    if (targets.length > 0) {
      targets.sort((a, b) => a.hp - b.hp);
      const target = targets[0];
      const tIdx = currUnits.findIndex((u) => u.uid === target.uid);

      // 책사/화공 계열이 기력이 충분하면 책략 시전
      if (
        (actorOff.unitClass === 'strategist' || actorOff.unitClass === 'pyromancer') &&
        movedActor.mp >= 14
      ) {
        const res = applyStratagem(movedActor, target, 'fire', currGrid, equippedTreasures);
        currUnits[tIdx] = res.updatedTarget;
        currUnits[idx] = { ...movedActor, mp: movedActor.mp - res.mpCost, hasActed: true, spirit: Math.min(100, movedActor.spirit + 20) };
        currGrid = res.nextGrid;
        logs.push(res.log);
      } else {
        const res = resolveBasicAttack(movedActor, target, currUnits, currGrid, equippedTreasures, bonds);
        currUnits[tIdx] = { ...target, hp: Math.max(0, target.hp - res.damage) };
        currUnits[idx] = {
          ...movedActor,
          hp: Math.max(0, movedActor.hp - res.counterDamage),
          hasActed: true,
          spirit: Math.min(100, movedActor.spirit + 20),
        };
        logs.push(res.summary);
      }
    }
  }

  return { nextUnits: currUnits, nextGrid: currGrid, logs };
}
