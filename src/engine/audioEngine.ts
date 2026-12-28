/**
 * Web Audio API 기반 동양 5음계(궁·상·각·치·우) 고금·옥적·전북 합성기
 * iOS Safari 자동 재생 정책 대응: 첫 터치/클릭 시 오디오 컨텍스트 잠금 해제 + 무음 버퍼 재생
 */
class ChohanAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmTimer: number | null = null;
  private stepIdx = 0;
  private mode: 'council' | 'battle' | 'duel' | 'none' = 'none';
  private unlockBound = false;

  constructor() {
    this.bindIosUnlock();
  }

  private bindIosUnlock() {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const unlock = () => {
      if (this.muted) return;
      try {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        if (!this.ctx) this.ctx = new AC();
        const state = this.ctx.state as string;
        if (state === 'suspended' || state === 'interrupted') {
          void this.ctx.resume();
        }
        // iOS Safari 구버전/무음 전환기 호환용 무음 1샘플 버퍼 재생
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // 오디오 미지원 환경 무시
      }
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('click', unlock);
    };
    window.addEventListener('touchstart', unlock, { passive: true, once: true });
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('click', unlock, { passive: true, once: true });
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.muted) return null;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      if (!this.ctx) this.ctx = new AC();
      const state = this.ctx.state as string;
      if (state === 'suspended' || state === 'interrupted') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopBgm();
    } else if (this.mode !== 'none') {
      this.startBgm(this.mode);
    }
    return this.muted;
  }

  public startBgm(mode: 'council' | 'battle' | 'duel') {
    this.mode = mode;
    this.stopBgmTimer();
    if (this.muted || typeof window === 'undefined') return;
    const tempo = mode === 'battle' ? 460 : mode === 'duel' ? 320 : 680;
    const scales: Record<'council' | 'battle' | 'duel', number[]> = {
      council: [261.6, 293.7, 329.6, 392.0, 440.0, 392.0, 329.6, 293.7],
      battle: [196.0, 220.0, 261.6, 293.7, 329.6, 293.7, 261.6, 220.0],
      duel: [220.0, 261.6, 329.6, 392.0, 440.0, 523.3, 392.0, 261.6],
    };
    const notes = scales[mode];
    this.bgmTimer = window.setInterval(() => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freq = notes[this.stepIdx % notes.length];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = mode === 'council' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(mode === 'council' ? 0.035 : 0.045, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + (tempo / 1000) * 0.92);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + tempo / 1000);
      this.stepIdx += 1;
    }, tempo);
  }

  private stopBgmTimer() {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  public stopBgm() {
    this.stopBgmTimer();
  }

  public playSfx(kind: 'click' | 'sword' | 'fire' | 'ice' | 'heal' | 'drum') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'click') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (kind === 'sword' || kind === 'drum') {
      osc.type = kind === 'drum' ? 'sine' : 'sawtooth';
      osc.frequency.setValueAtTime(kind === 'drum' ? 140 : 280, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.24);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.27);
    } else if (kind === 'heal') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.2, now);
      osc.frequency.linearRampToValueAtTime(784.0, now + 0.3);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } else {
      osc.type = kind === 'fire' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(kind === 'fire' ? 190 : 660, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'fire' ? 75 : 320, now + 0.32);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    }
  }
}

export const audioEngine = new ChohanAudioEngine();
