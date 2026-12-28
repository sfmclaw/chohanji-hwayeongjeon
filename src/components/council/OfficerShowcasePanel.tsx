import React from 'react';
import { BookOpen, Gem, Shield, Sparkles, Sword, Zap } from 'lucide-react';
import { FACTION_LABELS } from '../../data/officers';
import {
  COURT_RANK_MAP,
  EQUIPMENT_MAP,
  getPromotedClassTitle,
  MAX_FORGE_LEVEL,
} from '../../data/progression';
import { TREASURE_MAP } from '../../data/treasures';
import {
  computeMaxTroops,
  createDefaultOfficerProgress,
  getEffectiveStats,
} from '../../engine/domesticEngine';
import type { EquipmentSlot, GameState, Officer, StatKey } from '../../types/game';
import { FullBodyStage } from '../FullBodyStage';

interface OfficerShowcasePanelProps {
  state: GameState;
  officer: Officer;
  onReplenishOfficer: (officerId: string) => void;
  onOpenCodex: (officerId: string) => void;
  onJumpToEquipSlot: (slot: EquipmentSlot) => void;
}

const STAT_META: Array<{ key: StatKey; label: string; color: string }> = [
  { key: 'ldr', label: '통솔', color: '#6bc6df' },
  { key: 'war', label: '무력', color: '#e87858' },
  { key: 'int', label: '지력', color: '#e5c16c' },
  { key: 'pol', label: '정치', color: '#78d2a5' },
  { key: 'cha', label: '매력', color: '#eb9ec2' },
];

export const OfficerShowcasePanel: React.FC<OfficerShowcasePanelProps> = ({
  state,
  officer,
  onReplenishOfficer,
  onOpenCodex,
  onJumpToEquipSlot,
}) => {
  const prog = state.officerProgress[officer.id] ?? createDefaultOfficerProgress(officer.id, state.domestic.training);
  const maxTroops = computeMaxTroops(officer.id, prog, state.domestic.training);
  const rankDef = COURT_RANK_MAP[prog.rankId];
  const classTitle = getPromotedClassTitle(officer.unitClass, prog.classTier);
  const effectiveStats = getEffectiveStats(officer.id, state.equippedTreasures, state.officerProgress);

  const wpnItem = prog.equipment.weapon ? EQUIPMENT_MAP[prog.equipment.weapon] : undefined;
  const armItem = prog.equipment.armor ? EQUIPMENT_MAP[prog.equipment.armor] : undefined;
  const mntItem = prog.equipment.mount ? EQUIPMENT_MAP[prog.equipment.mount] : undefined;
  const trId = state.equippedTreasures[officer.id];
  const trItem = trId ? TREASURE_MAP[trId] : undefined;

  const missing = Math.max(0, maxTroops - prog.troops);

  const renderStars = (lv: number) => {
    if (lv <= 0) return null;
    return (
      <span className="equip-slot-stars" aria-label={`단조 ${lv}단계`}>
        {'★'.repeat(lv)}
        {'☆'.repeat(Math.max(0, MAX_FORGE_LEVEL - lv))}
      </span>
    );
  };

  return (
    <aside className="koei-frame council-heroine-panel">
      {/* 전신/초상 무대 영역 */}
      <div className="council-heroine-stage-box">
        <FullBodyStage officer={officer} allowAltBgToggle />
        {/* 좌상단 이명 · 고유특기 금장 패지 */}
        <div className="showcase-trait-plaque">
          <span className="showcase-epithet">{officer.epithet}</span>
          <span className="showcase-trait">
            <Sparkles size={11} /> {officer.traitName}
          </span>
        </div>
        {/* 하단 출진 대사 리본 */}
        <div className="showcase-quote-ribbon">
          「{officer.lines.deploy}」
        </div>
      </div>

      {/* 하단 정밀 능력·실병력·장비 쇼케이스 */}
      <div className="council-heroine-caption">
        <div className="showcase-head-row">
          <span className={`faction-badge faction-${officer.faction}`}>
            {FACTION_LABELS[officer.faction]}
          </span>
          <span className="showcase-lv-text">
            Lv.{prog.level} ({prog.exp}/100) · ♥{state.bonds[officer.id]?.level ?? 1}
          </span>
        </div>

        <div className="showcase-name-row">
          <strong>{officer.name}</strong>
          <span className="showcase-hanja">{officer.hanja}</span>
          <span className="showcase-rank-class">
            {rankDef?.title.split(' · ')[0]} · {classTitle}
          </span>
        </div>

        {/* 실병력 게이지 */}
        <div className="showcase-troop-block">
          <div className="showcase-troop-label">
            <span>지휘 실병력</span>
            <strong style={{ color: missing > 0 ? '#ffad85' : '#85e0a3' }}>
              {prog.troops.toLocaleString()} / {maxTroops.toLocaleString()}명
            </strong>
          </div>
          <div className="camp-mini-bar">
            <div
              style={{
                width: `${Math.min(100, (prog.troops / Math.max(1, maxTroops)) * 100)}%`,
                background: prog.troops < maxTroops * 0.6 ? 'linear-gradient(90deg,#c93b2b,#f07a5f)' : 'linear-gradient(90deg,#2e8f61,#67d99b)',
              }}
            />
          </div>
        </div>

        {/* 코에이 5대 능력치 실시간 비교 바 (통·무·지·정·매) */}
        <div className="showcase-stats-grid" aria-label={`${officer.name} 5대 능력치`}>
          {STAT_META.map(({ key, label, color }) => {
            const base = officer.stats[key];
            const eff = effectiveStats[key];
            const diff = eff - base;
            return (
              <div key={key} className="showcase-stat-cell">
                <div className="showcase-stat-top">
                  <span className="showcase-stat-label">{label}</span>
                  <span className="showcase-stat-val">
                    {eff}
                    {diff > 0 && <em className="stat-diff-plus">+{diff}</em>}
                  </span>
                </div>
                <div className="showcase-stat-track">
                  <div
                    style={{
                      width: `${Math.min(100, (eff / 120) * 100)}%`,
                      background: color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* 4슬롯 시각화 장비·명보물 타일 */}
        <div className="showcase-equip-tiles">
          <button
            type="button"
            className={`equip-slot-tile ${wpnItem ? 'is-equipped' : ''}`}
            onClick={() => onJumpToEquipSlot('weapon')}
            title="무기 슬롯 — 대장간으로 이동"
          >
            <span className="equip-slot-kicker"><Sword size={11} /> 무기</span>
            <strong>{wpnItem ? wpnItem.name : '미장착'}</strong>
            {renderStars(prog.weaponForge)}
          </button>
          <button
            type="button"
            className={`equip-slot-tile ${armItem ? 'is-equipped' : ''}`}
            onClick={() => onJumpToEquipSlot('armor')}
            title="갑옷 슬롯 — 대장간으로 이동"
          >
            <span className="equip-slot-kicker"><Shield size={11} /> 갑옷</span>
            <strong>{armItem ? armItem.name : '미장착'}</strong>
            {renderStars(prog.armorForge)}
          </button>
          <button
            type="button"
            className={`equip-slot-tile ${mntItem ? 'is-equipped' : ''}`}
            onClick={() => onJumpToEquipSlot('mount')}
            title="군마 슬롯 — 대장간으로 이동"
          >
            <span className="equip-slot-kicker"><Zap size={11} /> 군마</span>
            <strong>{mntItem ? mntItem.name : '미장착'}</strong>
          </button>
          <button
            type="button"
            className={`equip-slot-tile treasure ${trItem ? 'is-equipped' : ''}`}
            onClick={() => onJumpToEquipSlot('weapon')}
            title={trItem ? `${trItem.name}: ${trItem.specialEffect}` : '보물 미하사'}
          >
            <span className="equip-slot-kicker"><Gem size={11} /> 보물</span>
            <strong>{trItem ? trItem.name : '미하사'}</strong>
          </button>
        </div>

        <div className="showcase-cta-row">
          <button
            type="button"
            className="btn-koei btn-koei-sm btn-koei-jade"
            style={{ flex: 1 }}
            disabled={prog.troops >= maxTroops}
            onClick={() => onReplenishOfficer(officer.id)}
          >
            {missing > 0 ? `병력 충원 (-${missing.toLocaleString()})` : '만병 유지중'}
          </button>
          <button
            type="button"
            className="btn-koei btn-koei-sm"
            onClick={() => onOpenCodex(officer.id)}
          >
            <BookOpen size={13} /> 열전
          </button>
        </div>
      </div>
    </aside>
  );
};
