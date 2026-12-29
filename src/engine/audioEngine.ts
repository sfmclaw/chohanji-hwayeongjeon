import type { UltimateElement } from '../types/game';

/**
 * 《초한지 화영전》 v2.5.0 하이브리드 국악·전장 오디오 엔진
 * - BGM 5곡(./assets/audio/bgm_*.mp3): <audio loop playsInline> 크로스페이드 스트리밍 + iOS audioSession('playback')
 * - SFX 14종(./assets/audio/sfx_*.mp3): Web Audio AudioBuffer 저지연 풀 + HTMLAudio/다성 신스 폴백
 * - 브라우저 자동재생 정책 대기 상태 구독(isUnlocked / subscribe) 지원
 */
export type BgmMode = 'title' | 'council' | 'battle' | 'duel' | 'bond' | 'none';

export type SfxKind =
  | 'click'
  | 'tab'
  | 'coin'
  | 'anvil'
  | 'fanfare'
  | 'drum'
  | 'cutin_female'
  | 'cutin_hero'
  | 'sword'
  | 'crit'
  | 'fire'
  | 'ice'
  | 'heal'
  | 'charm';

const BGM_URLS: Record<Exclude<BgmMode, 'none'>, string> = {
  title: './assets/audio/bgm_title.mp3',
  council: './assets/audio/bgm_council.mp3',
  battle: './assets/audio/bgm_battle.mp3',
  duel: './assets/audio/bgm_duel.mp3',
  bond: './assets/audio/bgm_bond.mp3',
};

const SFX_LIST: SfxKind[] = [
  'click',
  'tab',
  'coin',
  'anvil',
  'fanfare',
  'drum',
  'cutin_female',
  'cutin_hero',
  'sword',
  'crit',
  'fire',
  'ice',
  'heal',
  'charm',
];

const SFX_URLS: Record<SfxKind, string> = Object.fromEntries(
  SFX_LIST.map((k) => [k, `./assets/audio/sfx_${k}.mp3`]),
) as Record<SfxKind, string>;

class ChohanAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmVolume = 0.7;
  private sfxVolume = 0.8;
  private mode: BgmMode = 'none';
  private tempStack: BgmMode[] = [];
  private unlocked = false;
  private listeners = new Set<() => void>();

  // HTMLAudio BGM 스트리머
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmLoadedMode: BgmMode = 'none';
  private fadeTimer: number | null = null;

  // Web Audio 합성 폴백 타이머 (오디오 파일 미지원/테스트 환경용)
  private synthBgmTimer: number | null = null;
  private synthStepIdx = 0;

  // 저지연 SFX AudioBuffer 캐시
  private sfxBuffers = new Map<SfxKind, AudioBuffer>();
  private sfxPreloading = false;
  private sfxPreloaded = false;
  private unlockBound = false;

  constructor() {
    this.configureIosAudioSession();
    this.bindUnlockListeners();
  }

  private clampVol(v: number): number {
    if (!Number.isFinite(v)) return 0;
    return Math.min(1, Math.max(0, v));
  }

  private configureIosAudioSession() {
    if (typeof navigator === 'undefined') return;
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession && 'type' in nav.audioSession) {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // 미지원 브라우저 안전 무시
    }
  }

  private emitUnlockChange() {
    for (const fn of this.listeners) {
      try {
        fn();
      } catch {
        // 콜백 예외 격리
      }
    }
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getCurrentMode(): BgmMode {
    return this.mode;
  }

  private getOrCreateContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) this.ctx = new AC();
      const state = this.ctx.state as string;
      if (state === 'suspended' || state === 'interrupted') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private bindUnlockListeners() {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;

    const tryUnlock = () => {
      this.configureIosAudioSession();
      const ctx = this.getOrCreateContext();
      if (ctx) {
        try {
          if (ctx.state === 'suspended' || (ctx.state as string) === 'interrupted') {
            void ctx.resume().catch(() => {});
          }
          // iOS Safari 구버전 무음 1샘플 언락
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
        } catch {
          // 무시
        }
      }
      void this.preloadSfxBuffers();
      if (!this.unlocked) {
        this.unlocked = true;
        this.emitUnlockChange();
      }
      if (!this.muted && this.mode !== 'none' && this.bgmVolume > 0.01) {
        this.playHtmlBgm(this.mode, true);
      }
    };

    window.addEventListener('touchstart', tryUnlock, { passive: true });
    window.addEventListener('pointerdown', tryUnlock, { passive: true });
    window.addEventListener('click', tryUnlock, { passive: true });
    window.addEventListener('keydown', tryUnlock, { passive: true });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && !this.muted && this.mode !== 'none') {
          this.getOrCreateContext();
          if (this.bgmAudio && this.bgmAudio.paused && this.unlocked) {
            void this.bgmAudio.play().catch(() => {});
          }
        }
      });
    }
  }

  private async preloadSfxBuffers() {
    if (this.sfxPreloaded || this.sfxPreloading || typeof window === 'undefined' || typeof fetch === 'undefined') {
      return;
    }
    const ctx = this.getOrCreateContext();
    if (!ctx) return;
    this.sfxPreloading = true;
    await Promise.allSettled(
      SFX_LIST.map(async (kind) => {
        if (this.sfxBuffers.has(kind)) return;
        const res = await fetch(SFX_URLS[kind]);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr.slice(0));
        this.sfxBuffers.set(kind, decoded);
      }),
    );
    this.sfxPreloading = false;
    this.sfxPreloaded = this.sfxBuffers.size > 0;
  }

  private clearFadeTimer() {
    if (this.fadeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private stopSynthBgm() {
    if (this.synthBgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.synthBgmTimer);
      this.synthBgmTimer = null;
    }
  }

  private fadeBgmTo(targetVol: number, durationMs = 450) {
    if (!this.bgmAudio || typeof window === 'undefined') return;
    this.clearFadeTimer();
    const audio = this.bgmAudio;
    const startVol = audio.volume;
    const steps = 12;
    let step = 0;
    this.fadeTimer = window.setInterval(() => {
      step += 1;
      const ratio = step / steps;
      audio.volume = this.clampVol(startVol + (targetVol - startVol) * ratio);
      if (step >= steps) {
        this.clearFadeTimer();
      }
    }, Math.max(16, Math.round(durationMs / steps)));
  }

  private playHtmlBgm(mode: Exclude<BgmMode, 'none'>, isResume = false) {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    this.stopSynthBgm();

    const targetVol = this.muted ? 0 : this.clampVol(this.bgmVolume * 0.72);

    if (!this.bgmAudio) {
      this.bgmAudio = new Audio();
      this.bgmAudio.loop = true;
      this.bgmAudio.preload = 'auto';
      this.bgmAudio.setAttribute('playsinline', '');
      this.bgmAudio.addEventListener('error', () => {
        if (!this.muted && this.mode === mode) {
          this.startSynthBgmFallback(mode);
        }
      });
    }

    if (this.bgmLoadedMode !== mode) {
      this.bgmLoadedMode = mode;
      this.bgmAudio.src = BGM_URLS[mode];
      this.bgmAudio.currentTime = 0;
      this.bgmAudio.volume = Math.min(targetVol, 0.05);
    } else if (isResume && !this.bgmAudio.paused) {
      this.fadeBgmTo(targetVol, 260);
      return;
    }

    if (targetVol <= 0.005) {
      this.bgmAudio.volume = 0;
      this.bgmAudio.pause();
      return;
    }

    const playPromise = this.bgmAudio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (!this.unlocked) {
            this.unlocked = true;
            this.emitUnlockChange();
          }
          this.fadeBgmTo(targetVol, 520);
        })
        .catch(() => {
          // 브라우저 자동재생 정책 차단 시 unlocked=false 유지 → 첫 터치에서 자동 재시도
        });
    } else {
      this.bgmAudio.volume = targetVol;
    }
  }

  /**
   * 실음원 재생 불가 환경용 고음량 다성 Web Audio 합성 폴백
   */
  private startSynthBgmFallback(mode: Exclude<BgmMode, 'none'>) {
    this.stopSynthBgm();
    if (this.muted || typeof window === 'undefined') return;
    const tempo = mode === 'battle' ? 430 : mode === 'duel' ? 300 : mode === 'bond' ? 760 : 620;
    const scales: Record<Exclude<BgmMode, 'none'>, number[]> = {
      title: [293.7, 329.6, 392.0, 440.0, 523.3, 440.0, 392.0, 329.6],
      council: [261.6, 293.7, 329.6, 392.0, 440.0, 392.0, 329.6, 293.7],
      battle: [196.0, 220.0, 261.6, 293.7, 329.6, 293.7, 261.6, 220.0],
      duel: [220.0, 261.6, 329.6, 392.0, 440.0, 523.3, 392.0, 261.6],
      bond: [261.6, 329.6, 392.0, 493.9, 523.3, 392.0, 329.6, 293.7],
    };
    const notes = scales[mode];
    this.synthBgmTimer = window.setInterval(() => {
      if (this.muted || this.bgmVolume <= 0.01) return;
      const ctx = this.getOrCreateContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freq = notes[this.synthStepIdx % notes.length];
      const peak = Math.max(0.01, (mode === 'battle' || mode === 'duel' ? 0.14 : 0.10) * this.bgmVolume);

      // 선율 + 5도 화음
      for (const mult of [1, 1.5]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = mode === 'battle' || mode === 'duel' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq * mult, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(mult === 1 ? peak : peak * 0.35, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + (tempo / 1000) * 0.9);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + tempo / 1000);
      }
      this.synthStepIdx += 1;
    }, tempo);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): boolean {
    this.muted = muted;
    if (this.muted) {
      this.clearFadeTimer();
      this.stopSynthBgm();
      if (this.bgmAudio) {
        this.bgmAudio.pause();
      }
    } else if (this.mode !== 'none') {
      this.playHtmlBgm(this.mode);
    }
    return this.muted;
  }

  public toggleMute(): boolean {
    return this.setMuted(!this.muted);
  }

  public setBgmVolume(vol0to1: number): number {
    this.bgmVolume = this.clampVol(vol0to1);
    if (this.bgmAudio && !this.muted) {
      const target = this.clampVol(this.bgmVolume * 0.72);
      if (target <= 0.005) {
        this.bgmAudio.volume = 0;
        this.bgmAudio.pause();
      } else {
        this.bgmAudio.volume = target;
        if (this.mode !== 'none' && this.bgmAudio.paused && this.unlocked) {
          void this.bgmAudio.play().catch(() => {});
        }
      }
    }
    return this.bgmVolume;
  }

  public getBgmVolume(): number {
    return this.bgmVolume;
  }

  public setSfxVolume(vol0to1: number): number {
    this.sfxVolume = this.clampVol(vol0to1);
    return this.sfxVolume;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public startBgm(mode: Exclude<BgmMode, 'none'>) {
    this.mode = mode;
    if (this.muted || typeof window === 'undefined') return;
    this.playHtmlBgm(mode);
  }

  /**
   * 일기토·설전·화원 담소 모달 등 임시 BGM 전환 후 닫을 때 원래 BGM으로 복귀
   */
  public pushTemporaryBgm(tempMode: Exclude<BgmMode, 'none'>) {
    this.tempStack.push(this.mode);
    this.startBgm(tempMode);
  }

  public popTemporaryBgm(fallback: BgmMode = 'council') {
    const prev = this.tempStack.pop() ?? fallback;
    if (prev === 'none') {
      this.stopBgm();
    } else {
      this.startBgm(prev);
    }
  }

  public stopBgm() {
    this.mode = 'none';
    this.clearFadeTimer();
    this.stopSynthBgm();
    if (this.bgmAudio) {
      this.bgmAudio.pause();
    }
  }

  /**
   * 환경설정 미리듣기 등 명시적 사용자 클릭에서 BGM 즉시 시험 재생
   */
  public previewBgm(mode: Exclude<BgmMode, 'none'> = 'title') {
    this.configureIosAudioSession();
    this.unlocked = true;
    this.emitUnlockChange();
    const prevMuted = this.muted;
    if (prevMuted) return;
    this.startBgm(mode);
  }

  public playSfx(kind: SfxKind) {
    if (this.muted || this.sfxVolume <= 0.01 || typeof window === 'undefined') return;
    const ctx = this.getOrCreateContext();

    // 1) 디코딩된 AudioBuffer가 있으면 0ms 지연으로 다중 동시 재생
    const buf = this.sfxBuffers.get(kind);
    if (ctx && buf) {
      try {
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        src.buffer = buf;
        gain.gain.value = this.clampVol(this.sfxVolume * 0.92);
        src.connect(gain).connect(ctx.destination);
        src.start(0);
        return;
      } catch {
        // 폴백 진행
      }
    }

    // 2) 프리로드 진행 중에는 경량 HTMLAudio 즉시 재생 + 백그라운드 디코딩 유도
    void this.preloadSfxBuffers();
    if (typeof Audio !== 'undefined') {
      try {
        const el = new Audio(SFX_URLS[kind]);
        el.volume = this.clampVol(this.sfxVolume * 0.85);
        el.setAttribute('playsinline', '');
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => this.playSynthSfxFallback(kind));
        }
        return;
      } catch {
        // 신스 폴백
      }
    }

    this.playSynthSfxFallback(kind);
  }

  public playCutinSfx(isFemale: boolean, element?: UltimateElement) {
    this.playSfx(isFemale ? 'cutin_female' : 'cutin_hero');
    if (typeof window === 'undefined' || !element) return;
    const follow: SfxKind =
      element === 'crimson_fire'
        ? 'fire'
        : element === 'frost_jade'
          ? 'ice'
          : element === 'lotus_flute'
            ? 'heal'
            : element === 'plum'
              ? 'charm'
              : 'crit';
    window.setTimeout(() => this.playSfx(follow), 320);
  }

  private playSynthSfxFallback(kind: SfxKind) {
    if (this.muted || this.sfxVolume <= 0.01) return;
    const ctx = this.getOrCreateContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const v = this.sfxVolume;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'click' || kind === 'tab') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'tab' ? 620 : 880, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
      gain.gain.setValueAtTime(Math.max(0.01, 0.16 * v), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    } else if (kind === 'coin' || kind === 'heal' || kind === 'charm' || kind === 'fanfare') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'coin' ? 1046.5 : 523.2, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'fanfare' ? 1046.5 : 880, now + 0.28);
      gain.gain.setValueAtTime(Math.max(0.01, 0.18 * v), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    } else {
      osc.type = kind === 'drum' || kind === 'cutin_hero' ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(kind === 'drum' ? 150 : kind === 'ice' ? 920 : 300, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'ice' ? 420 : 58, now + 0.28);
      gain.gain.setValueAtTime(Math.max(0.01, 0.22 * v), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    }
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }
}

export const audioEngine = new ChohanAudioEngine();
