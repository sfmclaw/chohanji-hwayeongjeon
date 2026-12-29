/**
 * 《초한지 화영전(楚漢志 花影傳) ~패왕과 여걸의 천하쟁패록~》
 * 코에이(KOEI) 정통 육성형 전술 SRPG · 2.5D 쿼터뷰 전장 핵심 타입 정의 (v2.0)
 */

export type StatKey = 'ldr' | 'war' | 'int' | 'pol' | 'cha';

export interface KoeiStats {
  ldr: number; // 통솔: 부대 방어력·통제력·최대 병력
  war: number; // 무력: 물리 공격력·일기토 위력
  int: number; // 지력: 책략 위력·성공률·설전 논리력·최대 기력
  pol: number; // 정치: 내정 개발 효율·외교 타결률
  cha: number; // 매력: 징병 효율·인연 상승폭·사기 진작
}

export type FactionId = 'chu' | 'han' | 'neutral';

export type PlayableFactionId = 'chu' | 'han';

export type DifficultyId = 'story' | 'koei' | 'hegemon';

export type Gender = 'female' | 'male';

export type UnitClassId =
  | 'dancer'      // 경국무희 (재행동·매혹·사기 고양)
  | 'swordmaiden' // 비연검희 (고기동·고회피·ZOC 돌파·일기토)
  | 'pyromancer'  // 홍련책사 (광역 화계·화염 지대)
  | 'minstrel'    // 청련악사 (광역 치유·정화·설전)
  | 'mystic'      // 황실현술사 (수계·빙결 봉쇄·내정/설전)
  | 'cavalry'     // 중기병 (돌격·고기동)
  | 'spearman'    // 장창보병 (안정 방어·기병 저지)
  | 'archer'      // 연노궁병 (원거리 사격·성채 공방)
  | 'strategist'; // 군사책사 (계략·지원·설전)

export type TerrainType =
  | 'plain'    // 평원
  | 'grass'    // 초원
  | 'forest'   // 삼림
  | 'mountain' // 산악
  | 'castle'   // 성채
  | 'bridge'   // 교량
  | 'river'    // 하천
  | 'depot'    // 병참고
  | 'fire';    // 화염지대

export type StatusEffect = 'confused' | 'frozen' | 'burning' | 'rallied' | 'weakened';

export type StageBackdropKey =
  | 'title_chohan'
  | 'council_hall'
  | 'bond_garden'
  | 'duel_arena'
  | 'debate_pavilion';

export type UltimateElement = 'plum' | 'azure_blade' | 'crimson_fire' | 'lotus_flute' | 'frost_jade' | 'hegemon_gold';

// v2.0 쿼터뷰 방향 · 교전 각도 · 관직 · 장비 · 소모품 타입
export type IsoDirection = 'NE' | 'SE' | 'SW' | 'NW';

export type AttackAngleRelation = 'front' | 'flank' | 'back';

export type CourtRankId = 'sima' | 'pianjiang' | 'zahao' | 'sifang' | 'dajiang';

export type EquipmentSlot = 'weapon' | 'armor' | 'mount';

export type ConsumableId = 'herb_pack' | 'clear_pill' | 'fire_oil' | 'field_ration' | 'promotion_seal';

export interface EquipmentItem {
  id: string;
  name: string;
  hanja: string;
  slot: EquipmentSlot;
  price: number;
  bonus: Partial<KoeiStats>;
  troopBonus?: number;
  moveBonus?: number;
  description: string;
}

export interface OfficerProgress {
  officerId: string;
  level: number; // 1~30
  exp: number;   // 0~99 (100마다 즉시 레벨업)
  rankId: CourtRankId;
  classTier: 1 | 2 | 3;
  troops: number;    // 현재 보유 실병력
  maxTroops: number; // 관직·통솔·방어구·전직 합산 최대 지휘 병력
  equipment: Partial<Record<EquipmentSlot, string>>;
  weaponForge: number; // 0~5
  armorForge: number;  // 0~5
}

export interface CaptiveRecord {
  officerId: string;
  capturedChapter: number;
  capturedVia: 'duel' | 'battle' | 'persuade';
  resistance: number; // 0~100 (낮을수록 황금 예우 성공 용이)
}

export interface DualBondSkill {
  id: string;
  partners: [string, string];
  name: string;
  hanja: string;
  description: string;
  element: UltimateElement;
  range: number;
  radius: number;
  kind: 'aoe_crush' | 'aoe_fire' | 'aoe_freeze' | 'aoe_confuse' | 'aoe_heal';
  powerTroops: number; // 실병력 기준 피해/회복량
  cutinLineA: string;
  cutinLineB: string;
}

export interface CombatPreview {
  attackerUid: string;
  defenderUid: string;
  expectedDamage: number;
  expectedCounter: number;
  angle: AttackAngleRelation;
  angleMult: number;
  elevationDiff: number;
  elevationMult: number;
  classMult: number;
  critChance: number;
  canCounter: boolean;
  expectedExp: number;
  lethal: boolean;
  captureChance: number;
}

export interface StageChestDef {
  id: string;
  x: number;
  y: number;
  gold: number;
  consumableId?: ConsumableId;
  equipmentId?: string;
  label: string;
}

export type CutsceneKind = 'ultimate' | 'dual' | 'stratagem' | 'duel_arcane' | 'debate_special' | 'critical';

export interface UltimateSkill {
  id: string;
  name: string;
  hanja: string;
  description: string;
  element: UltimateElement;
  range: number;
  radius: number;
  kind: 'aoe_fire' | 'aoe_freeze' | 'aoe_confuse' | 'aoe_heal' | 'line_pierce' | 'aoe_crush';
  power: number;
  cutinLine: string;
  cutsceneVideoUrl?: string; // 개별 오의 커스텀 영상 경로 (옵션)
}

export interface OfficerLines {
  deploy: string;      // 출전·선택 대사
  attack: string;      // 공격·책략 대사
  duelStart: string;   // 일기토 개전 대사
  debateStart: string; // 설전 개전 대사
  victory: string;     // 승리·결산 대사
}

export interface Officer {
  id: string;
  name: string;
  hanja: string;
  courtesyOrTitle: string; // 자(字) 또는 봉호
  epithet: string;         // 이명 (예: 폐월의 경국무희)
  gender: Gender;
  faction: FactionId;
  isFullBody: boolean;     // 투명 전신 보유 여부 (여성 24인)
  fullBodyUrl?: string;    // ./assets/characters/<id>_full.webp
  altBgUrl?: string;       // ./assets/characters/<id>_alt_bg.webp (허부 등)
  cutsceneVideoUrl?: string; // 개별 장수 커스텀 컷신 MP4 경로 (옵션)
  bustUrl: string;         // ./assets/characters/<id>_bust.webp 또는 ./assets/portraits/<id>.webp
  auraColor: string;       // 배후 문장 오라 컬러 (코에이 오방색 계열)
  stats: KoeiStats;
  unitClass: UnitClassId;
  traitName: string;       // 코에이식 고유 특기명
  traitDesc: string;
  ultimate?: UltimateSkill;
  historicalBio: string;   // [사기·한서 정사 열전]
  chronicleBio: string;    // [초한 화영전 비록]
  treasureId?: string;     // 기본 전용 보물 ID
  lines: OfficerLines;
  recruitChapter?: number; // 중립/타 진영 여걸 합류 권장 장
  epilogue: string;        // 천하통일 후일담
}

export interface Treasure {
  id: string;
  name: string;
  hanja: string;
  category: 'weapon' | 'armor' | 'seal' | 'scroll' | 'instrument' | 'accessory';
  bonus: Partial<KoeiStats>;
  specialEffect: string;
  description: string;
  preferredOwnerId?: string;
}

export interface BondState {
  officerId: string;
  points: number; // 0~100
  level: 1 | 2 | 3 | 4; // 1:지면 / 2:막역 / 3:신뢰 / 4:천명지교
  conversationsDone: number;
}

export interface DialogueChoice {
  label: string;
  bondDelta: number;
  moraleBonus?: number;
  goldBonus?: number;
  reply: string;
}

export interface BondDialogueEvent {
  id: string;
  officerId: string;
  minLevel: 1 | 2 | 3 | 4;
  sceneTitle: string;
  lines: Array<{ speaker: 'self' | 'officer'; text: string }>;
  choices: DialogueChoice[];
}

export interface TacticalUnit {
  uid: string;
  officerId: string;
  side: 'ally' | 'enemy';
  x: number;
  y: number;
  hp: number;       // 실병력 (3,000 ~ 15,000명)
  maxHp: number;    // 최대 실병력
  mp: number;
  maxMp: number;
  morale: number;   // 0~120
  spirit: number;   // 투지 0~100 (100 도달 시 오의, 70+ 인접 파트너 시 합체 오의)
  hasMoved: boolean;
  hasActed: boolean;
  statuses: Partial<Record<StatusEffect, number>>; // 남은 턴
  facing: 'left' | 'right';
  isoFacing: IsoDirection; // 2.5D 쿼터뷰 4방향
  level: number;
  exp: number;
  classTier: 1 | 2 | 3;
  rankId: CourtRankId;
  boss?: boolean;
}

export interface StageTacticalFeat {
  id: string;
  title: string;
  description: string;
  maxTurns?: number;
  rewardGold: number;
  rewardTreasureId?: string;
}

export interface StageScriptDialogue {
  speakerId: string;
  text: string;
}

export interface TacticalStageDef {
  chapter: number; // -1: 입문 교습전, 0: 연무장 수련전, 1~6: 정규 전역
  isTraining?: boolean;
  isTutorialSkirmish?: boolean;
  maxDeploySlots?: number;
  title: string;
  subtitle: string;
  locationName: string;
  mapX: number; // 천하 형세도 % 좌표
  mapY: number;
  width: number;
  height: number;
  grid: TerrainType[][];
  elevationGrid?: number[][]; // 0~2 고저차
  chests?: StageChestDef[];
  depotFood?: number; // 병참고 1곳당 약탈 군량
  reinforcements?: Array<{
    turn: number;
    spawns: Array<{ officerId: string; x: number; y: number }>;
  }>;
  maxTurns: number;
  victoryDesc: string;
  defeatDesc: string;
  feat: StageTacticalFeat;
  chuAllies: Array<{ officerId: string; x: number; y: number }>;
  chuEnemies: Array<{ officerId: string; x: number; y: number; boss?: boolean }>;
  hanAllies: Array<{ officerId: string; x: number; y: number }>;
  hanEnemies: Array<{ officerId: string; x: number; y: number; boss?: boolean }>;
  diplomacyTargetId: string; // 외교/전장 회유 주요 무장
  introChu: StageScriptDialogue[];
  introHan: StageScriptDialogue[];
  outroChu: StageScriptDialogue[];
  outroHan: StageScriptDialogue[];
  duelPairChu?: [string, string];
  duelPairHan?: [string, string];
  debatePairChu?: [string, string];
  debatePairHan?: [string, string];
}

export type DuelCommand = 'heavy' | 'guard' | 'feint' | 'arcane';

export interface DuelState {
  allyId: string;
  enemyId: string;
  round: number;
  maxRounds: number;
  allyHp: number;
  allyMaxHp: number;
  enemyHp: number;
  enemyMaxHp: number;
  allySpirit: number;
  enemySpirit: number;
  log: string[];
  finished: boolean;
  winner?: 'ally' | 'enemy' | 'draw';
}

export type DebateSuit = 'logic' | 'momentum' | 'benefit'; // 도리 > 시세 > 실리 > 도리
export type DebateCardKind = 'normal' | 'shout' | 'sophistry' | 'calm'; // 일갈·궤변·진정

export interface DebateCard {
  id: string;
  label: string;
  suit: DebateSuit;
  strength: 1 | 2 | 3; // 소·중·대
  kind: DebateCardKind;
}

export interface DebateState {
  allyId: string;
  enemyId: string;
  round: number;
  maxRounds: number;
  allyMental: number;
  allyMaxMental: number;
  enemyMental: number;
  enemyMaxMental: number;
  allyHand: DebateCard[];
  enemyCard?: DebateCard;
  purpose: 'diplomacy' | 'battle' | 'prisoner';
  log: string[];
  finished: boolean;
  winner?: 'ally' | 'enemy' | 'draw';
}

export interface DomesticState {
  gold: number;
  food: number;
  reserveTroops: number;
  commerce: number;    // 0~100
  agriculture: number; // 0~100
  order: number;       // 치안 0~100
  training: number;    // 훈련도 0~100
  actionPoints: number;
  maxActionPoints: number;
}

export interface ChapterClearRecord {
  chapter: number;
  grade: 'S' | 'A' | 'B';
  turns: number;
  featAchieved: boolean;
}

export type CampTabId = 'overview' | 'deploy' | 'blacksmith' | 'promotion' | 'prison' | 'bond';

export type GarrisonId = 'rear_granary' | 'capital_market' | 'armory_fort' | 'frontier_command';

export interface BattleSummaryPayload {
  victory: boolean;
  isTraining: boolean;
  isTutorialSkirmish?: boolean;
  turns: number;
  featAchieved: boolean;
  foodSpent: number;
  foodLooted: number;
  goldLooted: number;
  lootedConsumables: ConsumableId[];
  lootedEquipmentIds: string[];
  capturedOfficerIds: string[];
  survivingUnits: Array<{ officerId: string; troops: number; level: number; exp: number }>;
}

export type WarDoctrineId = 'vanguard_rush' | 'supply_guard' | 'hearts_and_minds' | 'spoils_hunt';

export interface CouncilReportBanner {
  speakerId: string;
  title: string;
  detail: string;
  isGreatSuccess?: boolean;
  timestamp: number;
}

export interface GameState {
  faction: PlayableFactionId;
  difficulty: DifficultyId;
  chapter: number; // 1~6
  phase: 'title' | 'council' | 'battle' | 'ending';
  domestic: DomesticState;
  recruitedIds: string[];
  ownedTreasureIds: string[];
  equippedTreasures: Record<string, string>; // officerId -> treasureId
  bonds: Record<string, BondState>;
  clearedChapters: ChapterClearRecord[];
  enemyMoralePenaltyNext: number;
  diplomacyDoneChapter: number[];
  tacticalLog: string[];
  // v2.0 정통 육성 · 대장간 · 포로 · 합체 오의 확장 상태
  officerProgress: Record<string, OfficerProgress>;
  equipmentStock: Record<string, number>; // 미장착 대장간 장비 재고 수량
  consumables: Record<ConsumableId, number>;
  captives: CaptiveRecord[];
  deployRoster: string[];
  swornDualIds: string[];
  fastCombat: boolean;
  // v2.2 내정 실효화 · 출진 군략 · 어전 보고 배너
  warDoctrine?: WarDoctrineId;
  lastCouncilReport?: CouncilReportBanner;
  // v2.4 후방 방면군 위임 · 다회차 계승 · 열전 특전
  garrisonAssignments?: Partial<Record<GarrisonId, string>>;
  ngPlusCycle?: number;
  codexStatBonus?: number;
  codexLeadChaBonus?: number;
}

export interface SaveSlotMeta {
  slotId: string; // 'auto' | 'slot1' | 'slot2' | 'slot3'
  label: string;
  savedAt: string;
  faction: PlayableFactionId;
  chapter: number;
  chapterTitle: string;
  recruitedCount: number;
  state: GameState;
}
