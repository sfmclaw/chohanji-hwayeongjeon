/**
 * 《초한지 화영전》 삼국지 14(RTK14)급 전장 에셋 로더
 * - 모듈 최상단 브라우저 API 미참조 (Node / Vitest 완벽 호환)
 * - 일시적 로드 실패 시 최대 2회 지수 백오프 재시도 (350ms, 900ms)
 * - 텍스처 오프스크린 패턴 캐싱으로 60fps Canvas 렌더링 유지
 */

export const MAP_PANORAMA_KEYS = ['pano_plains', 'pano_gorge', 'pano_gaixia'] as const;
export const MAP_TEXTURE_KEYS = ['tex_grass', 'tex_plain', 'tex_forest', 'tex_water', 'tex_cliff', 'tex_stone'] as const;
export const MAP_PROP_KEYS = [
  'prop_mountain',
  'prop_mountain_alt',
  'prop_castle',
  'prop_depot',
  'prop_forest',
] as const;

export type MapPanoramaKey = (typeof MAP_PANORAMA_KEYS)[number];
export type MapTextureKey = (typeof MAP_TEXTURE_KEYS)[number];
export type MapPropKey = (typeof MAP_PROP_KEYS)[number];
export type MapAssetKey = MapPanoramaKey | MapTextureKey | MapPropKey;

export const ALL_MAP_ASSET_KEYS: MapAssetKey[] = [
  ...MAP_PANORAMA_KEYS,
  ...MAP_TEXTURE_KEYS,
  ...MAP_PROP_KEYS,
];

export interface MapAssetBundle {
  images: Partial<Record<MapAssetKey, HTMLImageElement>>;
  loadedCount: number;
  totalCount: number;
}

export function createEmptyMapAssetBundle(): MapAssetBundle {
  return {
    images: {},
    loadedCount: 0,
    totalCount: ALL_MAP_ASSET_KEYS.length,
  };
}

/**
 * 실패 시 최대 2회 재시도하는 안전한 이미지 로더
 */
export function loadImageWithRetry(
  url: string,
  onReady: (img: HTMLImageElement) => void,
  attempt = 0,
): void {
  if (typeof Image === 'undefined') return;
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => onReady(img);
  img.onerror = () => {
    if (attempt >= 2) return;
    const delay = attempt === 0 ? 350 : 900;
    const timerFn = typeof window !== 'undefined' ? window.setTimeout : setTimeout;
    timerFn(() => {
      // 캐시 버스트 없이 동일 경로 재요청 (일시적 프록시·네트워크 오류 복구)
      loadImageWithRetry(url, onReady, attempt + 1);
    }, delay);
  };
  img.src = url;
}

/**
 * 14종 삼국지 14급 맵 에셋 일괄 비동기 프리로드
 */
export function preloadMapAssets(
  onUpdate: (bundle: MapAssetBundle) => void,
): () => void {
  let cancelled = false;
  const bundle = createEmptyMapAssetBundle();

  for (const key of ALL_MAP_ASSET_KEYS) {
    loadImageWithRetry(`./assets/map/${key}.webp`, (img) => {
      if (cancelled) return;
      bundle.images[key] = img;
      bundle.loadedCount = Object.keys(bundle.images).length;
      onUpdate({ ...bundle, images: { ...bundle.images } });
    });
  }

  return () => {
    cancelled = true;
  };
}

/**
 * CanvasRenderingContext2D 전용 심리스 텍스처 패턴 캐시
 */
const patternCache = new WeakMap<CanvasRenderingContext2D, Partial<Record<MapTextureKey, CanvasPattern>>>();

export function getTexturePattern(
  ctx: CanvasRenderingContext2D,
  bundle: MapAssetBundle | undefined,
  key: MapTextureKey,
): CanvasPattern | null {
  if (!bundle) return null;
  const img = bundle.images[key];
  if (!img || !img.complete || img.naturalWidth === 0) return null;

  let map = patternCache.get(ctx);
  if (!map) {
    map = {};
    patternCache.set(ctx, map);
  }
  if (!map[key]) {
    const p = ctx.createPattern(img, 'repeat');
    if (p) map[key] = p;
  }
  return map[key] ?? null;
}
