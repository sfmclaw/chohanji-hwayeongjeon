import React, { useState } from 'react';
import { X, Gem } from 'lucide-react';
import { OFFICER_MAP } from '../data/officers';
import { TREASURE_MAP } from '../data/treasures';
import type { GameState } from '../types/game';

interface TreasureModalProps {
  state: GameState;
  onEquip: (officerId: string, treasureId: string) => void;
  onClose: () => void;
}

export const TreasureModal: React.FC<TreasureModalProps> = ({ state, onEquip, onClose }) => {
  const [selectedTreasureId, setSelectedTreasureId] = useState(state.ownedTreasureIds[0] ?? '');
  const treasure = TREASURE_MAP[selectedTreasureId];

  const currentOwner = Object.entries(state.equippedTreasures).find(
    ([, tid]) => tid === selectedTreasureId,
  )?.[0];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="명보물고">
      <div className="modal-shell koei-frame" style={{ maxWidth: 920 }}>
        <div className="modal-header">
          <h2><Gem size={18} /> 초한 명보물고 ({state.ownedTreasureIds.length}종 보유)</h2>
          <button type="button" className="btn-koei btn-koei-sm" onClick={onClose}>
            <X size={15} /> 닫기
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, padding: 18, overflowY: 'auto' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {state.ownedTreasureIds.map((tid) => {
              const t = TREASURE_MAP[tid];
              if (!t) return null;
              const ownerId = Object.entries(state.equippedTreasures).find(([, v]) => v === tid)?.[0];
              return (
                <button
                  key={tid}
                  type="button"
                  className={`mini-officer-row ${selectedTreasureId === tid ? 'active' : ''}`}
                  onClick={() => setSelectedTreasureId(tid)}
                >
                  <span className="seal-stamp">{t.name.slice(0, 2)}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, color: '#fff3d1' }}>
                      {t.name} <span style={{ fontSize: '0.74rem', color: '#c9a050' }}>{t.hanja}</span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#c2b296' }}>
                      {ownerId ? `장착 중: ${OFFICER_MAP[ownerId]?.name}` : '미장착'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {treasure && (
              <>
                <div className="parchment-panel bio-scroll-box">
                  <h4>{treasure.name} ({treasure.hanja})</h4>
                  <p>{treasure.description}</p>
                  <p style={{ marginTop: 8, fontWeight: 700, color: '#6b231b' }}>
                    효과: {treasure.specialEffect}
                  </p>
                </div>
                <div style={{ fontSize: '0.84rem', color: '#ebd08c', fontFamily: 'var(--font-serif)' }}>
                  하사할 무장 선택 {currentOwner ? `(현재: ${OFFICER_MAP[currentOwner]?.name})` : ''}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, maxHeight: 240, overflowY: 'auto' }}>
                  {state.recruitedIds.map((oid) => {
                    const off = OFFICER_MAP[oid];
                    if (!off) return null;
                    return (
                      <button
                        key={oid}
                        type="button"
                        className={`btn-koei btn-koei-sm ${currentOwner === oid ? 'btn-koei-primary' : ''}`}
                        onClick={() => onEquip(oid, treasure.id)}
                      >
                        {off.name}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
