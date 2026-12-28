import React, { useState } from 'react';
import { MessageSquareQuote } from 'lucide-react';
import { OFFICER_MAP } from '../data/officers';
import { audioEngine } from '../engine/audioEngine';
import { initDebate, KIND_LABEL, stepDebateRound, SUIT_LABEL } from '../engine/duelAndDebateEngine';
import type { DebateState } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

interface DebateModalProps {
  allyId: string;
  enemyId: string;
  purpose: 'diplomacy' | 'battle' | 'prisoner';
  equippedTreasures: Record<string, string>;
  onFinish: (result: 'ally' | 'enemy' | 'draw') => void;
}

export const DebateModal: React.FC<DebateModalProps> = ({
  allyId,
  enemyId,
  purpose,
  equippedTreasures,
  onFinish,
}) => {
  const [debate, setDebate] = useState<DebateState>(() =>
    initDebate(allyId, enemyId, purpose, equippedTreasures),
  );
  const ally = OFFICER_MAP[allyId];
  const enemy = OFFICER_MAP[enemyId];

  const handlePlay = (idx: number) => {
    audioEngine.playSfx('click');
    setDebate((prev) => stepDebateRound(prev, idx, equippedTreasures));
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="설전 무대">
      <div className="modal-shell koei-frame" style={{ maxWidth: 1080 }}>
        <div className="modal-header">
          <h2><MessageSquareQuote size={18} /> 설전(舌戰) · 제 {debate.round} / {debate.maxRounds} 합</h2>
          <span style={{ fontSize: '0.8rem', color: '#c9a050' }}>도리 &gt; 시세 &gt; 실리 &gt; 도리</span>
        </div>

        <div
          className="versus-stage"
          style={{ backgroundImage: `url('./assets/bg/debate_pavilion.webp')` }}
        >
          <div className="versus-tint" />

          <div className="versus-hud">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-serif)', fontSize: '0.9rem' }}>
                <strong>{ally.name} (지력 {ally.stats.int})</strong>
                <span>심리 {debate.allyMental}/{debate.allyMaxMental}</span>
              </div>
              <div className="versus-bar-track">
                <div className="versus-bar-fill-ally" style={{ width: `${(debate.allyMental / debate.allyMaxMental) * 100}%` }} />
              </div>
            </div>
            <span className="seal-stamp" style={{ fontSize: '1rem', padding: '4px 10px' }}>舌</span>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-serif)', fontSize: '0.9rem' }}>
                <span>심리 {debate.enemyMental}/{debate.enemyMaxMental}</span>
                <strong>{enemy.name} (지력 {enemy.stats.int})</strong>
              </div>
              <div className="versus-bar-track">
                <div className="versus-bar-fill-enemy" style={{ width: `${(debate.enemyMental / debate.enemyMaxMental) * 100}%` }} />
              </div>
            </div>
          </div>

          <div className="versus-fighters">
            <div className="versus-fighter-slot">
              <FullBodyStage officer={ally} hideMist />
            </div>
            <div className="versus-fighter-slot">
              <FullBodyStage officer={enemy} mirrored hideMist />
            </div>
          </div>

          <div className="versus-console">
            <div className="battle-log-box" style={{ marginTop: 0, maxHeight: 96 }}>
              {debate.log.slice(-4).map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </div>
            {!debate.finished ? (
              <div className="debate-hand">
                {debate.allyHand.map((card, i) => (
                  <button
                    key={card.id}
                    id={`debate-card-${i}`}
                    type="button"
                    className="debate-card"
                    onClick={() => handlePlay(i)}
                  >
                    <div style={{ fontSize: '0.72rem', color: '#6b231b', fontWeight: 700 }}>
                      {KIND_LABEL[card.kind]}
                    </div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 900, fontSize: '0.96rem', margin: '3px 0' }}>
                      {SUIT_LABEL[card.suit].slice(0, 2)} · {card.strength === 3 ? '大' : card.strength === 2 ? '中' : '小'}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: '#574837' }}>
                      위력 {card.strength}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
                <button
                  id="btn-debate-finish"
                  type="button"
                  className="btn-koei btn-koei-primary"
                  onClick={() => onFinish(debate.winner ?? 'draw')}
                >
                  설전 결과 확정 ({debate.winner === 'ally' ? '논파 성공!' : debate.winner === 'enemy' ? '논파 실패' : '무승부'})
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
