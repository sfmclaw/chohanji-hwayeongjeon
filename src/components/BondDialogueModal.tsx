import React, { useState } from 'react';
import { X, Heart } from 'lucide-react';
import { getBondDialogueForOfficer } from '../data/dialogues';
import { OFFICER_MAP } from '../data/officers';
import type { DialogueChoice } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

interface BondDialogueModalProps {
  officerId: string;
  currentLevel: number;
  onComplete: (choice: DialogueChoice) => void;
  onClose: () => void;
}

export const BondDialogueModal: React.FC<BondDialogueModalProps> = ({
  officerId,
  currentLevel,
  onComplete,
  onClose,
}) => {
  const officer = OFFICER_MAP[officerId];
  const event = getBondDialogueForOfficer(officerId, currentLevel);
  const [picked, setPicked] = useState<DialogueChoice | null>(null);

  if (!officer) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="막사 화원 인연 회화">
      <div className="modal-shell koei-frame" style={{ maxWidth: 980 }}>
        <div className="modal-header">
          <h2>
            <Heart size={18} color="#d96b6b" />
            야간 매화 화원 · {event.sceneTitle}
          </h2>
          <button type="button" className="btn-koei btn-koei-sm" onClick={onClose}>
            <X size={15} /> 나가기
          </button>
        </div>

        <div
          className="dialogue-stage"
          style={{ backgroundImage: `url('./assets/bg/bond_garden.webp')` }}
        >
          <div className="dialogue-character-layer">
            <div style={{ width: 'min(52vw, 430px)', height: '100%' }}>
              <FullBodyStage officer={officer} hideMist />
            </div>
          </div>

          <div className="dialogue-box">
            <div className="dialogue-speaker">
              <span className="seal-stamp">絆</span>
              {officer.name} <span style={{ color: '#c2b296', fontSize: '0.8rem' }}>{officer.epithet}</span>
            </div>

            {!picked ? (
              <>
                {event.lines.map((line, i) => (
                  <p key={i} className="dialogue-text">“{line.text}”</p>
                ))}
                <div className="choice-list">
                  {event.choices.map((ch, idx) => (
                    <button
                      key={idx}
                      id={`bond-choice-${idx}`}
                      type="button"
                      className="btn-koei"
                      style={{ justifyContent: 'flex-start', textAlign: 'left', fontSize: '0.9rem' }}
                      onClick={() => setPicked(ch)}
                    >
                      {idx + 1}. {ch.label}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p className="dialogue-text">“{picked.reply}”</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <span style={{ color: '#ebd08c', fontSize: '0.88rem' }}>
                    인연도 +{picked.bondDelta}
                    {picked.moraleBonus ? ` · 치안/사기 +${picked.moraleBonus}` : ''}
                    {picked.goldBonus ? ` · 군자금 +${picked.goldBonus}냥` : ''}
                  </span>
                  <button
                    id="btn-bond-confirm"
                    type="button"
                    className="btn-koei btn-koei-primary"
                    onClick={() => onComplete(picked)}
                  >
                    대화를 마치고 정청으로
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default BondDialogueModal;
