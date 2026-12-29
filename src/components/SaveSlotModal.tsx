import React, { useState } from 'react';
import { FolderOpen, Save, Trash2, X, Zap } from 'lucide-react';
import { getStageByChapter } from '../data/campaigns';
import type { BattleCheckpointData } from '../engine/battleCheckpointEngine';
import { deleteSave, listSaves, saveGame, type SaveSlotId } from '../engine/saveEngine';
import type { GameState } from '../types/game';

interface SaveSlotModalProps {
  currentState?: GameState;
  battleCheckpoint?: BattleCheckpointData | null;
  onResumeCheckpoint?: () => void;
  onLoad: (state: GameState) => void;
  onClose: () => void;
}

const SLOTS: Array<{ id: SaveSlotId; label: string }> = [
  { id: 'auto', label: '자동 저장' },
  { id: 'slot1', label: '기록첩 1' },
  { id: 'slot2', label: '기록첩 2' },
  { id: 'slot3', label: '기록첩 3' },
];

export const SaveSlotModal: React.FC<SaveSlotModalProps> = ({
  currentState,
  battleCheckpoint,
  onResumeCheckpoint,
  onLoad,
  onClose,
}) => {
  const [, setTick] = useState(0);
  const saves = listSaves();

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="기록첩 저장 및 불러오기">
      <div className="modal-shell koei-frame" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <h2><Save size={18} /> 기록첩 저장 · 불러오기</h2>
          <button type="button" className="btn-koei btn-koei-sm" onClick={onClose}>
            <X size={15} /> 닫기
          </button>
        </div>

        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {battleCheckpoint && onResumeCheckpoint && (
            <div className="checkpoint-resume-card">
              <div>
                <strong style={{ fontFamily: 'var(--font-serif)', color: '#a8f0c8' }}>
                  <Zap size={13} style={{ verticalAlign: 'middle' }} /> 진행 중 전장 자동 체크포인트
                </strong>
                <div style={{ fontSize: '0.78rem', color: '#d6eee0', marginTop: 2 }}>
                  {getStageByChapter(battleCheckpoint.stageChapter).title} · 제 {battleCheckpoint.current.turn}턴 · 되감기 {battleCheckpoint.rewindsLeft}회 ({battleCheckpoint.savedAt})
                </div>
              </div>
              <button
                id="btn-resume-checkpoint-modal"
                type="button"
                className="btn-koei btn-koei-sm btn-koei-jade"
                onClick={onResumeCheckpoint}
              >
                즉시 복구
              </button>
            </div>
          )}

          {SLOTS.map(({ id, label }) => {
            const meta = saves.find((s) => s.slotId === id);
            return (
              <div
                key={id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 6,
                  border: '1px solid var(--gold-line)',
                  background: 'rgba(18, 13, 10, 0.9)',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <strong style={{ fontFamily: 'var(--font-serif)', color: '#ebd08c' }}>{label}</strong>
                  {meta ? (
                    <div style={{ fontSize: '0.8rem', color: '#cfc0a6', marginTop: 2 }}>
                      {meta.faction === 'chu' ? '서초' : '한'} · {meta.chapterTitle} · 무장 {meta.recruitedCount}인 ({meta.savedAt})
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.8rem', color: '#7a6c58', marginTop: 2 }}>비어 있음</div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  {currentState && id !== 'auto' && (
                    <button
                      type="button"
                      className="btn-koei btn-koei-sm btn-koei-primary"
                      onClick={() => {
                        saveGame(id, currentState);
                        setTick((t) => t + 1);
                      }}
                    >
                      <Save size={13} /> 저장
                    </button>
                  )}
                  {meta && (
                    <>
                      <button
                        type="button"
                        className="btn-koei btn-koei-sm btn-koei-jade"
                        onClick={() => onLoad(meta.state)}
                      >
                        <FolderOpen size={13} /> 불러오기
                      </button>
                      <button
                        type="button"
                        className="btn-koei btn-koei-sm"
                        onClick={() => {
                          deleteSave(id);
                          setTick((t) => t + 1);
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default SaveSlotModal;
