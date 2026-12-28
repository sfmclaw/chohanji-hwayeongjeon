import React, { useEffect, useRef } from 'react';
import type { DualBondSkill, Officer } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

interface UltimateCutinOverlayProps {
  officer: Officer;
  partnerOfficer?: Officer;
  dualSkill?: DualBondSkill;
  onComplete: () => void;
}

/**
 * 단독 전신 오의 컷인 + Lv.4 천명지교 2인 여걸 양면 동시 합체 오의 컷인
 */
export const UltimateCutinOverlay: React.FC<UltimateCutinOverlayProps> = ({
  officer,
  partnerOfficer,
  dualSkill,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDual = Boolean(dualSkill && partnerOfficer);
  const ult = officer.ultimate;
  const element = dualSkill?.element ?? ult?.element;

  useEffect(() => {
    const timer = window.setTimeout(onComplete, isDual ? 2600 : 2100);
    const canvas = canvasRef.current;
    if (!canvas) return () => window.clearTimeout(timer);
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => window.clearTimeout(timer);

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const particles = Array.from({ length: isDual ? 72 : 48 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 2 + Math.random() * 5.5,
      vx: (isDual ? 5 : 3) + Math.random() * 6,
      vy: -2.5 + Math.random() * 5,
      alpha: 0.45 + Math.random() * 0.55,
    }));

    let raf = 0;
    const color =
      element === 'crimson_fire'
        ? '#ff7a3c'
        : element === 'frost_jade'
          ? '#82e4ff'
          : element === 'plum'
            ? '#f08db4'
            : '#f5d47a';

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x = (p.x + p.vx) % canvas.width;
        p.y = (p.y + p.vy + canvas.height) % canvas.height;
        ctx.fillStyle = color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = window.requestAnimationFrame(draw);
    };
    draw();

    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf);
    };
  }, [onComplete, element, isDual]);

  if (isDual && dualSkill && partnerOfficer) {
    return (
      <div className="cutin-overlay" onClick={onComplete} role="presentation">
        <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
        <div className="cutin-banner dual-cutin-banner">
          <div className="cutin-dual-heroine left">
            <FullBodyStage officer={officer} hideMist />
          </div>
          <div className="cutin-text dual-cutin-text">
            <span className="seal-stamp" style={{ fontSize: '0.9rem' }}>連環奧義</span>
            <div style={{ marginTop: 8, color: '#f5d68a', fontFamily: 'var(--font-serif)', fontSize: '0.98rem', letterSpacing: '0.12em' }}>
              {officer.name} × {partnerOfficer.name} · {dualSkill.hanja}
            </div>
            <h2>{dualSkill.name}</h2>
            <p>“{dualSkill.cutinLineA}”</p>
            <p style={{ color: '#c4edf7' }}>“{dualSkill.cutinLineB}”</p>
          </div>
          <div className="cutin-dual-heroine right">
            <FullBodyStage officer={partnerOfficer} mirrored hideMist />
          </div>
        </div>
      </div>
    );
  }

  if (!ult) return null;

  return (
    <div className="cutin-overlay" onClick={onComplete} role="presentation">
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
      <div className="cutin-banner">
        <div className="cutin-text">
          <span className="seal-stamp" style={{ fontSize: '0.88rem' }}>奧義</span>
          <div style={{ marginTop: 8, color: '#e6c97a', fontFamily: 'var(--font-serif)', fontSize: '1.05rem', letterSpacing: '0.16em' }}>
            {officer.name} · {ult.hanja}
          </div>
          <h2>{ult.name}</h2>
          <p>“{ult.cutinLine}”</p>
        </div>
        <div className="cutin-heroine">
          <FullBodyStage officer={officer} hideMist />
        </div>
      </div>
    </div>
  );
};
