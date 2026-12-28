import React, { useState } from 'react';
import {
  Anvil,
  Award,
  BookOpen,
  Coins,
  Gem,
  Handshake,
  Heart,
  Map,
  MessageCircle,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Users,
  Wheat,
} from 'lucide-react';
import { CAMPAIGN_STAGES, getStageByChapter } from '../data/campaigns';
import { FACTION_LABELS, OFFICER_MAP } from '../data/officers';
import {
  BLACKSMITH_ITEMS,
  CLASS_PROMOTION_COSTS,
  CLASS_PROMOTION_TREE,
  CONSUMABLE_DEFS,
  COURT_RANK_MAP,
  COURT_RANKS,
  DUAL_BOND_SKILLS,
  EQUIPMENT_MAP,
  FORGE_COSTS,
  getNextCourtRank,
  getPromotedClassTitle,
  MAX_FORGE_LEVEL,
} from '../data/progression';
import { TREASURE_MAP } from '../data/treasures';
import {
  BOND_LEVEL_LABELS,
  computeMaxTroops,
  createDefaultOfficerProgress,
  type DomesticCommandId,
} from '../engine/domesticEngine';
import type { ConsumableId, EquipmentSlot, GameState } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

export type CampTabId = 'overview' | 'deploy' | 'blacksmith' | 'promotion' | 'prison' | 'bond';

interface CouncilViewProps {
  state: GameState;
  onRunDomestic: (cmd: DomesticCommandId, officerId: string) => void;
  onOpenBond: (officerId: string) => void;
  onOpenDiplomacy: () => void;
  onOpenCodex: (officerId?: string) => void;
  onStartBattle: (chapterOverride?: number) => void;
  onToggleDeploy: (officerId: string) => void;
  onReplenishOfficer: (officerId: string) => void;
  onReplenishAll: () => void;
  onBuyEquipment: (itemId: string) => void;
  onEquipBlacksmith: (officerId: string, itemId: string) => void;
  onForgeEquipment: (officerId: string, slot: 'weapon' | 'armor') => void;
  onBuyConsumable: (id: ConsumableId) => void;
  onEquipTreasure: (officerId: string, treasureId: string) => void;
  onPromoteRank: (officerId: string) => void;
  onPromoteClass: (officerId: string) => void;
  onSwearDual: (dualSkillId: string) => void;
  onOpenPrisoner: (officerId: string) => void;
}

export const CouncilView: React.FC<CouncilViewProps> = ({
  state,
  onRunDomestic,
  onOpenBond,
  onOpenDiplomacy,
  onOpenCodex,
  onStartBattle,
  onToggleDeploy,
  onReplenishOfficer,
  onReplenishAll,
  onBuyEquipment,
  onEquipBlacksmith,
  onForgeEquipment,
  onBuyConsumable,
  onEquipTreasure,
  onPromoteRank,
  onPromoteClass,
  onSwearDual,
  onOpenPrisoner,
}) => {
  const defaultAdjutant = state.faction === 'chu' ? 'yuji' : 'lvzhi';
  const [selectedOfficerId, setSelectedOfficerId] = useState(defaultAdjutant);
  const [activeTab, setActiveTab] = useState<CampTabId>('overview');
  const [shopSlot, setShopSlot] = useState<EquipmentSlot>('weapon');

  const stage = getStageByChapter(state.chapter);
  const maxSlots = stage.maxDeploySlots ?? 7;
  const adjutant = OFFICER_MAP[selectedOfficerId] ?? OFFICER_MAP[defaultAdjutant];
  const prog = state.officerProgress[adjutant.id] ?? createDefaultOfficerProgress(adjutant.id, state.domestic.training);
  const maxTroops = computeMaxTroops(adjutant.id, prog, state.domestic.training);
  const rankDef = COURT_RANK_MAP[prog.rankId];
  const nextRank = getNextCourtRank(prog.rankId);
  const classTitle = getPromotedClassTitle(adjutant.unitClass, prog.classTier);
  const classTree = CLASS_PROMOTION_TREE[adjutant.unitClass];

  const diploTarget = OFFICER_MAP[stage.diplomacyTargetId];
  const diploAlreadyDone = state.diplomacyDoneChapter.includes(state.chapter);
  const alreadyRecruitedTarget = state.recruitedIds.includes(stage.diplomacyTargetId);

  const recruitedOfficers = state.recruitedIds
    .map((id) => OFFICER_MAP[id])
    .filter((o): o is NonNullable<typeof o> => Boolean(o))
    .sort((a, b) => {
      const aDep = Number(state.deployRoster.includes(a.id));
      const bDep = Number(state.deployRoster.includes(b.id));
      if (aDep !== bDep) return bDep - aDep;
      return Number(b.isFullBody) - Number(a.isFullBody);
    });

  const deployedTroopsTotal = state.deployRoster.reduce((sum, oid) => {
    const p = state.officerProgress[oid];
    return sum + (p?.troops ?? 3500);
  }, 0);

  const wpnItem = prog.equipment.weapon ? EQUIPMENT_MAP[prog.equipment.weapon] : undefined;
  const armItem = prog.equipment.armor ? EQUIPMENT_MAP[prog.equipment.armor] : undefined;
  const mntItem = prog.equipment.mount ? EQUIPMENT_MAP[prog.equipment.mount] : undefined;
  const trId = state.equippedTreasures[adjutant.id];
  const trItem = trId ? TREASURE_MAP[trId] : undefined;

  const tabs: Array<{ id: CampTabId; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: '내정·형세', icon: <Map size={14} /> },
    { id: 'deploy', label: '편성·충원', icon: <Users size={14} /> },
    { id: 'blacksmith', label: '대장간·군수', icon: <Anvil size={14} /> },
    { id: 'promotion', label: '관직·전직', icon: <Award size={14} /> },
    { id: 'prison', label: '포로 심문옥', icon: <ShieldAlert size={14} />, badge: state.captives.length || undefined },
    { id: 'bond', label: '화원·합체오의', icon: <Heart size={14} /> },
  ];

  return (
    <main
      className="council-view"
      style={{ backgroundImage: `url('./assets/bg/council_hall.webp')` }}
    >
      <div className="council-backdrop-tint">
        {/* 상단 국력 지표 6종 */}
        <div className="stats-strip">
          <div className="metric-box">
            <span className="metric-label"><Coins size={12} /> 군자금</span>
            <span className="metric-val">{state.domestic.gold.toLocaleString()}냥</span>
          </div>
          <div className="metric-box">
            <span className="metric-label"><Wheat size={12} /> 행군 군량</span>
            <span className="metric-val">{state.domestic.food.toLocaleString()}석</span>
          </div>
          <div className="metric-box">
            <span className="metric-label"><Users size={12} /> 예비 병력</span>
            <span className="metric-val">{state.domestic.reserveTroops.toLocaleString()}명</span>
          </div>
          <div className="metric-box">
            <span className="metric-label"><Shield size={12} /> 출진 · 총병력</span>
            <span className="metric-val" style={{ fontSize: '0.92rem' }}>
              {state.deployRoster.length}/{maxSlots}기 · {deployedTroopsTotal.toLocaleString()}명
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">명령서(AP) · 훈련</span>
            <span className="metric-val">
              AP {state.domestic.actionPoints}/{state.domestic.maxActionPoints} · {state.domestic.training}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">휘하 무장 · 포로</span>
            <span className="metric-val">
              {state.recruitedIds.length}/40 · 포로 {state.captives.length}
            </span>
          </div>
        </div>

        <div className="council-grid">
          {/* 좌측 선택 무장 전신 및 실병력·장비 현황 패널 */}
          <aside className="koei-frame council-heroine-panel">
            <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
              <FullBodyStage officer={adjutant} allowAltBgToggle />
            </div>
            <div className="council-heroine-caption">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className={`faction-badge faction-${adjutant.faction}`}>
                  {FACTION_LABELS[adjutant.faction]}
                </span>
                <span style={{ fontSize: '0.73rem', color: '#ebd08c' }}>
                  Lv.{prog.level} (EXP {prog.exp}/100) · 인연 Lv.{state.bonds[adjutant.id]?.level ?? 1}
                </span>
              </div>

              <div style={{ marginTop: 5, fontFamily: 'var(--font-serif)', fontSize: '1.12rem', fontWeight: 700, color: '#fff3d1' }}>
                {adjutant.name}{' '}
                <span style={{ fontSize: '0.78rem', color: '#c9a050' }}>
                  {rankDef?.title} · {classTitle}
                </span>
              </div>

              {/* 실병력 게이지 */}
              <div style={{ marginTop: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#dcd0b8' }}>
                  <span>실병력</span>
                  <strong style={{ color: prog.troops < maxTroops ? '#ffad85' : '#85e0a3' }}>
                    {prog.troops.toLocaleString()} / {maxTroops.toLocaleString()}명
                  </strong>
                </div>
                <div className="camp-mini-bar">
                  <div
                    style={{
                      width: `${Math.min(100, (prog.troops / Math.max(1, maxTroops)) * 100)}%`,
                      background: prog.troops < maxTroops * 0.6 ? '#e06046' : '#4ec27a',
                    }}
                  />
                </div>
              </div>

              {/* 장착 요약 */}
              <div className="camp-equip-summary">
                <span>무기: {wpnItem ? `${wpnItem.name}${prog.weaponForge ? ` +${prog.weaponForge}` : ''}` : '미장착'}</span>
                <span>갑옷: {armItem ? `${armItem.name}${prog.armorForge ? ` +${prog.armorForge}` : ''}` : '미장착'}</span>
                <span>군마: {mntItem ? mntItem.name : '미장착'}</span>
                <span>보물: {trItem ? trItem.name : '없음'}</span>
              </div>

              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <button
                  type="button"
                  className="btn-koei btn-koei-sm btn-koei-jade"
                  style={{ flex: 1 }}
                  disabled={prog.troops >= maxTroops}
                  onClick={() => onReplenishOfficer(adjutant.id)}
                >
                  병력 충원
                </button>
                <button
                  type="button"
                  className="btn-koei btn-koei-sm"
                  onClick={() => onOpenCodex(adjutant.id)}
                >
                  <BookOpen size={13} /> 열전
                </button>
              </div>
            </div>
          </aside>

          {/* 중앙 군막 본영 6탭 워크스페이스 */}
          <section className="koei-frame council-map-card">
            {/* 상단 전역 출진 헤더 */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: '#c9a050', fontFamily: 'var(--font-serif)' }}>
                  군막 본영 · {stage.locationName} ({state.chapter}/6 전역)
                </div>
                <h2 style={{ margin: '2px 0', fontFamily: 'var(--font-serif)', fontSize: '1.26rem', color: '#fff3d1' }}>
                  {stage.title}
                </h2>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  id="btn-start-training"
                  type="button"
                  className="btn-koei btn-koei-sm btn-koei-jade"
                  onClick={() => onStartBattle(0)}
                >
                  <Sparkles size={14} /> 연무장 수련전
                </button>
                <button
                  id="btn-start-battle"
                  type="button"
                  className="btn-koei btn-koei-primary"
                  onClick={() => onStartBattle(state.chapter)}
                >
                  <Swords size={16} /> 전술 출진 (제{state.chapter}장)
                </button>
              </div>
            </div>

            {/* 6탭 바 */}
            <nav className="camp-tabs" aria-label="군막 본영 메뉴">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  id={`camp-tab-${t.id}`}
                  type="button"
                  className={`camp-tab-btn ${activeTab === t.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(t.id)}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {t.badge ? <span className="camp-tab-badge">{t.badge}</span> : null}
                </button>
              ))}
            </nav>

            {/* 탭 1: 내정 · 천하형세 */}
            {activeTab === 'overview' && (
              <div>
                <div className="chohan-map-svg-wrap">
                  <svg viewBox="0 0 100 62" style={{ width: '100%', height: '100%' }}>
                    <path d="M 4 22 Q 28 16, 48 26 T 94 20" fill="none" stroke="rgba(92,164,184,0.45)" strokeWidth="1.6" />
                    <path d="M 6 54 Q 34 46, 58 52 T 96 42" fill="none" stroke="rgba(92,164,184,0.38)" strokeWidth="1.8" />
                    {CAMPAIGN_STAGES.slice(0, -1).map((s, i) => {
                      const next = CAMPAIGN_STAGES[i + 1];
                      return (
                        <line
                          key={s.chapter}
                          x1={s.mapX}
                          y1={s.mapY * 0.62}
                          x2={next.mapX}
                          y2={next.mapY * 0.62}
                          stroke="rgba(235,208,140,0.45)"
                          strokeWidth="0.6"
                          strokeDasharray="1.8 1.4"
                        />
                      );
                    })}
                    {CAMPAIGN_STAGES.map((s) => {
                      const cleared = state.clearedChapters.some((c) => c.chapter === s.chapter);
                      const current = s.chapter === state.chapter;
                      const cy = s.mapY * 0.62;
                      return (
                        <g key={s.chapter}>
                          <circle
                            cx={s.mapX}
                            cy={cy}
                            r={current ? 3.1 : 2.1}
                            fill={current ? '#d94a38' : cleared ? '#5ca4b8' : '#7f6430'}
                            stroke="#fff3d1"
                            strokeWidth={current ? 0.8 : 0.4}
                          />
                          <text
                            x={s.mapX}
                            y={cy - 4.1}
                            textAnchor="middle"
                            fill={current ? '#fff3d1' : '#d5c4a1'}
                            fontSize={current ? '3.3' : '2.6'}
                            fontFamily="'Noto Serif KR', serif"
                            fontWeight={current ? '700' : '500'}
                          >
                            {s.locationName}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                <div className="council-actions-grid">
                  <button
                    id="btn-domestic-commerce"
                    type="button"
                    className="council-action-card"
                    disabled={state.domestic.actionPoints <= 0}
                    onClick={() => onRunDomestic('commerce', adjutant.id)}
                  >
                    <h4>상업 진흥 (AP -1)</h4>
                    <p>담당: {adjutant.name} — 대장간·충원용 군자금 확보 (상업 {state.domestic.commerce})</p>
                  </button>
                  <button
                    type="button"
                    className="council-action-card"
                    disabled={state.domestic.actionPoints <= 0}
                    onClick={() => onRunDomestic('agriculture', adjutant.id)}
                  >
                    <h4>둔전 개간 (AP -1)</h4>
                    <p>담당: {adjutant.name} — 전장 행군 군량 비축 (개간 {state.domestic.agriculture})</p>
                  </button>
                  <button
                    type="button"
                    className="council-action-card"
                    disabled={state.domestic.actionPoints <= 0}
                    onClick={() => onRunDomestic('recruit', adjutant.id)}
                  >
                    <h4>모병 · 훈련 (AP -1)</h4>
                    <p>담당: {adjutant.name} — 예비병 대규모 징병 및 훈련도 상승</p>
                  </button>
                  <button
                    type="button"
                    className="council-action-card"
                    disabled={state.domestic.actionPoints <= 0}
                    onClick={() => onRunDomestic('order', adjutant.id)}
                  >
                    <h4>치안 순찰 (AP -1)</h4>
                    <p>담당: {adjutant.name} — 민심({state.domestic.order}) 상승 및 추가 세수</p>
                  </button>
                  <button
                    id="btn-open-diplomacy"
                    type="button"
                    className="council-action-card"
                    style={{ gridColumn: '1 / -1' }}
                    disabled={state.domestic.actionPoints <= 0 || diploAlreadyDone}
                    onClick={onOpenDiplomacy}
                  >
                    <h4><Handshake size={14} style={{ verticalAlign: 'middle' }} /> 외교 설전 파견 (AP -1)</h4>
                    <p>
                      {diploAlreadyDone
                        ? '이번 장의 외교 교섭을 이미 마쳤습니다.'
                        : `대상: ${diploTarget?.name ?? '제후'} — 설전 승리 시 ${alreadyRecruitedTarget ? '다음 전역 적 초기 사기 -15' : '휘하 즉시 등용 및 명보물 획득'}`}
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* 탭 2: 출진 편성 · 병력 충원 */}
            {activeTab === 'deploy' && (
              <div className="camp-section-body">
                <div className="camp-toolbar">
                  <div>
                    <strong style={{ color: '#ebd08c', fontFamily: 'var(--font-serif)' }}>
                      출진 슬롯 {state.deployRoster.length} / {maxSlots}부대
                    </strong>
                    <div style={{ fontSize: '0.76rem', color: '#c2b296' }}>
                      예비병 우선 소모(100명당 8냥) · 부족 시 긴급 모병(100명당 18냥)
                    </div>
                  </div>
                  <button
                    id="btn-replenish-all"
                    type="button"
                    className="btn-koei btn-koei-sm btn-koei-primary"
                    onClick={onReplenishAll}
                  >
                    출진 부대 일괄 완편
                  </button>
                </div>

                <div className="camp-card-list">
                  {recruitedOfficers.map((off) => {
                    const p = state.officerProgress[off.id] ?? createDefaultOfficerProgress(off.id, state.domestic.training);
                    const maxT = computeMaxTroops(off.id, p, state.domestic.training);
                    const deployed = state.deployRoster.includes(off.id);
                    const missing = maxT - p.troops;
                    return (
                      <div key={off.id} className={`camp-item-row ${deployed ? 'is-deployed' : ''}`}>
                        <img src={off.bustUrl} alt={off.name} />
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
            )}

            {/* 탭 3: 대장간 · 보물 · 군수품 상점 */}
            {activeTab === 'blacksmith' && (
              <div className="camp-section-body">
                {/* 선택 무장 담금질 & 명보물 하사 */}
                <div className="camp-forge-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <strong style={{ fontFamily: 'var(--font-serif)', color: '#ebd08c' }}>
                      {adjutant.name} 장비 담금질 (최대 +{MAX_FORGE_LEVEL})
                    </strong>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        id="btn-forge-weapon"
                        type="button"
                        className="btn-koei btn-koei-sm btn-koei-primary"
                        disabled={!wpnItem || prog.weaponForge >= MAX_FORGE_LEVEL || state.domestic.gold < (FORGE_COSTS[prog.weaponForge] ?? 9999)}
                        onClick={() => onForgeEquipment(adjutant.id, 'weapon')}
                      >
                        <Anvil size={13} /> 무기 담금질{' '}
                        {wpnItem && prog.weaponForge < MAX_FORGE_LEVEL ? `(${FORGE_COSTS[prog.weaponForge]}냥)` : ''}
                      </button>
                      <button
                        id="btn-forge-armor"
                        type="button"
                        className="btn-koei btn-koei-sm btn-koei-jade"
                        disabled={!armItem || prog.armorForge >= MAX_FORGE_LEVEL || state.domestic.gold < (FORGE_COSTS[prog.armorForge] ?? 9999)}
                        onClick={() => onForgeEquipment(adjutant.id, 'armor')}
                      >
                        갑옷 담금질{' '}
                        {armItem && prog.armorForge < MAX_FORGE_LEVEL ? `(${FORGE_COSTS[prog.armorForge]}냥)` : ''}
                      </button>
                    </div>
                  </div>

                  {/* 보유 명보물 장착 셀렉트 */}
                  <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: '0.78rem' }}>
                    <span style={{ color: '#ebd08c' }}><Gem size={13} style={{ verticalAlign: 'middle' }} /> 명보물 하사:</span>
                    <select
                      className="codex-input"
                      style={{ width: 'auto', minWidth: 180 }}
                      value={trId ?? ''}
                      onChange={(e) => e.target.value && onEquipTreasure(adjutant.id, e.target.value)}
                    >
                      <option value="">명보물 선택 ({state.ownedTreasureIds.length}종 보유)</option>
                      {state.ownedTreasureIds.map((tid) => {
                        const t = TREASURE_MAP[tid];
                        if (!t) return null;
                        return <option key={tid} value={tid}>{t.name} ({t.specialEffect})</option>;
                      })}
                    </select>
                  </div>
                </div>

                {/* 장비 슬롯 필터 */}
                <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                  {(['weapon', 'armor', 'mount'] as EquipmentSlot[]).map((sl) => (
                    <button
                      key={sl}
                      type="button"
                      className={`filter-chip ${shopSlot === sl ? 'active' : ''}`}
                      onClick={() => setShopSlot(sl)}
                    >
                      {sl === 'weapon' ? '무기 (6종)' : sl === 'armor' ? '갑옷 (6종)' : '군마 (6종)'}
                    </button>
                  ))}
                </div>

                <div className="equipment-grid">
                  {BLACKSMITH_ITEMS.filter((it) => it.slot === shopSlot).map((item) => {
                    const stock = state.equipmentStock[item.id] ?? 0;
                    const equippedHere = prog.equipment[item.slot] === item.id;
                    const bonusText = Object.entries(item.bonus)
                      .map(([k, v]) => `${k === 'ldr' ? '통' : k === 'war' ? '무' : k === 'int' ? '지' : k === 'pol' ? '정' : '매'}+${v}`)
                      .join(' ');
                    return (
                      <div key={item.id} className="equipment-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', fontSize: '0.88rem' }}>
                            {item.name}
                          </strong>
                          <span style={{ fontSize: '0.74rem', color: '#ebd08c' }}>{item.price}냥</span>
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#8ad9ec', margin: '2px 0' }}>
                          {bonusText}
                          {item.troopBonus ? ` 병력+${item.troopBonus}` : ''}
                          {item.moveBonus ? ` 이동+${item.moveBonus}` : ''}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#bfb098', marginBottom: 6 }}>{item.description}</div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: '0.7rem', color: '#d6c5a3' }}>재고 {stock}</span>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              id={`btn-buy-${item.id}`}
                              type="button"
                              className="btn-koei btn-koei-sm"
                              disabled={state.domestic.gold < item.price}
                              onClick={() => onBuyEquipment(item.id)}
                            >
                              구매
                            </button>
                            <button
                              type="button"
                              className="btn-koei btn-koei-sm btn-koei-jade"
                              disabled={stock <= 0 || equippedHere}
                              onClick={() => onEquipBlacksmith(adjutant.id, item.id)}
                            >
                              {equippedHere ? '장착중' : '장착'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 군수 소모품 5종 */}
                <h4 style={{ margin: '12px 0 6px', fontFamily: 'var(--font-serif)', color: '#ebd08c', fontSize: '0.94rem' }}>
                  군수 소모품 상점 (전장 휴대 가방 · 전직인수)
                </h4>
                <div className="consumable-grid">
                  {CONSUMABLE_DEFS.map((c) => (
                    <div key={c.id} className="equipment-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong style={{ fontSize: '0.84rem', color: '#fff3d1' }}>{c.name}</strong>
                        <span style={{ fontSize: '0.72rem', color: '#ebd08c' }}>보유 {state.consumables[c.id] ?? 0}</span>
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#bfb098', margin: '3px 0 6px' }}>{c.description}</div>
                      <button
                        type="button"
                        className="btn-koei btn-koei-sm"
                        style={{ width: '100%' }}
                        disabled={state.domestic.gold < c.price}
                        onClick={() => onBuyConsumable(c.id)}
                      >
                        구매 ({c.price}냥)
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 탭 4: 관직 · 3단 전직소 */}
            {activeTab === 'promotion' && (
              <div className="camp-section-body">
                <div className="camp-forge-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', color: '#c9a050' }}>5단계 관직 서임 (최대 지휘 병력 확장)</div>
                      <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', fontSize: '1.05rem' }}>
                        {adjutant.name} — 현재: {rankDef?.title} (Lv.{prog.level})
                      </strong>
                    </div>
                    {nextRank ? (
                      <button
                        id="btn-promote-rank"
                        type="button"
                        className="btn-koei btn-koei-sm btn-koei-primary"
                        disabled={prog.level < nextRank.minLevel || state.domestic.gold < nextRank.costGold}
                        onClick={() => onPromoteRank(adjutant.id)}
                      >
                        「{nextRank.title}」 승진 (Lv.{nextRank.minLevel} · {nextRank.costGold}냥)
                      </button>
                    ) : (
                      <span className="deploy-pill">최고 관직 달성</span>
                    )}
                  </div>

                  <div className="rank-ladder">
                    {COURT_RANKS.map((r) => {
                      const active = r.id === prog.rankId;
                      const unlocked = r.order <= (rankDef?.order ?? 0);
                      return (
                        <div key={r.id} className={`rank-step ${active ? 'current' : unlocked ? 'done' : ''}`}>
                          <strong>{r.title.split(' · ')[0]}</strong>
                          <span>Lv.{r.minLevel}+</span>
                          <small>{r.maxTroops.toLocaleString()}명</small>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3단 병과 전직 트리 */}
                <div className="camp-forge-box" style={{ marginTop: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', color: '#c9a050' }}>
                        9병과 × 3단 전직 트리 (보유 전직인수: {state.consumables.promotion_seal ?? 0}개)
                      </div>
                      <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1' }}>
                        현재 병과: {classTitle} ({prog.classTier}단)
                      </strong>
                    </div>
                    {prog.classTier < 3 ? (
                      (() => {
                        const targetTier = (prog.classTier + 1) as 2 | 3;
                        const req = CLASS_PROMOTION_COSTS[targetTier];
                        return (
                          <button
                            id="btn-promote-class"
                            type="button"
                            className="btn-koei btn-koei-sm btn-koei-jade"
                            disabled={
                              prog.level < req.minLevel ||
                              (state.consumables.promotion_seal ?? 0) < req.seals ||
                              state.domestic.gold < req.gold
                            }
                            onClick={() => onPromoteClass(adjutant.id)}
                          >
                            {targetTier}단 전직 (Lv.{req.minLevel} · 인수{req.seals} · {req.gold}냥)
                          </button>
                        );
                      })()
                    ) : (
                      <span className="deploy-pill">궁극 전직 완료</span>
                    )}
                  </div>

                  <div className="promotion-tree">
                    {classTree.map((tierDef) => {
                      const isCurrent = prog.classTier === tierDef.tier;
                      return (
                        <div key={tierDef.tier} className={`promo-node ${isCurrent ? 'active' : prog.classTier > tierDef.tier ? 'done' : ''}`}>
                          <div style={{ fontSize: '0.72rem', color: '#ebd08c' }}>{tierDef.tier}단 전직 · {tierDef.hanja}</div>
                          <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.98rem', color: '#fff3d1' }}>
                            {tierDef.name}
                          </strong>
                          <div style={{ fontSize: '0.72rem', color: '#8ad9ec', margin: '4px 0' }}>
                            공격×{tierDef.atkMult.toFixed(2)} · 계략×{tierDef.stratagemMult.toFixed(2)}
                            {tierDef.moveBonus ? ` · 이동+${tierDef.moveBonus}` : ''}
                            {tierDef.rangeBonus ? ` · 사거리+${tierDef.rangeBonus}` : ''}
                            {tierDef.troopBonus ? ` · 병력+${tierDef.troopBonus}` : ''}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#bfb098' }}>{tierDef.description}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 탭 5: 포로 심문옥 */}
            {activeTab === 'prison' && (
              <div className="camp-section-body">
                {state.captives.length === 0 ? (
                  <div className="camp-empty-box">
                    <ShieldAlert size={34} style={{ color: '#c9a050', marginBottom: 8 }} />
                    <h4 style={{ margin: '0 0 6px', fontFamily: 'var(--font-serif)', color: '#fff3d1' }}>
                      현재 수감 중인 포로가 없습니다.
                    </h4>
                    <p style={{ margin: 0, fontSize: '0.82rem', color: '#c2b296', lineHeight: 1.6 }}>
                      전장에서 적 부대와 거리 1로 인접해 <strong>단기접전(一騎討)</strong>으로 승리하면 적 여걸·무장을 <strong>100% 생포</strong>할 수 있습니다.
                      <br />
                      일반 격파(40%) 또는 <strong>배후 기습 격파(65%)</strong>로도 포로를 획득해 타 진영 여걸 40인을 모두 수집할 수 있습니다!
                    </p>
                  </div>
                ) : (
                  <div className="camp-card-list">
                    {state.captives.map((cap) => {
                      const off = OFFICER_MAP[cap.officerId];
                      if (!off) return null;
                      return (
                        <div key={cap.officerId} className="camp-item-row">
                          <img src={off.bustUrl} alt={off.name} />
                          <div style={{ flex: 1 }}>
                            <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1' }}>
                              {off.name} ({FACTION_LABELS[off.faction]})
                            </strong>
                            <div style={{ fontSize: '0.74rem', color: '#c2b296' }}>
                              제{cap.capturedChapter}장 생포 · 저항도 {cap.resistance}/100
                            </div>
                          </div>
                          <button
                            id={`btn-interrogate-${cap.officerId}`}
                            type="button"
                            className="btn-koei btn-koei-sm btn-koei-primary"
                            onClick={() => onOpenPrisoner(cap.officerId)}
                          >
                            1:1 심문 · 회유
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 탭 6: 야간 화원 인연 · 합체 오의 서약 */}
            {activeTab === 'bond' && (
              <div className="camp-section-body">
                <div className="camp-forge-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1' }}>
                      {adjutant.name} — {BOND_LEVEL_LABELS[state.bonds[adjutant.id]?.level ?? 1]} ({state.bonds[adjutant.id]?.points ?? 0}/100)
                    </strong>
                    <div style={{ fontSize: '0.74rem', color: '#c2b296' }}>
                      인연 Lv.4(천명지교) 달성 후 전장 거리 2 이내 포진 시 2인 양면 컷인 합체 오의 발동!
                    </div>
                  </div>
                  <button
                    id="btn-open-bond"
                    type="button"
                    className="btn-koei btn-koei-sm btn-koei-primary"
                    disabled={state.domestic.actionPoints <= 0}
                    onClick={() => onOpenBond(adjutant.id)}
                  >
                    <MessageCircle size={13} /> 화원 인연 담소 (AP -1)
                  </button>
                </div>

                <div className="equipment-grid" style={{ marginTop: 10 }}>
                  {DUAL_BOND_SKILLS.map((ds) => {
                    const [a, b] = ds.partners;
                    const offA = OFFICER_MAP[a];
                    const offB = OFFICER_MAP[b];
                    const bothRecruited = state.recruitedIds.includes(a) && state.recruitedIds.includes(b);
                    const lvA = state.bonds[a]?.level ?? 1;
                    const lvB = state.bonds[b]?.level ?? 1;
                    const sworn = state.swornDualIds.includes(ds.id);
                    const ready = bothRecruited && lvA >= 4 && lvB >= 4;
                    return (
                      <div key={ds.id} className="equipment-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                          <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', fontSize: '0.88rem' }}>
                            {ds.name}
                          </strong>
                          <span style={{ fontSize: '0.7rem', color: sworn ? '#7ee09e' : '#ebd08c' }}>
                            {sworn ? '서약완료' : '연환오의'}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#e6b8cf', margin: '3px 0' }}>
                          {offA?.name}(Lv.{lvA}) × {offB?.name}(Lv.{lvB}) · 위력 {ds.powerTroops.toLocaleString()}
                        </div>
                        <div style={{ fontSize: '0.71rem', color: '#bfb098', marginBottom: 6 }}>{ds.description}</div>
                        <button
                          type="button"
                          className={`btn-koei btn-koei-sm ${sworn ? '' : 'btn-koei-jade'}`}
                          style={{ width: '100%' }}
                          disabled={sworn || !ready}
                          onClick={() => onSwearDual(ds.id)}
                        >
                          {sworn ? '천명지교 서약 완료' : !bothRecruited ? '두 무장 모두 합류 필요' : !ready ? '양측 인연 Lv.4 필요' : '천명지교 서약'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="battle-log-box" style={{ marginTop: 12 }}>
              {state.tacticalLog.slice(0, 5).map((line, i) => (
                <div key={i}>• {line}</div>
              ))}
            </div>
          </section>

          {/* 우측 휘하 무장 로스터 */}
          <aside className="koei-frame" style={{ padding: 12 }}>
            <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif)', fontSize: '0.98rem', color: '#ebd08c' }}>
              휘하 무장 명부 ({recruitedOfficers.length}인)
            </h3>
            <div className="roster-scroll-list">
              {recruitedOfficers.map((off) => {
                const bond = state.bonds[off.id];
                const p = state.officerProgress[off.id] ?? createDefaultOfficerProgress(off.id, state.domestic.training);
                const maxT = computeMaxTroops(off.id, p, state.domestic.training);
                const isDeployed = state.deployRoster.includes(off.id);
                return (
                  <button
                    key={off.id}
                    type="button"
                    className={`mini-officer-row ${selectedOfficerId === off.id ? 'active' : ''}`}
                    onClick={() => setSelectedOfficerId(off.id)}
                  >
                    <img src={off.bustUrl} alt={off.name} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.86rem' }}>
                          {off.name} {isDeployed && <span className="deploy-mini-dot">出</span>}
                        </strong>
                        <span style={{ fontSize: '0.7rem', color: '#ebd08c' }}>Lv.{p.level} · ♥{bond?.level ?? 1}</span>
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#c2b296' }}>
                        {getPromotedClassTitle(off.unitClass, p.classTier)} · {p.troops.toLocaleString()}/{maxT.toLocaleString()}명
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
};
