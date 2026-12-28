import { getStageByChapter } from '../data/campaigns';
import { ensureGameStateV2 } from './domesticEngine';
import type { GameState, SaveSlotMeta } from '../types/game';

const STORAGE_KEY = 'chohanji_hwayeongjeon_saves_v2';
const LEGACY_STORAGE_KEY = 'chohanji_hwayeongjeon_saves_v1';

export type SaveSlotId = 'auto' | 'slot1' | 'slot2' | 'slot3';

const SLOT_LABELS: Record<SaveSlotId, string> = {
  auto: '자동 저장',
  slot1: '기록첩 1',
  slot2: '기록첩 2',
  slot3: '기록첩 3',
};

function readRawByKey(key: string): Record<string, SaveSlotMeta> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, SaveSlotMeta>;
  } catch {
    return {};
  }
}

function readAll(): Record<string, SaveSlotMeta> {
  const v2 = readRawByKey(STORAGE_KEY);
  const v1 = readRawByKey(LEGACY_STORAGE_KEY);
  const merged: Record<string, SaveSlotMeta> = {};
  for (const id of ['auto', 'slot1', 'slot2', 'slot3'] as SaveSlotId[]) {
    const entry = v2[id] ?? v1[id];
    if (entry && entry.state) {
      merged[id] = {
        ...entry,
        state: migrateLoadedGameState(entry.state),
      };
    }
  }
  return merged;
}

export function migrateLoadedGameState(rawState: Partial<GameState> & Pick<GameState, 'faction'>): GameState {
  return ensureGameStateV2(rawState);
}

function writeAll(data: Record<string, SaveSlotMeta>) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function listSaves(): SaveSlotMeta[] {
  const all = readAll();
  return (['auto', 'slot1', 'slot2', 'slot3'] as SaveSlotId[])
    .map((id) => all[id])
    .filter((m): m is SaveSlotMeta => Boolean(m));
}

export function saveGame(slotId: SaveSlotId, state: GameState): SaveSlotMeta {
  const stage = getStageByChapter(state.chapter);
  const meta: SaveSlotMeta = {
    slotId,
    label: SLOT_LABELS[slotId],
    savedAt: new Date().toLocaleString('ko-KR'),
    faction: state.faction,
    chapter: state.chapter,
    chapterTitle: stage.title,
    recruitedCount: state.recruitedIds.length,
    state: JSON.parse(JSON.stringify(state)) as GameState,
  };
  const all = readAll();
  all[slotId] = meta;
  writeAll(all);
  return meta;
}

export function loadGame(slotId: SaveSlotId): GameState | null {
  const all = readAll();
  return all[slotId]?.state ?? null;
}

export function deleteSave(slotId: SaveSlotId) {
  const all = readAll();
  delete all[slotId];
  writeAll(all);
}

export function hasAnySave(): boolean {
  return listSaves().length > 0;
}
