import React, { useEffect, useRef, useState } from 'react';
import { FastForward, Sparkles } from 'lucide-react';
import { audioEngine } from '../engine/audioEngine';
import type { CutsceneKind, DualBondSkill, Officer, UltimateElement } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

export interface SpecialCutinPayload {
  kind: CutsceneKind;
  officer: Officer;
  partnerOfficer?: Officer;
  dualSkill?: DualBondSkill;
  title?: string;
  hanja?: string;
  line?: string;
  element?: UltimateElement;
  videoUrl?: string;
}

interface SpecialCutinOverlayProps extends SpecialCutinPayload {
  onComplete: () => void;
}

const SEAL_BY_KIND: Record<CutsceneKind, string> = {
  ultimate: '花影奧義',
  dual: '連環奧義',
  stratagem: '花影奇策',
  duel_arcane: '祕技無雙',
  debate_special: '傾國舌戰',
  critical: '絶景一閃',
};

const DURATION_BY_KIND: Record<CutsceneKind, number> = {
  ultimate: 2550,
  dual: 2950,
  stratagem: 1950,
  duel_arcane: 2150,
  debate_special: 1950,
  critical: 1650,
};

export function resolveCutsceneVideoUrl(
  element?: UltimateElement,
  kind?: CutsceneKind,
  customUrl?: string,
): string {
  if (customUrl) return customUrl;
  if (kind === 'dual') return './assets/cutscenes/cutscene_dual_bond.mp4';
  if (element === 'crimson_fire') return './assets/cutscenes/cutscene_crimson_fire.mp4';
  if (element === 'frost_jade') return './assets/cutscenes/cutscene_frost_jade.mp4';
  if (element === 'azure_blade') return './assets/cutscenes/cutscene_azure_blade.mp4';
  if (element === 'hegemon_gold') return './assets/cutscenes/cutscene_hegemon_gold.mp4';
  return './assets/cutscenes/cutscene_plum.mp4';
}

/**
 * 《초한지 화영전》 v2.5.0 시네마틱 영상 · 여성 장수 매력 극대화 3단 특수 행동 컷신
 * - 1막: 대각선 금장 클로즈업 슬래시(눈빛·상반신 고해상도 플래시인 + 이명 배지)
 * - 2막: 시네마틱 MP4 영상 배경/블렌드 레이어 + 전신 수직 스윕 패닝 + 오라 후광
 * - 3막: 주인 낙인(朱印) 슬램 + 금박 서예 기술명 + 대사 + 여걸/영웅 전용 사운드 싱크
 */
export const SpecialCutinOverlay: React.FC<SpecialCutinOverlayProps> = ({
  kind,
  officer,
  partnerOfficer,
  dualSkill,
  title,
  hanja,
  line,
  element,
  videoUrl,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const doneRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const [videoFailed, setVideoFailed] = useState(false);

  const finishOnce = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onCompleteRef.current();
  };

  const isDual = kind === 'dual' && Boolean(dualSkill && partnerOfficer);
  const isFemale = officer.gender === 'female';
  const ult = officer.ultimate;
  const resolvedElement: UltimateElement =
    element ?? dualSkill?.element ?? ult?.element ?? (isFemale ? 'plum' : 'hegemon_gold');
  const resolvedVideoUrl = resolveCutsceneVideoUrl(
    resolvedElement,
    isDual ? 'dual' : kind,
    videoUrl ?? ult?.cutsceneVideoUrl ?? officer.cutsceneVideoUrl,
  );
  const resolvedTitle = title ?? (isDual ? dualSkill?.name : ult?.name) ?? `${officer.name}의 일격`;
  const resolvedHanja = hanja ?? (isDual ? dualSkill?.hanja : ult?.hanja) ?? officer.hanja;
  const resolvedLine =
    line ??
    (isDual ? dualSkill?.cutinLineA : ult?.cutinLine) ??
    officer.lines.attack;
  const sealLabel = isFemale || isDual ? SEAL_BY_KIND[kind] : kind === 'ultimate' ? '無雙奧義' : SEAL_BY_KIND[kind];
  const durationMs = DURATION_BY_KIND[kind] ?? 2100;

  useEffect(() => {
    audioEngine.playCutinSfx(isFemale || Boolean(partnerOfficer?.gender === 'female'), resolvedElement);
    const timer = window.setTimeout(finishOnce, durationMs);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        finishOnce();
      }
    };
    window.addEventListener('keydown', onKey);

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('keydown', onKey);
      };
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('keydown', onKey);
      };
    }

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const isPetal = resolvedElement === 'plum' || resolvedElement === 'lotus_flute' || resolvedElement === 'frost_jade' || isFemale;
    const pColor =
      resolvedElement === 'crimson_fire'
        ? '#ff8648'
        : resolvedElement === 'frost_jade'
          ? '#9ef0ff'
          : resolvedElement === 'plum'
            ? '#ff9ec8'
            : resolvedElement === 'lotus_flute'
              ? '#b4ffd8'
              : '#ffe082';

    const count = isDual ? 84 : isFemale ? 64 : 46;
    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 3 + Math.random() * (isPetal ? 7.5 : 4.5),
      vx: (isDual ? 4.2 : 2.6) + Math.random() * 5.2,
      vy: (resolvedElement === 'crimson_fire' ? -4.5 : -1.5) + Math.random() * 3.8,
      ang: Math.random() * Math.PI * 2,
      spin: -0.08 + Math.random() * 0.16,
      alpha: 0.45 + Math.random() * 0.52,
    }));

    let raf = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x = (p.x + p.vx + canvas.width) % canvas.width;
        p.y = (p.y + p.vy + canvas.height) % canvas.height;
        p.ang += p.spin;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.ang);
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = pColor;
        if (isPetal) {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r * 1.45, p.r * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      raf = window.requestAnimationFrame(draw);
    };
    draw();

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      window.cancelAnimationFrame(raf);
    };
  }, [durationMs, isDual, isFemale, partnerOfficer?.gender, resolvedElement]);

  return (
    <div
      className={`cutin-overlay kind-${kind} ${isFemale ? 'is-female-cutin' : 'is-hero-cutin'}`}
      data-element={resolvedElement}
      onClick={finishOnce}
      role="dialog"
      aria-modal="true"
      aria-label={`${officer.name} ${resolvedTitle} 컷신`}
    >
      {/* 시네마틱 MP4 영상 배경 레이어 */}
      {!videoFailed && (
        <video
          className="cutin-video-layer"
          src={resolvedVideoUrl}
          autoPlay
          muted
          playsInline
          loop
          preload="auto"
          onError={() => setVideoFailed(true)}
        />
      )}

      {/* 전경 파티클(도화/불티/빙화/금박) */}
      <canvas ref={canvasRef} className="cutin-fx-canvas" />

      {/* 우측 상단 즉시 스킵 버튼 */}
      <button
        id="btn-skip-cutin"
        type="button"
        className="cutin-skip-pill"
        onClick={(e) => {
          e.stopPropagation();
          finishOnce();
        }}
      >
        <FastForward size={13} /> 건너뛰기
      </button>

      {isDual && dualSkill && partnerOfficer ? (
        <div className="cutin-banner dual-cutin-banner">
          <div className="cutin-dual-heroine left">
            <FullBodyStage officer={officer} hideMist />
          </div>
          <div className="cutin-text dual-cutin-text">
            <span className="seal-stamp cutin-seal-slam">{sealLabel}</span>
            <div className="cutin-subline">
              {officer.name} × {partnerOfficer.name} · {resolvedHanja}
            </div>
            <h2>{resolvedTitle}</h2>
            <p>“{dualSkill.cutinLineA}”</p>
            <p style={{ color: '#c4edf7' }}>“{dualSkill.cutinLineB}”</p>
          </div>
          <div className="cutin-dual-heroine right">
            <FullBodyStage officer={partnerOfficer} mirrored hideMist />
          </div>
        </div>
      ) : (
        <div className={`cutin-banner ${isFemale ? 'glamour-banner' : ''}`}>
          {/* 여성 장수 매력 극대화 1막: 대각선 눈빛·상반신 클로즈업 슬래시 패널 */}
          {isFemale && (
            <div className="cutin-glamour-closeup" style={{ ['--aura-col' as string]: officer.auraColor }}>
              <img
                src={officer.altBgUrl ?? officer.fullBodyUrl ?? officer.bustUrl}
                alt={`${officer.name} 클로즈업`}
              />
              <span className="cutin-epithet-chip">
                <Sparkles size={11} /> {officer.epithet}
              </span>
            </div>
          )}

          {/* 텍스트·주인 낙인 영역 */}
          <div className="cutin-text">
            <span className="seal-stamp cutin-seal-slam">{sealLabel}</span>
            <div className="cutin-subline">
              {officer.name} · {resolvedHanja}
            </div>
            <h2>{resolvedTitle}</h2>
            <p>“{resolvedLine}”</p>
          </div>

          {/* 2막: 전신 수직 스윕 & 오라 림라이트 */}
          <div
            className={`cutin-heroine cutin-heroine-stage ${isFemale ? 'is-female' : ''}`}
            style={{ ['--aura-col' as string]: officer.auraColor }}
          >
            <div className="cutin-aura-ring" />
            <FullBodyStage officer={officer} hideMist />
          </div>
        </div>
      )}
    </div>
  );
};

export default SpecialCutinOverlay;
