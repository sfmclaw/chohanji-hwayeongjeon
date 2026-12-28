import React, { useEffect, useRef } from 'react';
import type { Officer } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

interface UltimateCutinOverlayProps {
  officer: Officer;
  onComplete: () => void;
}

export const UltimateCutinOverlay: React.FC<UltimateCutinOverlayProps> = ({ officer, onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ult = officer.ultimate;

  useEffect(() => {
    const timer = window.setTimeout(onComplete, 2100);
    const canvas = canvasRef.current;
    if (!canvas) return () => window.clearTimeout(timer);
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => window.clearTimeout(timer);

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const particles = Array.from({ length: 48 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 2 + Math.random() * 5,
      vx: 3 + Math.random() * 6,
      vy: -2 + Math.random() * 4,
      alpha: 0.4 + Math.random() * 0.6,
    }));

    let raf = 0;
    const color =
      ult?.element === 'crimson_fire'
        ? '#ff7a3c'
        : ult?.element === 'frost_jade'
          ? '#82e4ff'
          : ult?.element === 'plum'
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
  }, [onComplete, ult]);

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
