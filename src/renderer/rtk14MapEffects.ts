import { OFFICER_MAP } from '../data/officers';
import type { PlayableFactionId, TacticalUnit, TerrainType } from '../types/game';
import type { MapPanoramaKey } from './mapAssetLoader';

/**
 * 《초한지 화영전》 삼국지 14(RTK14)식 바이옴 테마 · 외곽 대륙 확장 · 고대 군도 · 영토 도색 · 병참선 · 기후 운무
 */
export interface BiomeTheme {
  id: 'plains' | 'gorge' | 'gaixia';
  panoKey: MapPanoramaKey;
  skyTopTint: string;
  ambientWash: string;
  fogColor: string;
  sunHighlight: string;
  particleKind: 'petal' | 'mist' | 'ember';
}

export const CHAPTER_BIOME_THEME: Record<number, BiomeTheme> = {
  0: {
    id: 'plains',
    panoKey: 'pano_plains',
    skyTopTint: 'rgba(24, 18, 12, 0.34)',
    ambientWash: 'rgba(218, 182, 108, 0.08)',
    fogColor: 'rgba(232, 218, 182, 0.24)',
    sunHighlight: 'rgba(255, 232, 170, 0.14)',
    particleKind: 'petal',
  },
  1: {
    id: 'plains',
    panoKey: 'pano_plains',
    skyTopTint: 'rgba(24, 18, 12, 0.32)',
    ambientWash: 'rgba(222, 185, 110, 0.09)',
    fogColor: 'rgba(236, 222, 188, 0.26)',
    sunHighlight: 'rgba(255, 232, 168, 0.16)',
    particleKind: 'petal',
  },
  2: {
    id: 'gorge',
    panoKey: 'pano_gorge',
    skyTopTint: 'rgba(14, 22, 20, 0.34)',
    ambientWash: 'rgba(92, 148, 134, 0.09)',
    fogColor: 'rgba(214, 228, 222, 0.30)',
    sunHighlight: 'rgba(205, 238, 226, 0.12)',
    particleKind: 'mist',
  },
  3: {
    id: 'plains',
    panoKey: 'pano_plains',
    skyTopTint: 'rgba(20, 18, 14, 0.30)',
    ambientWash: 'rgba(210, 175, 105, 0.08)',
    fogColor: 'rgba(230, 218, 188, 0.24)',
    sunHighlight: 'rgba(255, 224, 155, 0.14)',
    particleKind: 'petal',
  },
  4: {
    id: 'gorge',
    panoKey: 'pano_gorge',
    skyTopTint: 'rgba(16, 24, 24, 0.34)',
    ambientWash: 'rgba(84, 140, 142, 0.10)',
    fogColor: 'rgba(210, 228, 228, 0.30)',
    sunHighlight: 'rgba(200, 235, 235, 0.12)',
    particleKind: 'mist',
  },
  5: {
    id: 'gaixia',
    panoKey: 'pano_gaixia',
    skyTopTint: 'rgba(28, 14, 12, 0.38)',
    ambientWash: 'rgba(206, 98, 52, 0.12)',
    fogColor: 'rgba(218, 168, 134, 0.22)',
    sunHighlight: 'rgba(255, 162, 86, 0.16)',
    particleKind: 'ember',
  },
  6: {
    id: 'gaixia',
    panoKey: 'pano_gaixia',
    skyTopTint: 'rgba(32, 12, 10, 0.42)',
    ambientWash: 'rgba(218, 86, 44, 0.14)',
    fogColor: 'rgba(222, 148, 112, 0.24)',
    sunHighlight: 'rgba(255, 148, 72, 0.18)',
    particleKind: 'ember',
  },
};

export function getBiomeThemeForChapter(chapter = 1): BiomeTheme {
  return CHAPTER_BIOME_THEME[chapter] ?? CHAPTER_BIOME_THEME[1];
}

export interface OuterSkirtTile {
  x: number;
  y: number;
  terrain: TerrainType;
  elev: number;
  distFromBoard: number;
}

/**
 * 플레이 격자(0..w-1, 0..h-1) 바깥 사방 ring칸에 대륙 연장 지형 생성 (섬처럼 떠 있는 느낌 제거)
 */
export function buildOuterSkirtTiles(
  grid: TerrainType[][],
  elevationGrid: number[][],
  ring = 2,
): OuterSkirtTile[] {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const out: OuterSkirtTile[] = [];

  for (let y = -ring; y < h + ring; y++) {
    for (let x = -ring; x < w + ring; x++) {
      if (x >= 0 && x < w && y >= 0 && y < h) continue;
      const cx = Math.max(0, Math.min(w - 1, x));
      const cy = Math.max(0, Math.min(h - 1, y));
      const dx = x < 0 ? -x : x >= w ? x - (w - 1) : 0;
      const dy = y < 0 ? -y : y >= h ? y - (h - 1) : 0;
      const dist = Math.max(dx, dy);

      const baseT = grid[cy][cx];
      const baseE = elevationGrid[cy]?.[cx] ?? 0;
      const hash = Math.abs((x * 73856093) ^ (y * 19349663)) % 100;

      let terrain: TerrainType = 'grass';
      let elev = Math.max(0, baseE - (dist >= 2 ? 0 : 0));

      if (baseT === 'river' || baseT === 'bridge') {
        terrain = 'river';
        elev = 0;
      } else if (baseT === 'mountain' || (dist >= 2 && hash < 34)) {
        terrain = 'mountain';
        elev = 2;
      } else if (baseT === 'forest' || hash < 58) {
        terrain = 'forest';
        elev = Math.min(1, baseE || (hash < 30 ? 1 : 0));
      } else if (baseT === 'plain' || baseT === 'depot' || baseT === 'castle') {
        terrain = hash < 45 ? 'plain' : 'grass';
        elev = 0;
      } else {
        terrain = 'grass';
        elev = 0;
      }

      out.push({ x, y, terrain, elev, distFromBoard: dist });
    }
  }
  return out;
}

export interface RoadSegment {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/**
 * 성채·교량·병참고를 최단경로(BFS)로 자연스럽게 잇는 고대 군도(가도) 그래프
 */
export function computeRoadGraph(grid: TerrainType[][]): RoadSegment[] {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const anchors: Array<{ x: number; y: number }> = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = grid[y][x];
      if (t === 'depot' || t === 'bridge') {
        anchors.push({ x, y });
      }
    }
  }
  // 대표 성채 2곳(좌하·우상) 추가
  const castles: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] === 'castle') castles.push({ x, y });
    }
  }
  if (castles.length > 0) {
    castles.sort((a, b) => a.x - b.x || b.y - a.y);
    anchors.push(castles[0]);
    if (castles.length > 1) anchors.push(castles[castles.length - 1]);
  }

  const edgeSet = new Set<string>();
  const segments: RoadSegment[] = [];

  const connect = (sx: number, sy: number, tx: number, ty: number) => {
    const prev = new Map<string, string>();
    const startKey = `${sx},${sy}`;
    const targetKey = `${tx},${ty}`;
    const queue: Array<{ x: number; y: number; cost: number }> = [{ x: sx, y: sy, cost: 0 }];
    const best = new Map<string, number>([[startKey, 0]]);

    while (queue.length > 0) {
      queue.sort((a, b) => a.cost - b.cost);
      const curr = queue.shift()!;
      const ck = `${curr.x},${curr.y}`;
      if (ck === targetKey) break;

      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = curr.x + dx;
        const ny = curr.y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const t = grid[ny][nx];
        if (t === 'river' || t === 'mountain') continue;
        const step = t === 'bridge' || t === 'depot' || t === 'castle' ? 1 : t === 'plain' ? 1.2 : t === 'grass' ? 1.6 : 3.2;
        const nc = curr.cost + step;
        const nk = `${nx},${ny}`;
        if (nc < (best.get(nk) ?? 9999)) {
          best.set(nk, nc);
          prev.set(nk, ck);
          queue.push({ x: nx, y: ny, cost: nc });
        }
      }
    }

    if (!prev.has(targetKey)) return;
    let cur = targetKey;
    while (cur !== startKey) {
      const p = prev.get(cur);
      if (!p) break;
      const key = cur < p ? `${cur}|${p}` : `${p}|${cur}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        const [x1, y1] = p.split(',').map(Number);
        const [x2, y2] = cur.split(',').map(Number);
        segments.push({ fromX: x1, fromY: y1, toX: x2, toY: y2 });
      }
      cur = p;
    }
  };

  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= 9) {
      connect(a.x, a.y, b.x, b.y);
    }
  }
  if (castles.length >= 2) {
    connect(castles[0].x, castles[0].y, castles[castles.length - 1].x, castles[castles.length - 1].y);
  }
  return segments;
}

export type TerritoryOwner = PlayableFactionId | null;

/**
 * 『삼국지 14』 시그니처 실시간 영토 도색(塗色) 영향권 계산
 * 생존 부대, 아군/적군 본진 성채 및 병참고를 기준으로 각 타일의 세력 색상('chu' | 'han' | null) 산출
 */
export function computeRtk14Territory(
  grid: TerrainType[][],
  units: TacticalUnit[],
  allyFaction: PlayableFactionId = 'han',
): TerritoryOwner[][] {
  const enemyFaction: PlayableFactionId = allyFaction === 'chu' ? 'han' : 'chu';
  const h = grid.length;
  const w = grid[0]?.length ?? 0;

  const sources: Array<{ x: number; y: number; owner: PlayableFactionId; weight: number }> = [];
  for (const u of units) {
    if (u.hp <= 0) continue;
    const owner = u.side === 'ally' ? allyFaction : enemyFaction;
    sources.push({ x: u.x, y: u.y, owner, weight: u.boss ? 3.2 : 2.35 });
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] === 'castle') {
        const owner = y >= h / 2 && x <= w / 2 ? allyFaction : enemyFaction;
        sources.push({ x, y, owner, weight: 2.2 });
      }
    }
  }

  return grid.map((row, y) =>
    row.map((t, x) => {
      if (t === 'river' || t === 'mountain') return null;
      let chuScore = 0;
      let hanScore = 0;
      for (const s of sources) {
        const d = Math.hypot(x - s.x, y - s.y);
        if (d > s.weight + 0.9) continue;
        const val = Math.max(0, s.weight - d * 0.72);
        if (s.owner === 'chu') chuScore += val;
        else hanScore += val;
      }
      if (Math.max(chuScore, hanScore) < 0.35) return null;
      if (Math.abs(chuScore - hanScore) < 0.14) return null;
      return chuScore > hanScore ? 'chu' : 'han';
    }),
  );
}

/**
 * 영토 도색 미세 마름모 워시 + 붓터치 세력 경계선 + 병참 보급선 렌더링
 */
export function drawRtk14TerritoryTileOverlay(
  ctx: CanvasRenderingContext2D,
  owner: TerritoryOwner,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  neighbors: { n: TerritoryOwner; s: TerritoryOwner; e: TerritoryOwner; w: TerritoryOwner },
  zoom: number,
  timeMs: number,
) {
  if (!owner) return;
  const isChu = owner === 'chu';
  const fill = isChu ? 'rgba(186, 48, 36, 0.19)' : 'rgba(42, 134, 158, 0.19)';
  const innerStroke = isChu ? 'rgba(235, 118, 96, 0.22)' : 'rgba(116, 208, 228, 0.22)';
  const edgeColor = isChu ? 'rgba(236, 98, 72, 0.88)' : 'rgba(98, 212, 232, 0.88)';
  const pulse = 0.82 + Math.sin(timeMs * 0.0028) * 0.12;

  ctx.save();
  // 반투명 수묵 영토 워시
  ctx.beginPath();
  ctx.moveTo(cx, cy - halfH);
  ctx.lineTo(cx + halfW, cy);
  ctx.lineTo(cx, cy + halfH);
  ctx.lineTo(cx - halfW, cy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  // 삼국지 14풍 미세 내측 격자 하이라이트
  ctx.beginPath();
  ctx.moveTo(cx, cy - halfH * 0.86);
  ctx.lineTo(cx + halfW * 0.86, cy);
  ctx.lineTo(cx, cy + halfH * 0.86);
  ctx.lineTo(cx - halfW * 0.86, cy);
  ctx.closePath();
  ctx.strokeStyle = innerStroke;
  ctx.lineWidth = Math.max(0.7, 1 * zoom);
  ctx.stroke();

  // 타 세력 / 무주지와 맞닿는 외곽 붓터치 경계선 (N: y-1 우상, E: x+1 우하, S: y+1 좌하, W: x-1 좌상)
  ctx.strokeStyle = edgeColor;
  ctx.globalAlpha = pulse;
  ctx.lineWidth = Math.max(1.8, 3.2 * zoom);
  ctx.lineCap = 'round';

  const drawEdge = (ax: number, ay: number, bx: number, by: number) => {
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  };

  if (neighbors.n !== owner) drawEdge(cx, cy - halfH, cx + halfW, cy);
  if (neighbors.e !== owner) drawEdge(cx + halfW, cy, cx, cy + halfH);
  if (neighbors.s !== owner) drawEdge(cx, cy + halfH, cx - halfW, cy);
  if (neighbors.w !== owner) drawEdge(cx - halfW, cy, cx, cy - halfH);

  ctx.restore();
}

/**
 * 아군/적군 병참 보급선(Supply Line) 곡선 렌더링
 */
export function drawSupplyLines(
  ctx: CanvasRenderingContext2D,
  grid: TerrainType[][],
  units: TacticalUnit[],
  project: (gx: number, gy: number) => { x: number; y: number },
  zoom: number,
  timeMs: number,
  allyFaction: PlayableFactionId,
) {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const depots: Array<{ x: number; y: number; side: 'ally' | 'enemy' }> = [];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] === 'castle' || grid[y][x] === 'depot') {
        const side: 'ally' | 'enemy' = y >= h / 2 && x <= w / 2 ? 'ally' : 'enemy';
        depots.push({ x, y, side });
      }
    }
  }
  if (depots.length === 0) return;

  ctx.save();
  ctx.setLineDash([5 * zoom, 5 * zoom]);
  ctx.lineDashOffset = -(timeMs * 0.015 * zoom);
  ctx.lineWidth = Math.max(1, 1.5 * zoom);

  for (const u of units) {
    if (u.hp <= 0) continue;
    const sameSide = depots.filter((d) => d.side === u.side);
    if (sameSide.length === 0) continue;
    const nearest = sameSide.reduce((best, d) => {
      const dist = Math.hypot(d.x - u.x, d.y - u.y);
      return dist < best.dist ? { dist, d } : best;
    }, { dist: 999, d: sameSide[0] });
    if (nearest.dist < 1 || nearest.dist > 6.5) continue;

    const a = project(nearest.d.x, nearest.d.y);
    const b = project(u.x, u.y);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2 - 8 * zoom;
    const off = OFFICER_MAP[u.officerId];
    const isChu = (u.side === 'ally' ? allyFaction : allyFaction === 'chu' ? 'han' : 'chu') === 'chu';
    ctx.strokeStyle = isChu ? 'rgba(244, 150, 120, 0.42)' : off ? 'rgba(130, 224, 240, 0.42)' : 'rgba(235, 208, 140, 0.35)';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 실시간 산악 운무(雲霧) 띠 & 장별 대기 기후 입자(낙화/물안개/불티)
 */
export function drawAtmosphericCloudsAndParticles(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  theme: BiomeTheme,
  timeMs: number,
) {
  ctx.save();
  // 천천히 흐르는 수묵 운무 3띠
  for (let i = 0; i < 3; i++) {
    const speed = 0.008 + i * 0.004;
    const cw = canvasW * (0.42 + i * 0.08);
    const ch = 68 + i * 24;
    const x = ((timeMs * speed + i * 380) % (canvasW + cw * 1.4)) - cw * 0.7;
    const y = canvasH * (0.14 + i * 0.28) + Math.sin(timeMs * 0.0007 + i * 2) * 18;
    const g = ctx.createRadialGradient(x, y, 8, x, y, cw * 0.5);
    g.addColorStop(0, theme.fogColor);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, cw * 0.5, ch * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 장별 대기 입자 (매화·황금 티끌 / 협곡 물안개 / 해하 불티)
  const count = theme.particleKind === 'ember' ? 28 : 18;
  for (let i = 0; i < count; i++) {
    const seed = i * 97.31;
    const speedX = theme.particleKind === 'ember' ? 0.022 : 0.015;
    const speedY = theme.particleKind === 'ember' ? -0.028 : 0.012;
    const px = ((seed * 13 + timeMs * speedX * (0.7 + (i % 4) * 0.2)) % (canvasW + 40)) - 20;
    const rawY = (seed * 7 + timeMs * speedY * (0.8 + (i % 3) * 0.25)) % (canvasH + 40);
    const py = rawY < -20 ? rawY + canvasH + 40 : rawY;

    if (theme.particleKind === 'ember') {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 168, 72, 0.72)' : 'rgba(255, 102, 46, 0.62)';
      ctx.beginPath();
      ctx.arc(px, py, 1.8 + (i % 2) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme.particleKind === 'petal') {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 224, 152, 0.55)' : 'rgba(248, 200, 212, 0.5)';
      ctx.beginPath();
      ctx.ellipse(px, py, 2.8, 1.5, timeMs * 0.002 + i, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(220, 238, 234, 0.26)';
      ctx.beginPath();
      ctx.arc(px, py, 2.6 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
