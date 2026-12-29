import React from 'react';
import { Coins, Handshake, MessageSquareQuote, ShieldAlert, X } from 'lucide-react';
import { FACTION_LABELS, OFFICER_MAP, UNIT_CLASS_LABELS } from '../data/officers';
import type { CaptiveRecord, GameState } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

interface PrisonerModalProps {
  captive: CaptiveRecord;
  state: GameState;
  strategistId: string;
  onStartDebate: () => void;
  onGoldGift: () => void;
  onRelease: () => void;
  onClose: () => void;
}

/**
 * 전후 포로 심문옥(俘虜 審問獄) — 1:1 전신 대면 설득·황금 예우·명예 석방 모달
 */
export const PrisonerModal: React.FC<PrisonerModalProps> = ({
  captive,
  state,
  strategistId,
  onStartDebate,
  onGoldGift,
  onRelease,
  onClose,
}) => {
  const prisoner = OFFICER_MAP[captive.officerId];
  const strategist = OFFICER_MAP[strategistId];
  if (!prisoner) return null;

  const canInstantGift = captive.resistance <= 65;
  const hasGiftGold = state.domestic.gold >= 320;
  const viaLabel =
    captive.capturedVia === 'duel'
      ? '단기접전 제압'
      : captive.capturedVia === 'persuade'
        ? '전장 회유 투항'
        : '전투 궤멸 생포';

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="포로 심문옥">
      <div className="modal-shell koei-frame" style={{ maxWidth: 960 }}>
        <div className="modal-header">
          <h2>
            <ShieldAlert size={18} /> 포로 심문옥 · {prisoner.name} ({prisoner.hanja})
          </h2>
          <button type="button" className="btn-koei btn-koei-sm" onClick={onClose}>
            <X size={15} /> 닫기
          </button>
        </div>

        <div className="prisoner-stage">
          <div className="prisoner-character">
            <FullBodyStage officer={prisoner} hideMist />
          </div>

          <div className="prisoner-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span className={`faction-badge faction-${prisoner.faction}`}>
                {FACTION_LABELS[prisoner.faction]}
              </span>
              <span style={{ fontSize: '0.78rem', color: '#ebd08c' }}>
                제{captive.capturedChapter}장 · {viaLabel}
              </span>
            </div>

            <h3 style={{ margin: '8px 0 4px', fontFamily: 'var(--font-serif)', fontSize: '1.35rem', color: '#fff3d1' }}>
              {prisoner.name} <small style={{ fontSize: '0.84rem', color: '#c9a050' }}>{prisoner.epithet}</small>
            </h3>
            <div style={{ fontSize: '0.82rem', color: '#cfc0a6', marginBottom: 8 }}>
              {UNIT_CLASS_LABELS[prisoner.unitClass]} · 통{prisoner.stats.ldr} 무{prisoner.stats.war} 지{prisoner.stats.int} 정{prisoner.stats.pol} 매{prisoner.stats.cha}
            </div>

            <div className="prisoner-resistance-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 4 }}>
                <span>항심(저항도)</span>
                <strong style={{ color: captive.resistance <= 65 ? '#7ae09b' : '#ff9b87' }}>
                  {captive.resistance} / 100
                </strong>
              </div>
              <div className="versus-bar-track">
                <div
                  style={{
                    height: '100%',
                    width: `${captive.resistance}%`,
                    background: captive.resistance <= 65
                      ? 'linear-gradient(90deg, #3ba363, #7ae09b)'
                      : 'linear-gradient(90deg, #a93226, #e86b56)',
                  }}
                />
              </div>
            </div>

            <blockquote className="prisoner-quote">
              “{captive.resistance <= 65 ? '그대의 대의와 예우가 허언은 아닌 듯하군요…' : prisoner.lines.debateStart}”
            </blockquote>

            <div className="promo-beginner-hint" style={{ marginBottom: 8 }}>
              💡 처우 팁: <strong>명분 설득</strong>(무료·지력 승부)으로 즉시 등용하거나, <strong>황금 예우</strong>로 항심을 낮추세요. 당장 필요 없다면 <strong>명예 석방</strong>으로 금화·민심·인연을 챙길 수 있습니다.
            </div>

            <div className="prisoner-actions">
              <button
                id="btn-prisoner-debate"
                type="button"
                className="btn-koei btn-koei-primary"
                onClick={onStartDebate}
              >
                <MessageSquareQuote size={15} /> 명분 설득 (설전 · 담당 {strategist?.name ?? '군사'})
              </button>
              <button
                id="btn-prisoner-gift"
                type="button"
                className="btn-koei btn-koei-jade"
                disabled={!hasGiftGold}
                onClick={onGoldGift}
              >
                <Coins size={15} /> 황금 예우 (320냥 · {canInstantGift ? '즉시 귀순 확정' : '저항도 -40'})
              </button>
              <button
                id="btn-prisoner-release"
                type="button"
                className="btn-koei"
                onClick={onRelease}
              >
                <Handshake size={15} /> 명예 석방 (금 +160냥 · 민심 +8 · 인연 +25)
              </button>
            </div>
            <div style={{ fontSize: '0.75rem', color: '#c2b296', marginTop: 6 }}>
              현재 보유 군자금: <strong style={{ color: '#ebd08c' }}>{state.domestic.gold.toLocaleString()}냥</strong>
              {prisoner.treasureId ? ' · 귀순 시 전용 명보물을 함께 지참합니다.' : ''}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PrisonerModal;
