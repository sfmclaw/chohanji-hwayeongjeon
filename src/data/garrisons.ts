import type { GarrisonId, PlayableFactionId, StatKey } from '../types/game';

export interface GarrisonDef {
  id: GarrisonId;
  hanja: string;
  unlockChapter: number;
  nameHan: string;
  nameChu: string;
  roleTitle: string;
  statKeys: StatKey[];
  specialtyOfficerIds: string[];
  effectSummary: string;
  accent: 'jade' | 'gold' | 'crimson' | 'amber';
}

export const GARRISON_DEFS: GarrisonDef[] = [
  {
    id: 'rear_granary',
    hanja: '輜重府',
    unlockChapter: 1,
    nameHan: '파촉·한중 치중도독부',
    nameChu: '강동·오중 군수독부',
    roleTitle: '후방 군량 수송 · 둔전 관리',
    statKeys: ['pol', 'int'],
    specialtyOfficerIds: ['xiaohe', 'boji', 'huanchuji'],
    effectSummary: '승전 군량 +240~620석 · 행군 군량 소모 -6%',
    accent: 'jade',
  },
  {
    id: 'capital_market',
    hanja: '京兆府',
    unlockChapter: 2,
    nameHan: '관중·약양 경조부',
    nameChu: '팽성 중앙재무부',
    roleTitle: '수도 조세 · 상단 교역 진흥',
    statKeys: ['pol', 'cha'],
    specialtyOfficerIds: ['lvzhi', 'baqinger', 'chenping', 'yuji'],
    effectSummary: '승전 세수 +180~480냥 · 상점 추가 할인 -5%',
    accent: 'gold',
  },
  {
    id: 'armory_fort',
    hanja: '兵器府',
    unlockChapter: 3,
    nameHan: '하내·오창 병기둔전부',
    nameChu: '하내·오창 병기둔전부',
    roleTitle: '예비병 조련 · 군수 약초 비축',
    statKeys: ['ldr', 'war'],
    specialtyOfficerIds: ['caocan', 'guanying', 'yingyinman', 'zhonglimo'],
    effectSummary: '승전 예비병 +450~1,100명 · 회복약초 +1개',
    accent: 'crimson',
  },
  {
    id: 'frontier_command',
    hanja: '都督府',
    unlockChapter: 4,
    nameHan: '회남·형주 방면도독부',
    nameChu: '회남·형주 방면도독부',
    roleTitle: '방면 위무 · 적 전선 교란',
    statKeys: ['ldr', 'cha', 'int'],
    specialtyOfficerIds: ['pengyue', 'yingbu', 'jibu', 'xiangbo'],
    effectSummary: '승전 의용병 +500~1,200명 · 적 초기 사기 -6',
    accent: 'amber',
  },
];

export const GARRISON_MAP: Record<GarrisonId, GarrisonDef> = Object.fromEntries(
  GARRISON_DEFS.map((g) => [g.id, g]),
) as Record<GarrisonId, GarrisonDef>;

export function getGarrisonName(id: GarrisonId, faction: PlayableFactionId): string {
  const def = GARRISON_MAP[id];
  return faction === 'chu' ? def.nameChu : def.nameHan;
}
