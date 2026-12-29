import { OFFICER_MAP } from '../data/officers';
import type { IsoDirection, PlayableFactionId, StageChestDef, TacticalUnit, TerrainType } from '../types/game';
import { getTexturePattern, type MapAssetBundle, type MapTextureKey } from './mapAssetLoader';
import {
  buildOuterSkirtTiles,
  computeRoadGraph,
  computeRtk14Territory,
  drawAtmosphericCloudsAndParticles,
  drawRtk14TerritoryTileOverlay,
  drawSupplyLines,
  getBiomeThemeForChapter,
  type RoadSegment,
} from './rtk14MapEffects';

export const BASE_TILE_W = 108;
export const BASE_TILE_H = 54;
export const BASE_ELEV_STEP = 12;
export const BASE_SLAB_SKIRT = 16;

export interface IsoCamera {
  panX: number;
  panY: number;
  zoom: number;
}

export interface MoveAnimationState {
  uid: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  path?: Array<{ x: number; y: number }>;
  side?: 'ally' | 'enemy';
  startTime: number;
  durationMs: number;
}

export interface EnemyMoveTrail {
  uid: string;
  path: Array<{ x: number; y: number }>;
  attackedPos?: { x: number; y: number };
}

export interface NameplateLayoutItem {
  uid: string;
  x: number;
  y: number;
  w: number;
  h: number;
  priority: number;
}

export interface NameplatePlacement {
  uid: string;
  anchorX: number;
  anchorY: number;
  drawX: number;
  drawY: number;
  w: number;
  h: number;
  displaced: boolean;
}

export interface ProjectileEffect {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  kind: 'arrow' | 'fire' | 'ice' | 'heal' | 'slash';
  startTime: number;
  durationMs: number;
}

export interface FloatingPopup {
  id: string;
  gx: number;
  gy: number;
  elev: number;
  text: string;
  color: string;
  startTime: number;
  durationMs: number;
  scale?: number;
}

export type SkillRangeTone = 'attack' | 'stratagem_offense' | 'stratagem_support' | 'ultimate';

export interface IsoRenderParams {
  ctx: CanvasRenderingContext2D;
  canvasW: number;
  canvasH: number;
  grid: TerrainType[][];
  elevationGrid: number[][];
  units: TacticalUnit[];
  chests: StageChestDef[];
  lootedChestIds: Set<string>;
  lootedDepotKeys: Set<string>;
  reachableKeys: Set<string>;
  attackableUids: Set<string>;
  threatKeys: Set<string>;
  dualPartnerUids: Set<string>;
  selectedUid: string | null;
  previewTargetUid: string | null;
  camera: IsoCamera;
  timeMs: number;
  moveAnim?: MoveAnimationState | null;
  projectiles: ProjectileEffect[];
  popups: FloatingPopup[];
  portraitCache: Map<string, HTMLImageElement>;
  // 삼국지 14급 그래픽 확장 옵셔널 파라미터 (기존 호출부 100% 하위 호환)
  mapAssets?: MapAssetBundle;
  chapter?: number;
  allyFaction?: PlayableFactionId;
  showTerritory?: boolean;
  hoverTile?: { x: number; y: number } | null;
  roadSegments?: RoadSegment[];
  // v2.6.0 타일별 행군 미리보기 · 사거리 하이라이트 · 적 턴 궤적 · 행동 적 강조
  previewPath?: Array<{ x: number; y: number }> | null;
  previewAttackTile?: { x: number; y: number } | null;
  skillRangeKeys?: Set<string>;
  skillRangeTone?: SkillRangeTone;
  enemyMoveTrails?: EnemyMoveTrail[];
  actingEnemyUid?: string | null;
}

export function getIsoOrigin(
  camera: IsoCamera,
  canvasW: number,
  canvasH: number,
  gridW = 12,
  gridH = 10,
): { originX: number; originY: number; halfW: number; halfH: number } {
  const halfW = (BASE_TILE_W * camera.zoom) / 2;
  const halfH = (BASE_TILE_H * camera.zoom) / 2;
  const cx = (gridW - 1) / 2;
  const cy = (gridH - 1) / 2;
  const originX = canvasW / 2 + camera.panX - (cx - cy) * halfW;
  const originY = canvasH / 2 + camera.panY - (cx + cy) * halfH + 16 * camera.zoom;
  return { originX, originY, halfW, halfH };
}

/**
 * 특정 격자 좌표 (gx, gy, elev)를 화면 중앙에 정렬하기 위한 카메라 팬(panX, panY) 계산
 */
export function computeCameraPanForGrid(
  gx: number,
  gy: number,
  elev: number,
  zoom: number,
  gridW = 12,
  gridH = 10,
): { panX: number; panY: number } {
  const halfW = (BASE_TILE_W * zoom) / 2;
  const halfH = (BASE_TILE_H * zoom) / 2;
  const cx = (gridW - 1) / 2;
  const cy = (gridH - 1) / 2;
  return {
    panX: (cx - cy - (gx - gy)) * halfW,
    panY: (cx + cy - (gx + gy)) * halfH - 16 * zoom + elev * BASE_ELEV_STEP * zoom,
  };
}

/**
 * 맵이 화면 밖으로 완전히 벗어나지 않도록 소프트 패닝 경계 클램프
 */
export function clampCameraPan(
  camera: IsoCamera,
  canvasW: number,
  canvasH: number,
  gridW = 12,
  gridH = 10,
): { panX: number; panY: number } {
  const mapHalfW = ((gridW + gridH) * (BASE_TILE_W * camera.zoom)) / 4;
  const mapHalfH = ((gridW + gridH) * (BASE_TILE_H * camera.zoom)) / 4;
  const maxPanX = Math.max(canvasW * 0.35, mapHalfW * 1.12);
  const maxPanY = Math.max(canvasH * 0.35, mapHalfH * 1.12);
  return {
    panX: Math.max(-maxPanX, Math.min(maxPanX, camera.panX)),
    panY: Math.max(-maxPanY, Math.min(maxPanY, camera.panY)),
  };
}

export function gridToIsoScreen(
  gx: number,
  gy: number,
  elev: number,
  camera: IsoCamera,
  canvasW: number,
  canvasH: number,
  gridW = 12,
  gridH = 10,
): { x: number; y: number } {
  const { originX, originY, halfW, halfH } = getIsoOrigin(camera, canvasW, canvasH, gridW, gridH);
  return {
    x: originX + (gx - gy) * halfW,
    y: originY + (gx + gy) * halfH - elev * BASE_ELEV_STEP * camera.zoom,
  };
}

export function isoScreenToGrid(
  sx: number,
  sy: number,
  camera: IsoCamera,
  canvasW: number,
  canvasH: number,
  gridW = 12,
  gridH = 10,
  elevationGrid?: number[][],
): { x: number; y: number } | null {
  const { originX, originY, halfW, halfH } = getIsoOrigin(camera, canvasW, canvasH, gridW, gridH);
  const maxSum = gridW + gridH - 2;
  for (let sum = maxSum; sum >= 0; sum--) {
    const xStart = Math.max(0, sum - (gridH - 1));
    const xEnd = Math.min(gridW - 1, sum);
    for (let x = xStart; x <= xEnd; x++) {
      const y = sum - x;
      const elev = elevationGrid?.[y]?.[x] ?? 0;
      const cx = originX + (x - y) * halfW;
      const cy = originY + (x + y) * halfH - elev * BASE_ELEV_STEP * camera.zoom;
      const dist = Math.abs(sx - cx) / halfW + Math.abs(sy - cy) / halfH;
      if (dist <= 1.0) {
        return { x, y };
      }
    }
  }
  return null;
}

/**
 * 2.5D 부대 메달리온 원형·군단 몸통 타원을 우선 판정한 뒤 바닥 마름모 타일을 판정하는 통합 히트 테스트
 * (부대 초상 위쪽을 탭했을 때 뒤쪽 타일로 오이동하는 문제를 원천 차단)
 */
export function hitTestBattlefield(
  sx: number,
  sy: number,
  units: TacticalUnit[],
  camera: IsoCamera,
  canvasW: number,
  canvasH: number,
  gridW = 12,
  gridH = 10,
  elevationGrid?: number[][],
): { tile: { x: number; y: number } | null; unit: TacticalUnit | null } {
  const alive = units
    .filter((u) => u.hp > 0)
    .sort((a, b) => (b.x + b.y) - (a.x + a.y));

  const medR = Math.max(20, 21 * camera.zoom);
  const bodyRx = Math.max(20, 26 * camera.zoom);
  const bodyRy = Math.max(14, 18 * camera.zoom);

  for (const u of alive) {
    const elev = elevationGrid?.[u.y]?.[u.x] ?? 0;
    const { x: cx, y: cy } = gridToIsoScreen(u.x, u.y, elev, camera, canvasW, canvasH, gridW, gridH);
    const medY = cy - 23 * camera.zoom;
    const distMed = Math.hypot(sx - cx, sy - medY);
    if (distMed <= medR) {
      return { tile: { x: u.x, y: u.y }, unit: u };
    }
    const dxBody = (sx - cx) / bodyRx;
    const dyBody = (sy - (cy - 8 * camera.zoom)) / bodyRy;
    if (dxBody * dxBody + dyBody * dyBody <= 1.0) {
      return { tile: { x: u.x, y: u.y }, unit: u };
    }
  }

  const tile = isoScreenToGrid(sx, sy, camera, canvasW, canvasH, gridW, gridH, elevationGrid);
  if (!tile) return { tile: null, unit: null };
  const occupant = alive.find((u) => u.x === tile.x && u.y === tile.y) ?? null;
  return { tile, unit: occupant };
}

/**
 * 화면 좌표상 겹치는 부대 이름표 박스를 결정론적으로 분산 배치 (밀집 교전 가독성 확보)
 */
export function deoverlapNameplates(items: NameplateLayoutItem[]): NameplatePlacement[] {
  const sorted = [...items].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (a.y !== b.y) return a.y - b.y;
    return a.x - b.x;
  });

  const placed: Array<{ left: number; right: number; top: number; bottom: number }> = [];
  const results: NameplatePlacement[] = [];
  const padX = 2;
  const padY = 2;

  const overlapsAny = (left: number, right: number, top: number, bottom: number) =>
    placed.some((p) => !(right + padX <= p.left || left - padX >= p.right || bottom + padY <= p.top || top - padY >= p.bottom));

  for (const item of sorted) {
    let bestX = item.x;
    let bestY = item.y;
    const stepY = item.h + 4;
    const stepX = Math.round(item.w * 0.56);

    const candidates: Array<[number, number]> = [[0, 0]];
    for (let ring = 1; ring <= 6; ring++) {
      candidates.push([0, ring * stepY]);
      candidates.push([0, -ring * stepY]);
      candidates.push([ring * stepX, 0]);
      candidates.push([-ring * stepX, 0]);
      candidates.push([ring * stepX, ring * stepY * 0.5]);
      candidates.push([-ring * stepX, ring * stepY * 0.5]);
      candidates.push([ring * stepX, -ring * stepY * 0.5]);
      candidates.push([-ring * stepX, -ring * stepY * 0.5]);
    }

    for (const [ox, oy] of candidates) {
      const cx = item.x + ox;
      const cy = item.y + oy;
      const left = cx - item.w / 2;
      const right = cx + item.w / 2;
      const top = cy;
      const bottom = cy + item.h;
      if (!overlapsAny(left, right, top, bottom)) {
        bestX = cx;
        bestY = cy;
        break;
      }
    }

    placed.push({
      left: bestX - item.w / 2,
      right: bestX + item.w / 2,
      top: bestY,
      bottom: bestY + item.h,
    });
    const displaced = Math.hypot(bestX - item.x, bestY - item.y) > 4;
    results.push({
      uid: item.uid,
      anchorX: item.x,
      anchorY: item.y,
      drawX: bestX,
      drawY: bestY,
      w: item.w,
      h: item.h,
      displaced,
    });
  }

  return results;
}

function vectorToIsoDir(dx: number, dy: number): IsoDirection {
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'SE' : 'NW';
  }
  return dy >= 0 ? 'SW' : 'NE';
}

function sampleMoveAnimState(
  moveAnim: MoveAnimationState,
  timeMs: number,
  fallbackFacing: IsoDirection,
): { gx: number; gy: number; facing: IsoDirection; bounceY: number; progress: number; segIndex: number } {
  const path = moveAnim.path && moveAnim.path.length >= 2
    ? moveAnim.path
    : [{ x: moveAnim.fromX, y: moveAnim.fromY }, { x: moveAnim.toX, y: moveAnim.toY }];
  const t = Math.min(1, Math.max(0, (timeMs - moveAnim.startTime) / Math.max(1, moveAnim.durationMs)));
  const segCount = path.length - 1;
  const scaled = t * segCount;
  const segIndex = Math.min(segCount - 1, Math.floor(scaled));
  const segT = scaled - segIndex;
  const a = path[segIndex];
  const b = path[segIndex + 1];
  const gx = a.x + (b.x - a.x) * segT;
  const gy = a.y + (b.y - a.y) * segT;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const facing = dx === 0 && dy === 0 ? fallbackFacing : vectorToIsoDir(dx, dy);
  const bounceY = t < 1 ? Math.sin(segT * Math.PI) * 3.4 : 0;
  return { gx, gy, facing, bounceY, progress: t, segIndex };
}

const TERRAIN_FALLBACK: Record<
  TerrainType,
  { topA: string; topB: string; left: string; right: string; rim: string; texKey?: MapTextureKey }
> = {
  plain: { topA: '#ab9262', topB: '#897248', left: '#604e2f', right: '#42351e', rim: 'rgba(244,224,174,0.22)', texKey: 'tex_plain' },
  grass: { topA: '#688647', topB: '#4a6431', left: '#3c4a26', right: '#29331a', rim: 'rgba(208,236,166,0.18)', texKey: 'tex_grass' },
  forest: { topA: '#3e5e38', topB: '#284025', left: '#2c3824', right: '#1e2618', rim: 'rgba(148,196,132,0.16)', texKey: 'tex_forest' },
  mountain: { topA: '#7a6c5d', topB: '#574c41', left: '#463c33', right: '#2f2822', rim: 'rgba(220,204,182,0.22)', texKey: 'tex_cliff' },
  castle: { topA: '#94897c', topB: '#6d6459', left: '#534a41', right: '#38312b', rim: 'rgba(238,214,152,0.42)', texKey: 'tex_stone' },
  bridge: { topA: '#a37b4b', topB: '#7a5933', left: '#583f22', right: '#3a2814', rim: 'rgba(242,214,162,0.34)', texKey: 'tex_water' },
  river: { topA: '#327885', topB: '#1f505c', left: '#183e49', right: '#102930', rim: 'rgba(138,214,226,0.28)', texKey: 'tex_water' },
  depot: { topA: '#a2834b', topB: '#785e30', left: '#57421e', right: '#3a2b12', rim: 'rgba(245,212,130,0.44)', texKey: 'tex_plain' },
  fire: { topA: '#b84322', topB: '#5c180a', left: '#4b160a', right: '#2e0b05', rim: 'rgba(255,176,96,0.52)', texKey: 'tex_plain' },
};

function drawDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, halfW: number, halfH: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - halfH);
  ctx.lineTo(cx + halfW, cy);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx - halfW, cy);
  ctx.closePath();
}

function tileHash(x: number, y: number): number {
  return Math.abs(((x * 73856093) ^ (y * 19349663) ^ 83492791) % 1000);
}

/**
 * 텍스처 매핑된 마름모 상판 렌더링
 */
function fillTexturedDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  terrain: TerrainType,
  elev: number,
  zoom: number,
  mapAssets: MapAssetBundle | undefined,
  gx: number,
  gy: number,
  timeMs: number,
  isSkirt = false,
) {
  const pal = TERRAIN_FALLBACK[terrain];
  drawDiamond(ctx, cx, cy, halfW + 0.4, halfH + 0.3);
  const grad = ctx.createLinearGradient(cx - halfW, cy - halfH, cx + halfW, cy + halfH);
  grad.addColorStop(0, pal.topA);
  grad.addColorStop(1, pal.topB);
  ctx.fillStyle = grad;
  ctx.fill();

  const pattern = pal.texKey ? getTexturePattern(ctx, mapAssets, pal.texKey) : null;
  if (pattern) {
    ctx.save();
    drawDiamond(ctx, cx, cy, halfW + 0.4, halfH + 0.3);
    ctx.clip();
    const scale = Math.max(0.24, 0.36 * zoom);
    const ox = (gx * 67 + gy * 41) % 256;
    const oy = (gx * 29 + gy * 83) % 256;
    const driftX = terrain === 'river' ? (timeMs * 0.012 * zoom) % 256 : 0;
    const driftY = terrain === 'river' ? (timeMs * 0.006 * zoom) % 256 : 0;
    ctx.translate(cx - ox + driftX, cy - oy + driftY);
    ctx.scale(scale * 1.15, scale * 0.62);
    ctx.globalAlpha = isSkirt ? 0.85 : terrain === 'fire' ? 0.55 : 0.94;
    ctx.fillStyle = pattern;
    ctx.fillRect(-1600, -1600, 3200, 3200);
    ctx.restore();

    // 고도별 자연 채광 & 화염 그을림
    if (terrain === 'fire') {
      ctx.save();
      drawDiamond(ctx, cx, cy, halfW, halfH);
      ctx.fillStyle = 'rgba(186, 48, 18, 0.46)';
      ctx.fill();
      ctx.restore();
    } else if (elev >= 1) {
      ctx.save();
      drawDiamond(ctx, cx, cy, halfW, halfH);
      ctx.fillStyle = elev >= 2 ? 'rgba(255, 240, 200, 0.09)' : 'rgba(255, 238, 186, 0.05)';
      ctx.fill();
      ctx.restore();
    }
  }

  // 미세 등고선/능선 테두리
  if (!isSkirt) {
    drawDiamond(ctx, cx, cy, halfW, halfH);
    ctx.strokeStyle = elev >= 1 ? 'rgba(242, 218, 158, 0.24)' : 'rgba(30, 24, 16, 0.16)';
    ctx.lineWidth = Math.max(0.6, 0.8 * zoom);
    ctx.stroke();
  }
}

/**
 * 3D 단애 절벽 슬래브 (암벽 층리 텍스처 + 태양광 좌/우 명암)
 */
function fillTexturedSlabs(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  slabDepth: number,
  terrain: TerrainType,
  zoom: number,
  mapAssets: MapAssetBundle | undefined,
  gx: number,
  gy: number,
) {
  const pal = TERRAIN_FALLBACK[terrain];
  const cliffPat = getTexturePattern(ctx, mapAssets, terrain === 'river' ? 'tex_water' : 'tex_cliff');

  // 좌측 슬래브 (광원면)
  ctx.beginPath();
  ctx.moveTo(cx - halfW, cy);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx, cy + halfH + slabDepth);
  ctx.lineTo(cx - halfW, cy + slabDepth);
  ctx.closePath();
  ctx.fillStyle = pal.left;
  ctx.fill();

  if (cliffPat) {
    ctx.save();
    ctx.clip();
    const s = Math.max(0.22, 0.34 * zoom);
    ctx.translate(cx - ((gx * 37) % 120), cy - ((gy * 23) % 120));
    ctx.scale(s, s * 0.72);
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = cliffPat;
    ctx.fillRect(-1000, -400, 2000, 1200);
    ctx.restore();
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - halfW, cy);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx, cy + halfH + slabDepth);
  ctx.lineTo(cx - halfW, cy + slabDepth);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 232, 185, 0.08)';
  ctx.fill();
  ctx.restore();

  // 우측 슬래브 (음영면)
  ctx.beginPath();
  ctx.moveTo(cx + halfW, cy);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx, cy + halfH + slabDepth);
  ctx.lineTo(cx + halfW, cy + slabDepth);
  ctx.closePath();
  ctx.fillStyle = pal.right;
  ctx.fill();

  if (cliffPat) {
    ctx.save();
    ctx.clip();
    const s = Math.max(0.22, 0.34 * zoom);
    ctx.translate(cx - ((gx * 53) % 120), cy - ((gy * 31) % 120));
    ctx.scale(s, s * 0.72);
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = cliffPat;
    ctx.fillRect(-1000, -400, 2000, 1200);
    ctx.restore();
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx + halfW, cy);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx, cy + halfH + slabDepth);
  ctx.lineTo(cx + halfW, cy + slabDepth);
  ctx.closePath();
  ctx.fillStyle = 'rgba(10, 8, 6, 0.36)';
  ctx.fill();
  ctx.restore();
}

/**
 * 강변 모래톱 · 흰 물거품 · 갈대 수초 디테일
 */
function drawRiverShorelineDetails(
  ctx: CanvasRenderingContext2D,
  grid: TerrainType[][],
  x: number,
  y: number,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  zoom: number,
  timeMs: number,
) {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const isLand = (nx: number, ny: number) =>
    nx >= 0 && ny >= 0 && nx < w && ny < h && grid[ny][nx] !== 'river';

  const wave = Math.sin(timeMs * 0.0032 + x * 1.1 + y * 0.8) * 1.8 * zoom;
  ctx.save();
  // 수면 반짝임 (Caustics)
  ctx.strokeStyle = 'rgba(195, 240, 248, 0.32)';
  ctx.lineWidth = Math.max(0.8, 1.3 * zoom);
  ctx.beginPath();
  ctx.moveTo(cx - 20 * zoom + wave, cy - 3 * zoom);
  ctx.quadraticCurveTo(cx + wave, cy - 9 * zoom, cx + 18 * zoom + wave, cy - 2 * zoom);
  ctx.moveTo(cx - 14 * zoom - wave, cy + 8 * zoom);
  ctx.quadraticCurveTo(cx - wave, cy + 2 * zoom, cx + 16 * zoom - wave, cy + 7 * zoom);
  ctx.stroke();

  // 인접 육지 변에 모래톱·물거품 라인
  ctx.lineWidth = Math.max(2, 3.6 * zoom);
  ctx.strokeStyle = 'rgba(218, 206, 168, 0.42)';
  if (isLand(x, y - 1)) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - halfH);
    ctx.lineTo(cx + halfW, cy);
    ctx.stroke();
  }
  if (isLand(x - 1, y)) {
    ctx.beginPath();
    ctx.moveTo(cx - halfW, cy);
    ctx.lineTo(cx, cy - halfH);
    ctx.stroke();
  }
  if (isLand(x + 1, y)) {
    ctx.beginPath();
    ctx.moveTo(cx + halfW, cy);
    ctx.lineTo(cx, cy + halfH);
    ctx.stroke();
  }
  if (isLand(x, y + 1)) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + halfH);
    ctx.lineTo(cx - halfW, cy);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 인접 타일과 하나로 이어지는 진·한 목조 대교(Bridge) 렌더링 (난간은 수면 쪽 가장자리만 표시)
 */
function drawUnifiedBridgeDeck(
  ctx: CanvasRenderingContext2D,
  grid: TerrainType[][],
  x: number,
  y: number,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  zoom: number,
) {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const isRiver = (nx: number, ny: number) =>
    nx >= 0 && ny >= 0 && nx < w && ny < h && grid[ny][nx] === 'river';

  ctx.save();
  // 수면 위 목조 데크 마름모
  drawDiamond(ctx, cx, cy, halfW + 0.5, halfH + 0.3);
  const deckGrad = ctx.createLinearGradient(cx - halfW, cy - halfH, cx + halfW, cy + halfH);
  deckGrad.addColorStop(0, '#b08652');
  deckGrad.addColorStop(1, '#7f5b31');
  ctx.fillStyle = deckGrad;
  ctx.fill();

  // 가로 목판 이음매 결
  ctx.strokeStyle = 'rgba(72, 46, 20, 0.45)';
  ctx.lineWidth = Math.max(0.8, 1.2 * zoom);
  for (let i = -2; i <= 2; i++) {
    const t = i / 3;
    ctx.beginPath();
    ctx.moveTo(cx + t * halfW * 0.68 - halfW * 0.24, cy + t * halfH * 0.68 + halfH * 0.24);
    ctx.lineTo(cx + t * halfW * 0.68 + halfW * 0.24, cy + t * halfH * 0.68 - halfH * 0.24);
    ctx.stroke();
  }

  // 수면과 맞닿는 변에만 고전 목조 난간 + 청동 두겁 기둥
  const drawRailing = (ax: number, ay: number, bx: number, by: number) => {
    const railH = 7 * zoom;
    ctx.strokeStyle = '#5c3c1b';
    ctx.lineWidth = Math.max(2, 3.2 * zoom);
    ctx.beginPath();
    ctx.moveTo(ax, ay - railH);
    ctx.lineTo(bx, by - railH);
    ctx.stroke();
    ctx.strokeStyle = '#d9b06a';
    ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
    ctx.beginPath();
    ctx.moveTo(ax, ay - railH);
    ctx.lineTo(bx, by - railH);
    ctx.stroke();
    for (let k = 0; k <= 2; k++) {
      const u = k / 2;
      const px = ax + (bx - ax) * u;
      const py = ay + (by - ay) * u;
      ctx.fillStyle = '#4a3015';
      ctx.fillRect(px - 1.5 * zoom, py - railH - 2 * zoom, 3 * zoom, railH + 2 * zoom);
    }
  };

  if (isRiver(x, y - 1)) drawRailing(cx, cy - halfH, cx + halfW, cy);
  if (isRiver(x + 1, y)) drawRailing(cx + halfW, cy, cx, cy + halfH);
  if (isRiver(x, y + 1)) drawRailing(cx, cy + halfH, cx - halfW, cy);
  if (isRiver(x - 1, y)) drawRailing(cx - halfW, cy, cx, cy - halfH);
  ctx.restore();
}

/**
 * 고해상도 2.5D 투명 랜드마크 스프라이트 렌더링 (폴백 포함)
 */
function drawLandmarkSprite(
  ctx: CanvasRenderingContext2D,
  terrain: TerrainType,
  cx: number,
  cy: number,
  zoom: number,
  gx: number,
  gy: number,
  timeMs: number,
  depotLooted: boolean,
  mapAssets: MapAssetBundle | undefined,
  castleFaction: PlayableFactionId | null,
  isSkirt = false,
) {
  const hash = tileHash(gx, gy);
  const flip = hash % 2 === 0 ? 1 : -1;

  if (terrain === 'mountain') {
    const key = hash % 3 === 0 ? 'prop_mountain_alt' : 'prop_mountain';
    const img = mapAssets?.images[key];
    if (img && img.complete && img.naturalWidth > 0) {
      const targetW = (118 + (hash % 18)) * zoom;
      const targetH = targetW * (img.naturalHeight / img.naturalWidth);
      ctx.save();
      ctx.translate(cx, cy + 20 * zoom);
      ctx.scale(flip, 1);
      ctx.globalAlpha = isSkirt ? 0.88 : 1;
      ctx.drawImage(img, -targetW / 2, -targetH + 10 * zoom, targetW, targetH);
      ctx.restore();
      return;
    }
    // 폴백 암봉
    ctx.save();
    ctx.fillStyle = '#5a4e42';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 36 * zoom);
    ctx.lineTo(cx + 30 * zoom, cy + 6 * zoom);
    ctx.lineTo(cx - 30 * zoom, cy + 6 * zoom);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  if (terrain === 'forest') {
    const img = mapAssets?.images.prop_forest;
    if (img && img.complete && img.naturalWidth > 0) {
      const sway = Math.sin(timeMs * 0.0018 + gx + gy) * 1.1 * zoom;
      const targetW = (92 + (hash % 14)) * zoom;
      const targetH = targetW * (img.naturalHeight / img.naturalWidth);
      ctx.save();
      ctx.translate(cx + sway * 0.25, cy + 16 * zoom);
      ctx.scale(flip, 1);
      ctx.globalAlpha = isSkirt ? 0.85 : 0.96;
      ctx.drawImage(img, -targetW / 2, -targetH + 6 * zoom, targetW, targetH);
      ctx.restore();
      return;
    }
    return;
  }

  if (terrain === 'castle') {
    const img = mapAssets?.images.prop_castle;
    if (img && img.complete && img.naturalWidth > 0) {
      const targetW = 112 * zoom;
      const targetH = targetW * (img.naturalHeight / img.naturalWidth);
      ctx.save();
      ctx.drawImage(img, cx - targetW / 2, cy - targetH + 25 * zoom, targetW, targetH);

      // 성문 횃불 동적 광원 + 성루 깃발
      const flicker = 0.65 + Math.sin(timeMs * 0.011 + gx * 2) * 0.28;
      const torchGrad = ctx.createRadialGradient(cx, cy - 12 * zoom, 2, cx, cy - 12 * zoom, 28 * zoom);
      torchGrad.addColorStop(0, `rgba(255, 192, 88, ${flicker * 0.55})`);
      torchGrad.addColorStop(1, 'rgba(255, 120, 32, 0)');
      ctx.fillStyle = torchGrad;
      ctx.beginPath();
      ctx.arc(cx, cy - 12 * zoom, 28 * zoom, 0, Math.PI * 2);
      ctx.fill();

      if (castleFaction) {
        const fx = cx + 16 * zoom;
        const fy = cy - 46 * zoom;
        const wave = Math.sin(timeMs * 0.005 + gx) * 2.5 * zoom;
        ctx.strokeStyle = '#d4b46e';
        ctx.lineWidth = Math.max(1, 1.4 * zoom);
        ctx.beginPath();
        ctx.moveTo(fx, fy + 22 * zoom);
        ctx.lineTo(fx, fy - 12 * zoom);
        ctx.stroke();
        ctx.fillStyle = castleFaction === 'chu' ? '#a93226' : '#24667a';
        ctx.beginPath();
        ctx.moveTo(fx, fy - 12 * zoom);
        ctx.lineTo(fx + 14 * zoom, fy - 9 * zoom + wave);
        ctx.lineTo(fx + 12 * zoom, fy + 2 * zoom + wave);
        ctx.lineTo(fx, fy + 1 * zoom);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff3d1';
        ctx.font = `700 ${Math.max(7, Math.round(9 * zoom))}px "Noto Serif KR", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(castleFaction === 'chu' ? '楚' : '漢', fx + 6 * zoom, fy - 4.5 * zoom + wave * 0.4);
      }
      ctx.restore();
      return;
    }
    return;
  }

  if (terrain === 'depot') {
    const img = mapAssets?.images.prop_depot;
    if (img && img.complete && img.naturalWidth > 0) {
      const targetW = 104 * zoom;
      const targetH = targetW * (img.naturalHeight / img.naturalWidth);
      ctx.save();
      if (depotLooted) ctx.globalAlpha = 0.62;
      ctx.drawImage(img, cx - targetW / 2, cy - targetH + 26 * zoom, targetW, targetH);
      ctx.globalAlpha = 1;
      // 倉 / 空 현판 배지
      ctx.fillStyle = depotLooted ? 'rgba(42,34,26,0.88)' : 'rgba(138, 86, 22, 0.92)';
      ctx.strokeStyle = depotLooted ? '#8c7d6b' : '#f5d47a';
      ctx.lineWidth = Math.max(1, 1.3 * zoom);
      ctx.beginPath();
      ctx.arc(cx, cy - 30 * zoom, 10 * zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = depotLooted ? '#b0a292' : '#fff7dc';
      ctx.font = `900 ${Math.max(8, Math.round(10 * zoom))}px "Noto Serif KR", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(depotLooted ? '空' : '倉', cx, cy - 30 * zoom);
      ctx.restore();
      return;
    }
    return;
  }

  if (terrain === 'fire') {
    const pulse = Math.sin(timeMs * 0.011 + gx * 1.7 + gy) * 4 * zoom;
    ctx.save();
    // 연기 기둥
    const smokeY = ((timeMs * 0.018 + gx * 30) % 34) * zoom;
    ctx.fillStyle = 'rgba(28, 22, 20, 0.32)';
    ctx.beginPath();
    ctx.arc(cx + Math.sin(timeMs * 0.004 + gx) * 6 * zoom, cy - 18 * zoom - smokeY, 11 * zoom, 0, Math.PI * 2);
    ctx.fill();

    // 다중 화염
    const flames = [
      { ox: -12, h: 22, w: 9 },
      { ox: 10, h: 19, w: 8 },
      { ox: 0, h: 28, w: 12 },
    ];
    for (const f of flames) {
      ctx.fillStyle = 'rgba(255, 104, 34, 0.88)';
      ctx.beginPath();
      ctx.moveTo(cx + f.ox * zoom, cy - f.h * zoom + pulse);
      ctx.lineTo(cx + (f.ox + f.w) * zoom, cy + 2 * zoom);
      ctx.lineTo(cx + (f.ox - f.w) * zoom, cy + 2 * zoom);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 224, 96, 0.92)';
      ctx.beginPath();
      ctx.moveTo(cx + f.ox * zoom, cy - f.h * 0.58 * zoom - pulse * 0.4);
      ctx.lineTo(cx + (f.ox + f.w * 0.5) * zoom, cy + 1 * zoom);
      ctx.lineTo(cx + (f.ox - f.w * 0.5) * zoom, cy + 1 * zoom);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawChest(ctx: CanvasRenderingContext2D, cx: number, cy: number, zoom: number, timeMs: number) {
  const glow = 0.5 + Math.sin(timeMs * 0.0055) * 0.28;
  ctx.save();
  const rg = ctx.createRadialGradient(cx, cy - 8 * zoom, 2, cx, cy - 8 * zoom, 22 * zoom);
  rg.addColorStop(0, `rgba(255, 222, 118, ${glow * 0.75})`);
  rg.addColorStop(1, 'rgba(255, 200, 80, 0)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(cx, cy - 8 * zoom, 22 * zoom, 0, Math.PI * 2);
  ctx.fill();

  // 금장 옻칠 보물 궤짝
  ctx.fillStyle = '#5e2214';
  ctx.fillRect(cx - 11 * zoom, cy - 12 * zoom, 22 * zoom, 12 * zoom);
  ctx.fillStyle = '#80311d';
  ctx.fillRect(cx - 11 * zoom, cy - 15 * zoom, 22 * zoom, 4 * zoom);
  ctx.strokeStyle = '#f2d482';
  ctx.lineWidth = Math.max(1.2, 1.6 * zoom);
  ctx.strokeRect(cx - 11 * zoom, cy - 15 * zoom, 22 * zoom, 15 * zoom);
  ctx.fillStyle = '#fff3c4';
  ctx.font = `900 ${Math.max(8, Math.round(10 * zoom))}px "Noto Serif KR", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('寶', cx, cy - 6.5 * zoom);
  ctx.restore();
}

/**
 * 바닥 황금 방위 호 (Directional Arc) + 화살표
 */
function drawFacingArc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  dir: IsoDirection,
  zoom: number,
  side: 'ally' | 'enemy',
) {
  const vecMap: Record<IsoDirection, { dx: number; dy: number }> = {
    NE: { dx: 0.56, dy: -0.56 },
    SE: { dx: 0.56, dy: 0.56 },
    SW: { dx: -0.56, dy: 0.56 },
    NW: { dx: -0.56, dy: -0.56 },
  };
  const v = vecMap[dir];
  const ax = cx + v.dx * halfW;
  const ay = cy + v.dy * halfH;
  const angle = Math.atan2(v.dy * halfH, v.dx * halfW);
  const sz = Math.max(6, 8 * zoom);

  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = side === 'ally' ? '#f5d98a' : '#ff947d';
  ctx.strokeStyle = '#18100a';
  ctx.lineWidth = Math.max(1, 1.2 * zoom);
  ctx.beginPath();
  ctx.moveTo(sz, 0);
  ctx.lineTo(-sz * 0.65, -sz * 0.65);
  ctx.lineTo(-sz * 0.2, 0);
  ctx.lineTo(-sz * 0.65, sz * 0.65);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * 『삼국지 14』식 다열 군단 방진 (8~12기 미니어처 병사·군마·창/방패 실루엣)
 */
function drawArmyFormation(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  zoom: number,
  unitClass: string,
  bodyColor: string,
  accentColor: string,
  dir: IsoDirection,
) {
  const facingSign = dir === 'NE' || dir === 'SE' ? 1 : -1;
  const offsets: Array<[number, number]> =
    unitClass === 'cavalry'
      ? [[-24, 2], [-17, 7], [-12, 12], [12, 12], [17, 7], [24, 2], [-20, -2], [20, -2]]
      : unitClass === 'spearman'
        ? [[-22, 4], [-14, 9], [-6, 13], [6, 13], [14, 9], [22, 4], [-18, -1], [18, -1], [-10, 4], [10, 4]]
        : unitClass === 'archer'
          ? [[-23, 5], [-13, 10], [0, 14], [13, 10], [23, 5], [-17, 0], [17, 0], [-6, 7], [6, 7]]
          : [[-20, 4], [-12, 9], [12, 9], [20, 4], [-16, -1], [16, -1], [-5, 12], [5, 12]];

  ctx.save();
  for (const [ox, oy] of offsets) {
    const px = cx + ox * zoom;
    const py = cy + oy * zoom;
    // 병사 발밑 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(px, py + 1 * zoom, 3.6 * zoom, 1.8 * zoom, 0, 0, Math.PI * 2);
    ctx.fill();

    if (unitClass === 'cavalry') {
      // 군마 몸통
      ctx.fillStyle = '#4a3121';
      ctx.beginPath();
      ctx.ellipse(px, py - 3.5 * zoom, 4.4 * zoom, 2.6 * zoom, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 갑옷 상체
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.roundRect(px - 2.3 * zoom, py - 8.5 * zoom, 4.6 * zoom, 6.2 * zoom, 1.5 * zoom);
    ctx.fill();

    // 투구 머리
    ctx.fillStyle = '#241b14';
    ctx.beginPath();
    ctx.arc(px, py - 10.5 * zoom, 2.2 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.fillRect(px - 0.8 * zoom, py - 13 * zoom, 1.6 * zoom, 1.6 * zoom);

    // 무기 표현
    if (unitClass === 'spearman' || unitClass === 'cavalry') {
      ctx.strokeStyle = '#ebd6a8';
      ctx.lineWidth = Math.max(0.7, 1 * zoom);
      ctx.beginPath();
      ctx.moveTo(px + 2 * facingSign * zoom, py - 2 * zoom);
      ctx.lineTo(px + 3.5 * facingSign * zoom, py - 17 * zoom);
      ctx.stroke();
    } else if (unitClass === 'archer') {
      ctx.strokeStyle = '#d4aa6a';
      ctx.lineWidth = Math.max(0.7, 0.9 * zoom);
      ctx.beginPath();
      ctx.arc(px + 2.5 * facingSign * zoom, py - 6.5 * zoom, 3 * zoom, -Math.PI * 0.4, Math.PI * 0.4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * 지휘관 수직 대군기 + 팔각/원형 이중 금장 초상 명패 + 실병력 게이지
 */
function drawUnitSprite(
  ctx: CanvasRenderingContext2D,
  unit: TacticalUnit,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  zoom: number,
  isSelected: boolean,
  isPreviewTarget: boolean,
  isDualPartner: boolean,
  timeMs: number,
  portraitCache: Map<string, HTMLImageElement>,
  facingOverride?: IsoDirection,
  bounceY = 0,
  isActingEnemy = false,
) {
  const off = OFFICER_MAP[unit.officerId];
  if (!off) return;
  const effectiveFacing = facingOverride ?? unit.isoFacing;
  const done = unit.side === 'ally' && unit.hasActed;
  const idleBob = done ? 0 : Math.sin(timeMs * 0.0042 + unit.x * 1.1 + unit.y) * 1.8 * zoom;
  const bob = idleBob - bounceY * zoom;
  const isChu = off.faction === 'chu';
  const bodyColor = unit.side === 'ally' ? '#2c7894' : '#a83426';
  const accentColor = unit.side === 'ally' ? '#8be2f6' : '#ffad85';
  const rimColor = isActingEnemy
    ? '#ffdf78'
    : isSelected || isPreviewTarget
      ? '#ffea9c'
      : isDualPartner
        ? '#f29bc0'
        : unit.side === 'ally'
          ? '#7cd8ee'
          : '#ff7961';

  ctx.save();
  if (done) ctx.globalAlpha = 0.65;

  // 순차 행동 중인 적 부대 발밑 강렬한 주홍 파동 링
  if (isActingEnemy) {
    const pulse = (Math.sin(timeMs * 0.012) + 1) * 0.5;
    ctx.save();
    ctx.globalAlpha = 1;
    drawDiamond(ctx, cx, cy, halfW * (0.98 + pulse * 0.12), halfH * (0.98 + pulse * 0.12));
    ctx.fillStyle = `rgba(255, 86, 60, ${0.22 + pulse * 0.2})`;
    ctx.fill();
    ctx.strokeStyle = '#ffdf7a';
    ctx.lineWidth = Math.max(2.2, 3.2 * zoom);
    ctx.stroke();
    ctx.restore();
  }

  // 발밑 타원 진형 그림자
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4 * zoom, 31 * zoom, 15 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();

  // 방향 방위 화살표
  drawFacingArc(ctx, cx, cy, halfW, halfH, effectiveFacing, zoom, unit.side);

  // 다열 군단 병사 진형
  drawArmyFormation(ctx, cx, cy - bounceY * 0.6 * zoom, zoom, off.unitClass, bodyColor, accentColor, effectiveFacing);

  // 높은 수직 대군기 (좌상단, 바람에 나부끼는 펄럭임)
  const medR = 17.5 * zoom;
  const medY = cy - 23 * zoom + bob;
  const flagX = cx - 27 * zoom;
  const flagTopY = medY - 24 * zoom;
  const wave = Math.sin(timeMs * 0.0055 + unit.x + unit.y) * 2.8 * zoom;
  ctx.strokeStyle = '#ebd08c';
  ctx.lineWidth = Math.max(1.2, 1.7 * zoom);
  ctx.beginPath();
  ctx.moveTo(flagX, cy + 2 * zoom);
  ctx.lineTo(flagX, flagTopY);
  ctx.stroke();
  // 창끝 술
  ctx.fillStyle = '#d94a38';
  ctx.beginPath();
  ctx.arc(flagX, flagTopY - 1.5 * zoom, 2.2 * zoom, 0, Math.PI * 2);
  ctx.fill();
  // 군기 천
  ctx.fillStyle = unit.side === 'ally' ? '#1f5a70' : '#8f2419';
  ctx.beginPath();
  ctx.moveTo(flagX, flagTopY);
  ctx.lineTo(flagX + 14 * zoom, flagTopY + 2 * zoom + wave);
  ctx.lineTo(flagX + 12 * zoom, flagTopY + 18 * zoom + wave);
  ctx.lineTo(flagX, flagTopY + 16 * zoom);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f2d482';
  ctx.lineWidth = Math.max(0.8, 1.1 * zoom);
  ctx.stroke();
  ctx.fillStyle = '#fff5d8';
  ctx.font = `900 ${Math.max(8, Math.round(9.5 * zoom))}px "Noto Serif KR", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isChu ? '楚' : off.faction === 'han' ? '漢' : '秦', flagX + 6.5 * zoom, flagTopY + 9 * zoom + wave * 0.4);

  // 투지 100 오의 발동 후광
  if (unit.spirit >= 100) {
    ctx.strokeStyle = `rgba(255, 224, 112, ${0.55 + Math.sin(timeMs * 0.01) * 0.35})`;
    ctx.lineWidth = Math.max(2, 3.2 * zoom);
    ctx.beginPath();
    ctx.arc(cx, medY, medR + 4.5 * zoom, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 이중 금장 베젤 원형 초상 메달리온
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, medY, medR, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#1b140e';
  ctx.fillRect(cx - medR, medY - medR, medR * 2, medR * 2);

  const img = portraitCache.get(off.bustUrl);
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, cx - medR, medY - medR, medR * 2, medR * 2);
  } else {
    ctx.fillStyle = '#ebd08c';
    ctx.font = `900 ${Math.max(10, Math.round(13 * zoom))}px "Noto Serif KR", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(off.name.slice(0, 1), cx, medY);
  }
  ctx.restore();

  ctx.strokeStyle = '#16100a';
  ctx.lineWidth = Math.max(3, 4.2 * zoom);
  ctx.beginPath();
  ctx.arc(cx, medY, medR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = rimColor;
  ctx.lineWidth = Math.max(1.5, 2.3 * zoom);
  ctx.beginPath();
  ctx.arc(cx, medY, medR, 0, Math.PI * 2);
  ctx.stroke();

  // 전직 별 / 보스 왕관
  if (unit.classTier > 1 || unit.boss) {
    ctx.fillStyle = '#f8d77a';
    ctx.font = `900 ${Math.max(8, Math.round(10 * zoom))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#140d08';
    ctx.lineWidth = 3;
    const crown = unit.boss ? '♛' : '★'.repeat(unit.classTier - 1);
    ctx.strokeText(crown, cx, medY - medR - 6 * zoom);
    ctx.fillText(crown, cx, medY - medR - 6 * zoom);
  }

  // 상태이상 뱃지
  const statusKeys = Object.keys(unit.statuses).filter((k) => (unit.statuses as Record<string, number>)[k] > 0);
  if (statusKeys.length > 0) {
    const labelMap: Record<string, string> = { frozen: '빙', confused: '혼', burning: '화', rallied: '고', weakened: '약' };
    ctx.fillStyle = '#18110b';
    ctx.fillRect(cx + 10 * zoom, medY - medR - 2 * zoom, 14 * zoom, 13 * zoom);
    ctx.strokeStyle = '#f0a060';
    ctx.strokeRect(cx + 10 * zoom, medY - medR - 2 * zoom, 14 * zoom, 13 * zoom);
    ctx.fillStyle = '#ffdf9a';
    ctx.font = `700 ${Math.max(7, Math.round(8.5 * zoom))}px "Noto Serif KR", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelMap[statusKeys[0]] ?? '!', cx + 17 * zoom, medY - medR + 4.5 * zoom);
  }

  ctx.restore();
}

/**
 * 행군 중 발밑 황토 먼지 입자 연출
 */
function drawMarchDustPuffs(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  zoom: number,
  timeMs: number,
) {
  ctx.save();
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    const phase = ((timeMs * 0.008 + i * 0.7) % 1);
    const radius = (4 + phase * 11) * zoom;
    const alpha = (1 - phase) * 0.48;
    ctx.fillStyle = `rgba(222, 198, 152, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      pt.x + Math.sin(i * 3.1 + timeMs * 0.01) * 5 * zoom,
      pt.y + 4 * zoom - phase * 6 * zoom,
      radius,
      radius * 0.56,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 타일 중심을 따라 꺾이는 점선 행군 궤적 화살표 (미리보기 / 이동 중 잔상 / 직전 적군 기동 흔적 공용)
 */
function drawTilePathLine(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  color: string,
  headColor: string,
  zoom: number,
  timeMs: number,
  opts?: { dashed?: boolean; lineWidth?: number; showStartRing?: boolean; showEndRing?: boolean; opacity?: number },
) {
  if (pts.length < 2) return;
  const dashed = opts?.dashed ?? true;
  const lineWidth = opts?.lineWidth ?? Math.max(2.6, 4.4 * zoom);
  const opacity = opts?.opacity ?? 1;

  ctx.save();
  ctx.globalAlpha = opacity;

  if (opts?.showStartRing) {
    const s = pts[0];
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.4, 2.2 * zoom);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, 13 * zoom, 6.5 * zoom, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(16, 10, 6, 0.55)';
  ctx.lineWidth = lineWidth + 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y - 3 * zoom);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y - 3 * zoom);
  }
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  if (dashed) {
    ctx.setLineDash([8 * zoom, 5 * zoom]);
    ctx.lineDashOffset = -(timeMs * 0.028 * zoom);
  }
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y - 3 * zoom);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y - 3 * zoom);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // 끝점 화살촉
  const prev = pts[pts.length - 2];
  const end = pts[pts.length - 1];
  const ang = Math.atan2(end.y - prev.y, end.x - prev.x);
  ctx.save();
  ctx.translate(end.x, end.y - 3 * zoom);
  ctx.rotate(ang);
  ctx.fillStyle = headColor;
  ctx.strokeStyle = '#18100a';
  ctx.lineWidth = Math.max(1, 1.3 * zoom);
  const sz = Math.max(7, 9 * zoom);
  ctx.beginPath();
  ctx.moveTo(sz, 0);
  ctx.lineTo(-sz * 0.75, -sz * 0.7);
  ctx.lineTo(-sz * 0.3, 0);
  ctx.lineTo(-sz * 0.75, sz * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (opts?.showEndRing) {
    ctx.strokeStyle = headColor;
    ctx.lineWidth = Math.max(1.8, 2.6 * zoom);
    ctx.beginPath();
    ctx.ellipse(end.x, end.y, 18 * zoom, 9 * zoom, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * 최상단 유닛 HUD 레이어에 그려지는 고급 칠기 명패 + 실병력 게이지 + 미행동 발광 점
 */
function drawUnitNameplate(
  ctx: CanvasRenderingContext2D,
  unit: TacticalUnit,
  placement: NameplatePlacement,
  zoom: number,
  isSelected: boolean,
  isPreviewTarget: boolean,
  isActingEnemy: boolean,
  timeMs: number,
) {
  const off = OFFICER_MAP[unit.officerId];
  if (!off) return;
  const { drawX, drawY, w: barW, h: barH, anchorX, anchorY, displaced } = placement;
  const bx = drawX - barW / 2;
  const by = drawY;

  ctx.save();
  // 분산 배치되어 유닛 원래 위치와 어긋난 경우 얇은 지시선(leader line) 연결
  if (displaced) {
    ctx.strokeStyle = isSelected || isPreviewTarget ? 'rgba(255, 224, 130, 0.85)' : 'rgba(218, 192, 138, 0.52)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY + 2);
    ctx.lineTo(drawX, by);
    ctx.stroke();
  }

  const borderCol = isActingEnemy || isSelected
    ? '#ffe28a'
    : isPreviewTarget
      ? '#ff8570'
      : unit.side === 'ally'
        ? '#6bc6df'
        : '#e05845';

  ctx.fillStyle = isSelected || isPreviewTarget || isActingEnemy ? 'rgba(18, 12, 8, 0.96)' : 'rgba(14, 10, 7, 0.91)';
  ctx.fillRect(bx, by, barW, barH);
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = isSelected || isPreviewTarget || isActingEnemy ? 1.7 : Math.max(0.9, 1.15 * zoom);
  ctx.strokeRect(bx, by, barW, barH);

  const hpPct = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));
  ctx.fillStyle = unit.side === 'ally' ? '#49c272' : '#df503e';
  ctx.fillRect(bx + 1, by + barH - Math.max(3, 3.2 * zoom), (barW - 2) * hpPct, Math.max(2, 2.8 * zoom));

  const readyAlly = unit.side === 'ally' && !unit.hasActed;
  if (readyAlly) {
    const glow = 0.65 + Math.sin(timeMs * 0.008) * 0.35;
    ctx.fillStyle = `rgba(110, 240, 212, ${glow.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(bx + 5.5, by + barH * 0.42, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = unit.side === 'ally' && unit.hasActed ? '#b9ad97' : '#fff6de';
  const fontSize = Math.max(8, Math.min(11, Math.round(9.4 * Math.max(0.85, zoom))));
  ctx.font = `700 ${fontSize}px "Noto Sans KR", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const textCenterX = readyAlly ? drawX + 3 : drawX;
  const label = `${off.name.slice(0, 3)} ${Math.round(unit.hp).toLocaleString()}`;
  ctx.fillText(label, textCenterX, by + 1.5, barW - (readyAlly ? 11 : 4));
  ctx.restore();
}

/**
 * 출발 -> 목표 진군/공격 궤적 황금·주홍 화살표 (호버/예측 시)
 */
function drawMarchArrow(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  isAttack: boolean,
  zoom: number,
  timeMs: number,
) {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2 - 22 * zoom;
  ctx.save();
  ctx.strokeStyle = isAttack ? 'rgba(255, 108, 82, 0.92)' : 'rgba(250, 224, 130, 0.92)';
  ctx.lineWidth = Math.max(2.4, 4.2 * zoom);
  ctx.lineCap = 'round';
  ctx.setLineDash([8 * zoom, 5 * zoom]);
  ctx.lineDashOffset = -(timeMs * 0.03 * zoom);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y - 6 * zoom);
  ctx.quadraticCurveTo(mx, my, to.x, to.y - 4 * zoom);
  ctx.stroke();

  // 화살촉
  const ang = Math.atan2(to.y - 4 * zoom - my, to.x - mx);
  ctx.setLineDash([]);
  ctx.translate(to.x, to.y - 4 * zoom);
  ctx.rotate(ang);
  ctx.fillStyle = isAttack ? '#ff7c66' : '#ffe588';
  ctx.beginPath();
  ctx.moveTo(8 * zoom, 0);
  ctx.lineTo(-6 * zoom, -6 * zoom);
  ctx.lineTo(-3 * zoom, 0);
  ctx.lineTo(-6 * zoom, 6 * zoom);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 『삼국지 14』급 2.5D 쿼터뷰 입체 전장 전체 프레임 렌더링
 */
export function renderIsometricBattlefield(params: IsoRenderParams) {
  const {
    ctx,
    canvasW,
    canvasH,
    grid,
    elevationGrid,
    units,
    chests,
    lootedChestIds,
    lootedDepotKeys,
    reachableKeys,
    attackableUids,
    threatKeys,
    dualPartnerUids,
    selectedUid,
    previewTargetUid,
    camera,
    timeMs,
    moveAnim,
    projectiles,
    popups,
    portraitCache,
    mapAssets,
    chapter = 1,
    allyFaction = 'han',
    showTerritory = true,
    hoverTile = null,
    roadSegments,
    previewPath = null,
    previewAttackTile = null,
    skillRangeKeys,
    skillRangeTone = 'attack',
    enemyMoveTrails,
    actingEnemyUid = null,
  } = params;

  const gridH = grid.length;
  const gridW = grid[0]?.length ?? 0;
  const theme = getBiomeThemeForChapter(chapter);
  const { halfW, halfH } = getIsoOrigin(camera, canvasW, canvasH, gridW, gridH);

  // 1) 원경 대륙 파노라마 배경 + 시차 패럴랙스
  const pano = mapAssets?.images[theme.panoKey];
  if (pano && pano.complete && pano.naturalWidth > 0) {
    ctx.save();
    const scale = Math.max(canvasW / pano.naturalWidth, canvasH / pano.naturalHeight) * 1.12;
    const dw = pano.naturalWidth * scale;
    const dh = pano.naturalHeight * scale;
    const px = (canvasW - dw) / 2 + camera.panX * 0.08;
    const py = (canvasH - dh) / 2 + camera.panY * 0.06;
    ctx.drawImage(pano, px, py, dw, dh);
    // 대기 원근 소프트 오버레이 (본 맵 가독성 확보)
    const tint = ctx.createRadialGradient(
      canvasW * 0.5,
      canvasH * 0.5,
      Math.min(canvasW, canvasH) * 0.25,
      canvasW * 0.5,
      canvasH * 0.5,
      Math.max(canvasW, canvasH) * 0.78,
    );
    tint.addColorStop(0, theme.ambientWash);
    tint.addColorStop(1, 'rgba(14, 10, 8, 0.62)');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.restore();
  } else {
    const bgGrad = ctx.createRadialGradient(canvasW * 0.5, canvasH * 0.42, 40, canvasW * 0.5, canvasH * 0.5, Math.max(canvasW, canvasH) * 0.75);
    bgGrad.addColorStop(0, '#3a2e22');
    bgGrad.addColorStop(0.55, '#1d1610');
    bgGrad.addColorStop(1, '#0e0a08');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  // 2) 외곽 확장 대륙 스커트 (ring = 2, 뒤쪽부터 렌더링)
  const skirtTiles = buildOuterSkirtTiles(grid, elevationGrid, 2).sort((a, b) => (a.x + a.y) - (b.x + b.y));
  for (const st of skirtTiles) {
    const { x: cx, y: cy } = gridToIsoScreen(st.x, st.y, st.elev, camera, canvasW, canvasH, gridW, gridH);
    const slabDepth = (BASE_SLAB_SKIRT + st.elev * BASE_ELEV_STEP) * camera.zoom;
    ctx.save();
    ctx.globalAlpha = st.distFromBoard === 1 ? 0.82 : 0.46;
    fillTexturedSlabs(ctx, cx, cy, halfW, halfH, slabDepth, st.terrain, camera.zoom, mapAssets, st.x, st.y);
    fillTexturedDiamond(ctx, cx, cy, halfW, halfH, st.terrain, st.elev, camera.zoom, mapAssets, st.x, st.y, timeMs, true);
    if (st.terrain === 'mountain' || st.terrain === 'forest') {
      drawLandmarkSprite(ctx, st.terrain, cx, cy, camera.zoom, st.x, st.y, timeMs, false, mapAssets, null, true);
    }
    ctx.restore();
  }

  // 영토 도색 계산 (삼국지 14 시그니처)
  const territoryGrid = showTerritory ? computeRtk14Territory(grid, units, allyFaction) : null;
  const roads = roadSegments ?? computeRoadGraph(grid);

  const attackTileKeys = new Set<string>();
  for (const u of units) {
    if (u.hp > 0 && attackableUids.has(u.uid)) attackTileKeys.add(`${u.x},${u.y}`);
  }
  const chestMap = new Map<string, StageChestDef>();
  for (const ch of chests) {
    if (!lootedChestIds.has(ch.id)) chestMap.set(`${ch.x},${ch.y}`, ch);
  }

  // 3) 본 전장 12x10 지형 패스 (Painter's Algorithm: 뒤 -> 앞)
  const maxSum = gridW + gridH - 2;
  const roadsByEdge: Array<{ a: { x: number; y: number }; b: { x: number; y: number } }> = [];
  for (let sum = 0; sum <= maxSum; sum++) {
    const xStart = Math.max(0, sum - (gridH - 1));
    const xEnd = Math.min(gridW - 1, sum);
    for (let x = xStart; x <= xEnd; x++) {
      const y = sum - x;
      const terrain = grid[y][x];
      const elev = elevationGrid[y]?.[x] ?? 0;
      const { x: cx, y: cy } = gridToIsoScreen(x, y, elev, camera, canvasW, canvasH, gridW, gridH);
      const slabDepth = (BASE_SLAB_SKIRT + elev * BASE_ELEV_STEP) * camera.zoom;

      fillTexturedSlabs(ctx, cx, cy, halfW, halfH, slabDepth, terrain, camera.zoom, mapAssets, x, y);
      fillTexturedDiamond(ctx, cx, cy, halfW, halfH, terrain, elev, camera.zoom, mapAssets, x, y, timeMs, false);

      // 하천 해안선 & 물거품
      if (terrain === 'river') {
        drawRiverShorelineDetails(ctx, grid, x, y, cx, cy, halfW, halfH, camera.zoom, timeMs);
      }
      if (terrain === 'bridge') {
        drawUnifiedBridgeDeck(ctx, grid, x, y, cx, cy, halfW, halfH, camera.zoom);
      }

      // 영토 도색 워시 & 세력 경계선
      if (territoryGrid) {
        const owner = territoryGrid[y][x];
        if (owner) {
          drawRtk14TerritoryTileOverlay(
            ctx,
            owner,
            cx,
            cy,
            halfW,
            halfH,
            {
              n: y > 0 ? territoryGrid[y - 1][x] : null,
              s: y < gridH - 1 ? territoryGrid[y + 1][x] : null,
              e: x < gridW - 1 ? territoryGrid[y][x + 1] : null,
              w: x > 0 ? territoryGrid[y][x - 1] : null,
            },
            camera.zoom,
            timeMs,
          );
        }
      }

      // 고지대 낙하 그림자 (북서/북동 인접 저지대 강조)
      if (elev === 0) {
        const nearHigh = (y > 0 && (elevationGrid[y - 1]?.[x] ?? 0) >= 1) || (x > 0 && (elevationGrid[y]?.[x - 1] ?? 0) >= 1);
        if (nearHigh) {
          ctx.save();
          drawDiamond(ctx, cx, cy, halfW, halfH);
          ctx.fillStyle = 'rgba(18, 14, 10, 0.14)';
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  // 4) 고대 군도(가도/석도) 패스 (교량 블록 내부 중복 지그재그 제외)
  for (const r of roads) {
    if (grid[r.fromY]?.[r.fromX] === 'bridge' && grid[r.toY]?.[r.toX] === 'bridge') continue;
    const ea = elevationGrid[r.fromY]?.[r.fromX] ?? 0;
    const eb = elevationGrid[r.toY]?.[r.toX] ?? 0;
    roadsByEdge.push({
      a: gridToIsoScreen(r.fromX, r.fromY, ea, camera, canvasW, canvasH, gridW, gridH),
      b: gridToIsoScreen(r.toX, r.toY, eb, camera, canvasW, canvasH, gridW, gridH),
    });
  }
  ctx.save();
  ctx.lineCap = 'round';
  for (const seg of roadsByEdge) {
    ctx.strokeStyle = 'rgba(78, 58, 34, 0.36)';
    ctx.lineWidth = Math.max(4, 9 * camera.zoom);
    ctx.beginPath();
    ctx.moveTo(seg.a.x, seg.a.y);
    ctx.lineTo(seg.b.x, seg.b.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214, 186, 132, 0.32)';
    ctx.lineWidth = Math.max(2, 4.5 * camera.zoom);
    ctx.beginPath();
    ctx.moveTo(seg.a.x, seg.a.y);
    ctx.lineTo(seg.b.x, seg.b.y);
    ctx.stroke();
  }
  ctx.restore();

  // 5) 전술 하이라이트 (위협 범위 · 이동 가능 · 공격 가능)
  for (let sum = 0; sum <= maxSum; sum++) {
    const xStart = Math.max(0, sum - (gridH - 1));
    const xEnd = Math.min(gridW - 1, sum);
    for (let x = xStart; x <= xEnd; x++) {
      const y = sum - x;
      const key = `${x},${y}`;
      const elev = elevationGrid[y]?.[x] ?? 0;
      const { x: cx, y: cy } = gridToIsoScreen(x, y, elev, camera, canvasW, canvasH, gridW, gridH);

      if (threatKeys.has(key)) {
        drawDiamond(ctx, cx, cy, halfW - 1.5, halfH - 0.8);
        ctx.fillStyle = 'rgba(222, 120, 44, 0.18)';
        ctx.fill();
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(255, 170, 88, 0.72)';
        ctx.lineWidth = Math.max(1.1, 1.4 * camera.zoom);
        ctx.stroke();
        ctx.restore();
      }
      if (skillRangeKeys && skillRangeKeys.has(key)) {
        const rangeColors =
          skillRangeTone === 'stratagem_offense'
            ? { fill: 'rgba(244, 128, 48, 0.24)', stroke: 'rgba(255, 178, 92, 0.78)' }
            : skillRangeTone === 'stratagem_support'
              ? { fill: 'rgba(72, 212, 134, 0.22)', stroke: 'rgba(138, 245, 182, 0.78)' }
              : skillRangeTone === 'ultimate'
                ? { fill: 'rgba(246, 198, 72, 0.25)', stroke: 'rgba(255, 232, 138, 0.85)' }
                : { fill: 'rgba(226, 78, 56, 0.16)', stroke: 'rgba(255, 152, 132, 0.65)' };
        drawDiamond(ctx, cx, cy, halfW - 2.2, halfH - 1.2);
        ctx.fillStyle = rangeColors.fill;
        ctx.fill();
        ctx.save();
        ctx.setLineDash([5, 3]);
        ctx.strokeStyle = rangeColors.stroke;
        ctx.lineWidth = Math.max(1.1, 1.5 * camera.zoom);
        ctx.stroke();
        ctx.restore();
      }
      if (reachableKeys.has(key)) {
        drawDiamond(ctx, cx, cy, halfW - 1.8, halfH - 1);
        ctx.fillStyle = 'rgba(84, 212, 240, 0.34)';
        ctx.fill();
        ctx.strokeStyle = '#9cf2ff';
        ctx.lineWidth = Math.max(1.4, 2.2 * camera.zoom);
        ctx.stroke();
      }
      if (attackTileKeys.has(key)) {
        const pulse = 0.34 + Math.sin(timeMs * 0.009) * 0.15;
        drawDiamond(ctx, cx, cy, halfW - 1.8, halfH - 1);
        ctx.fillStyle = `rgba(242, 76, 54, ${pulse})`;
        ctx.fill();
        ctx.strokeStyle = '#ff9d8a';
        ctx.lineWidth = Math.max(1.5, 2.4 * camera.zoom);
        ctx.stroke();
      }
      if (previewAttackTile && previewAttackTile.x === x && previewAttackTile.y === y) {
        drawDiamond(ctx, cx, cy, halfW - 1.2, halfH - 0.6);
        ctx.strokeStyle = '#ffdf78';
        ctx.lineWidth = Math.max(2, 2.8 * camera.zoom);
        ctx.stroke();
      }
      if (hoverTile && hoverTile.x === x && hoverTile.y === y) {
        drawDiamond(ctx, cx, cy, halfW - 1, halfH - 0.6);
        ctx.strokeStyle = 'rgba(255, 242, 182, 0.9)';
        ctx.lineWidth = Math.max(1.5, 2 * camera.zoom);
        ctx.stroke();
      }
    }
  }

  // 6) 병참 보급선 (삼국지 14 스타일)
  if (showTerritory) {
    drawSupplyLines(
      ctx,
      grid,
      units,
      (gx, gy) => gridToIsoScreen(gx, gy, elevationGrid[gy]?.[gx] ?? 0, camera, canvasW, canvasH, gridW, gridH),
      camera.zoom,
      timeMs,
      allyFaction,
    );
  }

  // 7) 3D 랜드마크 스프라이트 + 보물상자 + 부대 진형 통합 깊이 정렬 패스
  type DrawItem = { depth: number; draw: () => void };
  const items: DrawItem[] = [];

  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const terrain = grid[y][x];
      const elev = elevationGrid[y]?.[x] ?? 0;
      const { x: cx, y: cy } = gridToIsoScreen(x, y, elev, camera, canvasW, canvasH, gridW, gridH);
      const key = `${x},${y}`;
      if (terrain === 'mountain' || terrain === 'forest' || terrain === 'castle' || terrain === 'depot' || terrain === 'fire') {
        const owner = territoryGrid?.[y]?.[x] ?? null;
        items.push({
          depth: x + y - 0.12,
          draw: () =>
            drawLandmarkSprite(
              ctx,
              terrain,
              cx,
              cy,
              camera.zoom,
              x,
              y,
              timeMs,
              lootedDepotKeys.has(key),
              mapAssets,
              terrain === 'castle' ? owner : null,
              false,
            ),
        });
      }
      if (chestMap.has(key)) {
        items.push({
          depth: x + y + 0.05,
          draw: () => drawChest(ctx, cx, cy, camera.zoom, timeMs),
        });
      }
    }
  }

  // 7-a) 직전 적군 턴 기동 궤적 잔상 (반투명 주홍 점선 화살표 + 출발지 링)
  if (enemyMoveTrails && enemyMoveTrails.length > 0) {
    for (const trail of enemyMoveTrails) {
      if (trail.path.length >= 2) {
        const pts = trail.path.map((p) =>
          gridToIsoScreen(p.x, p.y, elevationGrid[p.y]?.[p.x] ?? 0, camera, canvasW, canvasH, gridW, gridH),
        );
        drawTilePathLine(ctx, pts, 'rgba(255, 118, 92, 0.72)', '#ff8d75', camera.zoom, timeMs, {
          dashed: true,
          lineWidth: Math.max(2, 3.2 * camera.zoom),
          showStartRing: true,
          opacity: 0.72,
        });
      }
      if (trail.attackedPos && trail.path.length >= 1) {
        const endTile = trail.path[trail.path.length - 1];
        const aPt = gridToIsoScreen(
          endTile.x,
          endTile.y,
          elevationGrid[endTile.y]?.[endTile.x] ?? 0,
          camera,
          canvasW,
          canvasH,
          gridW,
          gridH,
        );
        const tPt = gridToIsoScreen(
          trail.attackedPos.x,
          trail.attackedPos.y,
          elevationGrid[trail.attackedPos.y]?.[trail.attackedPos.x] ?? 0,
          camera,
          canvasW,
          canvasH,
          gridW,
          gridH,
        );
        drawTilePathLine(ctx, [aPt, tPt], 'rgba(255, 182, 92, 0.75)', '#ffd978', camera.zoom, timeMs, {
          dashed: true,
          lineWidth: Math.max(1.6, 2.5 * camera.zoom),
          opacity: 0.65,
        });
      }
    }
  }

  // 7-b) 이동 중인 부대의 지나온 타일 경로 발광 선 & 황토 먼지 입자
  let activeMoveSample: ReturnType<typeof sampleMoveAnimState> | null = null;
  if (moveAnim) {
    activeMoveSample = sampleMoveAnimState(moveAnim, timeMs, 'SE');
    const animPath = moveAnim.path && moveAnim.path.length >= 2
      ? moveAnim.path
      : [{ x: moveAnim.fromX, y: moveAnim.fromY }, { x: moveAnim.toX, y: moveAnim.toY }];
    const traversedPts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= activeMoveSample.segIndex && i < animPath.length; i++) {
      const p = animPath[i];
      traversedPts.push(
        gridToIsoScreen(p.x, p.y, elevationGrid[p.y]?.[p.x] ?? 0, camera, canvasW, canvasH, gridW, gridH),
      );
    }
    const currElev = elevationGrid[Math.round(activeMoveSample.gy)]?.[Math.round(activeMoveSample.gx)] ?? 0;
    const currPt = gridToIsoScreen(
      activeMoveSample.gx,
      activeMoveSample.gy,
      currElev,
      camera,
      canvasW,
      canvasH,
      gridW,
      gridH,
    );
    traversedPts.push(currPt);
    const trailCol = moveAnim.side === 'enemy' ? 'rgba(255, 128, 96, 0.88)' : 'rgba(130, 238, 255, 0.88)';
    const trailHead = moveAnim.side === 'enemy' ? '#ff9d82' : '#fff0b3';
    drawTilePathLine(ctx, traversedPts, trailCol, trailHead, camera.zoom, timeMs, {
      dashed: false,
      lineWidth: Math.max(2.6, 4.2 * camera.zoom),
      showStartRing: true,
    });
    drawMarchDustPuffs(ctx, traversedPts.slice(-3), camera.zoom, timeMs);
  }

  // 7-c) 부대 스프라이트 + 최상단 명패 배치 정보 수집
  const nameplateInputs: Array<{
    item: NameplateLayoutItem;
    unit: TacticalUnit;
    isActingEnemy: boolean;
  }> = [];

  for (const u of units) {
    if (u.hp <= 0) continue;
    let gx = u.x;
    let gy = u.y;
    let facingOverride: IsoDirection | undefined;
    let bounceY = 0;
    if (moveAnim && moveAnim.uid === u.uid && activeMoveSample) {
      gx = activeMoveSample.gx;
      gy = activeMoveSample.gy;
      facingOverride = activeMoveSample.facing;
      bounceY = activeMoveSample.bounceY;
    }
    const elev = elevationGrid[Math.round(gy)]?.[Math.round(gx)] ?? 0;
    const { x: cx, y: cy } = gridToIsoScreen(gx, gy, elev, camera, canvasW, canvasH, gridW, gridH);
    const isActingEnemy = actingEnemyUid === u.uid;

    const barW = Math.max(58, Math.round(70 * Math.max(0.82, camera.zoom)));
    const barH = Math.max(15, Math.round(17 * Math.max(0.86, camera.zoom)));
    const priority =
      isActingEnemy ? 100
        : u.uid === selectedUid ? 90
          : u.uid === previewTargetUid ? 85
            : u.boss ? 70
              : u.side === 'ally' && !u.hasActed ? 55
                : u.side === 'ally' ? 40
                  : 30;
    nameplateInputs.push({
      unit: u,
      isActingEnemy,
      item: {
        uid: u.uid,
        x: cx,
        y: cy + Math.max(10, 11 * camera.zoom),
        w: barW,
        h: barH,
        priority,
      },
    });

    items.push({
      depth: gx + gy + 0.18,
      draw: () => {
        if (u.uid === selectedUid || u.uid === previewTargetUid) {
          drawDiamond(ctx, cx, cy, halfW - 1.2, halfH - 0.6);
          ctx.strokeStyle = u.uid === previewTargetUid ? '#ff7d6b' : '#fae08a';
          ctx.lineWidth = Math.max(2, 3 * camera.zoom);
          ctx.stroke();
        }
        drawUnitSprite(
          ctx,
          u,
          cx,
          cy,
          halfW,
          halfH,
          camera.zoom,
          u.uid === selectedUid,
          u.uid === previewTargetUid,
          dualPartnerUids.has(u.uid),
          timeMs,
          portraitCache,
          facingOverride,
          bounceY,
          isActingEnemy,
        );
      },
    });
  }

  items.sort((a, b) => a.depth - b.depth);
  for (const item of items) item.draw();

  // 8) 진군(BFS 타일별 경로)·공격 예측 궤적 화살표
  const selectedUnit = selectedUid ? units.find((u) => u.uid === selectedUid && u.hp > 0) : null;
  if (selectedUnit && selectedUnit.side === 'ally') {
    const startPt = gridToIsoScreen(
      selectedUnit.x,
      selectedUnit.y,
      elevationGrid[selectedUnit.y]?.[selectedUnit.x] ?? 0,
      camera,
      canvasW,
      canvasH,
      gridW,
      gridH,
    );
    if (previewTargetUid) {
      const target = units.find((u) => u.uid === previewTargetUid && u.hp > 0);
      if (target) {
        const endPt = gridToIsoScreen(
          target.x,
          target.y,
          elevationGrid[target.y]?.[target.x] ?? 0,
          camera,
          canvasW,
          canvasH,
          gridW,
          gridH,
        );
        drawMarchArrow(ctx, startPt, endPt, true, camera.zoom, timeMs);
      }
    } else if (previewPath && previewPath.length >= 2) {
      const pts = previewPath.map((p) =>
        gridToIsoScreen(p.x, p.y, elevationGrid[p.y]?.[p.x] ?? 0, camera, canvasW, canvasH, gridW, gridH),
      );
      const dest = previewPath[previewPath.length - 1];
      const dPt = pts[pts.length - 1];
      drawDiamond(ctx, dPt.x, dPt.y, halfW - 1.5, halfH - 0.8);
      ctx.fillStyle = 'rgba(255, 224, 118, 0.24)';
      ctx.fill();
      ctx.strokeStyle = '#ffea96';
      ctx.lineWidth = Math.max(2, 2.8 * camera.zoom);
      ctx.stroke();
      drawTilePathLine(ctx, pts, 'rgba(255, 228, 132, 0.94)', '#ffe88c', camera.zoom, timeMs, {
        dashed: true,
        lineWidth: Math.max(2.6, 4.4 * camera.zoom),
        showStartRing: true,
        showEndRing: dest.x !== selectedUnit.x || dest.y !== selectedUnit.y,
      });
    } else if (hoverTile && reachableKeys.has(`${hoverTile.x},${hoverTile.y}`) && (hoverTile.x !== selectedUnit.x || hoverTile.y !== selectedUnit.y)) {
      const endPt = gridToIsoScreen(
        hoverTile.x,
        hoverTile.y,
        elevationGrid[hoverTile.y]?.[hoverTile.x] ?? 0,
        camera,
        canvasW,
        canvasH,
        gridW,
        gridH,
      );
      drawMarchArrow(ctx, startPt, endPt, false, camera.zoom, timeMs);
    }
  }

  // 9) 투사체 연출
  for (const proj of projectiles) {
    const p = (timeMs - proj.startTime) / proj.durationMs;
    if (p < 0 || p > 1) continue;
    const elevA = elevationGrid[Math.round(proj.fromY)]?.[Math.round(proj.fromX)] ?? 0;
    const elevB = elevationGrid[Math.round(proj.toY)]?.[Math.round(proj.toX)] ?? 0;
    const a = gridToIsoScreen(proj.fromX, proj.fromY, elevA, camera, canvasW, canvasH, gridW, gridH);
    const b = gridToIsoScreen(proj.toX, proj.toY, elevB, camera, canvasW, canvasH, gridW, gridH);
    const px = a.x + (b.x - a.x) * p;
    const arc = Math.sin(p * Math.PI) * 38 * camera.zoom;
    const py = a.y - 18 * camera.zoom + (b.y - a.y) * p - arc;

    ctx.save();
    if (proj.kind === 'fire') {
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.arc(px, py, 10 * camera.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe588';
      ctx.beginPath();
      ctx.arc(px, py, 5 * camera.zoom, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === 'ice') {
      ctx.fillStyle = '#8de8ff';
      ctx.beginPath();
      ctx.moveTo(px, py - 10 * camera.zoom);
      ctx.lineTo(px + 6 * camera.zoom, py);
      ctx.lineTo(px, py + 10 * camera.zoom);
      ctx.lineTo(px - 6 * camera.zoom, py);
      ctx.closePath();
      ctx.fill();
    } else if (proj.kind === 'heal') {
      ctx.strokeStyle = '#7bf2a6';
      ctx.lineWidth = 3 * camera.zoom;
      ctx.beginPath();
      ctx.arc(b.x, b.y - 10 * camera.zoom, (14 + p * 28) * camera.zoom, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = proj.kind === 'slash' ? '#fff0bd' : '#ebd08c';
      ctx.lineWidth = Math.max(2, 3.2 * camera.zoom);
      ctx.beginPath();
      ctx.moveTo(px - 11 * camera.zoom, py - 4 * camera.zoom);
      ctx.lineTo(px + 11 * camera.zoom, py + 4 * camera.zoom);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 10) 실시간 운무 & 기후 입자 (전장 위 분위기 완성)
  drawAtmosphericCloudsAndParticles(ctx, canvasW, canvasH, theme, timeMs);

  // 10.5) 최상단 유닛 명패·실병력 게이지 HUD 패스 (성채/산악/운무 뒤 가림 방지 & 충돌 분산)
  const placements = deoverlapNameplates(nameplateInputs.map((n) => n.item));
  const byUid = new Map(nameplateInputs.map((n) => [n.unit.uid, n]));
  // 낮은 우선순위 -> 높은 우선순위 순으로 그려 선택·타겟·행동 중 적 명패가 항상 맨 앞에 오게 함
  for (let i = placements.length - 1; i >= 0; i--) {
    const pl = placements[i];
    const info = byUid.get(pl.uid);
    if (!info) continue;
    drawUnitNameplate(
      ctx,
      info.unit,
      pl,
      camera.zoom,
      info.unit.uid === selectedUid,
      info.unit.uid === previewTargetUid,
      info.isActingEnemy,
      timeMs,
    );
  }

  // 11) 플로팅 데미지 · EXP · LEVEL UP! 팝업
  for (const pop of popups) {
    const p = (timeMs - pop.startTime) / pop.durationMs;
    if (p < 0 || p > 1) continue;
    const pos = gridToIsoScreen(pop.gx, pop.gy, pop.elev, camera, canvasW, canvasH, gridW, gridH);
    const alpha = p < 0.7 ? 1 : (1 - p) / 0.3;
    const rise = p * 46 * camera.zoom;
    const fontSize = Math.round(Math.max(13, 17 * camera.zoom * (pop.scale ?? 1)));
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `900 ${fontSize}px "Noto Serif KR", sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#120b07';
    ctx.lineWidth = 4;
    ctx.strokeText(pop.text, pos.x, pos.y - 40 * camera.zoom - rise);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pos.x, pos.y - 40 * camera.zoom - rise);
    ctx.restore();
  }

  // 12) 좌상단 고전 방위 나침반 인장
  ctx.save();
  ctx.fillStyle = 'rgba(18, 13, 9, 0.72)';
  ctx.strokeStyle = 'rgba(224, 188, 108, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(38, 38, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ebd08c';
  ctx.font = '700 9px "Noto Serif KR", serif';
  ctx.textAlign = 'center';
  ctx.fillText('NE', 52, 27);
  ctx.fillText('NW', 24, 27);
  ctx.fillText('SW', 24, 53);
  ctx.fillText('SE', 52, 53);
  ctx.strokeStyle = 'rgba(242, 206, 120, 0.5)';
  ctx.beginPath();
  ctx.moveTo(28, 30);
  ctx.lineTo(48, 46);
  ctx.moveTo(48, 30);
  ctx.lineTo(28, 46);
  ctx.stroke();
  ctx.restore();
}
