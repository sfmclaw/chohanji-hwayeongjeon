import React, { useState } from 'react';
import { Coins, Wheat, Users, Shield, MessageCircle, Swords, Gem, Handshake, BookOpen } from 'lucide-react';
import { CAMPAIGN_STAGES, getStageByChapter } from '../data/campaigns';
import { FACTION_LABELS, OFFICER_MAP, UNIT_CLASS_LABELS } from '../data/officers';
import { BOND_LEVEL_LABELS, type DomesticCommandId } from '../engine/domesticEngine';
import type { GameState } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

interface CouncilViewProps {
  state: GameState;
  onRunDomestic: (cmd: DomesticCommandId, officerId: string) => void;
  onOpenBond: (officerId: string) => void;
  onOpenDiplomacy: () => void;
  onOpenTreasures: () => void;
  onOpenCodex: (officerId?: string) => void;
  onStartBattle: () => void;
}

export const CouncilView: React.FC<CouncilViewProps> = ({
  state,
  onRunDomestic,
  onOpenBond,
  onOpenDiplomacy,
  onOpenTreasures,
  onOpenCodex,
  onStartBattle,
}) => {
  const defaultAdjutant = state.faction === 'chu' ? 'yuji' : 'lvzhi';
  const [selectedOfficerId, setSelectedOfficerId] = useState(defaultAdjutant);
  const stage = getStageByChapter(state.chapter);
  const adjutant = OFFICER_MAP[selectedOfficerId] ?? OFFICER_MAP[defaultAdjutant];
  const diploTarget = OFFICER_MAP[stage.diplomacyTargetId];
  const diploAlreadyDone = state.diplomacyDoneChapter.includes(state.chapter);
  const alreadyRecruitedTarget = state.recruitedIds.includes(stage.diplomacyTargetId);

  const recruitedOfficers = state.recruitedIds
    .map((id) => OFFICER_MAP[id])
    .filter((o): o is NonNullable<typeof o> => Boolean(o))
    .sort((a, b) => Number(b.isFullBody) - Number(a.isFullBody));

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
            <span className="metric-label"><Wheat size={12} /> 군량</span>
            <span className="metric-val">{state.domestic.food.toLocaleString()}석</span>
          </div>
          <div className="metric-box">
            <span className="metric-label"><Users size={12} /> 예비 병력</span>
            <span className="metric-val">{state.domestic.reserveTroops.toLocaleString()}명</span>
          </div>
          <div className="metric-box">
            <span className="metric-label"><Shield size={12} /> 상업·개간·치안</span>
            <span className="metric-val" style={{ fontSize: '0.9rem' }}>
              {state.domestic.commerce} / {state.domestic.agriculture} / {state.domestic.order}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">훈련도 · 명령서</span>
            <span className="metric-val">
              {state.domestic.training} · AP {state.domestic.actionPoints}/{state.domestic.maxActionPoints}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">휘하 무장</span>
            <span className="metric-val">{state.recruitedIds.length} / 40인</span>
          </div>
        </div>

        <div className="council-grid">
          {/* 좌측 대표 여걸 전신 보좌관 패널 */}
          <aside className="koei-frame council-heroine-panel">
            <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
              <FullBodyStage officer={adjutant} allowAltBgToggle />
            </div>
            <div className="council-heroine-caption">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className={`faction-badge faction-${adjutant.faction}`}>
                  {FACTION_LABELS[adjutant.faction]}
                </span>
                <span style={{ fontSize: '0.74rem', color: '#ebd08c' }}>
                  인연 Lv.{state.bonds[adjutant.id]?.level ?? 1} ({BOND_LEVEL_LABELS[state.bonds[adjutant.id]?.level ?? 1]})
                </span>
              </div>
              <div style={{ marginTop: 6, fontFamily: 'var(--font-serif)', fontSize: '1.15rem', fontWeight: 700, color: '#fff3d1' }}>
                {adjutant.name} <span style={{ fontSize: '0.82rem', color: '#c9a050' }}>{adjutant.epithet}</span>
              </div>
              <p style={{ margin: '4px 0 10px', fontSize: '0.78rem', color: '#cfc0a6', lineHeight: 1.45 }}>
                “{adjutant.lines.deploy}”
              </p>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  id="btn-open-bond"
                  type="button"
                  className="btn-koei btn-koei-sm"
                  style={{ flex: 1 }}
                  disabled={state.domestic.actionPoints <= 0}
                  onClick={() => onOpenBond(adjutant.id)}
                >
                  <MessageCircle size={13} /> 화원 인연 교류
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

          {/* 중앙 초한 천하 형세도 & 정청 명령 */}
          <section className="koei-frame council-map-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: '0.76rem', color: '#c9a050', fontFamily: 'var(--font-serif)' }}>
                  {stage.locationName} · {state.chapter} / 6 전역
                </div>
                <h2 style={{ margin: '2px 0', fontFamily: 'var(--font-serif)', fontSize: '1.32rem', color: '#fff3d1' }}>
                  {stage.title}
                </h2>
                <div style={{ fontSize: '0.82rem', color: '#c2b296' }}>{stage.subtitle}</div>
              </div>
              <button id="btn-start-battle" type="button" className="btn-koei btn-koei-primary" onClick={onStartBattle}>
                <Swords size={16} /> 전술 출진
              </button>
            </div>

            {/* 초한 천하 형세도 SVG */}
            <div className="chohan-map-svg-wrap">
              <svg viewBox="0 0 100 62" style={{ width: '100%', height: '100%' }}>
                {/* 황하 & 장강 수묵 곡선 */}
                <path d="M 4 22 Q 28 16, 48 26 T 94 20" fill="none" stroke="rgba(92,164,184,0.45)" strokeWidth="1.6" />
                <path d="M 6 54 Q 34 46, 58 52 T 96 42" fill="none" stroke="rgba(92,164,184,0.38)" strokeWidth="1.8" />
                {/* 전역 진행 노선 */}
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
                {/* 거점 마커 */}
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

            {/* 정청 명령 6종 (삼국지 10·13 방식) */}
            <div className="council-actions-grid">
              <button
                id="btn-domestic-commerce"
                type="button"
                className="council-action-card"
                disabled={state.domestic.actionPoints <= 0}
                onClick={() => onRunDomestic('commerce', adjutant.id)}
              >
                <h4>상업 개발 (AP -1)</h4>
                <p>담당: {adjutant.name} (정치 {adjutant.stats.pol}) — 군자금 확보 및 상업 지수 상승</p>
              </button>
              <button
                type="button"
                className="council-action-card"
                disabled={state.domestic.actionPoints <= 0}
                onClick={() => onRunDomestic('agriculture', adjutant.id)}
              >
                <h4>둔전 개간 (AP -1)</h4>
                <p>담당: {adjutant.name} (정치 {adjutant.stats.pol}) — 군량 비축 및 농업 기반 강화</p>
              </button>
              <button
                type="button"
                className="council-action-card"
                disabled={state.domestic.actionPoints <= 0}
                onClick={() => onRunDomestic('recruit', adjutant.id)}
              >
                <h4>모병 · 훈련 (AP -1)</h4>
                <p>담당: {adjutant.name} (매력 {adjutant.stats.cha}) — 예비병 확충 및 전장 HP/훈련 상승</p>
              </button>
              <button
                type="button"
                className="council-action-card"
                disabled={state.domestic.actionPoints <= 0}
                onClick={() => onRunDomestic('order', adjutant.id)}
              >
                <h4>치안 순찰 (AP -1)</h4>
                <p>담당: {adjutant.name} — 민심·치안 안정 및 추가 세수 징수</p>
              </button>
              <button
                id="btn-open-diplomacy"
                type="button"
                className="council-action-card"
                disabled={state.domestic.actionPoints <= 0 || diploAlreadyDone}
                onClick={onOpenDiplomacy}
              >
                <h4><Handshake size={14} style={{ verticalAlign: 'middle' }} /> 외교 설전 파견 (AP -1)</h4>
                <p>
                  {diploAlreadyDone
                    ? '이번 장의 외교 교섭을 이미 마쳤습니다.'
                    : `대상: ${diploTarget?.name ?? '제후'} — 설전 승리 시 ${alreadyRecruitedTarget ? '적 초기 사기 -15' : '휘하 등용 및 보물 확보'}`}
                </p>
              </button>
              <button type="button" className="council-action-card" onClick={onOpenTreasures}>
                <h4><Gem size={14} style={{ verticalAlign: 'middle' }} /> 보물고 하사 · 장착</h4>
                <p>보유 명보물 {state.ownedTreasureIds.length}종을 무장에게 하사해 5대 능력치 강화</p>
              </button>
            </div>

            <div className="battle-log-box" style={{ marginTop: 12 }}>
              {state.tacticalLog.slice(0, 5).map((line, i) => (
                <div key={i}>• {line}</div>
              ))}
            </div>
          </section>

          {/* 우측 휘하 무장 & 인연 선택 리스트 */}
          <aside className="koei-frame" style={{ padding: 12 }}>
            <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-serif)', fontSize: '1rem', color: '#ebd08c' }}>
              휘하 무장 및 보좌 선택 ({recruitedOfficers.length}인)
            </h3>
            <div className="roster-scroll-list">
              {recruitedOfficers.map((off) => {
                const bond = state.bonds[off.id];
                return (
                  <button
                    key={off.id}
                    type="button"
                    className={`mini-officer-row ${selectedOfficerId === off.id ? 'active' : ''}`}
                    onClick={() => setSelectedOfficerId(off.id)}
                  >
                    <img src={off.bustUrl} alt={off.name} loading="lazy" />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.88rem' }}>{off.name}</strong>
                        <span style={{ fontSize: '0.7rem', color: '#ebd08c' }}>Lv.{bond?.level ?? 1}</span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#c2b296' }}>
                        {UNIT_CLASS_LABELS[off.unitClass]} · 통{off.stats.ldr} 무{off.stats.war} 지{off.stats.int} 정{off.stats.pol}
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
