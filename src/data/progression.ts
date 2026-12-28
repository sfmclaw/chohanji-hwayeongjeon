import type {
  ConsumableId,
  CourtRankId,
  DualBondSkill,
  EquipmentItem,
  KoeiStats,
  UnitClassId,
  WarDoctrineId,
} from '../types/game';

/**
 * 5단계 관직 테이블 (승진 시 지휘 가능 최대 실병력 확장 + 능력치 가산)
 */
export interface CourtRankDef {
  id: CourtRankId;
  order: number;
  title: string;
  hanja: string;
  minLevel: number;
  maxTroops: number;
  costGold: number;
  bonus: Partial<KoeiStats>;
  description: string;
}

export const COURT_RANKS: CourtRankDef[] = [
  {
    id: 'sima',
    order: 0,
    title: '군사마',
    hanja: '軍司馬',
    minLevel: 1,
    maxTroops: 3500,
    costGold: 0,
    bonus: { ldr: 0, war: 0, int: 0 },
    description: '초임 지휘관 계급. 정예 소규모 부대를 이끕니다.',
  },
  {
    id: 'pianjiang',
    order: 1,
    title: '편장군 · 종사랑',
    hanja: '偏將軍',
    minLevel: 4,
    maxTroops: 5200,
    costGold: 220,
    bonus: { ldr: 2, war: 2, int: 2 },
    description: '선봉과 별동대를 지휘하는 중견 장수·참모 직위.',
  },
  {
    id: 'zahao',
    order: 2,
    title: '잡호장군 · 태중대부',
    hanja: '雜號將軍',
    minLevel: 8,
    maxTroops: 7200,
    costGold: 420,
    bonus: { ldr: 4, war: 4, int: 4 },
    description: '독자적인 방면군과 정청 모책을 총괄하는 정예 직위.',
  },
  {
    id: 'sifang',
    order: 3,
    title: '사방장군 · 어사대부',
    hanja: '四方將軍',
    minLevel: 14,
    maxTroops: 9600,
    costGold: 700,
    bonus: { ldr: 7, war: 6, int: 6 },
    description: '사방의 전선과 대국 군정을 관장하는 최고위 장상 직위.',
  },
  {
    id: 'dajiang',
    order: 4,
    title: '대장군 · 대군사',
    hanja: '大將軍',
    minLevel: 20,
    maxTroops: 12500,
    costGold: 1100,
    bonus: { ldr: 10, war: 9, int: 9 },
    description: '전군 총사령관. 명보물과 전직 보너스 합산 시 최대 15,000병 지휘 가능.',
  },
];

export const COURT_RANK_MAP: Record<CourtRankId, CourtRankDef> = Object.fromEntries(
  COURT_RANKS.map((r) => [r.id, r]),
) as Record<CourtRankId, CourtRankDef>;

export function getNextCourtRank(current: CourtRankId): CourtRankDef | null {
  const idx = COURT_RANKS.findIndex((r) => r.id === current);
  if (idx < 0 || idx >= COURT_RANKS.length - 1) return null;
  return COURT_RANKS[idx + 1];
}

/**
 * 9병과 × 3단 전직 트리 (총 27 전문 클래스)
 */
export interface ClassTierDef {
  tier: 1 | 2 | 3;
  name: string;
  hanja: string;
  moveBonus: number;
  rangeBonus: number;
  atkMult: number;
  stratagemMult: number;
  healMult: number;
  defBonusPct: number; // 피해 경감 %
  critBonus: number;   // 추가 치명타율 (0.08 = +8%)
  mpBonus: number;
  troopBonus: number;
  description: string;
}

export const CLASS_PROMOTION_TREE: Record<UnitClassId, [ClassTierDef, ClassTierDef, ClassTierDef]> = {
  dancer: [
    { tier: 1, name: '경국무희', hanja: '傾國舞姬', moveBonus: 0, rangeBonus: 0, atkMult: 1.0, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 0, critBonus: 0, mpBonus: 0, troopBonus: 0, description: '아군 재행동과 매혹으로 전황을 흔드는 기본 무희.' },
    { tier: 2, name: '환영무희', hanja: '幻影舞姬', moveBonus: 1, rangeBonus: 0, atkMult: 1.1, stratagemMult: 1.12, healMult: 1.08, defBonusPct: 4, critBonus: 0.04, mpBonus: 12, troopBonus: 300, description: '잔상 같은 기동으로 전선을 가로지르며 사기를 고양합니다.' },
    { tier: 3, name: '천상선무희', hanja: '天上仙舞姬', moveBonus: 1, rangeBonus: 0, atkMult: 1.22, stratagemMult: 1.24, healMult: 1.18, defBonusPct: 8, critBonus: 0.08, mpBonus: 24, troopBonus: 800, description: '천상의 춤사위로 격려무 사거리 +1 및 아군 결집력 극대화.' },
  ],
  swordmaiden: [
    { tier: 1, name: '비연검희', hanja: '飛燕劍姬', moveBonus: 0, rangeBonus: 0, atkMult: 1.0, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 0, critBonus: 0, mpBonus: 0, troopBonus: 0, description: '적 ZOC를 돌파하고 단기접전에 특화된 검희.' },
    { tier: 2, name: '절영검성', hanja: '絕影劍聖', moveBonus: 0, rangeBonus: 0, atkMult: 1.14, stratagemMult: 1.05, healMult: 1.0, defBonusPct: 6, critBonus: 0.08, mpBonus: 8, troopBonus: 400, description: '그림자를 베는 쾌검으로 측배후 치명타율 대폭 상승.' },
    { tier: 3, name: '천검여제', hanja: '天劍女帝', moveBonus: 1, rangeBonus: 0, atkMult: 1.26, stratagemMult: 1.12, healMult: 1.0, defBonusPct: 12, critBonus: 0.15, mpBonus: 16, troopBonus: 950, description: '전장을 종횡무진 돌파하며 일격에 적장을 쓰러뜨리는 여제.' },
  ],
  pyromancer: [
    { tier: 1, name: '홍련책사', hanja: '紅蓮策士', moveBonus: 0, rangeBonus: 0, atkMult: 1.0, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 0, critBonus: 0, mpBonus: 0, troopBonus: 0, description: '화계와 화염 지대로 적 진형을 태우는 화공 책사.' },
    { tier: 2, name: '주작화신', hanja: '朱雀火神', moveBonus: 0, rangeBonus: 0, atkMult: 1.06, stratagemMult: 1.16, healMult: 1.0, defBonusPct: 4, critBonus: 0.03, mpBonus: 18, troopBonus: 300, description: '남방 주작의 업화를 불러 책략 피해량을 강화합니다.' },
    { tier: 3, name: '삼매진화사', hanja: '三昧眞火師', moveBonus: 0, rangeBonus: 1, atkMult: 1.14, stratagemMult: 1.3, healMult: 1.0, defBonusPct: 8, critBonus: 0.06, mpBonus: 32, troopBonus: 700, description: '사거리 +1로 원거리에서 전장 전체를 초토화합니다.' },
  ],
  minstrel: [
    { tier: 1, name: '청련악사', hanja: '青蓮樂士', moveBonus: 0, rangeBonus: 0, atkMult: 1.0, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 0, critBonus: 0, mpBonus: 0, troopBonus: 0, description: '치유 선율과 정화로 부대의 지속력을 책임지는 악사.' },
    { tier: 2, name: '현음선녀', hanja: '玄音仙女', moveBonus: 0, rangeBonus: 0, atkMult: 1.05, stratagemMult: 1.1, healMult: 1.2, defBonusPct: 5, critBonus: 0, mpBonus: 18, troopBonus: 350, description: '신비한 음률로 치유량 +20% 및 정화 능력을 극대화합니다.' },
    { tier: 3, name: '구천가희', hanja: '九天歌姬', moveBonus: 0, rangeBonus: 1, atkMult: 1.12, stratagemMult: 1.18, healMult: 1.35, defBonusPct: 10, critBonus: 0.04, mpBonus: 32, troopBonus: 800, description: '사거리 +1로 후방에서 전군을 수호하는 구천의 악신.' },
  ],
  mystic: [
    { tier: 1, name: '황실현술사', hanja: '皇室玄術士', moveBonus: 0, rangeBonus: 0, atkMult: 1.0, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 0, critBonus: 0, mpBonus: 0, troopBonus: 0, description: '빙결과 봉쇄 술법으로 적의 발을 묶는 현술사.' },
    { tier: 2, name: '태을도사', hanja: '太乙道士', moveBonus: 0, rangeBonus: 0, atkMult: 1.06, stratagemMult: 1.15, healMult: 1.08, defBonusPct: 8, critBonus: 0, mpBonus: 20, troopBonus: 400, description: '태을의 기운으로 계략 위력과 호신 방어력을 동시에 강화.' },
    { tier: 3, name: '천명현녀', hanja: '天命玄女', moveBonus: 0, rangeBonus: 1, atkMult: 1.15, stratagemMult: 1.28, healMult: 1.16, defBonusPct: 15, critBonus: 0.05, mpBonus: 36, troopBonus: 850, description: '사거리 +1로 천명을 꿰뚫어 적군을 얼려버립니다.' },
  ],
  cavalry: [
    { tier: 1, name: '중기병', hanja: '重騎兵', moveBonus: 0, rangeBonus: 0, atkMult: 1.0, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 0, critBonus: 0, mpBonus: 0, troopBonus: 0, description: '고기동 돌격으로 측면 우회 기습을 주도하는 기병.' },
    { tier: 2, name: '서초철기', hanja: '西楚鐵騎', moveBonus: 1, rangeBonus: 0, atkMult: 1.14, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 6, critBonus: 0.04, mpBonus: 0, troopBonus: 500, description: '이동 +1과 강철 마갑으로 적 방진을 단숨에 분쇄합니다.' },
    { tier: 3, name: '패왕신기', hanja: '霸王神騎', moveBonus: 1, rangeBonus: 0, atkMult: 1.28, stratagemMult: 1.05, healMult: 1.0, defBonusPct: 12, critBonus: 0.09, mpBonus: 8, troopBonus: 1000, description: '천하를 휩쓴 무적 기병대. 병력 +1,000 및 돌파력 극대화.' },
  ],
  spearman: [
    { tier: 1, name: '장창보병', hanja: '長槍步兵', moveBonus: 0, rangeBonus: 0, atkMult: 1.0, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 0, critBonus: 0, mpBonus: 0, troopBonus: 0, description: '견고한 창벽으로 기병을 저지하고 거점을 사수하는 보병.' },
    { tier: 2, name: '중갑방진병', hanja: '重甲方陣兵', moveBonus: 0, rangeBonus: 0, atkMult: 1.08, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 12, critBonus: 0, mpBonus: 0, troopBonus: 600, description: '피해 경감 +12%, 병력 +600으로 난공불락의 전선을 구축.' },
    { tier: 3, name: '무적함진영', hanja: '無敵陷陣營', moveBonus: 0, rangeBonus: 0, atkMult: 1.18, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 22, critBonus: 0.05, mpBonus: 8, troopBonus: 1500, description: '피해 경감 +22%, 병력 +1,500의 최강 방진 주력부대.' },
  ],
  archer: [
    { tier: 1, name: '연노궁병', hanja: '連弩弓兵', moveBonus: 0, rangeBonus: 0, atkMult: 1.0, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 0, critBonus: 0, mpBonus: 0, troopBonus: 0, description: '고지대와 교량 뒤에서 기병을 제압하는 원거리 궁병.' },
    { tier: 2, name: '신기강노병', hanja: '神機強弩兵', moveBonus: 0, rangeBonus: 1, atkMult: 1.12, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 4, critBonus: 0.05, mpBonus: 6, troopBonus: 350, description: '사거리 +1로 적의 반격 없이 장거리 일제사격을 퍼붓습니다.' },
    { tier: 3, name: '천궁연노대', hanja: '天弓連弩隊', moveBonus: 0, rangeBonus: 1, atkMult: 1.26, stratagemMult: 1.05, healMult: 1.0, defBonusPct: 8, critBonus: 0.1, mpBonus: 12, troopBonus: 850, description: '명중과 치명타가 결합된 공성·야전 겸비 최강 사수대.' },
  ],
  strategist: [
    { tier: 1, name: '군사책사', hanja: '軍師策士', moveBonus: 0, rangeBonus: 0, atkMult: 1.0, stratagemMult: 1.0, healMult: 1.0, defBonusPct: 0, critBonus: 0, mpBonus: 0, troopBonus: 0, description: '계략과 전장 회유·설전으로 지략전을 주도하는 참모.' },
    { tier: 2, name: '기모군사', hanja: '奇謀軍師', moveBonus: 0, rangeBonus: 0, atkMult: 1.06, stratagemMult: 1.16, healMult: 1.1, defBonusPct: 4, critBonus: 0, mpBonus: 20, troopBonus: 350, description: '기발한 모책으로 계략 위력 +16%, 기력 +20을 확보.' },
    { tier: 3, name: '천하대군사', hanja: '天下大軍師', moveBonus: 0, rangeBonus: 1, atkMult: 1.14, stratagemMult: 1.3, healMult: 1.22, defBonusPct: 10, critBonus: 0.04, mpBonus: 35, troopBonus: 800, description: '사거리 +1과 기력 +35로 전장 전체를 장악하는 대군사.' },
  ],
};

export function getClassTierDef(unitClass: UnitClassId, tier: 1 | 2 | 3): ClassTierDef {
  return CLASS_PROMOTION_TREE[unitClass][tier - 1];
}

export function getPromotedClassTitle(unitClass: UnitClassId, tier: 1 | 2 | 3): string {
  return CLASS_PROMOTION_TREE[unitClass][tier - 1].name;
}

export const CLASS_PROMOTION_COSTS: Record<2 | 3, { minLevel: number; gold: number; seals: number }> = {
  2: { minLevel: 8, gold: 250, seals: 1 },
  3: { minLevel: 16, gold: 600, seals: 1 },
};

/**
 * 대장간 일반 장비 18종 (무기 6 · 갑옷 6 · 군마 6)
 */
export const BLACKSMITH_ITEMS: EquipmentItem[] = [
  // 무기 6종
  { id: 'wpn_iron_blade', name: '단련 환두도', hanja: '環頭刀', slot: 'weapon', price: 180, bonus: { war: 4 }, description: '초한 병사들이 애용한 균형 잡힌 강철 도검.' },
  { id: 'wpn_bronze_halberd', name: '초강 극창', hanja: '楚鋼戟', slot: 'weapon', price: 320, bonus: { war: 7, ldr: 2 }, description: '돌격과 난전에 모두 강한 장병기.' },
  { id: 'wpn_han_jian', name: '한실 청동검', hanja: '漢室劍', slot: 'weapon', price: 340, bonus: { war: 6, cha: 3 }, description: '관중의 명장이 벼린 예리한 의장 겸 실전검.' },
  { id: 'wpn_cloud_fan', name: '백우 죽선', hanja: '白羽扇', slot: 'weapon', price: 360, bonus: { int: 7, pol: 3 }, description: '계략의 흐름을 읽고 풍향을 다스리는 군사의 부채.' },
  { id: 'wpn_twin_swords', name: '자웅 비연검', hanja: '飛燕雙劍', slot: 'weapon', price: 520, bonus: { war: 10, cha: 3 }, description: '검희들이 측배후 기습 시 번개처럼 휘두르는 쌍검.' },
  { id: 'wpn_star_staff', name: '북두 옥지팡이', hanja: '北斗玉杖', slot: 'weapon', price: 560, bonus: { int: 11, cha: 3 }, description: '화공·빙결·치유의 술법을 크게 증폭하는 비전 옥장.' },
  // 갑옷 6종
  { id: 'arm_leather', name: '수피 찰갑', hanja: '獸皮札甲', slot: 'armor', price: 160, bonus: { ldr: 3 }, troopBonus: 400, description: '가볍고 움직이기 편해 기동전을 돕는 기본 갑옷.' },
  { id: 'arm_iron_scale', name: '현철 비늘갑', hanja: '玄鐵鱗甲', slot: 'armor', price: 300, bonus: { ldr: 6 }, troopBonus: 750, description: '활과 창을 든든히 막아내는 철제 비늘갑.' },
  { id: 'arm_silk_robe', name: '금수 운라포', hanja: '錦繡雲羅袍', slot: 'armor', price: 320, bonus: { int: 4, cha: 4, ldr: 2 }, troopBonus: 550, description: '무희와 책사의 품격과 집중력을 높여주는 비단 예복.' },
  { id: 'arm_chu_plate', name: '서초 적린갑', hanja: '西楚赤鱗甲', slot: 'armor', price: 490, bonus: { ldr: 9, war: 2 }, troopBonus: 1150, description: '서초 철기 대장들이 착용한 붉은 중갑옷.' },
  { id: 'arm_han_lamellar', name: '한황 명광갑', hanja: '漢皇明光甲', slot: 'armor', price: 510, bonus: { ldr: 9, cha: 3 }, troopBonus: 1200, description: '전장의 햇빛을 반사해 적의 기세를 꺾는 명품 갑주.' },
  { id: 'arm_jade_mantle', name: '청옥 현무의', hanja: '青玉玄武衣', slot: 'armor', price: 620, bonus: { ldr: 7, int: 6, cha: 4 }, troopBonus: 1350, description: '고대 현무의 비술이 깃든 최상급 방어 법의.' },
  // 군마 6종
  { id: 'mnt_scout_pony', name: '관중 준마', hanja: '關中駿馬', slot: 'mount', price: 220, bonus: { ldr: 2, war: 2 }, moveBonus: 1, description: '평원과 구릉을 빠르게 달리는 명마. 이동력 +1.' },
  { id: 'mnt_north_steed', name: '대완 청마', hanja: '大宛青馬', slot: 'mount', price: 360, bonus: { ldr: 4, war: 3 }, moveBonus: 1, description: '강인한 지구력을 갖춘 북방 전마. 이동력 +1.' },
  { id: 'mnt_white_crane', name: '운중 백총마', hanja: '白驄馬', slot: 'mount', price: 380, bonus: { cha: 5, int: 3 }, moveBonus: 1, description: '우아한 위용으로 사기를 돋우는 백마. 이동력 +1.' },
  { id: 'mnt_crimson_fox', name: '적토 혈한마', hanja: '血汗馬', slot: 'mount', price: 540, bonus: { war: 6, ldr: 4 }, moveBonus: 1, description: '붉은 땀을 흘리며 적진을 가르는 천리마. 이동력 +1.' },
  { id: 'mnt_jade_carriage', name: '비룡 사륜거', hanja: '飛龍四輪車', slot: 'mount', price: 560, bonus: { int: 6, pol: 4 }, moveBonus: 1, description: '군사와 악사가 지형을 넘어 지휘하는 옥장 전차. 이동력 +1.' },
  { id: 'mnt_steppe_wind', name: '초원 질풍마', hanja: '草原疾風馬', slot: 'mount', price: 660, bonus: { war: 6, ldr: 5, cha: 4 }, moveBonus: 2, description: '바람처럼 전장을 가로지르는 초원 최강의 명마. 이동력 +2.' },
];

export const EQUIPMENT_MAP: Record<string, EquipmentItem> = Object.fromEntries(
  BLACKSMITH_ITEMS.map((item) => [item.id, item]),
);

// +1 ~ +5 담금질 강화 비용
export const FORGE_COSTS = [120, 200, 320, 480, 700] as const;
export const MAX_FORGE_LEVEL = 5;

/**
 * 군수 소모품 5종 정의
 */
export interface ConsumableDef {
  id: ConsumableId;
  name: string;
  hanja: string;
  price: number;
  inBattleUsable: boolean;
  description: string;
}

export const CONSUMABLE_DEFS: ConsumableDef[] = [
  { id: 'herb_pack', name: '회복약초', hanja: '金創藥', price: 90, inBattleUsable: true, description: '선택 아군 부대 실병력 +1,500명 즉시 회복.' },
  { id: 'clear_pill', name: '청심단', hanja: '淸心丹', price: 100, inBattleUsable: true, description: '기력(MP) +25 회복 및 빙결·혼란·화상·약화 정화.' },
  { id: 'fire_oil', name: '맹화유', hanja: '猛火油', price: 120, inBattleUsable: true, description: '투지 +45 즉시 충전 및 사기 +12 상승.' },
  { id: 'field_ration', name: '비상군량', hanja: '非常糧', price: 110, inBattleUsable: true, description: '전장 행군 군량 +380석 즉시 긴급 보급.' },
  { id: 'promotion_seal', name: '전직인수', hanja: '轉職印綬', price: 280, inBattleUsable: false, description: '군막 전직소에서 2단·3단 상위 병과 전직 시 소모.' },
];

export const CONSUMABLE_MAP: Record<ConsumableId, ConsumableDef> = Object.fromEntries(
  CONSUMABLE_DEFS.map((c) => [c.id, c]),
) as Record<ConsumableId, ConsumableDef>;

/**
 * 2인 인연 합체 연환 오의 8쌍 (Lv.4 천명지교 서약 페어가 거리 2 이내 인접 시 발동)
 */
export const DUAL_BOND_SKILLS: DualBondSkill[] = [
  {
    id: 'dual_yuji_xiangyu',
    partners: ['yuji', 'xiangyu'],
    name: '패왕별희·천하절창',
    hanja: '霸王別姬',
    description: '범위 내 적에게 막대한 절대 피해 + 아군 전원 사기 대폭 상승',
    element: 'hegemon_gold',
    range: 2,
    radius: 2,
    kind: 'aoe_crush',
    powerTroops: 2900,
    cutinLineA: '대왕의 창끝이 닿는 곳이라면, 제 검무도 마지막까지 함께합니다!',
    cutinLineB: '우희여, 천하가 가로막는다면 이 패왕이 두 동강 내어주리라!',
  },
  {
    id: 'dual_yuji_yulian',
    partners: ['yuji', 'yulian'],
    name: '쌍접연화선무',
    hanja: '雙蝶蓮舞',
    description: '범위 적 혼란·약화 및 실병력 타격 + 주위 아군 사기 회복',
    element: 'plum',
    range: 3,
    radius: 2,
    kind: 'aoe_confuse',
    powerTroops: 1950,
    cutinLineA: '자매의 춤사위에 천하의 전의를 잠재우지요!',
    cutinLineB: '언니의 선율에 맞춰, 한 송이 홍련으로 적진을 홀리겠습니다!',
  },
  {
    id: 'dual_xiangxue_xiangying',
    partners: ['xiangxue', 'xiangying'],
    name: '강동쌍룡파천격',
    hanja: '雙龍破天',
    description: '범위 내 적에게 맹렬한 관통 참격과 방어 붕괴 부여',
    element: 'azure_blade',
    range: 2,
    radius: 2,
    kind: 'aoe_crush',
    powerTroops: 2700,
    cutinLineA: '강동의 창과 검이 맞물리면 피할 곳은 없다!',
    cutinLineB: '뒤를 맡겨라, 단숨에 적 본진을 뚫어버린다!',
  },
  {
    id: 'dual_lvzhi_lvxu',
    partners: ['lvzhi', 'lvxu'],
    name: '황후봉황열반진',
    hanja: '鳳凰涅槃',
    description: '광역 빙결·약화 봉쇄와 큰 병력 피해를 동시에 가합니다',
    element: 'frost_jade',
    range: 3,
    radius: 2,
    kind: 'aoe_freeze',
    powerTroops: 2500,
    cutinLineA: '여수의 칼날과 내 냉철한 법도로 적의 숨통을 얼리겠노라.',
    cutinLineB: '언니의 뜻이라면 천하 어떤 역적도 용서치 않겠습니다!',
  },
  {
    id: 'dual_xufu_huangsulian',
    partners: ['xufu', 'huangsulian'],
    name: '천기신화기관포',
    hanja: '天機神火',
    description: '광역 업화 폭격과 연소 지형 생성으로 적 전선을 초토화',
    element: 'crimson_fire',
    range: 3,
    radius: 2,
    kind: 'aoe_fire',
    powerTroops: 2650,
    cutinLineA: '별의 기운과 화공의 바람이 완벽히 맞물렸습니다!',
    cutinLineB: '목우기관거 전 포문 개방! 천기의 불꽃을 맞이하라!',
  },
  {
    id: 'dual_qiji_boji',
    partners: ['qiji', 'boji'],
    name: '청련자운태평곡',
    hanja: '太平面歌',
    description: '범위 아군 병력 대량 복구 + 모든 상태이상 정화 + 사기 고양',
    element: 'lotus_flute',
    range: 3,
    radius: 3,
    kind: 'aoe_heal',
    powerTroops: 1850,
    cutinLineA: '고달픈 장병들아, 이 옥피리 선율에 다시 일어서세요!',
    cutinLineB: '온화한 봄비처럼 모두의 상처를 보듬겠습니다.',
  },
  {
    id: 'dual_yingyinman_ziyingfei',
    partners: ['yingyinman', 'ziyingfei'],
    name: '진황흑룡검진',
    hanja: '黑龍劍陣',
    description: '보스 특화 초고위력 붕괴 타격 및 적 사기 급락',
    element: 'azure_blade',
    range: 2,
    radius: 2,
    kind: 'aoe_crush',
    powerTroops: 2800,
    cutinLineA: '진황의 흑룡은 아직 꺾이지 않았다!',
    cutinLineB: '함양의 비검과 함께 옛 제국의 긍지를 보여주지요.',
  },
  {
    id: 'dual_moduyanji_baqinger',
    partners: ['moduyanji', 'baqinger'],
    name: '초원단사질풍사',
    hanja: '疾風亂射',
    description: '초원의 질풍처럼 광역 혼란과 실병력 타격을 퍼붓습니다',
    element: 'plum',
    range: 3,
    radius: 2,
    kind: 'aoe_confuse',
    powerTroops: 2450,
    cutinLineA: '북방 초원의 화살비가 무엇인지 똑똑히 봐라!',
    cutinLineB: '파촉의 군수품이 뒤받치니 화살이 마를 일은 없습니다!',
  },
];

export const DUAL_SKILL_MAP: Record<string, DualBondSkill> = Object.fromEntries(
  DUAL_BOND_SKILLS.map((d) => [d.id, d]),
);

/**
 * 출진 군략(軍略) 4종 — 출격 전 군막 본영에서 택일해 다음 전장에 실전 효과 적용
 */
export interface WarDoctrineDef {
  id: WarDoctrineId;
  name: string;
  hanja: string;
  shortEffect: string;
  description: string;
  accent: 'crimson' | 'jade' | 'gold' | 'amber';
}

export const WAR_DOCTRINES: WarDoctrineDef[] = [
  {
    id: 'vanguard_rush',
    name: '질풍선봉령',
    hanja: '疾風先鋒',
    shortEffect: '초기 투지 +20',
    description: '선봉의 기세를 끌어올려 아군 전원 초기 투지 +20으로 출진합니다. 초반 오의·합체 오의 개방에 유리합니다.',
    accent: 'crimson',
  },
  {
    id: 'supply_guard',
    name: '견벽병참령',
    hanja: '堅壁兵站',
    shortEffect: '군량 소모 -25%',
    description: '치중대와 보급선을 정돈하여 매 턴 전장 행군 군량 소모를 25% 절감합니다. 장기전에 탁월합니다.',
    accent: 'jade',
  },
  {
    id: 'hearts_and_minds',
    name: '공심위상령',
    hanja: '攻心爲上',
    shortEffect: '아군 사기+10 · 적 -8',
    description: '명분을 천하에 선포하여 아군 초기 사기 +10, 적군 초기 사기 -8을 부여합니다. 회유·치명타전에 강합니다.',
    accent: 'gold',
  },
  {
    id: 'spoils_hunt',
    name: '군자수색령',
    hanja: '軍資搜索',
    shortEffect: 'EXP +20% · 전리품 +25%',
    description: '별동 수색대를 편성하여 전투 경험치 +20% 및 승전 군자금·노획 군량 보상을 25% 증폭합니다.',
    accent: 'amber',
  },
];

export const WAR_DOCTRINE_MAP: Record<WarDoctrineId, WarDoctrineDef> = Object.fromEntries(
  WAR_DOCTRINES.map((d) => [d.id, d]),
) as Record<WarDoctrineId, WarDoctrineDef>;

