import React, { useState } from 'react';
import type { Officer } from '../types/game';

interface FullBodyStageProps {
  officer: Officer;
  mirrored?: boolean;
  hideMist?: boolean;
  allowAltBgToggle?: boolean;
  className?: string;
}

/**
 * 공통 전신 뷰포트 — 여성 24인은 하단 기준선 접지(object-position: bottom center) + 칠기 안개 비네팅,
 * 남성 16인은 금장 이중 유화 초상 액자로 품격 있게 렌더링.
 * iOS Safari에서 반전(scaleX)과 호흡 애니메이션(translateY)이 충돌하지 않도록 래퍼를 분리.
 */
export const FullBodyStage: React.FC<FullBodyStageProps> = ({
  officer,
  mirrored = false,
  hideMist = false,
  allowAltBgToggle = false,
  className = '',
}) => {
  const [useAltBg, setUseAltBg] = useState(false);

  return (
    <div className={`fullbody-stage ${className}`}>
      <div
        className="fullbody-aura"
        style={{ background: `radial-gradient(circle, ${officer.auraColor} 0%, transparent 72%)` }}
      />
      {allowAltBgToggle && officer.altBgUrl && (
        <button
          type="button"
          className="fullbody-toggle-btn"
          onClick={() => setUseAltBg((v) => !v)}
        >
          {useAltBg ? '투명 전신' : '화염 배경본'}
        </button>
      )}
      {officer.isFullBody && officer.fullBodyUrl ? (
        <div className={`fullbody-mirror-wrap ${mirrored ? 'is-mirrored' : ''}`}>
          <img
            src={useAltBg && officer.altBgUrl ? officer.altBgUrl : officer.fullBodyUrl}
            alt={`${officer.name} (${officer.epithet})`}
            className={`fullbody-img ${useAltBg ? 'alt-bg-mode' : ''}`}
            draggable={false}
          />
        </div>
      ) : (
        <div className="fullbody-portrait-frame">
          <img
            src={officer.bustUrl}
            alt={`${officer.name} (${officer.epithet})`}
            style={{ transform: mirrored ? 'scaleX(-1)' : undefined }}
            draggable={false}
          />
        </div>
      )}
      {!hideMist && <div className="fullbody-bottom-mist" />}
    </div>
  );
};
