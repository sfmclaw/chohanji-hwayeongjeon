import type { CutsceneKind } from '../types/game';
import { audioEngine } from './audioEngine';

export const SETTINGS_STORAGE_KEY = 'chohanji_hwayeongjeon_settings_v1';

export type FontScaleId = 'normal' | 'large' | 'xlarge';
export type CutsceneScopeId = 'all' | 'ultimate_only' | 'minimal';

export interface UserSettingsState {
  muted: boolean;
  bgmVolume: number; // 0 ~ 100
  sfxVolume: number; // 0 ~ 100
  hapticsEnabled: boolean;
  fontScale: FontScaleId;
  defaultFastCombat: boolean;
  showKeyboardHints: boolean;
  cutsceneScope: CutsceneScopeId;
}

export const DEFAULT_USER_SETTINGS: UserSettingsState = {
  muted: false,
  bgmVolume: 70,
  sfxVolume: 80,
  hapticsEnabled: true,
  fontScale: 'normal',
  defaultFastCombat: false,
  showKeyboardHints: true,
  cutsceneScope: 'all',
};

export function shouldPlayCutscene(kind: CutsceneKind, scope: CutsceneScopeId = 'all'): boolean {
  if (scope === 'all') return true;
  if (scope === 'ultimate_only') {
    return kind === 'ultimate' || kind === 'dual' || kind === 'duel_arcane';
  }
  return kind === 'ultimate' || kind === 'dual';
}

let memorySettings: UserSettingsState = { ...DEFAULT_USER_SETTINGS };

function clampPct(v: unknown, fallback: number): number {
  const num = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(100, Math.max(0, Math.round(num)));
}

function normalizeSettings(raw: Partial<UserSettingsState> | null | undefined): UserSettingsState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_USER_SETTINGS };
  const fontScale: FontScaleId =
    raw.fontScale === 'large' || raw.fontScale === 'xlarge' ? raw.fontScale : 'normal';
  const cutsceneScope: CutsceneScopeId =
    raw.cutsceneScope === 'ultimate_only' || raw.cutsceneScope === 'minimal'
      ? raw.cutsceneScope
      : 'all';
  return {
    muted: Boolean(raw.muted),
    bgmVolume: clampPct(raw.bgmVolume, DEFAULT_USER_SETTINGS.bgmVolume),
    sfxVolume: clampPct(raw.sfxVolume, DEFAULT_USER_SETTINGS.sfxVolume),
    hapticsEnabled: raw.hapticsEnabled === undefined ? true : Boolean(raw.hapticsEnabled),
    fontScale,
    defaultFastCombat: Boolean(raw.defaultFastCombat),
    showKeyboardHints: raw.showKeyboardHints === undefined ? true : Boolean(raw.showKeyboardHints),
    cutsceneScope,
  };
}

export function loadUserSettings(): UserSettingsState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...memorySettings };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_USER_SETTINGS };
    const parsed = normalizeSettings(JSON.parse(raw) as Partial<UserSettingsState>);
    memorySettings = parsed;
    return { ...parsed };
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function saveUserSettings(next: UserSettingsState): UserSettingsState {
  const normalized = normalizeSettings(next);
  memorySettings = normalized;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // 저장 공간 제한 환경 안전 무시
    }
  }
  return { ...normalized };
}

export function resetUserSettings(): UserSettingsState {
  return saveUserSettings({ ...DEFAULT_USER_SETTINGS });
}

export function applySettingsToDomAndAudio(settings: UserSettingsState): void {
  audioEngine.setBgmVolume(settings.bgmVolume / 100);
  audioEngine.setSfxVolume(settings.sfxVolume / 100);
  audioEngine.setMuted(settings.muted);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.dataset.fontScale = settings.fontScale;
  }
}

export function isVibrationSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerHaptic(pattern: number | number[], enabled = true): boolean {
  if (!enabled || !isVibrationSupported()) return false;
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}
