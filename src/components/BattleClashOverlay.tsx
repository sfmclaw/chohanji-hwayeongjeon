import React, { useEffect, useState } from 'react';
import { FastForward, Swords } from 'lucide-react';
import { ANGLE_LABEL } from '../engine/tacticalEngine';
import type { AttackAngleRelation, Officer } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

interface BattleClashOverlayProps {
  attacker: Officer;
  defender: Officer;
  attackerSide: 'ally' | 'enemy';
  attackerTroopsBefore: number;
  defenderTroopsBefore: number;
  damage: number;
  counterDamage: number;
  angle: AttackAngleRelation;
  isCritical: boolean;
  fastCombat: boolean;
  onToggleFastCombat: () => void;
  onComplete: () => void;
}

/**
 * 코에이 『삼국지 조조전 · 11』 스타일 2.5D 부대 격돌 디오라마 & 좌우 전신 컷인 오버레이
 */
export const BattleClashOverlay: React.FC<BattleClashOverlayProps> = ({
  attacker,
  defender,
  attackerSide,
  attackerTroopsBefore,
  defenderTroopsBefore,
  damage,
  counterDamage,
  angle,
  isCritical,
  fastCombat,
  onToggleFastCombat,
  onComplete,
}) => {
  const [impacted, setImpacted] = useState(false);

  useEffect(() => {
    const impactMs = fastCombat ? 140 : 480;
    const endMs = fastCombat ? 550 : 1450;
    const t1 = window.setTimeout(() => setImpacted(true), impactMs);
    const t2 = window.setTimeout(onComplete, endMs);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [fastCombat, onComplete]);

  const defAfter = Math.max(0, defenderTroopsBefore - damage);
  const atkAfter = Math.max(0, attackerTroopsBefore - counterDamage);

  return (
    <div
      className="clash-overlay"
      onClick={onComplete}
      role="presentation"
      aria-label="부대 격돌 연출"
    >
      <div className="clash-stage koei-frame" onClick={(e) => e.stopPropagation()}>
        <div className="clash-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="seal-stamp"><Swords size={13} /></span>
            <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', fontSize: '0.96rem' }}>
              {ANGLE_LABEL[angle]} {angle === 'back' ? '(1.35× · 반격 봉쇄)' : angle === 'flank' ? '(1.20×)' : ''}
            </strong>
            {isCritical && (
              <span className="clash-crit-badge">치명타 일격!</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className={`btn-koei btn-koei-sm ${fastCombat ? 'btn-koei-primary' : ''}`}
              onClick={onToggleFastCombat}
            >
              <FastForward size={13} /> 빠른 전투 {fastCombat ? 'ON' : 'OFF'}
            </button>
            <button type="button" className="btn-koei btn-koei-sm" onClick={onComplete}>
              생략
            </button>
          </div>
        </div>

        <div
          className="clash-arena"
          style={{
            backgroundImage: `radial-gradient(ellipse at 50% 60%, rgba(201, 140, 62, 0.24), transparent 65%), url('./assets/bg/duel_arena.webp')`,
            backgroundPosition: 'center',
            backgroundSize: 'cover',
          }}
        >
          {/* 공격자 전신 */}
          <div className={`clash-fighter left ${attackerSide === 'ally' ? 'side-ally' : 'side-enemy'} ${impacted ? 'lunged' : ''}`}>
            <FullBodyStage officer={attacker} hideMist />
            <div className="clash-fighter-meta">
              <div className="clash-name">{attacker.name}</div>
              <div className="clash-troops">
                {attackerTroopsBefore.toLocaleString()} →{' '}
                <strong style={{ color: counterDamage > 0 ? '#ff9d8c' : '#ebd08c' }}>
                  {impacted ? atkAfter.toLocaleString() : attackerTroopsBefore.toLocaleString()}명
                </strong>
              </div>
              <div className="clash-quote">“{attacker.lines.attack}”</div>
            </div>
          </div>

          {/* 중앙 2.5D 병사 격돌 디오라마 */}
          <div className="clash-center-diorama">
            <div className={`clash-squad left-squad ${impacted ? 'collide' : ''}`}>
              <span className="clash-banner">{attackerSide === 'ally' ? '楚/漢' : '敵'}</span>
              <div className="clash-soldiers">
                <i /><i /><i /><i /><i />
              </div>
            </div>
            <div className={`clash-spark ${impacted ? 'active' : ''}`}>
              <span className="clash-dmg-pop">-{damage.toLocaleString()}명</span>
              {counterDamage > 0 && (
                <span className="clash-counter-pop">반격 -{counterDamage.toLocaleString()}</span>
              )}
            </div>
            <div className={`clash-squad right-squad ${impacted ? 'hit' : ''}`}>
              <span className="clash-banner enemy">{attackerSide === 'ally' ? '敵' : '我'}</span>
              <div className="clash-soldiers">
                <i /><i /><i /><i /><i />
              </div>
            </div>
          </div>

          {/* 방어자 전신 */}
          <div className={`clash-fighter right ${attackerSide === 'ally' ? 'side-enemy' : 'side-ally'} ${impacted ? 'recoiled' : ''}`}>
            <FullBodyStage officer={defender} mirrored hideMist />
            <div className="clash-fighter-meta right-align">
              <div className="clash-name">{defender.name}</div>
              <div className="clash-troops">
                {defenderTroopsBefore.toLocaleString()} →{' '}
                <strong style={{ color: impacted ? '#ff806d' : '#ebd08c' }}>
                  {impacted ? defAfter.toLocaleString() : defenderTroopsBefore.toLocaleString()}명
                </strong>
              </div>
              {defAfter <= 0 && impacted && (
                <div className="clash-rout-badge">부대 궤멸!</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
