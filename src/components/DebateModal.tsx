import React, { useEffect, useState } from 'react';
import { MessageSquareQuote } from 'lucide-react';
import { OFFICER_MAP } from '../data/officers';
import { audioEngine } from '../engine/audioEngine';
import { initDebate, KIND_LABEL, stepDebateRound, SUIT_LABEL } from '../engine/duelAndDebateEngine';
import { shouldPlayCutscene, type CutsceneScopeId } from '../engine/settingsEngine';
import type { DebateCardKind, DebateState, DebateSuit, OfficerProgress } from '../types/game';
import { FullBodyStage } from './FullBodyStage';
import { SpecialCutinOverlay } from './SpecialCutinOverlay';

interface DebateModalProps {
  allyId: string;
  enemyId: string;
  purpose: 'diplomacy' | 'battle' | 'prisoner';
  equippedTreasures: Record<string, string>;
  officerProgress?: Record<string, OfficerProgress>;
  cutsceneScope?: CutsceneScopeId;
  onFinish: (result: 'ally' | 'enemy' | 'draw') => void;
}

const SUIT_COLOR_CLASS: Record<DebateSuit, string> = {
  logic: 'suit-logic',
  momentum: 'suit-momentum',
  benefit: 'suit-benefit',
};

const KIND_SUB: Record<DebateCardKind, string> = {
  normal: '기본 논증',
  shout: '일갈: 강타',
  sophistry: '궤변: 상성역전',
  calm: '진정: 심리+22 회복',
};

export const DebateModal: React.FC<DebateModalProps> = ({
  allyId,
  enemyId,
  purpose,
  equippedTreasures,
  officerProgress = {},
  cutsceneScope = 'all',
  onFinish,
}) => {
  const [debate, setDebate] = useState<DebateState>(() =>
    initDebate(allyId, enemyId, purpose, equippedTreasures, Math.random, officerProgress),
  );
  const [pendingCard, setPendingCard] = useState<{ idx: number; kind: 'shout' | 'sophistry'; label: string } | null>(null);
  const ally = OFFICER_MAP[allyId];
  const enemy = OFFICER_MAP[enemyId];

  useEffect(() => {
    audioEngine.pushTemporaryBgm('duel');
    return () => {
      audioEngine.popTemporaryBgm(purpose === 'battle' ? 'battle' : 'council');
    };
  }, [purpose]);

  const executeCard = (idx: number) => {
    const next = stepDebateRound(debate, idx, equippedTreasures, Math.random, officerProgress);
    setDebate(next);
    if (next.finished) {
      audioEngine.playSfx(next.winner === 'ally' ? 'fanfare' : 'drum');
    }
  };

  const handlePlay = (idx: number) => {
    const card = debate.allyHand[idx];
    if (
      card &&
      (card.kind === 'shout' || card.kind === 'sophistry') &&
      shouldPlayCutscene('debate_special', cutsceneScope)
    ) {
      setPendingCard({ idx, kind: card.kind, label: card.label });
      return;
    }
    audioEngine.playSfx(card?.kind === 'calm' ? 'heal' : 'click');
    executeCard(idx);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="설전 무대">
      <div className="modal-shell koei-frame" style={{ maxWidth: 1080 }}>
        <div className="modal-header">
          <h2><MessageSquareQuote size={18} /> 설전(舌戰) · 제 {debate.round} / {debate.maxRounds} 합</h2>
          <span style={{ fontSize: '0.8rem', color: '#c9a050' }}>도리 &gt; 시세 &gt; 실리 &gt; 도리</span>
        </div>

        <div className="versus-guide-banner">
          📜 카드 속성을 맞춰 승리하세요! <span className="suit-chip suit-logic">도리</span> &gt;{' '}
          <span className="suit-chip suit-momentum">시세</span> &gt;{' '}
          <span className="suit-chip suit-benefit">실리</span> · 특수패: <em>일갈(강타)</em> / <em>궤변(상성역전)</em> / <em>진정(심리+22)</em>
          {debate.enemyCard && (
            <span className="enemy-prev-card-badge">
              직전 상대 패: {SUIT_LABEL[debate.enemyCard.suit].slice(0, 2)} · {KIND_LABEL[debate.enemyCard.kind]} ({debate.enemyCard.strength === 3 ? '大' : debate.enemyCard.strength === 2 ? '中' : '小'})
            </span>
          )}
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
                    className={`debate-card ${SUIT_COLOR_CLASS[card.suit]}`}
                    onClick={() => handlePlay(i)}
                  >
                    <div className="debate-card-kind">
                      {KIND_LABEL[card.kind]}
                    </div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 900, fontSize: '0.96rem', margin: '2px 0' }}>
                      {SUIT_LABEL[card.suit].slice(0, 2)} · {card.strength === 3 ? '大' : card.strength === 2 ? '中' : '小'}
                    </div>
                    <div style={{ fontSize: '0.67rem', color: '#4c3e2f', fontWeight: 600 }}>
                      {KIND_SUB[card.kind]} · 위력 {card.strength}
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

      {pendingCard && (
        <SpecialCutinOverlay
          kind="debate_special"
          officer={ally}
          title={`${pendingCard.kind === 'shout' ? '천하일갈(天下一喝)' : '현묘궤변(玄妙詭辯)'} · ${pendingCard.label}`}
          hanja={pendingCard.kind === 'shout' ? '一喝破陣' : '詭辯逆轉'}
          line={ally.lines.debateStart}
          element={pendingCard.kind === 'shout' ? 'hegemon_gold' : 'plum'}
          onComplete={() => {
            const idx = pendingCard.idx;
            setPendingCard(null);
            executeCard(idx);
          }}
        />
      )}
    </div>
  );
};

export default DebateModal;
