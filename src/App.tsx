import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BookOpen, HelpCircle, Home, Menu, Save, Settings, Volume2, VolumeX } from 'lucide-react';
import { getStageByChapter } from './data/campaigns';
import { OFFICER_MAP } from './data/officers';
import { audioEngine } from './engine/audioEngine';
import {
  clearBattleCheckpoint,
  loadBattleCheckpoint,
  type BattleCheckpointData,
} from './engine/battleCheckpointEngine';
import {
  addBondPoints,
  assignGarrisonCommander,
  autoAssignGarrisons,
  autoEquipBestStock,
  autoExecuteDomesticTurn,
  autoOptimizeDeployRoster,
  buyAndEquipBlacksmithItem,
  buyConsumable,
  buyEquipment,
  computeDomesticBonuses,
  computeGarrisonEffects,
  computeMaxTroops,
  createDefaultOfficerProgress,
  createInitialGameState,
  equipBlacksmithItem,
  equipTreasure,
  executeDomesticCommand,
  forgeOfficerEquipment,
  grantOfficerProgressExp,
  promoteOfficerClass,
  promoteOfficerRank,
  reorderDeployOfficer,
  replenishAllDeployedTroops,
  replenishOfficerTroops,
  resolvePrisonerAction,
  setWarDoctrine,
  swearDualBond,
  toggleDeployOfficer,
  type DomesticCommandId,
} from './engine/domesticEngine';
import {
  applyNewGamePlusToState,
  computeCodexCompletionBonuses,
  loadMetaProgression,
  recordCampaignClear,
  saveMetaProgression,
  syncMetaFromGameState,
  type MetaProgressionState,
} from './engine/metaEngine';
import { hasAnySave, listSaves, loadGame, saveGame } from './engine/saveEngine';
import {
  applySettingsToDomAndAudio,
  loadUserSettings,
  resetUserSettings,
  saveUserSettings,
  type UserSettingsState,
} from './engine/settingsEngine';
import {
  BATTLE_TUTORIAL_STEPS,
  COUNCIL_TUTORIAL_STEPS,
  loadTutorialState,
  markTutorialDone,
  type TutorialProgressState,
} from './engine/tutorialEngine';
import type {
  BattleSummaryPayload,
  CaptiveRecord,
  ConsumableId,
  DialogueChoice,
  DifficultyId,
  GameState,
  PlayableFactionId,
} from './types/game';
import { TitleScreen } from './components/TitleScreen';
import type { GuideTabId } from './components/tutorial/TutorialGuideModal';

// v2.5.0 코드 스플리팅: 초기 타이틀 번들 경량화를 위해 주요 화면·모달 지연 로딩
const BondDialogueModal = lazy(() => import('./components/BondDialogueModal'));
const CouncilView = lazy(() => import('./components/CouncilView'));
const DebateModal = lazy(() => import('./components/DebateModal'));
const EndingGalleryModal = lazy(() => import('./components/EndingGalleryModal'));
const OfficerCodexModal = lazy(() => import('./components/OfficerCodexModal'));
const PrisonerModal = lazy(() => import('./components/PrisonerModal'));
const SaveSlotModal = lazy(() => import('./components/SaveSlotModal'));
const SettingsModal = lazy(() => import('./components/SettingsModal'));
const TacticalBoardView = lazy(() => import('./components/TacticalBoardView'));
const InteractiveTutorialOverlay = lazy(() => import('./components/tutorial/InteractiveTutorialOverlay'));
const TutorialGuideModal = lazy(() => import('./components/tutorial/TutorialGuideModal'));

export const App: React.FC = () => {
  const [selectedFaction, setSelectedFaction] = useState<PlayableFactionId>('han');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>('koei');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [activeStageChapter, setActiveStageChapter] = useState<number>(1);

  const [codexOpen, setCodexOpen] = useState(false);
  const [codexInitialId, setCodexInitialId] = useState<string>('yuji');
  const [saveOpen, setSaveOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [battleMenuOpen, setBattleMenuOpen] = useState(false);
  const [bondOfficerId, setBondOfficerId] = useState<string | null>(null);
  const [diploDebateOpen, setDiploDebateOpen] = useState(false);
  const [prisonerOfficerId, setPrisonerOfficerId] = useState<string | null>(null);
  const [prisonerDebateId, setPrisonerDebateId] = useState<string | null>(null);
  const [saveExists, setSaveExists] = useState(() => hasAnySave());
  const [audioUnlocked, setAudioUnlocked] = useState(() => audioEngine.isUnlocked());

  // v2.5.0 환경설정 · 메타 영구 progression · 체크포인트 복구
  const [userSettings, setUserSettings] = useState<UserSettingsState>(() => loadUserSettings());
  const [meta, setMeta] = useState<MetaProgressionState>(() => loadMetaProgression());
  const [ngPlusEnabled, setNgPlusEnabled] = useState(() => loadMetaProgression().clearCount > 0);
  const [savedCheckpoint, setSavedCheckpoint] = useState<BattleCheckpointData | null>(() => loadBattleCheckpoint());
  const [activeCheckpointToLoad, setActiveCheckpointToLoad] = useState<BattleCheckpointData | null>(null);

  const [guideOpen, setGuideOpen] = useState(false);
  const [guideInitialTab, setGuideInitialTab] = useState<GuideTabId>('flow');
  const [tutorialMode, setTutorialMode] = useState<null | 'council' | 'battle'>(null);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [tutorialProgress, setTutorialProgress] = useState<TutorialProgressState>(() => loadTutorialState());

  // 오디오 잠금 해제 상태 구독 (타이틀 안내 배지 연동)
  useEffect(() => audioEngine.subscribe(() => setAudioUnlocked(audioEngine.isUnlocked())), []);

  // 설정 변경 즉시 DOM 글자 크기 및 오디오 볼륨 반영
  useEffect(() => {
    applySettingsToDomAndAudio(userSettings);
  }, [userSettings]);

  // 전 화면 실음원 BGM 자동 전환 (타이틀 · 군막 · 전장 · 화원담소 · 엔딩 · 설전)
  useEffect(() => {
    if (!gameState) {
      audioEngine.startBgm('title');
      setTutorialMode(null);
      return;
    }
    if (bondOfficerId || gameState.phase === 'ending') {
      audioEngine.startBgm('bond');
      return;
    }
    if (diploDebateOpen || prisonerDebateId) {
      audioEngine.startBgm('duel');
      return;
    }
    if (gameState.phase === 'battle') audioEngine.startBgm('battle');
    else if (gameState.phase === 'council') audioEngine.startBgm('council');
  }, [gameState?.phase, gameState !== null, bondOfficerId, diploDebateOpen, prisonerDebateId]);

  // 군막 진입 시 최초 1회 입문 튜토리얼 자동 실행
  useEffect(() => {
    if (gameState?.phase === 'council' && !tutorialProgress.councilDone && tutorialMode === null) {
      setTutorialMode('council');
      setTutorialStep(0);
    }
  }, [gameState?.phase, tutorialProgress.councilDone, tutorialMode]);

  const updateSettings = (next: UserSettingsState) => {
    const saved = saveUserSettings(next);
    setUserSettings(saved);
  };

  const handleResetSettings = () => {
    const defaults = resetUserSettings();
    setUserSettings(defaults);
  };

  const commitState = (next: GameState) => {
    saveGame('auto', next);
    setSaveExists(true);
    setGameState(next);
    setMeta((prev) =>
      next.phase === 'ending'
        ? recordCampaignClear(prev, next)
        : syncMetaFromGameState(prev, next),
    );
  };

  const returnToTitle = () => {
    audioEngine.playSfx('click');
    setSavedCheckpoint(loadBattleCheckpoint());
    setActiveCheckpointToLoad(null);
    setGameState(null);
  };

  const openGuide = (tab: GuideTabId = 'flow') => {
    audioEngine.playSfx('tab');
    setGuideInitialTab(tab);
    setGuideOpen(true);
  };

  const closeTutorial = (kind: 'council' | 'battle') => {
    setTutorialMode(null);
    setTutorialStep(0);
    setTutorialProgress(markTutorialDone(kind));
  };

  const startNewCampaign = (factionOverride?: PlayableFactionId, forceNgPlus?: boolean) => {
    audioEngine.playSfx('drum');
    clearBattleCheckpoint();
    setSavedCheckpoint(null);
    setActiveCheckpointToLoad(null);

    const fac = factionOverride ?? selectedFaction;
    if (factionOverride) setSelectedFaction(fac);

    let init = createInitialGameState(fac, selectedDifficulty);
    const bonuses = computeCodexCompletionBonuses(meta, init.recruitedIds);
    init = {
      ...init,
      fastCombat: userSettings.defaultFastCombat,
      codexStatBonus: bonuses.allStatBonus,
      codexLeadChaBonus: bonuses.ldrChaBonus,
    };

    const useNg = forceNgPlus ?? (ngPlusEnabled && meta.clearCount > 0);
    if (useNg) {
      init = applyNewGamePlusToState(init, meta);
    }

    setActiveStageChapter(1);
    commitState(init);
    if (!tutorialProgress.councilDone) {
      setTutorialMode('council');
      setTutorialStep(0);
    }
  };

  const startSkirmish = () => {
    audioEngine.playSfx('drum');
    setGuideOpen(false);
    setActiveCheckpointToLoad(null);
    if (tutorialMode) setTutorialMode(null);

    if (gameState) {
      setActiveStageChapter(-1);
      setGameState({ ...gameState, phase: 'battle' });
      return;
    }
    const base = loadGame('auto') ?? createInitialGameState(selectedFaction, selectedDifficulty);
    setActiveStageChapter(-1);
    setGameState({ ...base, phase: 'battle', fastCombat: userSettings.defaultFastCombat });
  };

  const handleResumeCheckpoint = () => {
    const cp = loadBattleCheckpoint() ?? savedCheckpoint;
    if (!cp) return;
    audioEngine.playSfx('drum');
    const candidate =
      (gameState && gameState.faction === cp.faction ? gameState : null) ??
      (loadGame('auto')?.faction === cp.faction ? loadGame('auto') : null) ??
      listSaves().find((s) => s.faction === cp.faction)?.state ?? {
        ...createInitialGameState(cp.faction, selectedDifficulty),
        chapter: Math.max(1, cp.stageChapter),
      };
    setSaveOpen(false);
    setActiveCheckpointToLoad(cp);
    setActiveStageChapter(cp.stageChapter);
    setGameState({ ...candidate, phase: 'battle' });
  };

  const handleRunDomestic = (cmd: DomesticCommandId, officerId: string) => {
    if (!gameState) return;
    audioEngine.playSfx(cmd === 'commerce' ? 'coin' : 'click');
    commitState(executeDomesticCommand(gameState, cmd, officerId).nextState);
  };

  const handleAutoDomestic = () => {
    if (!gameState) return;
    audioEngine.playSfx('fanfare');
    commitState(autoExecuteDomesticTurn(gameState).nextState);
  };

  const handleAutoEquipBest = (officerId: string) => {
    if (!gameState) return;
    audioEngine.playSfx('anvil');
    commitState(autoEquipBestStock(gameState, officerId).nextState);
  };

  const handleBondComplete = (choice: DialogueChoice) => {
    if (!gameState || !bondOfficerId) return;
    audioEngine.playSfx('charm');
    const nextBonds = addBondPoints(gameState.bonds, bondOfficerId, choice.bondDelta);
    const offName = OFFICER_MAP[bondOfficerId]?.name ?? bondOfficerId;
    commitState({
      ...gameState,
      bonds: nextBonds,
      domestic: {
        ...gameState.domestic,
        actionPoints: Math.max(0, gameState.domestic.actionPoints - 1),
        gold: gameState.domestic.gold + (choice.goldBonus ?? 0),
        order: Math.min(100, gameState.domestic.order + (choice.moraleBonus ?? 0)),
      },
      tacticalLog: [
        `${offName}와 야간 화원에서 담소를 나누어 인연도가 +${choice.bondDelta} 올랐습니다.`,
        ...gameState.tacticalLog,
      ].slice(0, 16),
    });
    setBondOfficerId(null);
  };

  const handleDiplomacyFinish = (res: 'ally' | 'enemy' | 'draw') => {
    if (!gameState) return;
    setDiploDebateOpen(false);
    const stage = getStageByChapter(gameState.chapter);
    const targetId = stage.diplomacyTargetId;
    const targetOff = OFFICER_MAP[targetId];
    const nextRecruited = [...gameState.recruitedIds];
    const nextOwnedTreasures = [...gameState.ownedTreasureIds];
    const nextEquipped = { ...gameState.equippedTreasures };
    let moralePenalty = gameState.enemyMoralePenaltyNext;
    let msg = '';

    if (res === 'ally') {
      audioEngine.playSfx('fanfare');
      if (!nextRecruited.includes(targetId)) {
        nextRecruited.push(targetId);
        msg = `외교 설전 완승! ${targetOff.name}이(가) 천하의 명분에 감복하여 휘하에 합류했습니다!`;
        if (targetOff.treasureId && !nextOwnedTreasures.includes(targetOff.treasureId)) {
          nextOwnedTreasures.push(targetOff.treasureId);
          nextEquipped[targetId] = targetOff.treasureId;
        }
      } else {
        moralePenalty += 15;
        msg = '외교 설전 완승! 적 전선의 사기가 흔들려 다음 전역 적 사기 -15!';
      }
    } else {
      audioEngine.playSfx('drum');
      msg = `외교 교섭이 결렬되어 ${targetOff.name}을(를) 설득하지 못했습니다.`;
    }

    commitState({
      ...gameState,
      recruitedIds: nextRecruited,
      ownedTreasureIds: nextOwnedTreasures,
      equippedTreasures: nextEquipped,
      enemyMoralePenaltyNext: moralePenalty,
      diplomacyDoneChapter: [...gameState.diplomacyDoneChapter, gameState.chapter],
      domestic: {
        ...gameState.domestic,
        actionPoints: Math.max(0, gameState.domestic.actionPoints - 1),
      },
      tacticalLog: [msg, ...gameState.tacticalLog].slice(0, 16),
    });
  };

  const handlePrisonerDebateFinish = (res: 'ally' | 'enemy' | 'draw') => {
    if (!gameState || !prisonerDebateId) return;
    const oid = prisonerDebateId;
    setPrisonerDebateId(null);
    const out = resolvePrisonerAction(gameState, oid, res === 'ally' ? 'debate_win' : 'debate_lose');
    if (res === 'ally') {
      audioEngine.playSfx('fanfare');
      setPrisonerOfficerId(null);
    }
    commitState(out.nextState);
  };

  const handleBattleEnd = (summary: BattleSummaryPayload) => {
    if (!gameState || !summary.victory) return;
    audioEngine.playSfx('fanfare');
    clearBattleCheckpoint();
    setSavedCheckpoint(null);
    setActiveCheckpointToLoad(null);

    // 실습형 3합 교습전 결산 분기
    if (summary.isTutorialSkirmish) {
      const firstClear = !meta.skirmishDrillCleared;
      const nextMeta = saveMetaProgression({ ...meta, skirmishDrillCleared: true });
      setMeta(nextMeta);

      const bonusGold = (firstClear ? 300 : 80) + summary.goldLooted;
      const nextConsumables = { ...gameState.consumables };
      for (const cid of summary.lootedConsumables) {
        nextConsumables[cid] = (nextConsumables[cid] ?? 0) + 1;
      }
      if (firstClear) {
        nextConsumables.herb_pack = (nextConsumables.herb_pack ?? 0) + 1;
      }
      const nextEquipStock = { ...gameState.equipmentStock };
      for (const eid of summary.lootedEquipmentIds) {
        nextEquipStock[eid] = (nextEquipStock[eid] ?? 0) + 1;
      }
      const drillMsg = firstClear
        ? `입문 교습전 완수! 초회 포상 군자금 +${bonusGold}냥 · 회복약초 +1개를 지급받았습니다.`
        : `입문 교습전 재수련 완료! (+${bonusGold}냥)`;
      commitState({
        ...gameState,
        phase: 'council',
        consumables: nextConsumables,
        equipmentStock: nextEquipStock,
        domestic: {
          ...gameState.domestic,
          gold: gameState.domestic.gold + bonusGold,
        },
        lastCouncilReport: {
          speakerId: gameState.faction === 'chu' ? 'fanzeng' : 'zhangliang',
          title: '3합 입문 교습전 완수',
          detail: drillMsg,
          isGreatSuccess: firstClear,
          timestamp: Date.now(),
        },
        tacticalLog: [drillMsg, ...gameState.tacticalLog].slice(0, 16),
      });
      return;
    }

    const stage = getStageByChapter(summary.isTraining ? 0 : gameState.chapter);
    const featTurns = stage.feat.maxTurns ?? (summary.isTraining ? 6 : 8);
    const grade: 'S' | 'A' | 'B' = summary.turns <= featTurns ? 'S' : summary.turns <= featTurns + 3 ? 'A' : 'B';

    const nextOwned = [...gameState.ownedTreasureIds];
    if (!summary.isTraining && summary.featAchieved && stage.feat.rewardTreasureId && !nextOwned.includes(stage.feat.rewardTreasureId)) {
      nextOwned.push(stage.feat.rewardTreasureId);
    }

    // 참전 무장 실병력 · 레벨 · EXP 영구 반영
    const nextProgress = { ...gameState.officerProgress };
    for (const u of summary.survivingUnits) {
      const prev = nextProgress[u.officerId];
      if (!prev) continue;
      const updated = { ...prev, level: u.level, exp: u.exp };
      updated.maxTroops = computeMaxTroops(u.officerId, updated, gameState.domestic.training);
      updated.troops = Math.min(updated.maxTroops, Math.max(250, Math.round(u.troops)));
      nextProgress[u.officerId] = updated;
    }

    // 소모품 & 장비 전리품 반영
    const nextConsumables = { ...gameState.consumables };
    for (const cid of summary.lootedConsumables) {
      nextConsumables[cid] = (nextConsumables[cid] ?? 0) + 1;
    }
    if (summary.isTraining && summary.featAchieved) {
      nextConsumables.promotion_seal = (nextConsumables.promotion_seal ?? 0) + 1;
    }
    const nextEquipStock = { ...gameState.equipmentStock };
    for (const eid of summary.lootedEquipmentIds) {
      nextEquipStock[eid] = (nextEquipStock[eid] ?? 0) + 1;
    }

    // 정규 전역 후방 방면군 도독부 보상
    const garrisonEffects = !summary.isTraining ? computeGarrisonEffects(gameState) : null;
    let nextBonds = gameState.bonds;
    if (garrisonEffects) {
      for (const cid of garrisonEffects.bonusConsumables) {
        nextConsumables[cid] = (nextConsumables[cid] ?? 0) + 1;
      }
      for (const oid of garrisonEffects.assignedOfficerIds) {
        const prev = nextProgress[oid] ?? createDefaultOfficerProgress(oid, gameState.domestic.training);
        nextProgress[oid] = grantOfficerProgressExp(prev, oid, 65, gameState.domestic.training);
        nextBonds = addBondPoints(nextBonds, oid, 6);
      }
    }

    // 생포 포로 심문옥 등록
    const nextCaptives: CaptiveRecord[] = [...gameState.captives];
    for (const capId of summary.capturedOfficerIds) {
      if (gameState.recruitedIds.includes(capId)) continue;
      if (nextCaptives.some((c) => c.officerId === capId)) continue;
      nextCaptives.push({
        officerId: capId,
        capturedChapter: summary.isTraining ? 0 : gameState.chapter,
        capturedVia: 'battle',
        resistance: 70,
      });
    }

    // 정규 전역 스토리 합류 여걸 추가
    const nextRecruited = [...gameState.recruitedIds];
    if (!summary.isTraining) {
      if (gameState.chapter === 2 && !nextRecruited.includes('baqinger')) nextRecruited.push('baqinger');
      if (gameState.chapter === 4 && !nextRecruited.includes('pengyue')) nextRecruited.push('pengyue');
      if (gameState.chapter === 5 && !nextRecruited.includes('yingbu')) nextRecruited.push('yingbu');
    }

    const domesticBonus = computeDomesticBonuses(gameState.domestic);
    const spoilsMult = gameState.warDoctrine === 'spoils_hunt' ? 1.25 : 1;
    const baseBattleGold = (summary.featAchieved ? stage.feat.rewardGold : summary.isTraining ? 180 : 260) + summary.goldLooted;
    const rewardGold = Math.round(baseBattleGold * spoilsMult);
    const taxGold = (summary.isTraining ? Math.round(domesticBonus.chapterTaxGold * 0.4) : domesticBonus.chapterTaxGold) + (garrisonEffects?.extraTaxGold ?? 0);
    const harvestFood = (summary.isTraining ? Math.round(domesticBonus.chapterHarvestFood * 0.4) : domesticBonus.chapterHarvestFood) + (garrisonEffects?.extraHarvestFood ?? 0);
    const volunteerTroops = (summary.isTraining ? Math.round(domesticBonus.chapterVolunteerTroops * 0.4) : domesticBonus.chapterVolunteerTroops) + (garrisonEffects?.extraVolunteerTroops ?? 0);
    const lootedFoodBonus = Math.round(summary.foodLooted * spoilsMult);
    const nextFood = Math.max(
      0,
      gameState.domestic.food - summary.foodSpent + lootedFoodBonus + harvestFood + (summary.isTraining ? 180 : 420),
    );

    const cleared = summary.isTraining
      ? gameState.clearedChapters
      : [...gameState.clearedChapters, { chapter: gameState.chapter, grade, turns: summary.turns, featAchieved: summary.featAchieved }];
    const isFinal = !summary.isTraining && gameState.chapter >= 6;
    const nextChapter = summary.isTraining ? gameState.chapter : isFinal ? 6 : gameState.chapter + 1;

    const garMsg =
      garrisonEffects && garrisonEffects.assignedOfficerIds.length > 0
        ? ` (방면군 태수 ${garrisonEffects.assignedOfficerIds.length}인 +65 EXP)`
        : '';
    const capMsg = summary.capturedOfficerIds.length > 0
      ? ` 포로 ${summary.capturedOfficerIds.length}명을 심문옥에 압송했습니다!`
      : '';
    const victorySummary = `${stage.title} 승전! (${grade}등급 · ${summary.turns}턴 · 전리금 +${rewardGold}냥 · 세수 +${taxGold}냥 · 군량 노획 +${lootedFoodBonus}석 · 수확 +${harvestFood}석 · 의용병 +${volunteerTroops.toLocaleString()}명)${garMsg}${capMsg}`;

    commitState({
      ...gameState,
      phase: isFinal ? 'ending' : 'council',
      chapter: nextChapter,
      recruitedIds: nextRecruited,
      ownedTreasureIds: nextOwned,
      clearedChapters: cleared,
      enemyMoralePenaltyNext: summary.isTraining ? gameState.enemyMoralePenaltyNext : 0,
      officerProgress: nextProgress,
      bonds: nextBonds,
      consumables: nextConsumables,
      equipmentStock: nextEquipStock,
      captives: nextCaptives,
      domestic: {
        ...gameState.domestic,
        gold: gameState.domestic.gold + rewardGold + taxGold,
        food: nextFood,
        reserveTroops: gameState.domestic.reserveTroops + volunteerTroops,
        actionPoints: gameState.domestic.maxActionPoints,
      },
      lastCouncilReport: {
        speakerId: gameState.faction === 'chu' ? 'fanzeng' : 'zhangliang',
        title: `${stage.locationName} 승전 결산 (${grade}등급)`,
        detail: victorySummary,
        isGreatSuccess: grade === 'S',
        timestamp: Date.now(),
      },
      tacticalLog: [victorySummary, ...gameState.tacticalLog].slice(0, 16),
    });
  };

  const openCodex = (id = 'yuji') => {
    audioEngine.playSfx('tab');
    setCodexInitialId(id);
    setCodexOpen(true);
  };

  const activeStage = gameState ? getStageByChapter(gameState.phase === 'battle' ? activeStageChapter : gameState.chapter) : null;
  const bestDebaterId = gameState
    ? [...gameState.recruitedIds].sort((a, b) => (OFFICER_MAP[b]?.stats.int ?? 0) - (OFFICER_MAP[a]?.stats.int ?? 0))[0]
    : 'zhangliang';
  const activeCaptive = gameState && prisonerOfficerId
    ? gameState.captives.find((c) => c.officerId === prisonerOfficerId) ?? null
    : null;

  const isBattleScreen = gameState?.phase === 'battle';

  return (
    <div className={`app-shell ${isBattleScreen ? 'is-battle-screen' : ''}`}>
      {!gameState ? (
        <TitleScreen
          selectedFaction={selectedFaction}
          selectedDifficulty={selectedDifficulty}
          hasSave={saveExists}
          hasBattleCheckpoint={Boolean(savedCheckpoint)}
          audioUnlocked={audioUnlocked}
          muted={userSettings.muted}
          meta={meta}
          ngPlusEnabled={ngPlusEnabled}
          onToggleNgPlus={() => {
            audioEngine.playSfx('click');
            setNgPlusEnabled((v) => !v);
          }}
          onSelectFaction={(f) => {
            audioEngine.playSfx('click');
            setSelectedFaction(f);
          }}
          onSelectDifficulty={(d) => {
            audioEngine.playSfx('click');
            setSelectedDifficulty(d);
          }}
          onStartNew={() => startNewCampaign()}
          onStartSkirmish={startSkirmish}
          onResumeCheckpoint={handleResumeCheckpoint}
          onOpenContinue={() => {
            audioEngine.playSfx('tab');
            setSaveOpen(true);
          }}
          onOpenCodex={() => openCodex(selectedFaction === 'chu' ? 'yuji' : 'lvzhi')}
          onOpenGuide={() => openGuide('flow')}
          onOpenSettings={() => {
            audioEngine.playSfx('tab');
            setSettingsOpen(true);
          }}
          onUnlockAudio={() => {
            audioEngine.previewBgm('title');
            audioEngine.playSfx('charm');
          }}
        />
      ) : (
        <>
          <header className={`top-bar ${isBattleScreen ? 'is-battle-topbar' : ''}`}>
            <div className="top-bar-brand">
              <span className="seal-stamp">{gameState.faction === 'chu' ? '楚' : '漢'}</span>
              <span>초한지 화영전 v2.6</span>
              <span className="top-bar-stage-sub" style={{ fontSize: '0.78rem', color: '#c2b296', fontWeight: 400 }}>
                {gameState.chapter}/6장 · {activeStage?.locationName}
              </span>
            </div>
            <div className="top-bar-actions">
              <button
                id="btn-topbar-tutorial"
                type="button"
                className="btn-koei btn-koei-sm btn-koei-primary"
                onClick={() => openGuide(gameState.phase === 'battle' ? 'battle' : 'council')}
              >
                <HelpCircle size={14} /> <span className="topbar-btn-label">병법서</span>
              </button>
              <button
                id="btn-topbar-codex"
                type="button"
                className="btn-koei btn-koei-sm btn-koei-jade"
                onClick={() => openCodex(gameState.faction === 'chu' ? 'yuji' : 'lvzhi')}
              >
                <BookOpen size={14} /> <span className="topbar-btn-label">40인 열전</span>
              </button>
              <button
                type="button"
                className="btn-koei btn-koei-sm topbar-secondary-desktop"
                onClick={() => {
                  audioEngine.playSfx('tab');
                  setSaveOpen(true);
                }}
              >
                <Save size={14} /> 기록첩
              </button>
              <button
                id="btn-topbar-settings"
                type="button"
                className="btn-koei btn-koei-sm topbar-secondary-desktop"
                onClick={() => {
                  audioEngine.playSfx('tab');
                  setSettingsOpen(true);
                }}
              >
                <Settings size={14} /> 설정
              </button>
              <button
                type="button"
                className="btn-koei btn-koei-sm"
                onClick={() => updateSettings({ ...userSettings, muted: !userSettings.muted })}
                aria-label="배경음 토글"
              >
                {userSettings.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
              <button type="button" className="btn-koei btn-koei-sm topbar-secondary-desktop" onClick={returnToTitle}>
                <Home size={14} /> 타이틀
              </button>
              {isBattleScreen && (
                <div className="topbar-more-wrap">
                  <button
                    id="btn-topbar-more"
                    type="button"
                    className="btn-koei btn-koei-sm"
                    aria-label="더보기 메뉴"
                    onClick={() => setBattleMenuOpen((v) => !v)}
                  >
                    <Menu size={14} />
                  </button>
                  {battleMenuOpen && (
                    <div className="topbar-more-menu koei-frame">
                      <button
                        type="button"
                        className="btn-koei btn-koei-sm"
                        onClick={() => {
                          setBattleMenuOpen(false);
                          audioEngine.playSfx('tab');
                          setSaveOpen(true);
                        }}
                      >
                        <Save size={13} /> 기록첩
                      </button>
                      <button
                        type="button"
                        className="btn-koei btn-koei-sm"
                        onClick={() => {
                          setBattleMenuOpen(false);
                          audioEngine.playSfx('tab');
                          setSettingsOpen(true);
                        }}
                      >
                        <Settings size={13} /> 설정
                      </button>
                      <button
                        type="button"
                        className="btn-koei btn-koei-sm"
                        onClick={() => {
                          setBattleMenuOpen(false);
                          returnToTitle();
                        }}
                      >
                        <Home size={13} /> 타이틀
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </header>

          <Suspense fallback={<div className="koei-lazy-loader">군막 두루마리 펼치는 중…</div>}>
            {gameState.phase === 'council' && (
              <CouncilView
                state={gameState}
                activeTutorialTab={
                  tutorialMode === 'council' ? COUNCIL_TUTORIAL_STEPS[tutorialStep]?.requiredCampTab : undefined
                }
                onRunDomestic={handleRunDomestic}
                onAutoDomestic={handleAutoDomestic}
                onOpenBond={(oid) => {
                  audioEngine.playSfx('charm');
                  setBondOfficerId(oid);
                }}
                onOpenDiplomacy={() => {
                  audioEngine.playSfx('drum');
                  setDiploDebateOpen(true);
                }}
                onOpenCodex={openCodex}
                onStartBattle={(chapterOverride) => {
                  audioEngine.playSfx('drum');
                  if (tutorialMode === 'council') closeTutorial('council');
                  setActiveCheckpointToLoad(null);
                  const targetCh = chapterOverride !== undefined ? chapterOverride : gameState.chapter;
                  setActiveStageChapter(targetCh);
                  setGameState({ ...gameState, phase: 'battle' });
                }}
                onToggleDeploy={(oid) => {
                  audioEngine.playSfx('click');
                  const maxSlots = getStageByChapter(gameState.chapter).maxDeploySlots ?? 7;
                  commitState(toggleDeployOfficer(gameState, oid, maxSlots).nextState);
                }}
                onReplenishOfficer={(oid) => {
                  audioEngine.playSfx('drum');
                  commitState(replenishOfficerTroops(gameState, oid).nextState);
                }}
                onReplenishAll={() => {
                  audioEngine.playSfx('drum');
                  commitState(replenishAllDeployedTroops(gameState).nextState);
                }}
                onBuyEquipment={(itemId) => {
                  audioEngine.playSfx('coin');
                  commitState(buyEquipment(gameState, itemId).nextState);
                }}
                onBuyAndEquip={(oid, itemId) => {
                  audioEngine.playSfx('coin');
                  commitState(buyAndEquipBlacksmithItem(gameState, oid, itemId).nextState);
                }}
                onEquipBlacksmith={(oid, itemId) => {
                  audioEngine.playSfx('anvil');
                  commitState(equipBlacksmithItem(gameState, oid, itemId).nextState);
                }}
                onAutoEquipBest={handleAutoEquipBest}
                onForgeEquipment={(oid, slot) => {
                  audioEngine.playSfx('anvil');
                  commitState(forgeOfficerEquipment(gameState, oid, slot).nextState);
                }}
                onBuyConsumable={(cid) => {
                  audioEngine.playSfx('coin');
                  commitState(buyConsumable(gameState, cid, 1).nextState);
                }}
                onEquipTreasure={(oid, tid) => {
                  audioEngine.playSfx('charm');
                  commitState(equipTreasure(gameState, oid, tid));
                }}
                onPromoteRank={(oid) => {
                  audioEngine.playSfx('fanfare');
                  commitState(promoteOfficerRank(gameState, oid).nextState);
                }}
                onPromoteClass={(oid) => {
                  audioEngine.playSfx('fanfare');
                  commitState(promoteOfficerClass(gameState, oid).nextState);
                }}
                onSwearDual={(dualId) => {
                  audioEngine.playSfx('fanfare');
                  commitState(swearDualBond(gameState, dualId).nextState);
                }}
                onOpenPrisoner={(oid) => {
                  audioEngine.playSfx('tab');
                  setPrisonerOfficerId(oid);
                }}
                onReorderDeploy={(oid, dir) => {
                  audioEngine.playSfx('click');
                  commitState(reorderDeployOfficer(gameState, oid, dir).nextState);
                }}
                onAutoDeploy={() => {
                  audioEngine.playSfx('drum');
                  const maxSlots = getStageByChapter(gameState.chapter).maxDeploySlots ?? 7;
                  commitState(autoOptimizeDeployRoster(gameState, maxSlots).nextState);
                }}
                onSelectDoctrine={(doctrineId) => {
                  audioEngine.playSfx('tab');
                  commitState(setWarDoctrine(gameState, doctrineId).nextState);
                }}
                onAssignGarrison={(gid, oid) => {
                  audioEngine.playSfx('click');
                  commitState(assignGarrisonCommander(gameState, gid, oid).nextState);
                }}
                onAutoAssignGarrison={() => {
                  audioEngine.playSfx('fanfare');
                  commitState(autoAssignGarrisons(gameState).nextState);
                }}
              />
            )}

            {gameState.phase === 'battle' && (
              <TacticalBoardView
                state={gameState}
                stageChapter={activeStageChapter}
                initialCheckpoint={activeCheckpointToLoad}
                userSettings={userSettings}
                onClearCheckpoint={() => {
                  setActiveCheckpointToLoad(null);
                  setSavedCheckpoint(null);
                }}
                onToggleFastCombat={() => commitState({ ...gameState, fastCombat: !gameState.fastCombat })}
                onConsumeBattleItem={(cid: ConsumableId) =>
                  commitState({
                    ...gameState,
                    consumables: {
                      ...gameState.consumables,
                      [cid]: Math.max(0, (gameState.consumables[cid] ?? 0) - 1),
                    },
                  })
                }
                onBattleEnd={(summary) => {
                  if (tutorialMode === 'battle') closeTutorial('battle');
                  handleBattleEnd(summary);
                }}
                onRetreatToCouncil={() => {
                  if (tutorialMode === 'battle') closeTutorial('battle');
                  setActiveCheckpointToLoad(null);
                  setSavedCheckpoint(null);
                  setGameState({ ...gameState, phase: 'council' });
                }}
                onOpenGuide={() => openGuide('battle')}
                onPhasePlaying={() => {
                  if (activeStageChapter !== -1 && !tutorialProgress.battleDone && tutorialMode === null) {
                    setTutorialMode('battle');
                    setTutorialStep(0);
                  }
                }}
              />
            )}

            {gameState.phase === 'ending' && (
              <EndingGalleryModal
                state={gameState}
                meta={meta}
                onStartNgPlus={(nextFaction) => startNewCampaign(nextFaction, true)}
                onRestart={returnToTitle}
              />
            )}
          </Suspense>
        </>
      )}

      <Suspense fallback={null}>
        {codexOpen && (
          <OfficerCodexModal
            initialOfficerId={codexInitialId}
            equippedTreasures={gameState?.equippedTreasures}
            officerProgress={gameState?.officerProgress}
            meta={meta}
            recruitedIds={gameState?.recruitedIds}
            onClose={() => setCodexOpen(false)}
          />
        )}

        {saveOpen && (
          <SaveSlotModal
            currentState={gameState ?? undefined}
            battleCheckpoint={savedCheckpoint}
            onResumeCheckpoint={handleResumeCheckpoint}
            onLoad={(loaded) => {
              audioEngine.playSfx('fanfare');
              setActiveCheckpointToLoad(null);
              setGameState(loaded);
              setActiveStageChapter(loaded.chapter);
              setSaveOpen(false);
            }}
            onClose={() => {
              setSaveOpen(false);
              setSaveExists(hasAnySave());
              setSavedCheckpoint(loadBattleCheckpoint());
            }}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            settings={userSettings}
            onChange={updateSettings}
            onReset={handleResetSettings}
            onClose={() => setSettingsOpen(false)}
          />
        )}

        {bondOfficerId && gameState && (
          <BondDialogueModal
            officerId={bondOfficerId}
            currentLevel={gameState.bonds[bondOfficerId]?.level ?? 1}
            onComplete={handleBondComplete}
            onClose={() => setBondOfficerId(null)}
          />
        )}

        {diploDebateOpen && gameState && (
          <DebateModal
            allyId={bestDebaterId}
            enemyId={getStageByChapter(gameState.chapter).diplomacyTargetId}
            purpose="diplomacy"
            equippedTreasures={gameState.equippedTreasures}
            officerProgress={gameState.officerProgress}
            cutsceneScope={userSettings.cutsceneScope}
            onFinish={handleDiplomacyFinish}
          />
        )}

        {activeCaptive && gameState && !prisonerDebateId && (
          <PrisonerModal
            captive={activeCaptive}
            state={gameState}
            strategistId={bestDebaterId}
            onStartDebate={() => setPrisonerDebateId(activeCaptive.officerId)}
            onGoldGift={() => {
              audioEngine.playSfx('coin');
              const out = resolvePrisonerAction(gameState, activeCaptive.officerId, 'gold_gift');
              if (!out.nextState.captives.some((c) => c.officerId === activeCaptive.officerId)) {
                audioEngine.playSfx('fanfare');
                setPrisonerOfficerId(null);
              }
              commitState(out.nextState);
            }}
            onRelease={() => {
              audioEngine.playSfx('heal');
              const out = resolvePrisonerAction(gameState, activeCaptive.officerId, 'release');
              setPrisonerOfficerId(null);
              commitState(out.nextState);
            }}
            onClose={() => setPrisonerOfficerId(null)}
          />
        )}

        {prisonerDebateId && gameState && (
          <DebateModal
            allyId={bestDebaterId}
            enemyId={prisonerDebateId}
            purpose="prisoner"
            equippedTreasures={gameState.equippedTreasures}
            officerProgress={gameState.officerProgress}
            cutsceneScope={userSettings.cutsceneScope}
            onFinish={handlePrisonerDebateFinish}
          />
        )}

        {tutorialMode === 'council' && gameState?.phase === 'council' && (
          <InteractiveTutorialOverlay
            faction={gameState.faction}
            steps={COUNCIL_TUTORIAL_STEPS}
            stepIndex={tutorialStep}
            labelPrefix="군막 입문 안내"
            onPrev={() => setTutorialStep((s) => Math.max(0, s - 1))}
            onNext={() => setTutorialStep((s) => Math.min(COUNCIL_TUTORIAL_STEPS.length - 1, s + 1))}
            onSkip={() => closeTutorial('council')}
            onFinish={() => closeTutorial('council')}
          />
        )}

        {tutorialMode === 'battle' && gameState?.phase === 'battle' && (
          <InteractiveTutorialOverlay
            faction={gameState.faction}
            steps={BATTLE_TUTORIAL_STEPS}
            stepIndex={tutorialStep}
            labelPrefix="전장 실전 안내"
            onPrev={() => setTutorialStep((s) => Math.max(0, s - 1))}
            onNext={() => setTutorialStep((s) => Math.min(BATTLE_TUTORIAL_STEPS.length - 1, s + 1))}
            onSkip={() => closeTutorial('battle')}
            onFinish={() => closeTutorial('battle')}
          />
        )}

        {guideOpen && (
          <TutorialGuideModal
            initialTab={guideInitialTab}
            inBattle={gameState?.phase === 'battle'}
            onStartCouncilTutorial={
              gameState?.phase === 'council'
                ? () => {
                    setTutorialMode('council');
                    setTutorialStep(0);
                  }
                : undefined
            }
            onStartBattleTutorial={
              gameState?.phase === 'battle'
                ? () => {
                    setTutorialMode('battle');
                    setTutorialStep(0);
                  }
                : undefined
            }
            onStartSkirmish={startSkirmish}
            onClose={() => setGuideOpen(false)}
          />
        )}
      </Suspense>
    </div>
  );
};

export default App;
