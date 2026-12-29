import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Shield, Sparkles, Users, Wheat } from 'lucide-react';
import { OFFICER_MAP } from '../../data/officers';
import { getPromotedClassTitle } from '../../data/progression';
import { computeMaxTroops, createDefaultOfficerProgress } from '../../engine/domesticEngine';
import type { GameState, Officer } from '../../types/game';
import { OfficerPortraitImg } from './OfficerPortraitImg';

interface DeployFormationTabProps {
  state: GameState;
  maxSlots: number;
  recruitedOfficers: Officer[];
  deployedTroopsTotal: number;
  estTurnFood: number;
  onSelectOfficer: (officerId: string) => void;
  onToggleDeploy: (officerId: string) => void;
  onReplenishOfficer: (officerId: string) => void;
  onReplenishAll: () => void;
  onReorderDeploy: (officerId: string, dir: 'left' | 'right') => void;
  onAutoDeploy: () => void;
}

type RoleFilter = 'all' | 'front' | 'ranged' | 'support';

const FRONT_CLASSES = new Set(['cavalry', 'spearman', 'swordmaiden']);
const RANGED_CLASSES = new Set(['archer', 'pyromancer', 'mystic', 'strategist']);
const SUPPORT_CLASSES = new Set(['dancer', 'minstrel']);

const SLOT_ROLE_LABEL = [
  '1 · 본진(총대장)',
  '2 · 좌익선봉',
  '3 · 우익선봉',
  '4 · 중군기병',
  '5 · 유격전위',
  '6 · 후위책사',
  '7 · 별동예비',
  '8 · 황실근위',
];

export const DeployFormationTab: React.FC<DeployFormationTabProps> = ({
  state,
  maxSlots,
  recruitedOfficers,
  deployedTroopsTotal,
  estTurnFood,
  onSelectOfficer,
  onToggleDeploy,
  onReplenishOfficer,
  onReplenishAll,
  onReorderDeploy,
  onAutoDeploy,
}) => {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const deployedOfficers = state.deployRoster
    .map((id) => OFFICER_MAP[id])
    .filter((o): o is Officer => Boolean(o));

  const frontCount = deployedOfficers.filter((o) => FRONT_CLASSES.has(o.unitClass)).length;
  const rangedCount = deployedOfficers.filter((o) => RANGED_CLASSES.has(o.unitClass)).length;
  const supportCount = deployedOfficers.filter((o) => SUPPORT_CLASSES.has(o.unitClass)).length;
  const sustainTurns = Math.max(0, Math.floor(state.domestic.food / Math.max(1, estTurnFood)));

  const filteredList = recruitedOfficers.filter((off) => {
    if (roleFilter === 'front') return FRONT_CLASSES.has(off.unitClass);
    if (roleFilter === 'ranged') return RANGED_CLASSES.has(off.unitClass);
    if (roleFilter === 'support') return SUPPORT_CLASSES.has(off.unitClass);
    return true;
  });

  return (
    <div className="camp-section-body">
      {/* 전력 · 병참 · 병과 밸런스 진단 바 */}
      <div className="formation-diag-bar">
        <div className="diag-chip">
          <Users size={13} />
          <span>출진 <strong>{state.deployRoster.length}/{maxSlots}기</strong> · {deployedTroopsTotal.toLocaleString()}명</span>
        </div>
        <div className="diag-chip">
          <Wheat size={13} />
          <span>턴당 <strong>-{estTurnFood}석</strong> · 유지 약 <strong>{sustainTurns}턴</strong></span>
        </div>
        <div className="diag-chip">
          <Shield size={13} />
          <span>전열 {frontCount} · 원거리/책사 {rangedCount} · 지원 {supportCount}</span>
        </div>
      </div>

      {/* 상단 편성 편의 버튼 바 */}
      <div id="deploy-toolbar" className="camp-toolbar">
        <div>
          <strong style={{ color: '#ebd08c', fontFamily: 'var(--font-serif)' }}>
            출진 진용 덱 (슬롯 순서 = 전장 초기 스폰 위치)
          </strong>
          <div style={{ fontSize: '0.74rem', color: '#c2b296' }}>
            예비병 우선 소모(100명당 8냥) · 부족 시 긴급 모병(100명당 18냥)
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            id="btn-auto-deploy"
            type="button"
            className="btn-koei btn-koei-sm btn-koei-jade"
            onClick={onAutoDeploy}
          >
            <Sparkles size={13} /> 자동 정예 편성
          </button>
          <button
            id="btn-replenish-all"
            type="button"
            className="btn-koei btn-koei-sm btn-koei-primary"
            onClick={onReplenishAll}
          >
            출진 부대 일괄 완편
          </button>
        </div>
      </div>

      {/* 7슬롯(6장 8슬롯) 시각화 진용 카드 덱 */}
      <div className="vanguard-deck-grid">
        {Array.from({ length: maxSlots }).map((_, idx) => {
          const oid = state.deployRoster[idx];
          const off = oid ? OFFICER_MAP[oid] : undefined;
          if (!off) {
            return (
              <div key={`empty_${idx}`} className="vanguard-slot-card is-empty">
                <span className="slot-order-label">{SLOT_ROLE_LABEL[idx] ?? `${idx + 1} · 예비`}</span>
                <div className="slot-empty-text">빈 출진 슬롯</div>
                <small>아래 명부에서 편성</small>
              </div>
            );
          }
          const p = state.officerProgress[off.id] ?? createDefaultOfficerProgress(off.id, state.domestic.training);
          const maxT = computeMaxTroops(off.id, p, state.domestic.training);
          const missing = Math.max(0, maxT - p.troops);

          return (
            <div key={off.id} className={`vanguard-slot-card ${idx === 0 ? 'is-leader' : ''}`}>
              <div className="slot-order-label">{SLOT_ROLE_LABEL[idx] ?? `${idx + 1} · 예비`}</div>
              <button
                type="button"
                className="slot-portrait-btn"
                onClick={() => onSelectOfficer(off.id)}
              >
                <OfficerPortraitImg src={off.bustUrl} alt={off.name} />
                <div>
                  <strong>{off.name}</strong>
                  <small>Lv.{p.level} {getPromotedClassTitle(off.unitClass, p.classTier)}</small>
                </div>
              </button>
              <div className="camp-mini-bar">
                <div
                  style={{
                    width: `${Math.min(100, (p.troops / Math.max(1, maxT)) * 100)}%`,
                    background: missing > 0 ? '#e06046' : '#53c982',
                  }}
                />
              </div>
              <div className="slot-troops-text" style={{ color: missing > 0 ? '#ffab8c' : '#9ae6b4' }}>
                {p.troops.toLocaleString()}/{maxT.toLocaleString()}명
              </div>
              <div className="slot-actions-row">
                <button
                  type="button"
                  className="slot-mini-btn"
                  disabled={idx === 0}
                  onClick={() => onReorderDeploy(off.id, 'left')}
                  aria-label={`${off.name} 앞으로 이동`}
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  className="slot-mini-btn"
                  disabled={idx >= state.deployRoster.length - 1}
                  onClick={() => onReorderDeploy(off.id, 'right')}
                  aria-label={`${off.name} 뒤로 이동`}
                >
                  <ChevronRight size={13} />
                </button>
                {missing > 0 && (
                  <button
                    type="button"
                    className="slot-mini-btn fill"
                    onClick={() => onReplenishOfficer(off.id)}
                  >
                    충원
                  </button>
                )}
                <button
                  type="button"
                  className="slot-mini-btn out"
                  onClick={() => onToggleDeploy(off.id)}
                >
                  제외
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 병종 필터 + 전체 무장 편성 명단 */}
      <div className="role-filter-row">
        {([
          ['all', '전체'],
          ['front', '전열(기·창·검)'],
          ['ranged', '원거리·책사'],
          ['support', '지원·무희'],
        ] as Array<[RoleFilter, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`filter-chip ${roleFilter === id ? 'active' : ''}`}
            onClick={() => setRoleFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="camp-card-list">
        {filteredList.map((off) => {
          const p = state.officerProgress[off.id] ?? createDefaultOfficerProgress(off.id, state.domestic.training);
          const maxT = computeMaxTroops(off.id, p, state.domestic.training);
          const deployed = state.deployRoster.includes(off.id);
          const missing = Math.max(0, maxT - p.troops);
          return (
            <div key={off.id} className={`camp-item-row ${deployed ? 'is-deployed' : ''}`}>
              <OfficerPortraitImg src={off.bustUrl} alt={off.name} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1' }}>{off.name}</strong>
                  <span style={{ fontSize: '0.72rem', color: '#ebd08c' }}>
                    Lv.{p.level} {getPromotedClassTitle(off.unitClass, p.classTier)}
                  </span>
                  {deployed && <span className="deploy-pill">출진</span>}
                </div>
                <div style={{ fontSize: '0.74rem', color: missing > 0 ? '#ffab8c' : '#85e0a3' }}>
                  병력 {p.troops.toLocaleString()} / {maxT.toLocaleString()}명
                  {missing > 0 ? ` (손실 -${missing.toLocaleString()})` : ' (만병)'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {missing > 0 && (
                  <button
                    type="button"
                    className="btn-koei btn-koei-sm btn-koei-jade"
                    onClick={() => onReplenishOfficer(off.id)}
                  >
                    충원
                  </button>
                )}
                <button
                  type="button"
                  className={`btn-koei btn-koei-sm ${deployed ? 'btn-koei-primary' : ''}`}
                  onClick={() => onToggleDeploy(off.id)}
                >
                  {deployed ? '제외' : '편성'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
