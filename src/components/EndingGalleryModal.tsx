import React from 'react';
import { Award, RotateCcw } from 'lucide-react';
import { OFFICER_MAP } from '../data/officers';
import type { GameState } from '../types/game';

interface EndingGalleryModalProps {
  state: GameState;
  onRestart: () => void;
}

export const EndingGalleryModal: React.FC<EndingGalleryModalProps> = ({ state, onRestart }) => {
  const heroines = state.recruitedIds
    .map((id) => OFFICER_MAP[id])
    .filter((o): o is NonNullable<typeof o> => Boolean(o));

  return (
    <main
      className="council-view"
      style={{ backgroundImage: `url('./assets/bg/title_chohan.webp')` }}
    >
      <div className="council-backdrop-tint" style={{ padding: '28px 20px' }}>
        <div className="koei-frame" style={{ maxWidth: 1120, margin: '0 auto', padding: 24 }}>
          <div style={{ textAlign: 'center', marginBottom: 20 }}>
            <span className="seal-stamp" style={{ fontSize: '0.96rem', marginBottom: 8 }}>天下統一</span>
            <h1 style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', margin: '8px 0' }}>
              {state.faction === 'chu'
                ? '서초 패왕군, 해하를 넘어 천하를 평정하다'
                : '한 천명군, 사백 년 태평 제국의 문을 열다'}
            </h1>
            <p style={{ color: '#ebd08c', margin: 0 }}>
              <Award size={15} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              달성 전역 {state.clearedChapters.length}/6 · 휘하 무장 {heroines.length}인 · 후일담 화첩
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
            {heroines.map((o) => (
              <div
                key={o.id}
                className="parchment-panel"
                style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'flex-start' }}
              >
                <img
                  src={o.bustUrl}
                  alt={o.name}
                  style={{ width: 64, height: 64, borderRadius: 6, objectFit: 'cover', border: '1px solid #8a6935', flexShrink: 0 }}
                />
                <div style={{ fontSize: '0.8rem', lineHeight: 1.5 }}>
                  <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.95rem', color: '#5b1f18' }}>
                    {o.name} ({o.hanja})
                  </strong>
                  <div style={{ color: '#69573f', fontSize: '0.72rem', marginBottom: 4 }}>{o.epithet}</div>
                  <p style={{ margin: 0, color: '#2b2016' }}>{o.epilogue}</p>
                </div>
              </div>
            ))}
          </div>

          <div style={{ textAlign: 'center', marginTop: 22 }}>
            <button type="button" className="btn-koei btn-koei-primary" onClick={onRestart}>
              <RotateCcw size={15} /> 타이틀로 돌아가기
            </button>
          </div>
        </div>
      </div>
    </main>
  );
};
