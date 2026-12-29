import React, { useMemo, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Coins,
  Flag,
  Handshake,
  Package,
  Shield,
  Sparkles,
  Swords,
  Users,
  Wheat,
  Zap,
} from 'lucide-react';
import { CAMPAIGN_STAGES, getStageByChapter } from '../../data/campaigns';
import { GARRISON_DEFS, getGarrisonName } from '../../data/garrisons';
import { OFFICER_MAP } from '../../data/officers';
import { WAR_DOCTRINES } from '../../data/progression';
import { TREASURE_MAP } from '../../data/treasures';
import {
  computeDomesticBonuses,
  computeGarrisonEffects,
  getAvailableGarrisonOfficers,
  previewDomesticCommand,
  recommendDomesticOfficers,
  scoreGarrisonCandidate,
  type DomesticCommandId,
} from '../../engine/domesticEngine';
import type { GameState, GarrisonId, WarDoctrineId } from '../../types/game';
import { OfficerPortraitImg } from './OfficerPortraitImg';

interface StrategicOverviewTabProps {
  state: GameState;
  deployedTroopsTotal: number;
  estTurnFood: number;
  onRunDomestic: (cmd: DomesticCommandId, officerId: string) => void;
  onAutoDomestic: () => void;
  onSelectDoctrine: (doctrineId: WarDoctrineId) => void;
  onAssignGarrison: (garrisonId: GarrisonId, officerId: string | null) => void;
  onAutoAssignGarrison: () => void;
  onOpenDiplomacy: () => void;
  onStartBattle: (chapterOverride?: number) => void;
}

const DOCTRINE_BADGE: Record<WarDoctrineId, string> = {
  vanguard_rush: '★입문추천',
  supply_guard: '군량절약',
  hearts_and_minds: '사기·회유',
  spoils_hunt: '성장·파밍',
};

const MINISTRY_META: Array<{
  id: DomesticCommandId;
  title: string;
  office: string;
  statKey: 'commerce' | 'agriculture' | 'training' | 'order';
  effectDesc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'commerce',
    title: '상업 진흥',
    office: '치속내사 · 재무청',
    statKey: 'commerce',
    effectDesc: '대장간·충원용 군자금 확보, 승전 세수·상점 할인(70+/90+)',
    icon: <Coins size={14} />,
  },
  {
    id: 'agriculture',
    title: '둔전 개간',
    office: '대농령 · 군량청',
    statKey: 'agriculture',
    effectDesc: '전장 행군 군량 비축, 승전 수확·군량 소모 절감(최대 -20%)',
    icon: <Wheat size={14} />,
  },
  {
    id: 'recruit',
    title: '모병 · 훈련',
    office: '위위 · 병마청',
    statKey: 'training',
    effectDesc: '예비병 대규모 징병 및 훈련도 상승(전군 최대 병력 증강)',
    icon: <Users size={14} />,
  },
  {
    id: 'order',
    title: '치안 순찰',
    office: '어사대 · 민정청',
    statKey: 'order',
    effectDesc: '민심 상승(출진 초기 사기·투지) + 세수 + 의용 예비병 확보',
    icon: <Shield size={14} />,
  },
];

export const StrategicOverviewTab: React.FC<StrategicOverviewTabProps> = ({
  state,
  deployedTroopsTotal,
  estTurnFood,
  onRunDomestic,
  onAutoDomestic,
  onSelectDoctrine,
  onAssignGarrison,
  onAutoAssignGarrison,
  onOpenDiplomacy,
  onStartBattle,
}) => {
  const [inspectedChapter, setInspectedChapter] = useState<number>(state.chapter);
  const [customMinisters, setCustomMinisters] = useState<Partial<Record<DomesticCommandId, string>>>({});
  const [mapExpanded, setMapExpanded] = useState(true);

  const inspectedStage = getStageByChapter(inspectedChapter);
  const currentStage = getStageByChapter(state.chapter);
  const bonuses = computeDomesticBonuses(state.domestic);
  const garrisonEffects = useMemo(() => computeGarrisonEffects(state), [state]);
  const garrisonPool = useMemo(() => getAvailableGarrisonOfficers(state), [state]);
  const activeDoctrine = state.warDoctrine ?? 'vanguard_rush';

  const enemySpawns = state.faction === 'chu' ? inspectedStage.chuEnemies : inspectedStage.hanEnemies;
  const enemyTroopMult = state.difficulty === 'story' ? 0.85 : state.difficulty === 'koei' ? 1.0 : 1.18;
  const baseEnemyTroops = 3200 + inspectedStage.chapter * 650;
  const estimatedEnemyTotal = enemySpawns.reduce((sum, sp) => {
    const off = OFFICER_MAP[sp.officerId];
    const bossBonus = sp.boss ? 1600 : 0;
    return sum + Math.round((baseEnemyTroops + (off?.stats.ldr ?? 60) * 8 + bossBonus) * enemyTroopMult);
  }, 0);
  const powerRatioPct = Math.min(
    86,
    Math.max(14, Math.round((deployedTroopsTotal / Math.max(1, deployedTroopsTotal + estimatedEnemyTotal)) * 100)),
  );
  const bossSpawn = enemySpawns.find((sp) => sp.boss) ?? enemySpawns[0];
  const bossOfficer = bossSpawn ? OFFICER_MAP[bossSpawn.officerId] : undefined;
  const featTreasure = inspectedStage.feat.rewardTreasureId
    ? TREASURE_MAP[inspectedStage.feat.rewardTreasureId]
    : undefined;

  const diploTarget = OFFICER_MAP[currentStage.diplomacyTargetId];
  const diploAlreadyDone = state.diplomacyDoneChapter.includes(state.chapter);
  const alreadyRecruitedTarget = state.recruitedIds.includes(currentStage.diplomacyTargetId);

  const recommendedByCmd = useMemo(() => {
    return {
      commerce: recommendDomesticOfficers(state, 'commerce'),
      agriculture: recommendDomesticOfficers(state, 'agriculture'),
      recruit: recommendDomesticOfficers(state, 'recruit'),
      order: recommendDomesticOfficers(state, 'order'),
    };
  }, [state]);

  const sustainTurns = Math.max(0, Math.floor(state.domestic.food / Math.max(1, estTurnFood)));

  return (
    <div className="camp-section-body">
      {/* STEP 1. 어전 4부 내정 집행청 (가장 먼저 눌러야 할 핵심 행동 최상단 배치!) */}
      <div id="ministry-section" className="camp-subsection">
        <div className="camp-subsection-head">
          <h4>STEP 1 · 어전 4부 내정 집행 (남은 AP {state.domestic.actionPoints}/{state.domestic.maxActionPoints})</h4>
          <button
            id="btn-auto-domestic"
            type="button"
            className="btn-koei btn-koei-sm btn-koei-jade"
            disabled={state.domestic.actionPoints <= 0}
            onClick={onAutoDomestic}
          >
            <Zap size={13} /> 남은 AP 자동 위임 ({state.domestic.actionPoints}장)
          </button>
        </div>
        <div className="ministry-summary-strip">
          세수 +{bonuses.chapterTaxGold}냥 · 상점 {bonuses.shopDiscountPct}% 할인 · 수확 +{bonuses.chapterHarvestFood}석 · 군량 절감 -{bonuses.marchingFoodSavePct}% · 민심 사기 +{bonuses.moraleBonus}
        </div>

        <div className="ministry-grid">
          {MINISTRY_META.map((m) => {
            const ranked = recommendedByCmd[m.id];
            const bestId = ranked[0]?.officerId ?? state.recruitedIds[0];
            const chosenId = customMinisters[m.id] && state.recruitedIds.includes(customMinisters[m.id]!)
              ? customMinisters[m.id]!
              : bestId;
            const chosenOff = OFFICER_MAP[chosenId];
            const preview = previewDomesticCommand(state, m.id, chosenId);
            const statVal = state.domestic[m.statKey];
            const isTopPick = chosenId === bestId;

            return (
              <div key={m.id} className="ministry-card">
                <div className="ministry-head">
                  <span className="ministry-icon">{m.icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="ministry-office">{m.office}</div>
                    <h5>{m.title}</h5>
                  </div>
                  <span className="ministry-stat-num">{statVal}/100</span>
                </div>

                <div className="camp-mini-bar" style={{ marginBottom: 6 }}>
                  <div style={{ width: `${statVal}%`, background: 'linear-gradient(90deg,#c9a050,#ebd08c)' }} />
                </div>

                {/* 담당관 선택 줄 */}
                <div className="ministry-officer-row">
                  {chosenOff && <OfficerPortraitImg src={chosenOff.bustUrl} alt={chosenOff.name} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <select
                      className="codex-input ministry-select"
                      aria-label={`${m.title} 담당관`}
                      value={chosenId}
                      onChange={(e) => setCustomMinisters((prev) => ({ ...prev, [m.id]: e.target.value }))}
                    >
                      {ranked.map((r, idx) => {
                        const o = OFFICER_MAP[r.officerId];
                        if (!o) return null;
                        const labelStat =
                          m.id === 'commerce' || m.id === 'agriculture'
                            ? `정${o.stats.pol}`
                            : m.id === 'recruit'
                              ? `매${o.stats.cha}`
                              : `매${o.stats.cha}·정${o.stats.pol}`;
                        return (
                          <option key={r.officerId} value={r.officerId}>
                            {idx === 0 ? '★추천 ' : ''}{o.name} ({labelStat})
                          </option>
                        );
                      })}
                    </select>
                    <div className="ministry-aptitude">
                      {isTopPick && <span className="apt-badge best">최적</span>}
                      {preview.aptitudeLabel && <span className="apt-badge">{preview.aptitudeLabel}</span>}
                    </div>
                  </div>
                </div>

                {/* 예상 획득량 및 대성공 확률 */}
                <div className="ministry-preview-row">
                  <span>
                    예상{' '}
                    {preview.goldGain > 0 && <strong>+{preview.goldGain.toLocaleString()}냥 </strong>}
                    {preview.foodGain > 0 && <strong>+{preview.foodGain.toLocaleString()}석 </strong>}
                    {preview.reserveTroopGain > 0 && <strong>+{preview.reserveTroopGain.toLocaleString()}명 </strong>}
                    ({preview.statLabel})
                  </span>
                  <span className="great-rate">대성공 {Math.round(preview.greatSuccessChance * 100)}%</span>
                </div>

                <div className="ministry-desc">{m.effectDesc}</div>

                <button
                  id={m.id === 'commerce' ? 'btn-domestic-commerce' : `btn-domestic-${m.id}`}
                  type="button"
                  className="btn-koei btn-koei-sm btn-koei-primary"
                  style={{ width: '100%' }}
                  disabled={state.domestic.actionPoints <= 0}
                  onClick={() => onRunDomestic(m.id, chosenId)}
                >
                  {m.title} 집행 (AP -1)
                </button>
              </div>
            );
          })}
        </div>

        {/* 예부 외교 설전 파견 */}
        <button
          id="btn-open-diplomacy"
          type="button"
          className="diplomacy-banner-btn"
          disabled={state.domestic.actionPoints <= 0 || diploAlreadyDone}
          onClick={onOpenDiplomacy}
        >
          {diploTarget && <OfficerPortraitImg src={diploTarget.bustUrl} alt={diploTarget.name} />}
          <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
            <strong>
              <Handshake size={14} style={{ verticalAlign: 'middle' }} /> 예부 외교 설전 파견 (AP -1)
            </strong>
            <p>
              {diploAlreadyDone
                ? '이번 장의 외교 교섭을 이미 마쳤습니다.'
                : `교섭 대상: ${diploTarget?.name ?? '제후'} (${diploTarget?.epithet ?? ''}) — 설전 승리 시 ${alreadyRecruitedTarget ? '다음 전역 적 초기 사기 -15' : '휘하 즉시 등용 및 명보물 획득'}`}
            </p>
          </div>
          <span className="diplo-cta-pill">{diploAlreadyDone ? '완료' : '사신 파견'}</span>
        </button>
      </div>

      {/* STEP 2. 출진 군략(軍略) 4택 죽간 */}
      <div id="doctrine-section" className="camp-subsection">
        <div className="camp-subsection-head">
          <h4>STEP 2 · 출진 군략(軍略) 방침 채택</h4>
          <span>선택한 군략은 다음 전장·연무장에 즉시 적용됩니다.</span>
        </div>
        <div className="doctrine-grid">
          {WAR_DOCTRINES.map((doc) => {
            const active = activeDoctrine === doc.id;
            return (
              <button
                key={doc.id}
                id={`btn-doctrine-${doc.id}`}
                type="button"
                className={`doctrine-slip accent-${doc.accent} ${active ? 'active' : ''}`}
                onClick={() => onSelectDoctrine(doc.id)}
              >
                <div className="doctrine-slip-top">
                  <span className="doctrine-rec-tag">{DOCTRINE_BADGE[doc.id]}</span>
                  {active && <span className="seal-stamp doctrine-seal">채택</span>}
                </div>
                <strong>{doc.name}</strong>
                <span className="doctrine-effect">{doc.shortEffect}</span>
                <small>{doc.description}</small>
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 2.5 · 후방 거점 방면군 도독부 (비출진 무장 태수 위임) */}
      <div id="garrison-section" className="camp-subsection">
        <div className="camp-subsection-head">
          <h4>후방 방면군 도독부 · 비출진 태수 위임 (대기 {garrisonPool.length}인)</h4>
          <button
            id="btn-auto-garrison"
            type="button"
            className="btn-koei btn-koei-sm btn-koei-jade"
            disabled={garrisonPool.length === 0}
            onClick={onAutoAssignGarrison}
          >
            <Zap size={12} /> 비출진 무장 최적 자동 파견
          </button>
        </div>

        <div className="ministry-summary-strip">
          승전 추가 수송: <strong>세수 +{garrisonEffects.extraTaxGold}냥</strong> ·{' '}
          <strong>군량 +{garrisonEffects.extraHarvestFood}석</strong> ·{' '}
          <strong>의용병 +{garrisonEffects.extraVolunteerTroops.toLocaleString()}명</strong> ·{' '}
          상점 할인 <strong>-{garrisonEffects.extraShopDiscountPct}%</strong> ·{' '}
          군량 절감 <strong>-{garrisonEffects.extraFoodSavePct}%</strong> ·{' '}
          적 사기 <strong>-{garrisonEffects.enemyMoraleDrain}</strong> (파견 태수 승전 시 +65 EXP)
        </div>

        <div className="garrison-grid">
          {GARRISON_DEFS.map((g) => {
            const unlocked = state.chapter >= g.unlockChapter;
            const assignedId = state.garrisonAssignments?.[g.id];
            const assignedOff = assignedId ? OFFICER_MAP[assignedId] : undefined;
            const assignedScore = assignedId ? scoreGarrisonCandidate(state, g.id, assignedId) : null;
            const gName = getGarrisonName(g.id, state.faction);
            const candidates = [...garrisonPool]
              .map((oid) => ({ oid, ...scoreGarrisonCandidate(state, g.id, oid) }))
              .sort((a, b) => b.score - a.score);

            return (
              <div
                key={g.id}
                className={`garrison-card accent-${g.accent} ${!unlocked ? 'is-locked' : assignedId ? 'is-assigned' : ''}`}
              >
                <div className="garrison-head">
                  <span className="garrison-hanja">{g.hanja}</span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong>{gName}</strong>
                    <small>{g.roleTitle}</small>
                  </div>
                  {!unlocked && <span className="garrison-lock-pill">제{g.unlockChapter}장 개방</span>}
                </div>

                <div className="garrison-effect">{g.effectSummary}</div>

                {unlocked ? (
                  <div className="garrison-assign-row">
                    {assignedOff && (
                      <OfficerPortraitImg src={assignedOff.bustUrl} alt={assignedOff.name} className="garrison-avatar" />
                    )}
                    <select
                      id={`select-garrison-${g.id}`}
                      className="codex-input ministry-select"
                      value={assignedId ?? ''}
                      onChange={(e) => onAssignGarrison(g.id, e.target.value || null)}
                      aria-label={`${gName} 태수 선택`}
                    >
                      <option value="">미파견 (비출진 {garrisonPool.length}인 중 선택)</option>
                      {candidates.map((c) => (
                        <option key={c.oid} value={c.oid}>
                          {OFFICER_MAP[c.oid]?.name} (적성 {c.score}{c.isSpecialty ? ' ★특화' : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="garrison-locked-note">제{g.unlockChapter}장 진입 시 태수 위임이 열립니다.</div>
                )}

                {unlocked && assignedOff && assignedScore && (
                  <div className="garrison-foot">
                    적성 <strong>{assignedScore.score}</strong>
                    {assignedScore.isSpecialty && <span className="apt-badge best">특화 ×1.25</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* STEP 3. 실사 채색 초한 천하형세도 & 전역 작전 첩보 (접기/펼치기 지원) */}
      <div id="strategic-map-section" className="camp-subsection">
        <div className="camp-subsection-head">
          <h4>STEP 3 · 초한 천하형세도 & 제{inspectedStage.chapter}장 작전 첩보</h4>
          <button
            id="btn-toggle-map"
            type="button"
            className="filter-chip"
            onClick={() => setMapExpanded((v) => !v)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              {mapExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {mapExpanded ? '지도 접기' : '지도 펼치기'}
            </span>
          </button>
        </div>

        {mapExpanded && (
          <div className="chohan-painted-map-wrap">
            <img
              src="./assets/domestic/chohan_continent_map.webp"
              alt="초한지 천하형세도"
              className="chohan-painted-map-img"
            />
            <div className="chohan-map-overlay-tint" />
            <svg viewBox="0 0 100 60" className="chohan-map-svg-layer" role="img" aria-label="초한지 6대 전역 전략 지도">
              <defs>
                <radialGradient id="chuGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="rgba(217,74,56,0.45)" />
                  <stop offset="100%" stopColor="rgba(217,74,56,0)" />
                </radialGradient>
                <radialGradient id="hanGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="rgba(76,178,204,0.45)" />
                  <stop offset="100%" stopColor="rgba(76,178,204,0)" />
                </radialGradient>
                <filter id="goldShadow" x="-40%" y="-40%" width="180%" height="180%">
                  <feDropShadow dx="0" dy="0.5" stdDeviation="0.5" floodColor="#000" floodOpacity="0.95" />
                </filter>
              </defs>

              <ellipse cx="26" cy="27" rx="18" ry="15" fill={state.faction === 'han' ? 'url(#hanGlow)' : 'url(#chuGlow)'} />
              <ellipse cx="70" cy="30" rx="22" ry="16" fill={state.faction === 'han' ? 'url(#chuGlow)' : 'url(#hanGlow)'} />

              {CAMPAIGN_STAGES.slice(0, -1).map((s, i) => {
                const next = CAMPAIGN_STAGES[i + 1];
                const cleared = state.clearedChapters.some((c) => c.chapter === s.chapter);
                return (
                  <line
                    key={s.chapter}
                    x1={s.mapX}
                    y1={s.mapY * 0.6}
                    x2={next.mapX}
                    y2={next.mapY * 0.6}
                    stroke={cleared ? '#88dfef' : 'rgba(245,216,142,0.75)'}
                    strokeWidth={cleared ? '0.9' : '0.65'}
                    strokeDasharray={cleared ? undefined : '1.8 1.2'}
                  />
                );
              })}

              {CAMPAIGN_STAGES.map((s) => {
                const clearRec = state.clearedChapters.find((c) => c.chapter === s.chapter);
                const isCurrent = s.chapter === state.chapter;
                const isInspected = s.chapter === inspectedChapter;
                const cy = s.mapY * 0.6;
                const nodeColor = isCurrent ? '#d94a38' : clearRec ? '#3f9bb3' : '#8a6b31';
                return (
                  <g
                    key={s.chapter}
                    className="map-node-group"
                    onClick={() => setInspectedChapter(s.chapter)}
                    style={{ cursor: 'pointer' }}
                  >
                    {isCurrent && (
                      <circle cx={s.mapX} cy={cy} r="5.2" fill="none" stroke="#ffdf80" strokeWidth="0.6" opacity="0.9">
                        <animate attributeName="r" values="3.6;6.2;3.6" dur="2.1s" repeatCount="indefinite" />
                        <animate attributeName="opacity" values="0.95;0.15;0.95" dur="2.1s" repeatCount="indefinite" />
                      </circle>
                    )}
                    {isInspected && (
                      <circle cx={s.mapX} cy={cy} r="4.3" fill="none" stroke="#fff3d1" strokeWidth="0.55" strokeDasharray="1.1 0.8" />
                    )}
                    <circle
                      cx={s.mapX}
                      cy={cy}
                      r={isCurrent ? 2.9 : 2.3}
                      fill={nodeColor}
                      stroke="#fff3d1"
                      strokeWidth={isCurrent || isInspected ? 0.8 : 0.45}
                      filter="url(#goldShadow)"
                    />
                    <text
                      x={s.mapX}
                      y={cy + 0.9}
                      textAnchor="middle"
                      fill="#fff7e2"
                      fontSize="2.3"
                      fontWeight="800"
                      fontFamily="'Noto Serif KR', serif"
                    >
                      {s.chapter}
                    </text>
                    <rect
                      x={s.mapX - 9.5}
                      y={cy - 8.2}
                      width="19"
                      height="4.6"
                      rx="1"
                      fill={isCurrent ? 'rgba(138,32,24,0.88)' : isInspected ? 'rgba(30,68,84,0.9)' : 'rgba(18,13,9,0.8)'}
                      stroke={isCurrent ? '#ffd978' : 'rgba(201,160,80,0.65)'}
                      strokeWidth="0.3"
                    />
                    <text
                      x={s.mapX}
                      y={cy - 5.1}
                      textAnchor="middle"
                      fill="#fff3d1"
                      fontSize="2.6"
                      fontFamily="'Noto Serif KR', serif"
                      fontWeight="700"
                    >
                      {s.locationName}
                    </text>
                    {clearRec && (
                      <g>
                        <circle cx={s.mapX + 3.2} cy={cy - 2.3} r="1.9" fill="#c9a050" stroke="#fff6de" strokeWidth="0.25" />
                        <text x={s.mapX + 3.2} y={cy - 1.5} textAnchor="middle" fill="#1b120b" fontSize="2.1" fontWeight="900">
                          {clearRec.grade}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
            <div className="map-caption-bar">
              <span>
                <Flag size={12} /> 성채 노드를 클릭해 적군 첩보·특훈 보상을 미리 열람하세요.
              </span>
              <span className="map-caption-legend">
                <i className="leg-dot current" /> 현재 전역
                <i className="leg-dot cleared" /> 평정 완료
                <i className="leg-dot locked" /> 예정 전선
              </span>
            </div>
          </div>
        )}

        {/* 전역 작전 첩보 & S등급 특훈 브리핑 카드 */}
        <div className="theater-dossier-card" style={{ marginTop: mapExpanded ? 8 : 0 }}>
          <div className="dossier-top">
            <div>
              <div className="dossier-kicker">
                작전 첩보 · 제{inspectedStage.chapter}장 ({inspectedStage.locationName})
                {inspectedStage.chapter === state.chapter && <span className="dossier-now-pill">출진 목표</span>}
              </div>
              <h4>{inspectedStage.title}</h4>
              <p className="dossier-sub">{inspectedStage.subtitle}</p>
            </div>
            {inspectedStage.chapter === state.chapter && (
              <button
                type="button"
                className="btn-koei btn-koei-sm btn-koei-primary"
                onClick={() => onStartBattle(state.chapter)}
              >
                <Swords size={13} /> 출진 개시
              </button>
            )}
          </div>

          <div className="dossier-power-compare">
            <div className="dossier-power-labels">
              <span style={{ color: '#8ad9ec' }}>아군 출진 {deployedTroopsTotal.toLocaleString()}명</span>
              <span style={{ color: '#ebd08c' }}>
                군량 유지 약 {sustainTurns}턴 ({estTurnFood}/턴)
              </span>
              <span style={{ color: '#ff9d8c' }}>적 예상 {estimatedEnemyTotal.toLocaleString()}명 ({enemySpawns.length}기)</span>
            </div>
            <div className="dossier-power-bar">
              <div className="ally-side" style={{ width: `${powerRatioPct}%` }} />
              <div className="enemy-side" style={{ width: `${100 - powerRatioPct}%` }} />
            </div>
          </div>

          <div className="dossier-details-grid">
            <div className="dossier-enemies-box">
              <div className="dossier-mini-title">적 주요 지휘관 ({bossOfficer ? `총대장: ${bossOfficer.name}` : '미상'})</div>
              <div className="dossier-enemy-chips">
                {enemySpawns.slice(0, 6).map((sp) => {
                  const off = OFFICER_MAP[sp.officerId];
                  if (!off) return null;
                  return (
                    <div key={`${sp.officerId}_${sp.x}`} className={`dossier-enemy-chip ${sp.boss ? 'is-boss' : ''}`}>
                      <OfficerPortraitImg src={off.bustUrl} alt={off.name} />
                      <span>{sp.boss ? '將 ' : ''}{off.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="dossier-feat-box">
              <div className="dossier-mini-title">
                <Award size={12} /> 전술 특훈 · S등급 보상
              </div>
              <strong style={{ color: '#fff3d1', fontSize: '0.82rem', display: 'block', marginBottom: 2 }}>
                {inspectedStage.feat.title}
              </strong>
              <div style={{ fontSize: '0.73rem', color: '#cfc0a5' }}>
                {inspectedStage.feat.description}
              </div>
              <div className="dossier-reward-tags">
                <span><Coins size={11} /> +{inspectedStage.feat.rewardGold}냥</span>
                {featTreasure && <span><Sparkles size={11} /> {featTreasure.name}</span>}
                <span><Package size={11} /> 보물상자 {inspectedStage.chests?.length ?? 0}개</span>
                <span>증원 {inspectedStage.reinforcements?.[0]?.turn ?? '-'}턴</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
