import React, { useEffect, useMemo, useState } from 'react';
import {
  Anvil,
  Award,
  CheckCircle2,
  Coins,
  Heart,
  Map,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Users,
  Wheat,
  Zap,
} from 'lucide-react';
import { getStageByChapter } from '../data/campaigns';
import { OFFICER_MAP } from '../data/officers';
import {
  CLASS_PROMOTION_COSTS,
  getNextCourtRank,
  getPromotedClassTitle,
  WAR_DOCTRINE_MAP,
} from '../data/progression';
import { audioEngine } from '../engine/audioEngine';
import {
  computeDomesticBonuses,
  computeGarrisonEffects,
  computeMaxTroops,
  createDefaultOfficerProgress,
  type DomesticCommandId,
} from '../engine/domesticEngine';
import { consumeTurnFood, initBattleUnits } from '../engine/tacticalEngine';
import type { CampTabId, ConsumableId, EquipmentSlot, GameState, GarrisonId, WarDoctrineId } from '../types/game';
import { DeployFormationTab } from './council/DeployFormationTab';
import { BlacksmithTab, BondGardenTab, PrisonTab, PromotionTab } from './council/FacilityTabs';
import { OfficerPortraitImg } from './council/OfficerPortraitImg';
import { OfficerShowcasePanel } from './council/OfficerShowcasePanel';
import { StrategicOverviewTab } from './council/StrategicOverviewTab';

export type { CampTabId };
type RosterFilter = 'all' | 'deploy' | 'domestic' | 'upgrade';
type RosterSort = 'deploy' | 'war' | 'int' | 'pol';

interface CouncilViewProps {
  state: GameState;
  activeTutorialTab?: CampTabId;
  onRunDomestic: (cmd: DomesticCommandId, officerId: string) => void;
  onAutoDomestic: () => void;
  onOpenBond: (officerId: string) => void;
  onOpenDiplomacy: () => void;
  onOpenCodex: (officerId?: string) => void;
  onStartBattle: (chapterOverride?: number) => void;
  onToggleDeploy: (officerId: string) => void;
  onReplenishOfficer: (officerId: string) => void;
  onReplenishAll: () => void;
  onBuyEquipment: (itemId: string) => void;
  onBuyAndEquip: (officerId: string, itemId: string) => void;
  onEquipBlacksmith: (officerId: string, itemId: string) => void;
  onAutoEquipBest: (officerId: string) => void;
  onForgeEquipment: (officerId: string, slot: 'weapon' | 'armor') => void;
  onBuyConsumable: (id: ConsumableId) => void;
  onEquipTreasure: (officerId: string, treasureId: string) => void;
  onPromoteRank: (officerId: string) => void;
  onPromoteClass: (officerId: string) => void;
  onSwearDual: (dualSkillId: string) => void;
  onOpenPrisoner: (officerId: string) => void;
  onReorderDeploy: (officerId: string, dir: 'left' | 'right') => void;
  onAutoDeploy: () => void;
  onSelectDoctrine: (doctrineId: WarDoctrineId) => void;
  onAssignGarrison: (garrisonId: GarrisonId, officerId: string | null) => void;
  onAutoAssignGarrison: () => void;
}

const FACILITY_META: Record<
  CampTabId,
  { bg: string; title: string; subtitle: string; hanja: string }
> = {
  overview: {
    bg: './assets/bg/council_hall.webp',
    title: '어전 본청 · 천하군의',
    subtitle: '초한 천하의 형세를 살피고 군략과 4부 내정을 집행하십시오.',
    hanja: '軍議廳',
  },
  deploy: {
    bg: './assets/domestic/bg_barracks_drill.webp',
    title: '대군영 열병장 · 출진 편성',
    subtitle: '슬롯 순서를 배치하고 예비병으로 전군의 실병력을 완편하십시오.',
    hanja: '閱兵場',
  },
  blacksmith: {
    bg: './assets/domestic/bg_blacksmith_forge.webp',
    title: '황실 대장간 · 병기창',
    subtitle: '명품 무기·갑주·군마를 조달하고 최대 5성까지 담금질하십시오.',
    hanja: '冶鐵監',
  },
  promotion: {
    bg: './assets/bg/debate_pavilion.webp',
    title: '봉선 서임전 · 전직소',
    subtitle: '공을 세운 여걸·장수에게 관직 교지와 상위 병과를 하사하십시오.',
    hanja: '封禪殿',
  },
  prison: {
    bg: './assets/domestic/bg_prison_pavilion.webp',
    title: '군옥 회유청 · 심문실',
    subtitle: '생포한 적장을 명분 설전과 극진한 예우로 귀순시켜 천하를 얻으십시오.',
    hanja: '回諭廳',
  },
  bond: {
    bg: './assets/bg/bond_garden.webp',
    title: '월하 화원 · 천명서약단',
    subtitle: '깊은 인연을 맺고 2인 양면 컷인 합체 연환 오의를 개방하십시오.',
    hanja: '花影苑',
  },
};

export const CouncilView: React.FC<CouncilViewProps> = ({
  state,
  activeTutorialTab,
  onRunDomestic,
  onAutoDomestic,
  onOpenBond,
  onOpenDiplomacy,
  onOpenCodex,
  onStartBattle,
  onToggleDeploy,
  onReplenishOfficer,
  onReplenishAll,
  onBuyEquipment,
  onBuyAndEquip,
  onEquipBlacksmith,
  onAutoEquipBest,
  onForgeEquipment,
  onBuyConsumable,
  onEquipTreasure,
  onPromoteRank,
  onPromoteClass,
  onSwearDual,
  onOpenPrisoner,
  onReorderDeploy,
  onAutoDeploy,
  onSelectDoctrine,
  onAssignGarrison,
  onAutoAssignGarrison,
}) => {
  const defaultAdjutant = state.faction === 'chu' ? 'yuji' : 'lvzhi';
  const [selectedOfficerId, setSelectedOfficerId] = useState(defaultAdjutant);
  const [activeTab, setActiveTab] = useState<CampTabId>('overview');
  const [shopSlot, setShopSlot] = useState<EquipmentSlot>('weapon');
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>('all');
  const [rosterSort, setRosterSort] = useState<RosterSort>('deploy');
  const [selectedMetricTip, setSelectedMetricTip] = useState<{ title: string; detail: string } | null>(null);

  useEffect(() => {
    if (activeTutorialTab) {
      setActiveTab(activeTutorialTab);
    }
  }, [activeTutorialTab]);

  const stage = getStageByChapter(state.chapter);
  const maxSlots = stage.maxDeploySlots ?? 7;
  const adjutant = OFFICER_MAP[selectedOfficerId] ?? OFFICER_MAP[defaultAdjutant];
  const bonuses = computeDomesticBonuses(state.domestic);
  const garrisonEffects = useMemo(() => computeGarrisonEffects(state), [state]);
  const activeDoctrine = WAR_DOCTRINE_MAP[state.warDoctrine ?? 'vanguard_rush'];
  const facility = FACILITY_META[activeTab];

  const recruitedOfficers = useMemo(() => {
    return state.recruitedIds
      .map((id) => OFFICER_MAP[id])
      .filter((o): o is NonNullable<typeof o> => Boolean(o));
  }, [state.recruitedIds]);

  const canUpgradeOfficer = (oid: string): boolean => {
    const p = state.officerProgress[oid];
    if (!p) return false;
    const nextRank = getNextCourtRank(p.rankId);
    const rankReady = Boolean(nextRank && p.level >= nextRank.minLevel && state.domestic.gold >= nextRank.costGold);
    const tierReq = p.classTier < 3 ? CLASS_PROMOTION_COSTS[(p.classTier + 1) as 2 | 3] : undefined;
    const classReady = Boolean(
      tierReq &&
      p.level >= tierReq.minLevel &&
      (state.consumables.promotion_seal ?? 0) >= tierReq.seals &&
      state.domestic.gold >= tierReq.gold,
    );
    return rankReady || classReady;
  };

  const woundedOfficersCount = useMemo(() => {
    return state.deployRoster.filter((oid) => {
      const p = state.officerProgress[oid] ?? createDefaultOfficerProgress(oid, state.domestic.training);
      return p.troops < computeMaxTroops(oid, p, state.domestic.training);
    }).length;
  }, [state.deployRoster, state.officerProgress, state.domestic.training]);

  const hasEmptyEquipWithStock = useMemo(() => {
    const stockItems = Object.entries(state.equipmentStock).filter(([, cnt]) => cnt > 0);
    if (stockItems.length === 0) return false;
    return state.deployRoster.some((oid) => {
      const p = state.officerProgress[oid];
      if (!p) return false;
      return !p.equipment.weapon || !p.equipment.armor || !p.equipment.mount;
    });
  }, [state.deployRoster, state.equipmentStock, state.officerProgress]);

  const upgradableCount = useMemo(() => {
    return state.recruitedIds.filter((oid) => canUpgradeOfficer(oid)).length;
  }, [state.recruitedIds, state.officerProgress, state.domestic.gold, state.consumables.promotion_seal]);

  const deployedTroopsTotal = state.deployRoster.reduce((sum, oid) => {
    const p = state.officerProgress[oid] ?? createDefaultOfficerProgress(oid, state.domestic.training);
    return sum + p.troops;
  }, 0);

  // 현재 전역 기준 적 예상 병력 및 턴당 예상 군량 소모량
  const previewUnits = useMemo(() => {
    return initBattleUnits(
      stage,
      state.faction,
      state.difficulty,
      state.domestic.training,
      state.equippedTreasures,
      state.enemyMoralePenaltyNext,
      state.officerProgress,
      state.deployRoster,
      {
        order: state.domestic.order,
        doctrine: state.warDoctrine,
        garrisonMoraleDrain: garrisonEffects.enemyMoraleDrain,
        codexStatBonus: state.codexStatBonus,
        codexLeadChaBonus: state.codexLeadChaBonus,
      },
    );
  }, [
    stage,
    state.faction,
    state.difficulty,
    state.domestic.training,
    state.domestic.order,
    state.equippedTreasures,
    state.enemyMoralePenaltyNext,
    state.officerProgress,
    state.deployRoster,
    state.warDoctrine,
    state.codexStatBonus,
    state.codexLeadChaBonus,
    garrisonEffects.enemyMoraleDrain,
  ]);

  const estTurnFood = useMemo(() => {
    return consumeTurnFood(state.domestic.food, previewUnits, {
      agriculture: state.domestic.agriculture,
      doctrine: state.warDoctrine,
      extraSavePct: garrisonEffects.extraFoodSavePct,
    }).consumed;
  }, [state.domestic.food, previewUnits, state.domestic.agriculture, state.warDoctrine, garrisonEffects.extraFoodSavePct]);

  const enemyTotalPreview = useMemo(() => {
    return previewUnits.filter((u) => u.side === 'enemy').reduce((s, u) => s + u.hp, 0);
  }, [previewUnits]);

  const sustainTurns = Math.max(0, Math.floor(state.domestic.food / Math.max(1, estTurnFood)));

  const sortedFilteredRoster = useMemo(() => {
    const list = recruitedOfficers.filter((off) => {
      if (rosterFilter === 'deploy') return state.deployRoster.includes(off.id);
      if (rosterFilter === 'domestic') return off.stats.pol >= 72 || off.stats.cha >= 78;
      if (rosterFilter === 'upgrade') {
        const p = state.officerProgress[off.id] ?? createDefaultOfficerProgress(off.id, state.domestic.training);
        const maxT = computeMaxTroops(off.id, p, state.domestic.training);
        return canUpgradeOfficer(off.id) || p.troops < maxT;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (rosterSort === 'war') return b.stats.war - a.stats.war;
      if (rosterSort === 'int') return b.stats.int - a.stats.int;
      if (rosterSort === 'pol') return b.stats.pol - a.stats.pol;
      const aDep = Number(state.deployRoster.includes(a.id));
      const bDep = Number(state.deployRoster.includes(b.id));
      if (aDep !== bDep) return bDep - aDep;
      return Number(b.isFullBody) - Number(a.isFullBody);
    });
  }, [recruitedOfficers, rosterFilter, rosterSort, state.deployRoster, state.officerProgress, state.domestic.training, state.domestic.gold, state.consumables.promotion_seal]);

  // 어전 주청 배너 데이터 (지표 도움말 클릭 > 최근 행동 보고 > 수석 군사 브리핑)
  const advisorFallbackId = state.faction === 'chu' ? 'fanzeng' : 'zhangliang';
  const advisorBanner = selectedMetricTip
    ? {
        speakerId: advisorFallbackId,
        title: `지표 해설 · ${selectedMetricTip.title}`,
        detail: selectedMetricTip.detail,
        isGreatSuccess: false,
        timestamp: 0,
      }
    : state.lastCouncilReport ?? {
        speakerId: advisorFallbackId,
        title: `수석 군사 ${OFFICER_MAP[advisorFallbackId]?.name ?? ''}의 출진 브리핑`,
        detail:
          state.domestic.actionPoints > 0
            ? `제${state.chapter}장 「${stage.locationName}」 출격 전 명령서(AP) ${state.domestic.actionPoints}장이 남아 있습니다. 최적 담당관으로 내정을 집행하고 군략을 고르신 뒤 출진하십시오.`
            : `내정 집행을 마쳤습니다! 대장간 장비와 출진 진용을 점검하신 뒤 제${state.chapter}장으로 진군하시옵소서.`,
        isGreatSuccess: false,
        timestamp: 0,
      };
  const advisorOfficer = OFFICER_MAP[advisorBanner.speakerId] ?? OFFICER_MAP[advisorFallbackId];

  const tabs: Array<{ id: CampTabId; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: '내정·형세', icon: <Map size={14} />, badge: state.domestic.actionPoints || undefined },
    { id: 'deploy', label: '편성·충원', icon: <Users size={14} />, badge: woundedOfficersCount || undefined },
    { id: 'blacksmith', label: '대장간·군수', icon: <Anvil size={14} /> },
    { id: 'promotion', label: '관직·전직', icon: <Award size={14} />, badge: upgradableCount || undefined },
    { id: 'prison', label: '포로 심문옥', icon: <ShieldAlert size={14} />, badge: state.captives.length || undefined },
    { id: 'bond', label: '화원·합체오의', icon: <Heart size={14} /> },
  ];

  const handleJumpToEquipSlot = (slot: EquipmentSlot) => {
    setShopSlot(slot);
    setActiveTab('blacksmith');
  };

  const domesticDone = state.domestic.actionPoints === 0;
  const equipOrTroopNeedsAction = woundedOfficersCount > 0 || hasEmptyEquipWithStock;
  const hideQuickStripOnDesktop = activeTab === 'overview' || activeTab === 'deploy' || activeTab === 'prison';

  const handleMetricClick = (title: string, detail: string) => {
    setSelectedMetricTip((prev) => (prev?.title === title ? null : { title, detail }));
  };

  return (
    <main
      className="council-view"
      style={{ backgroundImage: `url('${facility.bg}')` }}
    >
      <div className="council-backdrop-tint">
        {/* 상단 국력 지표 6종 (클릭 시 어전 배너에 쉬운 해설 표시) */}
        <div className="stats-strip">
          <button
            type="button"
            className="metric-box metric-box-btn"
            onClick={() => handleMetricClick('군자금 (냥)', `대장간 장비 구매·5성 담금질·병력 충원·승진에 쓰입니다. 상업 수치(${state.domestic.commerce})가 높을수록 장마다 세수(+${bonuses.chapterTaxGold}냥)가 늘고 상점 할인(${bonuses.shopDiscountPct}%)이 적용됩니다.`)}
          >
            <span className="metric-label"><Coins size={12} /> 군자금</span>
            <span className="metric-val">{state.domestic.gold.toLocaleString()}냥</span>
            <span className="metric-sub">
              세수 +{bonuses.chapterTaxGold} · 할인 {bonuses.shopDiscountPct}%
            </span>
          </button>
          <button
            type="button"
            className="metric-box metric-box-btn"
            onClick={() => handleMetricClick('행군 군량 (석)', `전투 중 매 턴 아군 총 병력에 비례해 군량이 소모됩니다(예상 턴당 -${estTurnFood}석, 약 ${sustainTurns}턴 유지). 0석이 되면 기아로 사기·공격력이 떨어지므로 둔전을 올려 소모를 줄이세요.`)}
          >
            <span className="metric-label"><Wheat size={12} /> 행군 군량</span>
            <span className="metric-val">{state.domestic.food.toLocaleString()}석</span>
            <span className="metric-sub">
              약 {sustainTurns}턴 · 수확 +{bonuses.chapterHarvestFood}
            </span>
          </button>
          <button
            type="button"
            className="metric-box metric-box-btn"
            onClick={() => handleMetricClick('예비 병력 · 민심', `예비 병력은 손실된 출진 부대를 다시 채우는 데 쓰입니다. 민심(${state.domestic.order})이 높을수록 출진 초기 사기(+${bonuses.moraleBonus})와 매 장 의용병(+${bonuses.chapterVolunteerTroops}명)이 늘어납니다.`)}
          >
            <span className="metric-label"><Users size={12} /> 예비 병력 · 민심</span>
            <span className="metric-val">{state.domestic.reserveTroops.toLocaleString()}명</span>
            <span className="metric-sub">
              민심 {state.domestic.order} (사기+{bonuses.moraleBonus}·의용+{bonuses.chapterVolunteerTroops})
            </span>
          </button>
          <button
            type="button"
            className="metric-box metric-box-btn"
            onClick={() => handleMetricClick('출진 · 예상 전력', `이번 전역에는 최대 ${maxSlots}기까지 출전할 수 있습니다. 현재 출진 총 병력(${deployedTroopsTotal.toLocaleString()}명)과 적 총 병력(${enemyTotalPreview.toLocaleString()}명)을 비교해 준비 상태를 점검하세요.`)}
          >
            <span className="metric-label"><Shield size={12} /> 출진 · 예상 전력</span>
            <span className="metric-val" style={{ fontSize: '0.92rem' }}>
              {state.deployRoster.length}/{maxSlots}기 · {deployedTroopsTotal.toLocaleString()}
            </span>
            <span className="metric-sub" style={{ color: deployedTroopsTotal >= enemyTotalPreview ? '#85e0a3' : '#ffab8c' }}>
              vs 적 {enemyTotalPreview.toLocaleString()}명 ({deployedTroopsTotal >= enemyTotalPreview ? '우세' : '열세'})
            </span>
          </button>
          <button
            type="button"
            className="metric-box metric-box-btn"
            onClick={() => handleMetricClick('명령서(AP) · 훈련', `매 장마다 명령서(AP) ${state.domestic.maxActionPoints}장이 충전됩니다. AP가 남아 있으면 [⚡ 자동 위임]이나 4부 내정을 집행하세요. 훈련(${state.domestic.training})은 전 부대 최대 병력을 증감시킵니다.`)}
          >
            <span className="metric-label">명령서(AP) · 훈련</span>
            <span className="metric-val" style={{ color: state.domestic.actionPoints > 0 ? '#ffe48f' : '#bfb098' }}>
              AP {state.domestic.actionPoints}/{state.domestic.maxActionPoints} · {state.domestic.training}
            </span>
            <span className="metric-sub">
              훈련 병력 {bonuses.trainingTroopBonus >= 0 ? `+${bonuses.trainingTroopBonus}` : bonuses.trainingTroopBonus}명
            </span>
          </button>
          <button
            type="button"
            className="metric-box metric-box-btn"
            onClick={() => handleMetricClick('휘하 · 포로 · 군략', `총 40인의 여걸·명장 중 현재 ${state.recruitedIds.length}인이 합류했습니다. 전장에서 생포한 포로는 [포로 심문옥]에서 귀순시키며, 군략 「${activeDoctrine.name}」의 효과(${activeDoctrine.shortEffect})가 전투에 적용됩니다.`)}
          >
            <span className="metric-label">휘하 · 포로 · 군략</span>
            <span className="metric-val" style={{ fontSize: '0.92rem' }}>
              {state.recruitedIds.length}/40 · 포로 {state.captives.length}
            </span>
            <span className="metric-sub">{activeDoctrine.name}</span>
          </button>
        </div>

        {/* 어전 주청 배너 + 원클릭 출진 점검 알림칩 */}
        <div className={`koei-frame council-advisor-banner ${advisorBanner.isGreatSuccess ? 'is-great' : ''}`}>
          <div className="advisor-left">
            {advisorOfficer && (
              <OfficerPortraitImg
                src={advisorOfficer.bustUrl}
                alt={advisorOfficer.name}
                className="advisor-avatar"
              />
            )}
            <div style={{ minWidth: 0 }}>
              <div className="advisor-title-row">
                {advisorBanner.isGreatSuccess && <span className="seal-stamp advisor-great-seal">大成功</span>}
                <strong>{advisorBanner.title}</strong>
                {selectedMetricTip && (
                  <button
                    type="button"
                    className="filter-chip"
                    style={{ marginLeft: 6, padding: '1px 7px', fontSize: '0.68rem' }}
                    onClick={() => setSelectedMetricTip(null)}
                  >
                    브리핑 복귀
                  </button>
                )}
              </div>
              <p>{advisorBanner.detail}</p>
            </div>
          </div>

          <div className="advisor-alert-chips">
            {state.domestic.actionPoints > 0 && (
              <button type="button" className="alert-chip gold" onClick={() => setActiveTab('overview')}>
                미사용 AP {state.domestic.actionPoints}장
              </button>
            )}
            {woundedOfficersCount > 0 && (
              <button type="button" className="alert-chip red" onClick={() => setActiveTab('deploy')}>
                병력 손실 {woundedOfficersCount}기
              </button>
            )}
            {upgradableCount > 0 && (
              <button type="button" className="alert-chip jade" onClick={() => setActiveTab('promotion')}>
                승진·전직 {upgradableCount}인
              </button>
            )}
            {state.captives.length > 0 && (
              <button type="button" className="alert-chip amber" onClick={() => setActiveTab('prison')}>
                포로 심문 {state.captives.length}명
              </button>
            )}
          </div>
        </div>

        <div className="council-grid">
          {/* 좌측 선택 무장 전신 · 5대 능력치 · 4슬롯 장비 쇼케이스 */}
          <OfficerShowcasePanel
            state={state}
            officer={adjutant}
            onReplenishOfficer={onReplenishOfficer}
            onOpenCodex={onOpenCodex}
            onJumpToEquipSlot={handleJumpToEquipSlot}
          />

          {/* 중앙 군막 본영 6탭 워크스페이스 */}
          <section className="koei-frame council-map-card">
            {/* 상단 전역 출진 헤더 */}
            <div className="council-workspace-head">
              <div>
                <div style={{ fontSize: '0.75rem', color: '#c9a050', fontFamily: 'var(--font-serif)' }}>
                  군막 본영 · {stage.locationName} ({state.chapter}/6 전역) · 군략 「{activeDoctrine.name}」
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

            {/* 초보자용 3단계 출격 준비 체크리스트 스텝퍼 */}
            <div id="council-prep-stepper" className="council-prep-stepper" aria-label="출격 전 3단계 준비 체크리스트">
              <div className={`prep-step-btn ${domesticDone ? 'is-done' : 'is-todo'}`}>
                <button
                  type="button"
                  className="prep-step-main"
                  onClick={() => setActiveTab('overview')}
                >
                  <span className="prep-step-idx">
                    {domesticDone ? <CheckCircle2 size={14} /> : '1'}
                  </span>
                  <span className="prep-step-copy">
                    <strong>1단계 · 내정 집행</strong>
                    <small>{domesticDone ? '✓ AP 완료' : `AP ${state.domestic.actionPoints}장 남음`}</small>
                  </span>
                </button>
                {!domesticDone && (
                  <button
                    type="button"
                    className="prep-step-quick-btn"
                    onClick={onAutoDomestic}
                    title="남은 AP를 최적 담당관에게 자동 위임합니다"
                  >
                    <Zap size={11} /> 자동 위임
                  </button>
                )}
              </div>

              <button
                type="button"
                className={`prep-step-btn prep-step-solo ${equipOrTroopNeedsAction ? 'is-todo' : 'is-done'}`}
                onClick={() => setActiveTab(woundedOfficersCount > 0 ? 'deploy' : 'blacksmith')}
              >
                <span className="prep-step-idx">
                  {equipOrTroopNeedsAction ? '2' : <CheckCircle2 size={14} />}
                </span>
                <span className="prep-step-copy">
                  <strong>2단계 · 장비·병력 정비</strong>
                  <small>
                    {woundedOfficersCount > 0
                      ? `손실 ${woundedOfficersCount}기 충원`
                      : hasEmptyEquipWithStock
                        ? '재고 장비 미장착'
                        : '✓ 출진 준비 완료'}
                  </small>
                </span>
              </button>

              <button
                type="button"
                className="prep-step-btn prep-step-solo is-launch"
                onClick={() => onStartBattle(state.chapter)}
              >
                <span className="prep-step-idx"><Swords size={13} /></span>
                <span className="prep-step-copy">
                  <strong>3단계 · 전술 출진</strong>
                  <small>제{state.chapter}장 「{stage.locationName}」</small>
                </span>
              </button>
            </div>

            {/* 6탭 바 */}
            <nav className="camp-tabs" aria-label="군막 본영 메뉴">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  id={`camp-tab-${t.id}`}
                  type="button"
                  className={`camp-tab-btn ${activeTab === t.id ? 'active' : ''}`}
                  onClick={() => {
                    audioEngine.playSfx('tab');
                    setActiveTab(t.id);
                  }}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {t.badge ? <span className="camp-tab-badge">{t.badge}</span> : null}
                </button>
              ))}
            </nav>

            {/* 탭별 시설 히어로 일러스트 배너 */}
            <div
              className="facility-hero-banner"
              style={{ backgroundImage: `url('${facility.bg}')` }}
            >
              <div className="facility-hero-overlay">
                <span className="facility-hanja-seal">{facility.hanja}</span>
                <div>
                  <h3>{facility.title}</h3>
                  <p>{facility.subtitle}</p>
                </div>
              </div>
            </div>

            {/* 빠른 무장 전환 가로 스트립 (모바일·장비/전직/화원 탭 편의) */}
            <div
              className={`camp-quick-officer-strip ${hideQuickStripOnDesktop ? 'hide-on-desktop-redundant' : ''}`}
              aria-label="빠른 무장 전환"
            >
              {recruitedOfficers.map((off) => {
                const isActive = selectedOfficerId === off.id;
                const up = canUpgradeOfficer(off.id);
                return (
                  <button
                    key={off.id}
                    type="button"
                    className={`quick-off-pill ${isActive ? 'active' : ''}`}
                    onClick={() => setSelectedOfficerId(off.id)}
                  >
                    <OfficerPortraitImg src={off.bustUrl} alt={off.name} />
                    <span>{off.name}</span>
                    {up && <em className="quick-up-dot">昇</em>}
                  </button>
                );
              })}
            </div>

            {/* 탭 본문 */}
            {activeTab === 'overview' && (
              <StrategicOverviewTab
                state={state}
                deployedTroopsTotal={deployedTroopsTotal}
                estTurnFood={estTurnFood}
                onRunDomestic={onRunDomestic}
                onAutoDomestic={onAutoDomestic}
                onSelectDoctrine={onSelectDoctrine}
                onAssignGarrison={onAssignGarrison}
                onAutoAssignGarrison={onAutoAssignGarrison}
                onOpenDiplomacy={onOpenDiplomacy}
                onStartBattle={onStartBattle}
              />
            )}

            {activeTab === 'deploy' && (
              <DeployFormationTab
                state={state}
                maxSlots={maxSlots}
                recruitedOfficers={recruitedOfficers}
                deployedTroopsTotal={deployedTroopsTotal}
                estTurnFood={estTurnFood}
                onSelectOfficer={setSelectedOfficerId}
                onToggleDeploy={onToggleDeploy}
                onReplenishOfficer={onReplenishOfficer}
                onReplenishAll={onReplenishAll}
                onReorderDeploy={onReorderDeploy}
                onAutoDeploy={onAutoDeploy}
              />
            )}

            {activeTab === 'blacksmith' && (
              <BlacksmithTab
                state={state}
                adjutant={adjutant}
                shopSlot={shopSlot}
                onChangeSlot={setShopSlot}
                onBuyEquipment={onBuyEquipment}
                onBuyAndEquip={onBuyAndEquip}
                onEquipBlacksmith={onEquipBlacksmith}
                onAutoEquipBest={onAutoEquipBest}
                onForgeEquipment={onForgeEquipment}
                onBuyConsumable={onBuyConsumable}
                onEquipTreasure={onEquipTreasure}
              />
            )}

            {activeTab === 'promotion' && (
              <PromotionTab
                state={state}
                adjutant={adjutant}
                onPromoteRank={onPromoteRank}
                onPromoteClass={onPromoteClass}
              />
            )}

            {activeTab === 'prison' && (
              <PrisonTab state={state} onOpenPrisoner={onOpenPrisoner} />
            )}

            {activeTab === 'bond' && (
              <BondGardenTab
                state={state}
                adjutant={adjutant}
                onOpenBond={onOpenBond}
                onSwearDual={onSwearDual}
              />
            )}

            <div className="battle-log-box" style={{ marginTop: 12 }}>
              {state.tacticalLog.slice(0, 5).map((line, i) => (
                <div key={i}>• {line}</div>
              ))}
            </div>
          </section>

          {/* 우측 휘하 무장 명부 (필터 · 정렬 · 승진 昇 배지 · 미니 병력 바) */}
          <aside className="koei-frame" style={{ padding: 12 }}>
            <div className="roster-head-row">
              <h3 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: '0.96rem', color: '#ebd08c' }}>
                휘하 무장 명부 ({sortedFilteredRoster.length}/{recruitedOfficers.length})
              </h3>
              <select
                className="codex-input roster-sort-select"
                aria-label="무장 명부 정렬"
                value={rosterSort}
                onChange={(e) => setRosterSort(e.target.value as RosterSort)}
              >
                <option value="deploy">출진순</option>
                <option value="war">무력순</option>
                <option value="int">지력순</option>
                <option value="pol">정치순</option>
              </select>
            </div>

            <div className="roster-filter-chips">
              {([
                ['all', '전체'],
                ['deploy', '출진'],
                ['domestic', '내정'],
                ['upgrade', '육성·충원'],
              ] as Array<[RosterFilter, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`filter-chip ${rosterFilter === id ? 'active' : ''}`}
                  onClick={() => setRosterFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="roster-scroll-list">
              {sortedFilteredRoster.map((off) => {
                const bond = state.bonds[off.id];
                const p = state.officerProgress[off.id] ?? createDefaultOfficerProgress(off.id, state.domestic.training);
                const maxT = computeMaxTroops(off.id, p, state.domestic.training);
                const isDeployed = state.deployRoster.includes(off.id);
                const canUp = canUpgradeOfficer(off.id);
                const wounded = p.troops < maxT;

                return (
                  <button
                    key={off.id}
                    type="button"
                    className={`mini-officer-row ${selectedOfficerId === off.id ? 'active' : ''}`}
                    onClick={() => setSelectedOfficerId(off.id)}
                  >
                    <OfficerPortraitImg src={off.bustUrl} alt={off.name} className="mini-officer-avatar" />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.86rem', whiteSpace: 'nowrap' }}>
                          {off.name}
                          {isDeployed && <span className="deploy-mini-dot">出</span>}
                          {canUp && <span className="upgrade-mini-dot">昇</span>}
                        </strong>
                        <span style={{ fontSize: '0.68rem', color: '#ebd08c', whiteSpace: 'nowrap' }}>
                          Lv.{p.level} · ♥{bond?.level ?? 1}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.69rem', color: '#c2b296' }}>
                        {getPromotedClassTitle(off.unitClass, p.classTier)} · 무{off.stats.war}/지{off.stats.int}/정{off.stats.pol}
                      </div>
                      <div className="camp-mini-bar" style={{ height: 4, marginTop: 4 }}>
                        <div
                          style={{
                            width: `${Math.min(100, (p.troops / Math.max(1, maxT)) * 100)}%`,
                            background: wounded ? '#e06046' : '#53c982',
                          }}
                        />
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

export default CouncilView;
