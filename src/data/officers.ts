import { FEMALE_OFFICERS } from './officersFemale';
import { MALE_OFFICERS } from './officersMale';
import type { Officer, UnitClassId } from '../types/game';

/**
 * 《초한지 화영전》 총 40인 완결 편제 (여성 24인 [60%] + 정사 남성 영웅 16인 [40%])
 */
export const ALL_OFFICERS: Officer[] = [...FEMALE_OFFICERS, ...MALE_OFFICERS];

export const OFFICER_MAP: Record<string, Officer> = Object.fromEntries(
  ALL_OFFICERS.map((o) => [o.id, o]),
);

export const UNIT_CLASS_LABELS: Record<UnitClassId, string> = {
  dancer: '경국무희',
  swordmaiden: '비연검희',
  pyromancer: '홍련책사',
  minstrel: '청련악사',
  mystic: '황실현술사',
  cavalry: '중기병',
  spearman: '장창보병',
  archer: '연노궁병',
  strategist: '군사책사',
};

export const FACTION_LABELS: Record<'chu' | 'han' | 'neutral', string> = {
  chu: '서초 패왕군',
  han: '한 천명군',
  neutral: '진·제후 독립',
};

export function getOfficerById(id: string): Officer {
  const found = OFFICER_MAP[id];
  if (!found) {
    throw new Error(`존재하지 않는 무장 ID: ${id}`);
  }
  return found;
}
