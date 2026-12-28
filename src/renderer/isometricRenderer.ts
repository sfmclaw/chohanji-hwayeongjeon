import { OFFICER_MAP } from '../data/officers';
import type { IsoDirection, StageChestDef, TacticalUnit, TerrainType } from '../types/game';

export const BASE_TILE_W = 92;
export const BASE_TILE_H = 46;
export const BASE_ELEV_STEP = 10;
export const BASE_SLAB_SKIRT = 12;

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
  startTime: number;
  durationMs: number;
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
}

/**
 * 아이소메트릭 원점 좌표 계산 (중심 타일이 뷰포트 중앙에 오도록 보정)
 */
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
  const originY = canvasH / 2 + camera.panY - (cx + cy) * halfH + 14 * camera.zoom;
  return { originX, originY, halfW, halfH };
}

/**
 * 격자 좌표 (gx, gy, elev) -> 캔버스 화면 픽셀 좌표 (타일 상판 중심)
 */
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

/**
 * 캔버스 화면 픽셀 좌표 -> 가장 앞쪽(전방 우선) 아이소메트릭 격자 타일 좌표
 */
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

const TERRAIN_PALETTE: Record<
  TerrainType,
  { topA: string; topB: string; left: string; right: string; rim: string }
> = {
  plain: { topA: '#94835c', topB: '#7a6a47', left: '#57482d', right: '#3f331e', rim: 'rgba(235,214,162,0.22)' },
  grass: { topA: '#69854c', topB: '#4f6838', left: '#3f4b2b', right: '#2c351e', rim: 'rgba(205,232,165,0.2)' },
  forest: { topA: '#3f623d', topB: '#2b472b', left: '#2b3926', right: '#1e281a', rim: 'rgba(148,194,132,0.2)' },
  mountain: { topA: '#807063', topB: '#5d5046', left: '#473d35', right: '#312923', rim: 'rgba(220,204,186,0.28)' },
  castle: { topA: '#908578', topB: '#6d6358', left: '#524940', right: '#39322c', rim: 'rgba(235,208,140,0.45)' },
  bridge: { topA: '#a37b4d', topB: '#805e37', left: '#5b4125', right: '#3d2a16', rim: 'rgba(240,210,160,0.34)' },
  river: { topA: '#37718f', topB: '#244d63', left: '#1a3b4e', right: '#112734', rim: 'rgba(125,204,230,0.3)' },
  depot: { topA: '#9c7e44', topB: '#735a2d', left: '#543f1c', right: '#382910', rim: 'rgba(242,206,120,0.5)' },
  fire: { topA: '#c94c26', topB: '#7d220f', left: '#5c180a', right: '#3b0e05', rim: 'rgba(255,180,104,0.55)' },
};

function drawDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, halfW: number, halfH: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - halfH);
  ctx.lineTo(cx + halfW, cy);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx - halfW, cy);
  ctx.closePath();
}

function drawTerrainDecor(
  ctx: CanvasRenderingContext2D,
  terrain: TerrainType,
  cx: number,
  cy: number,
  zoom: number,
  x: number,
  y: number,
  timeMs: number,
  depotLooted: boolean,
) {
  if (terrain === 'river') {
    ctx.save();
    ctx.strokeStyle = 'rgba(168, 228, 245, 0.36)';
    ctx.lineWidth = Math.max(1, 1.3 * zoom);
    const wave = Math.sin(timeMs * 0.0038 + x * 0.9 + y * 0.7) * 3 * zoom;
    ctx.beginPath();
    ctx.moveTo(cx - 18 * zoom + wave, cy - 3 * zoom);
    ctx.quadraticCurveTo(cx + wave, cy - 8 * zoom, cx + 16 * zoom + wave, cy - 2 * zoom);
    ctx.moveTo(cx - 12 * zoom - wave, cy + 7 * zoom);
    ctx.quadraticCurveTo(cx - wave, cy + 2 * zoom, cx + 14 * zoom - wave, cy + 6 * zoom);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (terrain === 'bridge') {
    ctx.save();
    ctx.strokeStyle = 'rgba(60, 38, 18, 0.55)';
    ctx.lineWidth = Math.max(1, 1.4 * zoom);
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 7 * zoom - 8 * zoom, cy + i * 3.5 * zoom - 4 * zoom);
      ctx.lineTo(cx + i * 7 * zoom + 8 * zoom, cy + i * 3.5 * zoom + 4 * zoom);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (terrain === 'forest') {
    const offsets = [
      { ox: -13, oy: -4, s: 0.9 },
      { ox: 12, oy: -2, s: 0.85 },
      { ox: 0, oy: 4, s: 1.05 },
    ];
    for (const o of offsets) {
      const tx = cx + o.ox * zoom;
      const ty = cy + o.oy * zoom;
      const s = o.s * zoom;
      ctx.fillStyle = '#3c2918';
      ctx.fillRect(tx - 1.6 * s, ty - 4 * s, 3.2 * s, 8 * s);
      ctx.fillStyle = '#204524';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 22 * s);
      ctx.lineTo(tx + 9.5 * s, ty - 5 * s);
      ctx.lineTo(tx - 9.5 * s, ty - 5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#396f3a';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 27 * s);
      ctx.lineTo(tx + 7.5 * s, ty - 12 * s);
      ctx.lineTo(tx - 7.5 * s, ty - 12 * s);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }

  if (terrain === 'mountain') {
    ctx.save();
    ctx.fillStyle = '#53473e';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 30 * zoom);
    ctx.lineTo(cx + 25 * zoom, cy + 5 * zoom);
    ctx.lineTo(cx - 25 * zoom, cy + 5 * zoom);
    ctx.closePath();
    ctx.fill();
    // 우측 그늘면
    ctx.fillStyle = '#362d26';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 30 * zoom);
    ctx.lineTo(cx + 25 * zoom, cy + 5 * zoom);
    ctx.lineTo(cx + 2 * zoom, cy + 7 * zoom);
    ctx.closePath();
    ctx.fill();
    // 설선 하이라이트
    ctx.fillStyle = 'rgba(236, 224, 202, 0.36)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 30 * zoom);
    ctx.lineTo(cx + 6 * zoom, cy - 17 * zoom);
    ctx.lineTo(cx - 8 * zoom, cy - 16 * zoom);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  if (terrain === 'castle') {
    ctx.save();
    const w = 22 * zoom;
    const h = 16 * zoom;
    // 성채 본체
    ctx.fillStyle = '#6f6559';
    ctx.fillRect(cx - w / 2, cy - h, w, h);
    ctx.fillStyle = '#4a4138';
    ctx.fillRect(cx, cy - h, w / 2, h);
    // 여장(톱니 성가퀴)
    ctx.fillStyle = '#998c7c';
    for (let i = -2; i <= 1; i++) {
      ctx.fillRect(cx + i * 5.8 * zoom, cy - h - 4 * zoom, 3.6 * zoom, 4 * zoom);
    }
    // 성문 아치
    ctx.fillStyle = '#1f1611';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5 * zoom, Math.PI, 0);
    ctx.fill();
    // 흔들리는 횃불
    const flicker = 0.72 + Math.sin(timeMs * 0.012 + x * 2) * 0.25;
    ctx.fillStyle = `rgba(255, 166, 62, ${flicker})`;
    ctx.beginPath();
    ctx.arc(cx - 8 * zoom, cy - 8 * zoom, 3.2 * zoom, 0, Math.PI * 2);
    ctx.arc(cx + 8 * zoom, cy - 8 * zoom, 3.2 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (terrain === 'depot') {
    ctx.save();
    ctx.fillStyle = depotLooted ? '#3f3428' : '#7b5526';
    ctx.fillRect(cx - 12 * zoom, cy - 12 * zoom, 24 * zoom, 12 * zoom);
    ctx.fillStyle = depotLooted ? '#2b231b' : '#b88332';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 22 * zoom);
    ctx.lineTo(cx + 16 * zoom, cy - 10 * zoom);
    ctx.lineTo(cx - 16 * zoom, cy - 10 * zoom);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = depotLooted ? '#756654' : '#f2d38a';
    ctx.lineWidth = Math.max(1, 1 * zoom);
    ctx.stroke();
    ctx.fillStyle = depotLooted ? '#a39784' : '#fff4cf';
    ctx.font = `700 ${Math.max(8, Math.round(10 * zoom))}px "Noto Serif KR", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(depotLooted ? '空' : '倉', cx, cy - 5 * zoom);
    ctx.restore();
    return;
  }

  if (terrain === 'fire') {
    const pulse = Math.sin(timeMs * 0.011 + x * 1.7 + y) * 3 * zoom;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 118, 42, 0.85)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 18 * zoom + pulse);
    ctx.lineTo(cx + 10 * zoom, cy);
    ctx.lineTo(cx - 10 * zoom, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 224, 110, 0.9)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11 * zoom - pulse * 0.5);
    ctx.lineTo(cx + 5 * zoom, cy);
    ctx.lineTo(cx - 5 * zoom, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawChest(ctx: CanvasRenderingContext2D, cx: number, cy: number, zoom: number, timeMs: number) {
  const glow = 0.45 + Math.sin(timeMs * 0.006) * 0.28;
  ctx.save();
  ctx.fillStyle = `rgba(245, 210, 105, ${glow * 0.55})`;
  ctx.beginPath();
  ctx.arc(cx, cy - 7 * zoom, 15 * zoom, 0, Math.PI * 2);
  ctx.fill();

  // 금장 옻칠 궤짝
  ctx.fillStyle = '#5c2618';
  ctx.fillRect(cx - 9 * zoom, cy - 11 * zoom, 18 * zoom, 11 * zoom);
  ctx.strokeStyle = '#ebd08c';
  ctx.lineWidth = Math.max(1.2, 1.5 * zoom);
  ctx.strokeRect(cx - 9 * zoom, cy - 11 * zoom, 18 * zoom, 11 * zoom);
  ctx.fillStyle = '#ebd08c';
  ctx.font = `900 ${Math.max(8, Math.round(10 * zoom))}px "Noto Serif KR", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('寶', cx, cy - 5.5 * zoom);
  ctx.restore();
}

function drawFacingChevron(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  dir: IsoDirection,
  zoom: number,
  side: 'ally' | 'enemy',
) {
  // 격자 +x=SE, -x=NW, +y=SW, -y=NE 와 일치하는 다이아몬드 변 중심 오프셋
  const vecMap: Record<IsoDirection, { dx: number; dy: number }> = {
    NE: { dx: 0.52, dy: -0.52 },
    SE: { dx: 0.52, dy: 0.52 },
    SW: { dx: -0.52, dy: 0.52 },
    NW: { dx: -0.52, dy: -0.52 },
  };
  const v = vecMap[dir];
  const ax = cx + v.dx * halfW;
  const ay = cy + v.dy * halfH;
  const angle = Math.atan2(v.dy * halfH, v.dx * halfW);
  const sz = Math.max(5, 7 * zoom);

  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = side === 'ally' ? '#ebd08c' : '#ff9480';
  ctx.strokeStyle = '#18110c';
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

function drawCorpsFormation(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  zoom: number,
  unitClass: string,
  color: string,
) {
  const dots =
    unitClass === 'cavalry'
      ? [[-14, 1], [14, 1], [-18, 7]]
      : unitClass === 'spearman'
        ? [[-15, 2], [-9, 6], [9, 6], [15, 2]]
        : unitClass === 'archer'
          ? [[-14, 4], [14, 4], [0, 9]]
          : [[-13, 4], [13, 4]];

  ctx.save();
  for (const [ox, oy] of dots) {
    const px = cx + ox * zoom;
    const py = cy + oy * zoom;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py - 4 * zoom, 3 * zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1b140f';
    ctx.beginPath();
    ctx.arc(px, py - 8.5 * zoom, 2.2 * zoom, 0, Math.PI * 2);
    ctx.fill();
    if (unitClass === 'spearman' || unitClass === 'cavalry') {
      ctx.strokeStyle = '#e5cfa0';
      ctx.lineWidth = Math.max(0.8, 1 * zoom);
      ctx.beginPath();
      ctx.moveTo(px + 2 * zoom, py - 2 * zoom);
      ctx.lineTo(px + 3 * zoom, py - 15 * zoom);
      ctx.stroke();
    }
  }
  ctx.restore();
}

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
) {
  const off = OFFICER_MAP[unit.officerId];
  if (!off) return;
  const done = unit.side === 'ally' && unit.hasActed;
  const bob = done ? 0 : Math.sin(timeMs * 0.0045 + unit.x + unit.y) * 1.8 * zoom;
  const factionColor = unit.side === 'ally' ? '#3d8aa3' : '#b83c2c';
  const rimColor = isSelected || isPreviewTarget ? '#ffea9c' : isDualPartner ? '#f29bc0' : unit.side === 'ally' ? '#86d9f0' : '#ff7b66';

  ctx.save();
  if (done) ctx.globalAlpha = 0.62;

  // 발밑 그림자
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2 * zoom, 21 * zoom, 10 * zoom, 0, 0, Math.PI * 2);
  ctx.fill();

  // 4방향 시선 화살표
  drawFacingChevron(ctx, cx, cy, halfW, halfH, unit.isoFacing, zoom, unit.side);

  // 병과별 병사 진형
  drawCorpsFormation(ctx, cx, cy, zoom, off.unitClass, factionColor);

  // 지휘관 원형 금장 초상 메달리온
  const medR = 16.5 * zoom;
  const medY = cy - 19 * zoom + bob;

  if (unit.spirit >= 100) {
    ctx.strokeStyle = `rgba(255, 224, 112, ${0.55 + Math.sin(timeMs * 0.01) * 0.35})`;
    ctx.lineWidth = Math.max(2, 3 * zoom);
    ctx.beginPath();
    ctx.arc(cx, medY, medR + 4 * zoom, 0, Math.PI * 2);
    ctx.stroke();
  }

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
    ctx.font = `700 ${Math.max(9, Math.round(12 * zoom))}px "Noto Serif KR", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(off.name.slice(0, 1), cx, medY);
  }
  ctx.restore();

  ctx.strokeStyle = rimColor;
  ctx.lineWidth = Math.max(1.5, 2.3 * zoom);
  ctx.beginPath();
  ctx.arc(cx, medY, medR, 0, Math.PI * 2);
  ctx.stroke();

  // 진영 군기 깃발 (좌상단)
  const flagX = cx - 22 * zoom;
  const flagY = medY - 12 * zoom;
  ctx.strokeStyle = '#d4b46e';
  ctx.lineWidth = Math.max(1, 1.4 * zoom);
  ctx.beginPath();
  ctx.moveTo(flagX, cy - 2 * zoom);
  ctx.lineTo(flagX, flagY - 6 * zoom);
  ctx.stroke();
  ctx.fillStyle = unit.side === 'ally' ? '#255c70' : '#8e241b';
  ctx.fillRect(flagX, flagY - 6 * zoom, 11 * zoom, 11 * zoom);
  ctx.strokeStyle = '#ebd08c';
  ctx.lineWidth = Math.max(0.8, 1 * zoom);
  ctx.strokeRect(flagX, flagY - 6 * zoom, 11 * zoom, 11 * zoom);
  ctx.fillStyle = '#fff3d1';
  ctx.font = `700 ${Math.max(7, Math.round(8.5 * zoom))}px "Noto Serif KR", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(off.faction === 'chu' ? '楚' : off.faction === 'han' ? '漢' : '秦', flagX + 5.5 * zoom, flagY - 0.5 * zoom);

  // 전직 단계 별 / 보스 왕관
  if (unit.classTier > 1 || unit.boss) {
    ctx.fillStyle = '#f8d77a';
    ctx.font = `700 ${Math.max(7, Math.round(9 * zoom))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(unit.boss ? '♛' : '★'.repeat(unit.classTier - 1), cx, medY - medR - 5 * zoom);
  }

  // 상태이상 뱃지 (우상단)
  const statusKeys = Object.keys(unit.statuses).filter((k) => (unit.statuses as Record<string, number>)[k] > 0);
  if (statusKeys.length > 0) {
    const labelMap: Record<string, string> = { frozen: '빙', confused: '혼', burning: '화', rallied: '고', weakened: '약' };
    ctx.fillStyle = '#18110b';
    ctx.fillRect(cx + 9 * zoom, medY - medR - 2 * zoom, 13 * zoom, 12 * zoom);
    ctx.strokeStyle = '#f0a060';
    ctx.strokeRect(cx + 9 * zoom, medY - medR - 2 * zoom, 13 * zoom, 12 * zoom);
    ctx.fillStyle = '#ffdf9a';
    ctx.font = `700 ${Math.max(7, Math.round(8 * zoom))}px "Noto Serif KR", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelMap[statusKeys[0]] ?? '!', cx + 15.5 * zoom, medY - medR + 4 * zoom);
  }

  // 하단 실병력 네임플레이트 + 병력 게이지
  ctx.globalAlpha = 1;
  const barW = Math.max(46, 56 * zoom);
  const barH = Math.max(12, 14 * zoom);
  const bx = cx - barW / 2;
  const by = cy + 6 * zoom;
  ctx.fillStyle = 'rgba(15, 11, 8, 0.88)';
  ctx.fillRect(bx, by, barW, barH);
  ctx.strokeStyle = isSelected ? '#ffdf88' : unit.side === 'ally' ? '#5ca4b8' : '#d94a38';
  ctx.lineWidth = Math.max(0.8, 1 * zoom);
  ctx.strokeRect(bx, by, barW, barH);

  const hpPct = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));
  ctx.fillStyle = unit.side === 'ally' ? '#49ba6f' : '#d94a38';
  ctx.fillRect(bx + 1, by + barH - 4 * zoom, (barW - 2) * hpPct, Math.max(2, 3 * zoom));

  ctx.fillStyle = '#fff5dc';
  ctx.font = `700 ${Math.max(7, Math.round(8.5 * zoom))}px "Noto Sans KR", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`${off.name.slice(0, 3)} ${Math.round(unit.hp).toLocaleString()}`, cx, by + 1.5 * zoom);
  ctx.restore();
}

/**
 * 2.5D 쿼터뷰 입체 전장 전체 프레임 렌더링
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
  } = params;

  const gridH = grid.length;
  const gridW = grid[0]?.length ?? 0;
  const { halfW, halfH } = getIsoOrigin(camera, canvasW, canvasH, gridW, gridH);

  // 배경: 흑단 옻칠 + 한지 수묵 그라데이션
  const bgGrad = ctx.createRadialGradient(canvasW * 0.5, canvasH * 0.42, 40, canvasW * 0.5, canvasH * 0.5, Math.max(canvasW, canvasH) * 0.72);
  bgGrad.addColorStop(0, '#2d231a');
  bgGrad.addColorStop(0.55, '#19130e');
  bgGrad.addColorStop(1, '#0e0a08');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // 은은한 방위표 (좌상단)
  ctx.save();
  ctx.strokeStyle = 'rgba(201, 160, 80, 0.35)';
  ctx.fillStyle = 'rgba(235, 208, 140, 0.78)';
  ctx.font = '700 10px "Noto Serif KR", serif';
  ctx.textAlign = 'center';
  ctx.beginPath();
  ctx.arc(38, 36, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillText('NE', 52, 22);
  ctx.fillText('NW', 24, 22);
  ctx.fillText('SW', 24, 54);
  ctx.fillText('SE', 52, 54);
  ctx.restore();

  // 공격 가능 타일 인덱스화
  const attackTileKeys = new Set<string>();
  for (const u of units) {
    if (u.hp > 0 && attackableUids.has(u.uid)) {
      attackTileKeys.add(`${u.x},${u.y}`);
    }
  }

  // Painter's Algorithm (뒤 -> 앞)
  const chestMap = new Map<string, StageChestDef>();
  for (const ch of chests) {
    if (!lootedChestIds.has(ch.id)) chestMap.set(`${ch.x},${ch.y}`, ch);
  }

  const maxSum = gridW + gridH - 2;
  for (let sum = 0; sum <= maxSum; sum++) {
    const xStart = Math.max(0, sum - (gridH - 1));
    const xEnd = Math.min(gridW - 1, sum);
    for (let x = xStart; x <= xEnd; x++) {
      const y = sum - x;
      const terrain = grid[y][x];
      const elev = elevationGrid[y]?.[x] ?? 0;
      const { x: cx, y: cy } = gridToIsoScreen(x, y, elev, camera, canvasW, canvasH, gridW, gridH);
      const pal = TERRAIN_PALETTE[terrain];
      const slabDepth = (BASE_SLAB_SKIRT + elev * BASE_ELEV_STEP) * camera.zoom;

      // 좌측 3D 측면 슬래브
      ctx.beginPath();
      ctx.moveTo(cx - halfW, cy);
      ctx.lineTo(cx, cy + halfH);
      ctx.lineTo(cx, cy + halfH + slabDepth);
      ctx.lineTo(cx - halfW, cy + slabDepth);
      ctx.closePath();
      ctx.fillStyle = pal.left;
      ctx.fill();

      // 우측 3D 측면 슬래브 (더 어두운 음영)
      ctx.beginPath();
      ctx.moveTo(cx + halfW, cy);
      ctx.lineTo(cx, cy + halfH);
      ctx.lineTo(cx, cy + halfH + slabDepth);
      ctx.lineTo(cx + halfW, cy + slabDepth);
      ctx.closePath();
      ctx.fillStyle = pal.right;
      ctx.fill();

      // 타일 상판 다이아몬드
      drawDiamond(ctx, cx, cy, halfW, halfH);
      const topGrad = ctx.createLinearGradient(cx - halfW, cy - halfH, cx + halfW, cy + halfH);
      topGrad.addColorStop(0, pal.topA);
      topGrad.addColorStop(1, pal.topB);
      ctx.fillStyle = topGrad;
      ctx.fill();
      ctx.strokeStyle = elev >= 1 ? 'rgba(235, 208, 140, 0.36)' : pal.rim;
      ctx.lineWidth = Math.max(0.8, 1 * camera.zoom);
      ctx.stroke();

      const key = `${x},${y}`;
      // 적 위협 범위 오버레이
      if (threatKeys.has(key)) {
        drawDiamond(ctx, cx, cy, halfW - 1, halfH - 0.5);
        ctx.fillStyle = 'rgba(217, 118, 42, 0.16)';
        ctx.fill();
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(242, 160, 82, 0.65)';
        ctx.lineWidth = Math.max(1, 1.3 * camera.zoom);
        ctx.stroke();
        ctx.restore();
      }
      // 이동 가능 하이라이트
      if (reachableKeys.has(key)) {
        drawDiamond(ctx, cx, cy, halfW - 1.5, halfH - 0.8);
        ctx.fillStyle = 'rgba(84, 198, 224, 0.34)';
        ctx.fill();
        ctx.strokeStyle = '#92ebff';
        ctx.lineWidth = Math.max(1.2, 2 * camera.zoom);
        ctx.stroke();
      }
      // 공격/책략 대상 하이라이트
      if (attackTileKeys.has(key)) {
        const pulse = 0.3 + Math.sin(timeMs * 0.009) * 0.14;
        drawDiamond(ctx, cx, cy, halfW - 1.5, halfH - 0.8);
        ctx.fillStyle = `rgba(235, 78, 56, ${pulse})`;
        ctx.fill();
        ctx.strokeStyle = '#ff927d';
        ctx.lineWidth = Math.max(1.4, 2.2 * camera.zoom);
        ctx.stroke();
      }

      // 지형 디테일 오브젝트
      drawTerrainDecor(ctx, terrain, cx, cy, camera.zoom, x, y, timeMs, lootedDepotKeys.has(key));

      // 보물상자
      const chest = chestMap.get(key);
      if (chest) {
        drawChest(ctx, cx, cy, camera.zoom, timeMs);
      }
    }
  }

  // 유닛을 깊이(y + x) 순서로 정렬해 렌더링 (이동 보간 지원)
  const renderUnits = units
    .filter((u) => u.hp > 0)
    .map((u) => {
      let gx = u.x;
      let gy = u.y;
      if (moveAnim && moveAnim.uid === u.uid) {
        const t = Math.min(1, Math.max(0, (timeMs - moveAnim.startTime) / moveAnim.durationMs));
        const ease = 1 - Math.pow(1 - t, 3);
        gx = moveAnim.fromX + (moveAnim.toX - moveAnim.fromX) * ease;
        gy = moveAnim.fromY + (moveAnim.toY - moveAnim.fromY) * ease;
      }
      const elev = elevationGrid[Math.round(gy)]?.[Math.round(gx)] ?? 0;
      return { unit: u, gx, gy, elev, depth: gx + gy };
    })
    .sort((a, b) => a.depth - b.depth);

  for (const item of renderUnits) {
    const { x: cx, y: cy } = gridToIsoScreen(item.gx, item.gy, item.elev, camera, canvasW, canvasH, gridW, gridH);
    if (item.unit.uid === selectedUid || item.unit.uid === previewTargetUid) {
      drawDiamond(ctx, cx, cy, halfW - 1, halfH - 0.5);
      ctx.strokeStyle = item.unit.uid === previewTargetUid ? '#ff7d6b' : '#fae08a';
      ctx.lineWidth = Math.max(1.8, 2.8 * camera.zoom);
      ctx.stroke();
    }
    drawUnitSprite(
      ctx,
      item.unit,
      cx,
      cy,
      halfW,
      halfH,
      camera.zoom,
      item.unit.uid === selectedUid,
      item.unit.uid === previewTargetUid,
      dualPartnerUids.has(item.unit.uid),
      timeMs,
      portraitCache,
    );
  }

  // 투사체 연출
  for (const proj of projectiles) {
    const p = (timeMs - proj.startTime) / proj.durationMs;
    if (p < 0 || p > 1) continue;
    const elevA = elevationGrid[Math.round(proj.fromY)]?.[Math.round(proj.fromX)] ?? 0;
    const elevB = elevationGrid[Math.round(proj.toY)]?.[Math.round(proj.toX)] ?? 0;
    const a = gridToIsoScreen(proj.fromX, proj.fromY, elevA, camera, canvasW, canvasH, gridW, gridH);
    const b = gridToIsoScreen(proj.toX, proj.toY, elevB, camera, canvasW, canvasH, gridW, gridH);
    const px = a.x + (b.x - a.x) * p;
    const arc = Math.sin(p * Math.PI) * 34 * camera.zoom;
    const py = a.y - 16 * camera.zoom + (b.y - a.y) * p - arc;

    ctx.save();
    if (proj.kind === 'fire') {
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath();
      ctx.arc(px, py, 9 * camera.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe588';
      ctx.beginPath();
      ctx.arc(px, py, 4.5 * camera.zoom, 0, Math.PI * 2);
      ctx.fill();
    } else if (proj.kind === 'ice') {
      ctx.fillStyle = '#8de8ff';
      ctx.beginPath();
      ctx.moveTo(px, py - 9 * camera.zoom);
      ctx.lineTo(px + 6 * camera.zoom, py);
      ctx.lineTo(px, py + 9 * camera.zoom);
      ctx.lineTo(px - 6 * camera.zoom, py);
      ctx.closePath();
      ctx.fill();
    } else if (proj.kind === 'heal') {
      ctx.strokeStyle = '#7bf2a6';
      ctx.lineWidth = 3 * camera.zoom;
      ctx.beginPath();
      ctx.arc(b.x, b.y - 10 * camera.zoom, (12 + p * 26) * camera.zoom, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = proj.kind === 'slash' ? '#fff0bd' : '#ebd08c';
      ctx.lineWidth = Math.max(2, 3 * camera.zoom);
      ctx.beginPath();
      ctx.moveTo(px - 10 * camera.zoom, py - 4 * camera.zoom);
      ctx.lineTo(px + 10 * camera.zoom, py + 4 * camera.zoom);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 플로팅 데미지 · EXP · LEVEL UP! 팝업
  for (const pop of popups) {
    const p = (timeMs - pop.startTime) / pop.durationMs;
    if (p < 0 || p > 1) continue;
    const pos = gridToIsoScreen(pop.gx, pop.gy, pop.elev, camera, canvasW, canvasH, gridW, gridH);
    const alpha = p < 0.7 ? 1 : (1 - p) / 0.3;
    const rise = p * 44 * camera.zoom;
    const fontSize = Math.round(Math.max(12, 16 * camera.zoom * (pop.scale ?? 1)));
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `900 ${fontSize}px "Noto Serif KR", sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#120b07';
    ctx.lineWidth = 4;
    ctx.strokeText(pop.text, pos.x, pos.y - 36 * camera.zoom - rise);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pos.x, pos.y - 36 * camera.zoom - rise);
    ctx.restore();
  }
}
