/**
 * 《초한지 화영전(楚漢志 花影傳) ~패왕과 여걸의 천하쟁패록~》
 * 코에이(KOEI) 하이브리드 거점 정략 · 인연 · 전술 SRPG 핵심 타입 정의
 */

export type StatKey = 'ldr' | 'war' | 'int' | 'pol' | 'cha';

export interface KoeiStats {
  ldr: number; // 통솔: 부대 방어력·통제력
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
}

export interface OfficerLines {
  deploy: string;   // 출전·선택 대사
  attack: string;   // 공격·책략 대사
  duelStart: string; // 일기토 개전 대사
  debateStart: string; // 설전 개전 대사
  victory: string;  // 승리·결산 대사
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
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  morale: number;   // 0~120
  spirit: number;   // 투지 0~100 (100 도달 시 오의 발동)
  hasMoved: boolean;
  hasActed: boolean;
  statuses: Partial<Record<StatusEffect, number>>; // 남은 턴
  facing: 'left' | 'right';
}

export interface StageTacticalFeat {
  id: string;
  title: string;
  description: string;
  rewardGold: number;
  rewardTreasureId?: string;
}

export interface StageScriptDialogue {
  speakerId: string;
  text: string;
}

export interface TacticalStageDef {
  chapter: number; // 1~6
  title: string;
  subtitle: string;
  locationName: string;
  mapX: number; // 천하 형세도 % 좌표
  mapY: number;
  width: number;
  height: number;
  grid: TerrainType[][];
  maxTurns: number;
  victoryDesc: string;
  defeatDesc: string;
  feat: StageTacticalFeat;
  chuAllies: Array<{ officerId: string; x: number; y: number }>;
  chuEnemies: Array<{ officerId: string; x: number; y: number; boss?: boolean }>;
  hanAllies: Array<{ officerId: string; x: number; y: number }>;
  hanEnemies: Array<{ officerId: string; x: number; y: number; boss?: boolean }>;
  diplomacyTargetId: string; // 이 장에서 외교 설전으로 등용/약화 가능한 무장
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
  purpose: 'diplomacy' | 'battle';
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
