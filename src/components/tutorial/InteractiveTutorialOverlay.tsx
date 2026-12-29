import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, X } from 'lucide-react';
import { OFFICER_MAP } from '../../data/officers';
import type { TutorialStepDef } from '../../engine/tutorialEngine';
import type { PlayableFactionId } from '../../types/game';
import { OfficerPortraitImg } from '../council/OfficerPortraitImg';

interface InteractiveTutorialOverlayProps {
  faction: PlayableFactionId;
  steps: TutorialStepDef[];
  stepIndex: number;
  labelPrefix: string; // 예: "군막 입문 안내" | "전장 실전 안내"
  onPrev: () => void;
  onNext: () => void;
  onSkip: () => void;
  onFinish: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6;

export const InteractiveTutorialOverlay: React.FC<InteractiveTutorialOverlayProps> = ({
  faction,
  steps,
  stepIndex,
  labelPrefix,
  onPrev,
  onNext,
  onSkip,
  onFinish,
}) => {
  const step = steps[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= steps.length - 1;
  const advisorId = faction === 'chu' ? 'fanzeng' : 'zhangliang';
  const advisor = OFFICER_MAP[advisorId];

  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [vw, setVw] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1280));
  const [vh, setVh] = useState(() => (typeof window !== 'undefined' ? window.innerHeight : 800));

  useLayoutEffect(() => {
    if (!step || typeof document === 'undefined') return;
    let rafId = 0;

    const el = document.querySelector(step.targetSelector) as HTMLElement | null;
    if (el) {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } catch {
        // 무시
      }
    }

    const measure = () => {
      setVw(window.innerWidth);
      setVh(window.innerHeight);
      const target = document.querySelector(step.targetSelector) as HTMLElement | null;
      if (!target) {
        setRect(null);
        return;
      }
      const r = target.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) {
        setRect(null);
        return;
      }
      const top = Math.max(4, r.top - PAD);
      const left = Math.max(4, r.left - PAD);
      const right = Math.min(window.innerWidth - 4, r.right + PAD);
      const bottom = Math.min(window.innerHeight - 4, r.bottom + PAD);
      setRect({
        top,
        left,
        width: Math.max(24, right - left),
        height: Math.max(24, bottom - top),
      });
    };

    measure();
    const timer1 = window.setTimeout(measure, 180);
    const timer2 = window.setTimeout(measure, 420);

    const onChange = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measure);
    };
    window.addEventListener('resize', onChange);
    window.addEventListener('scroll', onChange, true);

    return () => {
      window.clearTimeout(timer1);
      window.clearTimeout(timer2);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onChange);
      window.removeEventListener('scroll', onChange, true);
    };
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        if (isLast) onFinish();
        else onNext();
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        onPrev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFirst, isLast, onFinish, onNext, onPrev, onSkip]);

  if (!step) return null;

  // 스포트라이트 위치에 따라 코치 카드를 안전 구역(상단/하단/중앙)에 자동 배치
  const isMobile = vw < 640;
  let cardStyle: React.CSSProperties;
  if (!rect) {
    cardStyle = {
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
    };
  } else {
    const spaceBelow = vh - (rect.top + rect.height);
    const spaceAbove = rect.top;
    const placeBelow = spaceBelow >= 230 || spaceBelow >= spaceAbove;
    if (isMobile) {
      cardStyle = placeBelow
        ? { left: 10, right: 10, bottom: 12 }
        : { left: 10, right: 10, top: 12 };
    } else {
      const clampedCenterX = Math.min(vw - 245, Math.max(245, rect.left + rect.width / 2));
      cardStyle = placeBelow
        ? { left: clampedCenterX, top: Math.min(vh - 235, rect.top + rect.height + 14), transform: 'translateX(-50%)' }
        : { left: clampedCenterX, bottom: Math.min(vh - 220, vh - rect.top + 14), transform: 'translateX(-50%)' };
    }
  }

  return (
    <div className="tutorial-overlay-root" role="dialog" aria-modal="false" aria-label={`${labelPrefix} ${step.title}`}>
      {/* 4면 암막 (스포트라이트 구멍은 pointer-events: none으로 실제 버튼 클릭 허용) */}
      {rect ? (
        <>
          <div className="tut-dim" style={{ top: 0, left: 0, right: 0, height: Math.max(0, rect.top) }} />
          <div className="tut-dim" style={{ top: rect.top + rect.height, left: 0, right: 0, bottom: 0 }} />
          <div className="tut-dim" style={{ top: rect.top, left: 0, width: Math.max(0, rect.left), height: rect.height }} />
          <div className="tut-dim" style={{ top: rect.top, left: rect.left + rect.width, right: 0, height: rect.height }} />
          <div
            className="tut-spotlight-ring"
            style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
          />
        </>
      ) : (
        <div className="tut-dim" style={{ inset: 0 }} />
      )}

      {/* 코치 대화 카드 */}
      <div className="tut-coach-card koei-frame" style={cardStyle}>
        <div className="tut-coach-head">
          <div className="tut-coach-advisor">
            {advisor && (
              <OfficerPortraitImg
                src={advisor.bustUrl}
                alt={advisor.name}
                className="tut-advisor-avatar"
              />
            )}
            <div>
              <span className="tut-kicker">
                <Sparkles size={11} /> {labelPrefix} · {advisor?.name ?? '군사'}
              </span>
              <h4>{step.title}</h4>
            </div>
          </div>
          <button
            id="btn-tutorial-skip"
            type="button"
            className="tut-close-btn"
            onClick={onSkip}
            aria-label="튜토리얼 건너뛰기"
            title="건너뛰기"
          >
            <X size={15} />
          </button>
        </div>

        <p className="tut-coach-body">{step.body}</p>
        {step.tip && <div className="tut-coach-tip">💡 {step.tip}</div>}

        <div className="tut-progress-dots" aria-hidden="true">
          {steps.map((s, idx) => (
            <span
              key={s.id}
              className={`tut-dot ${idx === stepIndex ? 'active' : idx < stepIndex ? 'done' : ''}`}
            />
          ))}
        </div>

        <div className="tut-coach-actions">
          <button
            type="button"
            className="btn-koei btn-koei-sm"
            disabled={isFirst}
            onClick={onPrev}
          >
            <ChevronLeft size={14} /> 이전
          </button>
          <span className="tut-step-counter">
            {stepIndex + 1} / {steps.length}
          </span>
          <button
            id="btn-tutorial-next"
            type="button"
            className="btn-koei btn-koei-sm btn-koei-primary"
            onClick={isLast ? onFinish : onNext}
          >
            {isLast ? '튜토리얼 완료' : '다음'}
            {!isLast && <ChevronRight size={14} />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default InteractiveTutorialOverlay;
