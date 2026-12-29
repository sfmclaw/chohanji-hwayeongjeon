import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Crosshair,
  Eye,
  FastForward,
  Flag,
  Flame,
  HelpCircle,
  Maximize2,
  MessageSquareQuote,
  Minimize2,
  Package,
  RotateCcw,
  Route,
  SkipForward,
  Sparkles,
  Swords,
  Undo2,
  Wheat,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { deriveElevationGrid, getStageByChapter } from '../data/campaigns';
import { OFFICER_MAP } from '../data/officers';
import { CONSUMABLE_DEFS, EQUIPMENT_MAP, getClassTierDef, getPromotedClassTitle } from '../data/progression';
import { audioEngine } from '../engine/audioEngine';
import {
  clearBattleCheckpoint,
  getInitialRewindCharges,
  pushTurnSnapshot,
  rewindToSnapshot,
  saveBattleCheckpoint,
  type BattleCheckpointData,
  type BattleTurnSnapshot,
} from '../engine/battleCheckpointEngine';
import { computeGarrisonEffects } from '../engine/domesticEngine';
import { triggerHaptic, type UserSettingsState } from '../engine/settingsEngine';
import { shouldPlayCutscene } from '../engine/settingsEngine';
import {
  ANGLE_LABEL,
  applyStratagem,
  canTriggerAdjacentDuel,
  canTriggerFieldPersuade,
  computeCombatPreview,
  computeEnemyThreatTiles,
  consumeTurnFood,
  executeDualBondSkill,
  executeUltimateSkill,
  findMovePath,
  getAttackAngleRelation,
  getAttackableTargets,
  getAvailableDualSkills,
  getRangeDiamondTiles,
  getReachableTiles,
  getUnitEffectiveRange,
  grantUnitExp,
  initBattleUnits,
  ISO_DIRECTION_LABEL,
  planEnemyTurnSteps,
  processTurnStartEffects,
  resolveBasicAttack,
  spawnTurnReinforcements,
  STRATAGEMS,
  TERRAIN_META,
  vectorToIsoDirection,
  type StratagemId,
} from '../engine/tacticalEngine';
import {
  clampCameraPan,
  computeCameraPanForGrid,
  hitTestBattlefield,
  renderIsometricBattlefield,
  type EnemyMoveTrail,
  type FloatingPopup,
  type IsoCamera,
  type MoveAnimationState,
  type ProjectileEffect,
  type SkillRangeTone,
} from '../renderer/isometricRenderer';
import {
  createEmptyMapAssetBundle,
  loadImageWithRetry,
  preloadMapAssets,
  type MapAssetBundle,
} from '../renderer/mapAssetLoader';
import { computeRoadGraph } from '../renderer/rtk14MapEffects';
import type {
  AttackAngleRelation,
  BattleSummaryPayload,
  CombatPreview,
  ConsumableId,
  CutsceneKind,
  DualBondSkill,
  GameState,
  IsoDirection,
  Officer,
  TacticalUnit,
  TerrainType,
  UltimateElement,
} from '../types/game';
import { BattleClashOverlay } from './BattleClashOverlay';
import { DebateModal } from './DebateModal';
import { DuelModal } from './DuelModal';
import { FullBodyStage } from './FullBodyStage';
import { SpecialCutinOverlay } from './SpecialCutinOverlay';

function useIsCompactBattle(): boolean {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 1120 : false,
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1120px)');
    const onChange = () => setCompact(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return compact;
}

interface TacticalBoardViewProps {
  state: GameState;
  stageChapter: number; // -1: 입문 교습전, 0: 연무장 수련전, 1~6: 정규 전역
  initialCheckpoint?: BattleCheckpointData | null;
  userSettings?: UserSettingsState;
  onClearCheckpoint?: () => void;
  onToggleFastCombat: () => void;
  onConsumeBattleItem: (id: ConsumableId) => void;
  onBattleEnd: (summary: BattleSummaryPayload) => void;
  onRetreatToCouncil: () => void;
  onOpenGuide?: () => void;
  onPhasePlaying?: () => void;
}

interface PendingClash {
  attacker: Officer;
  defender: Officer;
  attackerSide: 'ally' | 'enemy';
  attackerTroopsBefore: number;
  defenderTroopsBefore: number;
  damage: number;
  counterDamage: number;
  angle: AttackAngleRelation;
  isCritical: boolean;
  onDone: () => void;
}

export const TacticalBoardView: React.FC<TacticalBoardViewProps> = ({
  state,
  stageChapter,
  initialCheckpoint,
  userSettings,
  onClearCheckpoint,
  onToggleFastCombat,
  onConsumeBattleItem,
  onBattleEnd,
  onRetreatToCouncil,
  onOpenGuide,
  onPhasePlaying,
}) => {
  const stage = useMemo(() => getStageByChapter(stageChapter), [stageChapter]);
  const garrisonEffects = useMemo(() => computeGarrisonEffects(state), [state]);
  const elevationGrid = useMemo(
    () => stage.elevationGrid ?? deriveElevationGrid(stage.grid),
    [stage],
  );
  const introScript = state.faction === 'chu' ? stage.introChu : stage.introHan;
  const outroScript = state.faction === 'chu' ? stage.outroChu : stage.outroHan;

  const validCp =
    initialCheckpoint &&
    initialCheckpoint.stageChapter === stageChapter &&
    initialCheckpoint.faction === state.faction
      ? initialCheckpoint
      : null;

  const [phase, setPhase] = useState<'intro' | 'playing' | 'outro' | 'defeat'>(
    validCp ? 'playing' : 'intro',
  );
  const [introIdx, setIntroIdx] = useState(0);
  const [outroIdx, setOutroIdx] = useState(0);
  const onPhasePlayingRef = useRef(onPhasePlaying);
  onPhasePlayingRef.current = onPhasePlaying;

  useEffect(() => {
    if (phase === 'playing') {
      onPhasePlayingRef.current?.();
    }
  }, [phase]);

  const [turn, setTurn] = useState(validCp ? validCp.current.turn : 1);
  const [grid, setGrid] = useState<TerrainType[][]>(() =>
    validCp ? validCp.current.grid.map((r) => [...r]) : stage.grid.map((r) => [...r]),
  );
  const [units, setUnits] = useState<TacticalUnit[]>(() =>
    validCp
      ? validCp.current.units.map((u) => ({ ...u, statuses: { ...u.statuses } }))
      : initBattleUnits(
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
        ),
  );

  // 전장 행군 군량 · 전리품 · 생포 기록
  const [battleFood, setBattleFood] = useState(validCp ? validCp.current.battleFood : state.domestic.food);
  const [foodSpent, setFoodSpent] = useState(validCp ? validCp.current.foodSpent : 0);
  const [foodLooted, setFoodLooted] = useState(validCp ? validCp.current.foodLooted : 0);
  const [goldLooted, setGoldLooted] = useState(validCp ? validCp.current.goldLooted : 0);
  const [lootedChestIds, setLootedChestIds] = useState<Set<string>>(
    () => new Set(validCp ? validCp.current.lootedChestIds : []),
  );
  const [lootedDepotKeys, setLootedDepotKeys] = useState<Set<string>>(
    () => new Set(validCp ? validCp.current.lootedDepotKeys : []),
  );
  const [lootedConsumables, setLootedConsumables] = useState<ConsumableId[]>(
    validCp ? [...validCp.current.lootedConsumables] : [],
  );
  const [lootedEquipmentIds, setLootedEquipmentIds] = useState<string[]>(
    validCp ? [...validCp.current.lootedEquipmentIds] : [],
  );
  const [capturedOfficerIds, setCapturedOfficerIds] = useState<string[]>(
    validCp ? [...validCp.current.capturedOfficerIds] : [],
  );

  const [logs, setLogs] = useState<string[]>(() =>
    validCp
      ? ['【체크포인트 복구】 진행 중이던 전장 상태로 복원했습니다.', ...validCp.current.logs].slice(0, 26)
      : [`${stage.title} 개전! 아군 부대를 탭해 이동·측배후 기습·책략·인접 접전을 펼치세요.`],
  );

  // 시계 되감기 (Full-Turn Undo) 스냅샷 이력 & 남은 횟수
  const [rewindsLeft, setRewindsLeft] = useState<number>(() =>
    validCp ? validCp.rewindsLeft : getInitialRewindCharges(state.difficulty),
  );
  const [turnHistory, setTurnHistory] = useState<BattleTurnSnapshot[]>(() =>
    validCp
      ? validCp.history
      : [
          {
            turn: 1,
            units: units.map((u) => ({ ...u, statuses: { ...u.statuses } })),
            grid: grid.map((r) => [...r]),
            battleFood,
            foodSpent,
            foodLooted,
            goldLooted,
            lootedChestIds: Array.from(lootedChestIds),
            lootedDepotKeys: Array.from(lootedDepotKeys),
            lootedConsumables: [...lootedConsumables],
            lootedEquipmentIds: [...lootedEquipmentIds],
            capturedOfficerIds: [...capturedOfficerIds],
            logs: [...logs],
          },
        ],
  );

  // 실습형 3합 교습전 3대 과제 진행 상태
  const [skirmishTasks, setSkirmishTasks] = useState({
    movedOrLooted: false,
    flankAttacked: false,
    specialUsed: false,
  });

  const hapticsOn = userSettings?.hapticsEnabled ?? true;
  const showKbd = userSettings?.showKeyboardHints ?? true;
  const cutsceneScope = userSettings?.cutsceneScope ?? 'all';

  const isCompactLayout = useIsCompactBattle();
  const [selectedUid, setSelectedUid] = useState<string | null>(() =>
    units.find((u) => u.side === 'ally' && u.hp > 0)?.uid ?? null,
  );
  const [actionMode, setActionMode] = useState<'move' | 'attack' | 'stratagem' | 'ultimate' | 'dual' | 'item' | 'face'>('move');
  const [activeStratagem, setActiveStratagem] = useState<StratagemId>('fire');
  const [activeDualInfo, setActiveDualInfo] = useState<{ skill: DualBondSkill; partnerUid: string } | null>(null);
  const [undoSnap, setUndoSnap] = useState<{ uid: string; x: number; y: number; isoFacing: IsoDirection } | null>(null);
  const [previewTargetUid, setPreviewTargetUid] = useState<string | null>(null);
  const [pendingMoveTile, setPendingMoveTile] = useState<{ x: number; y: number } | null>(null);
  const [suggestedAttackTargetUid, setSuggestedAttackTargetUid] = useState<string | null>(null);
  const [hoverTileState, setHoverTileState] = useState<{ x: number; y: number } | null>(null);
  const [showThreat, setShowThreat] = useState(false);
  const [showTerritory, setShowTerritory] = useState(true);
  const [showEnemyTrails, setShowEnemyTrails] = useState(true);
  const [enemyMoveTrails, setEnemyMoveTrails] = useState<EnemyMoveTrail[]>([]);
  const [isEnemyTurnPlaying, setIsEnemyTurnPlaying] = useState(false);
  const [enemyTurnSpeed, setEnemyTurnSpeed] = useState<1 | 2>(() => (state.fastCombat ? 2 : 1));
  const [enemyTurnBanner, setEnemyTurnBanner] = useState<{
    progress: string;
    officerName: string;
    title?: string;
    subtitle?: string;
    isAlert?: boolean;
  } | null>(null);
  const [actingEnemyUid, setActingEnemyUid] = useState<string | null>(null);
  const [battleToolsOpen, setBattleToolsOpen] = useState(false);
  const [heroineSheetOpen, setHeroineSheetOpen] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const hoverTileRef = useRef<{ x: number; y: number } | null>(null);
  const mapAssetsRef = useRef<MapAssetBundle>(createEmptyMapAssetBundle());
  const roadSegments = useMemo(() => computeRoadGraph(stage.grid), [stage.grid]);
  const enemySkipRef = useRef(false);
  const enemyCancelRef = useRef(false);
  const enemySpeedRef = useRef<1 | 2>(enemyTurnSpeed);
  enemySpeedRef.current = enemyTurnSpeed;
  const didInitialFocusRef = useRef(false);

  const showToast = (msg: string, ms = 2100) => {
    setToastText(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
      toastTimerRef.current = null;
    }, ms);
  };

  useEffect(() => {
    return () => {
      enemyCancelRef.current = true;
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // 연출 모달 상태 (단독 오의 · 합체 오의 · 책략 · 치명타 영상/여걸 3단 컷신)
  const [cutinData, setCutinData] = useState<{
    kind: CutsceneKind;
    officer: Officer;
    partnerOfficer?: Officer;
    dualSkill?: DualBondSkill;
    title?: string;
    hanja?: string;
    line?: string;
    element?: UltimateElement;
    targetX?: number;
    targetY?: number;
    casterUid?: string;
    partnerUid?: string;
    onAfter?: () => void;
  } | null>(null);
  const [pendingClash, setPendingClash] = useState<PendingClash | null>(null);
  const [activeDuel, setActiveDuel] = useState<{ allyUid: string; enemyUid: string } | null>(null);
  const [activeDebate, setActiveDebate] = useState<{ allyUid: string; enemyUid: string } | null>(null);

  // 2.5D Canvas 카메라 & 애니메이션 refs (모바일 기본 ~2배 확대 출력)
  const defaultZoom = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.68 : 0.88;
  const overviewZoom = typeof window !== 'undefined' && window.innerWidth < 768 ? 0.36 : 0.56;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [camera, setCamera] = useState<IsoCamera>(() => ({
    panX: 0,
    panY: 0,
    zoom: defaultZoom,
  }));
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  const cameraTweenRef = useRef<{
    startX: number;
    startY: number;
    startZoom: number;
    targetX: number;
    targetY: number;
    targetZoom: number;
    startTime: number;
    durationMs: number;
  } | null>(null);

  const moveAnimRef = useRef<MoveAnimationState | null>(null);
  const projectilesRef = useRef<ProjectileEffect[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const portraitCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const portraitLoadingRef = useRef<Set<string>>(new Set());
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number; midX: number; midY: number; basePanX: number; basePanY: number }>({
    active: false,
    startDist: 1,
    startZoom: defaultZoom,
    midX: 0,
    midY: 0,
    basePanX: 0,
    basePanY: 0,
  });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; basePanX: number; basePanY: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    basePanX: 0,
    basePanY: 0,
    moved: false,
  });

  const focusCameraOnGrid = (gx: number, gy: number, targetZoom?: number, durationMs = 260) => {
    const z = Math.max(0.32, Math.min(1.65, targetZoom ?? cameraRef.current.zoom));
    const elev = elevationGrid[Math.round(gy)]?.[Math.round(gx)] ?? 0;
    const raw = computeCameraPanForGrid(gx, gy, elev, z, grid[0].length, grid.length);
    const wrap = wrapRef.current;
    const clamped = wrap
      ? clampCameraPan({ panX: raw.panX, panY: raw.panY, zoom: z }, wrap.clientWidth, wrap.clientHeight, grid[0].length, grid.length)
      : raw;
    if (durationMs <= 0) {
      cameraTweenRef.current = null;
      const nextCam = { panX: clamped.panX, panY: clamped.panY, zoom: z };
      cameraRef.current = nextCam;
      setCamera(nextCam);
      return;
    }
    cameraTweenRef.current = {
      startX: cameraRef.current.panX,
      startY: cameraRef.current.panY,
      startZoom: cameraRef.current.zoom,
      targetX: clamped.panX,
      targetY: clamped.panY,
      targetZoom: z,
      startTime: performance.now(),
      durationMs,
    };
  };

  const zoomAnchoredAt = (delta: number) => {
    const nextZoom = Math.max(0.32, Math.min(1.65, Number((cameraRef.current.zoom + delta).toFixed(2))));
    const sel = units.find((u) => u.uid === selectedUid && u.hp > 0);
    if (sel) {
      focusCameraOnGrid(sel.x, sel.y, nextZoom, 180);
      return;
    }
    const ratio = nextZoom / Math.max(0.1, cameraRef.current.zoom);
    const nextCam = {
      zoom: nextZoom,
      panX: cameraRef.current.panX * ratio,
      panY: cameraRef.current.panY * ratio,
    };
    const wrap = wrapRef.current;
    const clamped = wrap
      ? clampCameraPan(nextCam, wrap.clientWidth, wrap.clientHeight, grid[0].length, grid.length)
      : nextCam;
    cameraTweenRef.current = null;
    setCamera({ zoom: nextZoom, panX: clamped.panX, panY: clamped.panY });
  };

  const handleToggleOverviewZoom = () => {
    audioEngine.playSfx('click');
    const isOverview = cameraRef.current.zoom <= overviewZoom + 0.08;
    if (isOverview) {
      const sel = units.find((u) => u.uid === selectedUid && u.hp > 0) ?? units.find((u) => u.side === 'ally' && u.hp > 0);
      if (sel) focusCameraOnGrid(sel.x, sel.y, defaultZoom, 240);
      else setCamera({ panX: 0, panY: 0, zoom: defaultZoom });
    } else {
      cameraTweenRef.current = {
        startX: cameraRef.current.panX,
        startY: cameraRef.current.panY,
        startZoom: cameraRef.current.zoom,
        targetX: 0,
        targetY: 0,
        targetZoom: overviewZoom,
        startTime: performance.now(),
        durationMs: 240,
      };
    }
  };

  const pushLog = (msg: string) => setLogs((prev) => [msg, ...prev].slice(0, 26));

  const addPopup = (gx: number, gy: number, text: string, color = '#fff3d1', scale = 1) => {
    const elev = elevationGrid[Math.round(gy)]?.[Math.round(gx)] ?? 0;
    popupsRef.current.push({
      id: `${Date.now()}_${Math.random()}`,
      gx,
      gy,
      elev,
      text,
      color,
      startTime: performance.now(),
      durationMs: 1200,
      scale,
    });
  };

  const addProjectile = (fromX: number, fromY: number, toX: number, toY: number, kind: ProjectileEffect['kind']) => {
    projectilesRef.current.push({
      id: `${Date.now()}_${Math.random()}`,
      fromX,
      fromY,
      toX,
      toY,
      kind,
      startTime: performance.now(),
      durationMs: 360,
    });
  };

  // RTK14 맵 에셋(14종) 비동기 프리로드
  useEffect(() => {
    return preloadMapAssets((bundle) => {
      mapAssetsRef.current = bundle;
    });
  }, []);

  // 초상 이미지 캐시 프리로드 (재시도 백오프 내장)
  useEffect(() => {
    const cache = portraitCacheRef.current;
    const loading = portraitLoadingRef.current;
    for (const u of units) {
      const off = OFFICER_MAP[u.officerId];
      if (!off || cache.has(off.bustUrl) || loading.has(off.bustUrl)) continue;
      loading.add(off.bustUrl);
      loadImageWithRetry(off.bustUrl, (img) => {
        cache.set(off.bustUrl, img);
      });
    }
  }, [units]);

  const selectedUnit = useMemo(() => units.find((u) => u.uid === selectedUid) ?? null, [units, selectedUid]);
  const selectedOfficer = selectedUnit
    ? OFFICER_MAP[selectedUnit.officerId]
    : OFFICER_MAP[state.faction === 'chu' ? 'yuji' : 'lvzhi'];

  const isStarving = battleFood <= 0;
  const estTurnFoodCost = useMemo(
    () =>
      consumeTurnFood(battleFood, units, {
        agriculture: state.domestic.agriculture,
        doctrine: state.warDoctrine,
        extraSavePct: garrisonEffects.extraFoodSavePct,
      }).consumed,
    [battleFood, units, state.domestic.agriculture, state.warDoctrine, garrisonEffects.extraFoodSavePct],
  );

  // 전장 자동 체크포인트 저장 (브라우저 닫힘/새로고침 복구 — 적군 순차 연출 도중 저장 방지)
  useEffect(() => {
    if (phase !== 'playing' || stage.isTutorialSkirmish || isEnemyTurnPlaying) return;
    const snap: BattleTurnSnapshot = {
      turn,
      units,
      grid,
      battleFood,
      foodSpent,
      foodLooted,
      goldLooted,
      lootedChestIds: Array.from(lootedChestIds),
      lootedDepotKeys: Array.from(lootedDepotKeys),
      lootedConsumables,
      lootedEquipmentIds,
      capturedOfficerIds,
      logs,
    };
    saveBattleCheckpoint({
      stageChapter,
      faction: state.faction,
      rewindsLeft,
      current: snap,
      history: turnHistory,
      savedAt: new Date().toLocaleTimeString('ko-KR'),
    });
  }, [
    phase,
    isEnemyTurnPlaying,
    stage.isTutorialSkirmish,
    stageChapter,
    state.faction,
    turn,
    units,
    grid,
    battleFood,
    foodSpent,
    foodLooted,
    goldLooted,
    lootedChestIds,
    lootedDepotKeys,
    lootedConsumables,
    lootedEquipmentIds,
    capturedOfficerIds,
    logs,
    rewindsLeft,
    turnHistory,
  ]);

  const handleRewindTurn = () => {
    if (rewindsLeft <= 0 || isEnemyTurnPlaying) return;
    const anyMovedOrActed = units.some((u) => u.side === 'ally' && u.hp > 0 && (u.hasMoved || u.hasActed));
    const { target, remainingHistory } = rewindToSnapshot(turnHistory, turn, anyMovedOrActed);
    if (!target) {
      pushLog('되감기할 이전 턴 기록이 없습니다.');
      return;
    }
    audioEngine.playSfx('click');
    triggerHaptic([18, 28, 18], hapticsOn);
    setTurn(target.turn);
    setUnits(target.units);
    setGrid(target.grid);
    setBattleFood(target.battleFood);
    setFoodSpent(target.foodSpent);
    setFoodLooted(target.foodLooted);
    setGoldLooted(target.goldLooted);
    setLootedChestIds(new Set(target.lootedChestIds));
    setLootedDepotKeys(new Set(target.lootedDepotKeys));
    setLootedConsumables(target.lootedConsumables);
    setLootedEquipmentIds(target.lootedEquipmentIds);
    setCapturedOfficerIds(target.capturedOfficerIds);
    setTurnHistory(remainingHistory);
    setRewindsLeft((r) => Math.max(0, r - 1));
    setUndoSnap(null);
    setPreviewTargetUid(null);
    setPendingMoveTile(null);
    setSuggestedAttackTargetUid(null);
    setEnemyMoveTrails([]);
    setActiveDualInfo(null);
    setActionMode('move');
    setPhase('playing');
    const firstAlive = target.units.find((u) => u.side === 'ally' && u.hp > 0);
    if (firstAlive) {
      setSelectedUid(firstAlive.uid);
      focusCameraOnGrid(firstAlive.x, firstAlive.y);
    }
    setLogs([`【시계 되감기】 제 ${target.turn}턴 시작 시점으로 복구했습니다! (남은 횟수 ${Math.max(0, rewindsLeft - 1)}회)`, ...target.logs].slice(0, 26));
  };

  const reachableKeys = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || selectedUnit.hasMoved || actionMode !== 'move') {
      return new Set<string>();
    }
    return new Set(getReachableTiles(selectedUnit, units, grid, state.officerProgress).map((p) => `${p.x},${p.y}`));
  }, [selectedUnit, units, grid, actionMode, state.officerProgress]);

  const attackableUids = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || selectedUnit.hasActed) return new Set<string>();
    if (actionMode === 'attack') {
      return new Set(getAttackableTargets(selectedUnit, units).map((u) => u.uid));
    }
    if (actionMode === 'stratagem') {
      const def = STRATAGEMS.find((s) => s.id === activeStratagem)!;
      if (selectedUnit.mp < def.mpCost) return new Set<string>();
      const tierRangeBonus = selectedOfficer
        ? getClassTierDef(selectedOfficer.unitClass, selectedUnit.classTier ?? 1).rangeBonus
        : 0;
      const effRange = def.range + tierRangeBonus;
      return new Set(
        units
          .filter((u) => {
            if (u.hp <= 0) return false;
            if (activeStratagem === 'cheer' && u.uid === selectedUnit.uid) return false;
            const d = Math.abs(u.x - selectedUnit.x) + Math.abs(u.y - selectedUnit.y);
            if (d > effRange) return false;
            return def.target === 'enemy' ? u.side === 'enemy' : u.side === 'ally';
          })
          .map((u) => u.uid),
      );
    }
    if (actionMode === 'ultimate' && selectedOfficer?.ultimate && selectedUnit.spirit >= 100) {
      const wantSide = selectedOfficer.ultimate.kind === 'aoe_heal' ? 'ally' : 'enemy';
      return new Set(
        units
          .filter(
            (u) =>
              u.hp > 0 &&
              u.side === wantSide &&
              Math.abs(u.x - selectedUnit.x) + Math.abs(u.y - selectedUnit.y) <= selectedOfficer.ultimate!.range,
          )
          .map((u) => u.uid),
      );
    }
    if (actionMode === 'dual' && activeDualInfo) {
      const wantSide = activeDualInfo.skill.kind === 'aoe_heal' ? 'ally' : 'enemy';
      return new Set(
        units
          .filter(
            (u) =>
              u.hp > 0 &&
              u.side === wantSide &&
              Math.abs(u.x - selectedUnit.x) + Math.abs(u.y - selectedUnit.y) <= activeDualInfo.skill.range,
          )
          .map((u) => u.uid),
      );
    }
    return new Set<string>();
  }, [selectedUnit, units, actionMode, activeStratagem, selectedOfficer, activeDualInfo]);

  const threatKeys = useMemo(() => {
    if (!showThreat) return new Set<string>();
    return computeEnemyThreatTiles(units, grid);
  }, [showThreat, units, grid]);

  // 인접 전용 단기접전 / 전장 회유 / 2인 합체 오의 후보
  const adjacentDuelTargets = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || selectedUnit.hasActed) return [];
    return units.filter((u) => canTriggerAdjacentDuel(selectedUnit, u));
  }, [selectedUnit, units]);

  const adjacentPersuadeTargets = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || selectedUnit.hasActed) return [];
    return units.filter((u) => canTriggerFieldPersuade(selectedUnit, u, stage.diplomacyTargetId));
  }, [selectedUnit, units, stage.diplomacyTargetId]);

  const availableDualSkills = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== 'ally') return [];
    return getAvailableDualSkills(selectedUnit, units, state.bonds, state.swornDualIds);
  }, [selectedUnit, units, state.bonds, state.swornDualIds]);

  const dualPartnerUids = useMemo(
    () => new Set(availableDualSkills.map((d) => d.partner.uid)),
    [availableDualSkills],
  );

  // 사전 교전 예측 계산
  const combatPreview: CombatPreview | null = useMemo(() => {
    if (!selectedUnit || !previewTargetUid || actionMode !== 'attack') return null;
    const def = units.find((u) => u.uid === previewTargetUid && u.hp > 0);
    if (!def) return null;
    return computeCombatPreview(selectedUnit, def, units, grid, state.equippedTreasures, state.bonds, {
      elevationGrid,
      officerProgress: state.officerProgress,
      isStarving,
    });
  }, [selectedUnit, previewTargetUid, actionMode, units, grid, state.equippedTreasures, state.bonds, elevationGrid, state.officerProgress, isStarving]);

  // 이동 경로 미리보기 (모바일 1탭 확정 대기 또는 데스크톱 호버)
  const previewPath = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || selectedUnit.hasMoved || actionMode !== 'move') {
      return null;
    }
    const targetTile = pendingMoveTile ?? (!isCompactLayout ? hoverTileState : null);
    if (!targetTile) return null;
    if (targetTile.x === selectedUnit.x && targetTile.y === selectedUnit.y) return null;
    if (!reachableKeys.has(`${targetTile.x},${targetTile.y}`)) return null;
    const p = findMovePath(selectedUnit, targetTile.x, targetTile.y, units, grid, state.officerProgress);
    return p.length >= 2 ? p : null;
  }, [selectedUnit, actionMode, pendingMoveTile, isCompactLayout, hoverTileState, reachableKeys, units, grid, state.officerProgress]);

  const previewAttackTile = useMemo(() => {
    if (!suggestedAttackTargetUid) return null;
    const t = units.find((u) => u.uid === suggestedAttackTargetUid && u.hp > 0);
    return t ? { x: t.x, y: t.y } : null;
  }, [suggestedAttackTargetUid, units]);

  // 공격 · 책략 · 오의 · 합체오의 유효 사거리 타일 집합
  const { skillRangeKeys, skillRangeTone } = useMemo((): {
    skillRangeKeys: Set<string>;
    skillRangeTone: SkillRangeTone;
  } => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || selectedUnit.hasActed) {
      return { skillRangeKeys: new Set<string>(), skillRangeTone: 'attack' };
    }
    const gH = grid.length;
    const gW = grid[0]?.length ?? 0;
    if (actionMode === 'attack') {
      const r = getUnitEffectiveRange(selectedUnit);
      return {
        skillRangeKeys: getRangeDiamondTiles(selectedUnit.x, selectedUnit.y, 1, r, gW, gH),
        skillRangeTone: 'attack',
      };
    }
    if (actionMode === 'stratagem') {
      const def = STRATAGEMS.find((s) => s.id === activeStratagem)!;
      if (selectedUnit.mp < def.mpCost) return { skillRangeKeys: new Set<string>(), skillRangeTone: 'stratagem_offense' };
      const bonus = selectedOfficer
        ? getClassTierDef(selectedOfficer.unitClass, selectedUnit.classTier ?? 1).rangeBonus
        : 0;
      const effRange = def.range + bonus;
      return {
        skillRangeKeys: getRangeDiamondTiles(
          selectedUnit.x,
          selectedUnit.y,
          def.target === 'ally' && activeStratagem !== 'cheer' ? 0 : 1,
          effRange,
          gW,
          gH,
        ),
        skillRangeTone: def.target === 'enemy' ? 'stratagem_offense' : 'stratagem_support',
      };
    }
    if (actionMode === 'ultimate' && selectedOfficer?.ultimate && selectedUnit.spirit >= 100) {
      return {
        skillRangeKeys: getRangeDiamondTiles(selectedUnit.x, selectedUnit.y, 0, selectedOfficer.ultimate.range, gW, gH),
        skillRangeTone: 'ultimate',
      };
    }
    if (actionMode === 'dual' && activeDualInfo) {
      return {
        skillRangeKeys: getRangeDiamondTiles(selectedUnit.x, selectedUnit.y, 0, activeDualInfo.skill.range, gW, gH),
        skillRangeTone: 'ultimate',
      };
    }
    return { skillRangeKeys: new Set<string>(), skillRangeTone: 'attack' };
  }, [selectedUnit, actionMode, activeStratagem, selectedOfficer, activeDualInfo, grid]);

  // 모바일 명령 독 원탭 표적 칩 목록 (사거리 내 적/아군)
  const targetChips = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || attackableUids.size === 0) return [];
    return units
      .filter((u) => u.hp > 0 && attackableUids.has(u.uid))
      .map((u) => {
        const off = OFFICER_MAP[u.officerId];
        if (!off) return null;
        if (actionMode === 'attack') {
          const prev = computeCombatPreview(selectedUnit, u, units, grid, state.equippedTreasures, state.bonds, {
            elevationGrid,
            officerProgress: state.officerProgress,
            isStarving,
          });
          return {
            unit: u,
            name: off.name,
            badge: ANGLE_LABEL[prev.angle],
            detail: `-${prev.expectedDamage.toLocaleString()}`,
            isSupport: false,
          };
        }
        if (actionMode === 'stratagem') {
          const sDef = STRATAGEMS.find((s) => s.id === activeStratagem)!;
          return {
            unit: u,
            name: off.name,
            badge: sDef.name,
            detail: sDef.target === 'enemy' ? '책략' : '지원',
            isSupport: sDef.target === 'ally',
          };
        }
        return {
          unit: u,
          name: off.name,
          badge: actionMode === 'dual' ? '합체' : '오의',
          detail: '발동',
          isSupport: actionMode === 'ultimate' && selectedOfficer?.ultimate?.kind === 'aoe_heal',
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [
    selectedUnit,
    attackableUids,
    units,
    actionMode,
    grid,
    state.equippedTreasures,
    state.bonds,
    elevationGrid,
    state.officerProgress,
    isStarving,
    activeStratagem,
    selectedOfficer,
  ]);

  const aliveAllies = useMemo(() => units.filter((u) => u.side === 'ally' && u.hp > 0), [units]);
  const readyAlliesCount = useMemo(() => aliveAllies.filter((u) => !u.hasActed).length, [aliveAllies]);
  const allAlliesDone = aliveAllies.length > 0 && readyAlliesCount === 0 && !isEnemyTurnPlaying;

  // 최신 렌더 상태를 ref로 동기화 (60fps rAF 루프)
  const renderStateRef = useRef({
    grid,
    elevationGrid,
    units,
    chests: stage.chests ?? [],
    lootedChestIds,
    lootedDepotKeys,
    reachableKeys,
    attackableUids,
    threatKeys,
    dualPartnerUids,
    selectedUid,
    previewTargetUid,
    showTerritory,
    roadSegments,
    chapter: stage.chapter,
    allyFaction: state.faction,
    previewPath,
    previewAttackTile,
    skillRangeKeys,
    skillRangeTone,
    enemyMoveTrails: showEnemyTrails ? enemyMoveTrails : [],
    actingEnemyUid,
  });
  renderStateRef.current = {
    grid,
    elevationGrid,
    units,
    chests: stage.chests ?? [],
    lootedChestIds,
    lootedDepotKeys,
    reachableKeys,
    attackableUids,
    threatKeys,
    dualPartnerUids,
    selectedUid,
    previewTargetUid,
    showTerritory,
    roadSegments,
    chapter: stage.chapter,
    allyFaction: state.faction,
    previewPath,
    previewAttackTile,
    skillRangeKeys,
    skillRangeTone,
    enemyMoveTrails: showEnemyTrails ? enemyMoveTrails : [],
    actingEnemyUid,
  };

  // Canvas 리사이즈(줌 유지) · 마우스 휠 줌 · rAF 렌더링 & 카메라 트윈 루프
  useEffect(() => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(260, Math.floor(wrap.clientWidth));
      const h = Math.max(240, Math.floor(wrap.clientHeight));
      const targetW = Math.floor(w * dpr);
      const targetH = Math.floor(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      canvas.style.width = '100%';
      canvas.style.height = '100%';
    };
    resize();

    if (!didInitialFocusRef.current) {
      didInitialFocusRef.current = true;
      const firstAlly = renderStateRef.current.units.find((u) => u.side === 'ally' && u.hp > 0);
      if (firstAlly) {
        const z = window.innerWidth < 768 ? 0.68 : 0.88;
        const elev = renderStateRef.current.elevationGrid[firstAlly.y]?.[firstAlly.x] ?? 0;
        const raw = computeCameraPanForGrid(
          firstAlly.x,
          firstAlly.y,
          elev,
          z,
          renderStateRef.current.grid[0].length,
          renderStateRef.current.grid.length,
        );
        const clamped = clampCameraPan(
          { panX: raw.panX, panY: raw.panY, zoom: z },
          wrap.clientWidth,
          wrap.clientHeight,
          renderStateRef.current.grid[0].length,
          renderStateRef.current.grid.length,
        );
        const initCam = { panX: clamped.panX, panY: clamped.panY, zoom: z };
        cameraRef.current = initCam;
        setCamera(initCam);
      }
    }

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left - rect.width / 2;
      const my = e.clientY - rect.top - rect.height / 2;
      const prev = cameraRef.current;
      const step = e.deltaY < 0 ? 0.1 : -0.1;
      const nextZoom = Math.max(0.32, Math.min(1.65, Number((prev.zoom + step).toFixed(2))));
      if (nextZoom === prev.zoom) return;
      const ratio = nextZoom / prev.zoom;
      const nextPanX = mx - (mx - prev.panX) * ratio;
      const nextPanY = my - (my - prev.panY) * ratio;
      const rs = renderStateRef.current;
      const clamped = clampCameraPan(
        { panX: nextPanX, panY: nextPanY, zoom: nextZoom },
        rect.width,
        rect.height,
        rs.grid[0].length,
        rs.grid.length,
      );
      cameraTweenRef.current = null;
      const nextCam = { zoom: nextZoom, panX: clamped.panX, panY: clamped.panY };
      cameraRef.current = nextCam;
      setCamera(nextCam);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });

    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    let raf = 0;
    const tick = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = canvas.width / dpr;
        const h = canvas.height / dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        // 부드러운 카메라 트윈 스텝핑
        const tw = cameraTweenRef.current;
        if (tw) {
          const p = Math.min(1, Math.max(0, (now - tw.startTime) / Math.max(1, tw.durationMs)));
          const ease = 1 - Math.pow(1 - p, 3);
          const nextCam: IsoCamera = {
            panX: tw.startX + (tw.targetX - tw.startX) * ease,
            panY: tw.startY + (tw.targetY - tw.startY) * ease,
            zoom: tw.startZoom + (tw.targetZoom - tw.startZoom) * ease,
          };
          cameraRef.current = nextCam;
          if (p >= 1) {
            cameraTweenRef.current = null;
            setCamera(nextCam);
          }
        }

        // 만료된 연출 정리
        if (moveAnimRef.current && now - moveAnimRef.current.startTime > moveAnimRef.current.durationMs) {
          moveAnimRef.current = null;
        }
        projectilesRef.current = projectilesRef.current.filter((p) => now - p.startTime <= p.durationMs);
        popupsRef.current = popupsRef.current.filter((p) => now - p.startTime <= p.durationMs);

        const rs = renderStateRef.current;
        renderIsometricBattlefield({
          ctx,
          canvasW: w,
          canvasH: h,
          grid: rs.grid,
          elevationGrid: rs.elevationGrid,
          units: rs.units,
          chests: rs.chests,
          lootedChestIds: rs.lootedChestIds,
          lootedDepotKeys: rs.lootedDepotKeys,
          reachableKeys: rs.reachableKeys,
          attackableUids: rs.attackableUids,
          threatKeys: rs.threatKeys,
          dualPartnerUids: rs.dualPartnerUids,
          selectedUid: rs.selectedUid,
          previewTargetUid: rs.previewTargetUid,
          camera: cameraRef.current,
          timeMs: now,
          moveAnim: moveAnimRef.current,
          projectiles: projectilesRef.current,
          popups: popupsRef.current,
          portraitCache: portraitCacheRef.current,
          mapAssets: mapAssetsRef.current,
          chapter: rs.chapter,
          allyFaction: rs.allyFaction,
          showTerritory: rs.showTerritory,
          hoverTile: hoverTileRef.current,
          roadSegments: rs.roadSegments,
          previewPath: rs.previewPath,
          previewAttackTile: rs.previewAttackTile,
          skillRangeKeys: rs.skillRangeKeys,
          skillRangeTone: rs.skillRangeTone,
          enemyMoveTrails: rs.enemyMoveTrails,
          actingEnemyUid: rs.actingEnemyUid,
        });
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      canvas.removeEventListener('wheel', onWheel);
      ro.disconnect();
      window.cancelAnimationFrame(raf);
    };
  }, [phase]);

  const checkBattleState = (nextUnits: TacticalUnit[], nextTurn: number) => {
    const aliveAllies = nextUnits.filter((u) => u.side === 'ally' && u.hp > 0);
    const aliveEnemies = nextUnits.filter((u) => u.side === 'enemy' && u.hp > 0);
    const bossDead = nextUnits.some((u) => u.boss) && !nextUnits.some((u) => u.boss && u.hp > 0);

    if (aliveAllies.length === 0) {
      setPhase('defeat');
      return true;
    }
    if (aliveEnemies.length === 0 || bossDead) {
      audioEngine.playSfx('drum');
      setPhase('outro');
      setOutroIdx(0);
      return true;
    }
    if (nextTurn > stage.maxTurns) {
      setPhase('defeat');
      return true;
    }
    return false;
  };

  // 보물상자·병참고 점령 보상 처리
  const checkTileLoot = (unit: TacticalUnit, x: number, y: number) => {
    if (unit.side !== 'ally') return;
    const chest = (stage.chests ?? []).find((c) => c.x === x && c.y === y && !lootedChestIds.has(c.id));
    if (chest) {
      setLootedChestIds((prev) => new Set(prev).add(chest.id));
      setGoldLooted((g) => g + chest.gold);
      if (stage.isTutorialSkirmish) {
        setSkirmishTasks((t) => ({ ...t, movedOrLooted: true }));
      }
      let extra = '';
      if (chest.consumableId) {
        setLootedConsumables((prev) => [...prev, chest.consumableId!]);
        const cName = CONSUMABLE_DEFS.find((d) => d.id === chest.consumableId)?.name ?? chest.consumableId;
        extra = ` · ${cName}`;
      }
      if (chest.equipmentId) {
        setLootedEquipmentIds((prev) => [...prev, chest.equipmentId!]);
        const eName = EQUIPMENT_MAP[chest.equipmentId]?.name ?? chest.equipmentId;
        extra += ` · ${eName}`;
      }
      audioEngine.playSfx('heal');
      triggerHaptic(22, hapticsOn);
      addPopup(x, y, `寶 +${chest.gold}냥!`, '#ffe588', 1.1);
      pushLog(`【보물상자 개봉】 ${chest.label} 획득! 군자금 +${chest.gold}냥${extra}`);
    }

    const key = `${x},${y}`;
    if (grid[y]?.[x] === 'depot' && !lootedDepotKeys.has(key)) {
      const foodGain = stage.depotFood ?? 320;
      setLootedDepotKeys((prev) => new Set(prev).add(key));
      setBattleFood((f) => f + foodGain);
      setFoodLooted((f) => f + foodGain);
      if (stage.isTutorialSkirmish) {
        setSkirmishTasks((t) => ({ ...t, movedOrLooted: true }));
      }
      audioEngine.playSfx('drum');
      triggerHaptic(20, hapticsOn);
      addPopup(x, y, `倉 군량 +${foodGain}석`, '#a4f0a8', 1.05);
      pushLog(`【병참고 점령】 현지 군량 +${foodGain}석 노획!`);
    }
  };

  // 확정 교전 실행 (2.5D 부대 격돌 컷신 연동)
  const executeConfirmedAttack = (attacker: TacticalUnit, defender: TacticalUnit) => {
    const aimDir = vectorToIsoDirection(defender.x - attacker.x, defender.y - attacker.y);
    const atkOff = OFFICER_MAP[attacker.officerId];
    const defOff = OFFICER_MAP[defender.officerId];
    const res = resolveBasicAttack(
      attacker,
      defender,
      units,
      grid,
      state.equippedTreasures,
      state.bonds,
      Math.random,
      { elevationGrid, officerProgress: state.officerProgress, isStarving },
    );

    const projKind = atkOff.unitClass === 'archer' ? 'arrow' : 'slash';
    addProjectile(attacker.x, attacker.y, defender.x, defender.y, projKind);
    audioEngine.playSfx('sword');
    triggerHaptic(res.isCritical || res.angle === 'back' ? [35, 30, 50] : 18, hapticsOn);
    if (stage.isTutorialSkirmish && (res.angle === 'flank' || res.angle === 'back')) {
      setSkirmishTasks((t) => ({ ...t, flankAttacked: true }));
    }
    setPreviewTargetUid(null);
    setUndoSnap(null);

    const applyResult = () => {
      const gainedExp = Math.round(res.expGain * (state.warDoctrine === 'spoils_hunt' ? 1.2 : 1));
      const { updatedUnit: expAtk, leveledUp } = grantUnitExp(
        {
          ...attacker,
          hp: Math.max(0, attacker.hp - res.counterDamage),
          isoFacing: aimDir,
          hasActed: true,
          spirit: Math.min(100, attacker.spirit + 26),
        },
        gainedExp,
      );

      const nextUnits = units.map((u) => {
        if (u.uid === defender.uid) return { ...u, hp: Math.max(0, u.hp - res.damage) };
        if (u.uid === attacker.uid) return expAtk;
        return u;
      });
      setUnits(nextUnits);

      addPopup(
        defender.x,
        defender.y,
        `${res.isCritical ? '★' : ''}-${res.damage.toLocaleString()}`,
        res.angle === 'back' ? '#ff9f4d' : res.isCritical ? '#ffdf6b' : '#ff7a66',
        res.isCritical || res.angle === 'back' ? 1.2 : 1,
      );
      if (res.counterDamage > 0) {
        addPopup(attacker.x, attacker.y, `-${res.counterDamage.toLocaleString()}`, '#ffb3a6', 0.92);
      }
      addPopup(attacker.x, attacker.y - 0.35, `+${gainedExp} EXP`, '#9ae6ff', 0.85);
      if (leveledUp) {
        audioEngine.playSfx('heal');
        triggerHaptic([20, 40, 20], hapticsOn);
        addPopup(attacker.x, attacker.y - 0.7, `LEVEL UP! Lv.${expAtk.level}`, '#ffe985', 1.25);
        pushLog(`★ ${atkOff.name} 레벨업! Lv.${expAtk.level} 달성 (최대 병력 +110명)`);
      }

      if (res.captured) {
        setCapturedOfficerIds((prev) => (prev.includes(defOff.id) ? prev : [...prev, defOff.id]));
        addPopup(defender.x, defender.y - 0.5, '생포 성공!', '#ffd778', 1.15);
      }
      pushLog(res.summary);
      setActionMode('move');
      checkBattleState(nextUnits, turn);
    };

    const openClash = () => {
      setPendingClash({
        attacker: atkOff,
        defender: defOff,
        attackerSide: attacker.side,
        attackerTroopsBefore: attacker.hp,
        defenderTroopsBefore: defender.hp,
        damage: res.damage,
        counterDamage: res.counterDamage,
        angle: res.angle,
        isCritical: res.isCritical,
        onDone: () => {
          setPendingClash(null);
          applyResult();
        },
      });
    };

    const shouldCritCutin =
      attacker.side === 'ally' &&
      (res.isCritical || (res.angle === 'back' && defender.hp - res.damage <= 0)) &&
      shouldPlayCutscene('critical', cutsceneScope);

    if (shouldCritCutin) {
      setCutinData({
        kind: 'critical',
        officer: atkOff,
        title: res.angle === 'back' ? '배후 절명 일격' : '회심 치명 일격',
        hanja: res.angle === 'back' ? '背後絶擊' : '會心一擊',
        line: atkOff.lines.attack,
        element: atkOff.ultimate?.element ?? (atkOff.gender === 'female' ? 'plum' : 'azure_blade'),
        onAfter: openClash,
      });
    } else {
      openClash();
    }
  };

  // 실제 BFS 경로를 따라 타일별 행군 실행
  const executeUnitMove = (
    unit: TacticalUnit,
    destX: number,
    destY: number,
    pathArg?: Array<{ x: number; y: number }>,
  ) => {
    const path = pathArg && pathArg.length >= 2
      ? pathArg
      : findMovePath(unit, destX, destY, units, grid, state.officerProgress);
    const steps = Math.max(1, path.length - 1);
    const perTileMs = state.fastCombat ? 85 : 135;
    const durationMs = Math.max(260, steps * perTileMs);

    audioEngine.playSfx('click');
    setUndoSnap({ uid: unit.uid, x: unit.x, y: unit.y, isoFacing: unit.isoFacing });
    const moveDir = vectorToIsoDirection(destX - unit.x, destY - unit.y);
    moveAnimRef.current = {
      uid: unit.uid,
      fromX: unit.x,
      fromY: unit.y,
      toX: destX,
      toY: destY,
      path,
      side: 'ally',
      startTime: performance.now(),
      durationMs,
    };
    const nextUnits = units.map((u) =>
      u.uid === unit.uid ? { ...u, x: destX, y: destY, hasMoved: true, isoFacing: moveDir } : u,
    );
    setUnits(nextUnits);
    setPreviewTargetUid(null);
    setPendingMoveTile(null);
    setSuggestedAttackTargetUid(null);
    if (stage.isTutorialSkirmish) {
      setSkirmishTasks((t) => ({ ...t, movedOrLooted: true }));
    }
    checkTileLoot(unit, destX, destY);
    pushLog(`${OFFICER_MAP[unit.officerId].name} 부대가 (${destX},${destY}) ${TERRAIN_META[grid[destY][destX]].name} 고도 ${elevationGrid[destY][destX]}로 이동.`);
    focusCameraOnGrid(destX, destY, undefined, Math.min(340, durationMs));
  };

  // 다음 미행동 아군 부대 순환 선택 + 카메라 포커스
  const handleSelectNextReadyAlly = () => {
    if (isEnemyTurnPlaying) return;
    const ready = units.filter((u) => u.side === 'ally' && u.hp > 0 && !u.hasActed);
    if (ready.length === 0) {
      showToast('모든 아군이 행동을 마쳤습니다. [턴 종료]를 누르세요.');
      return;
    }
    const curIdx = ready.findIndex((u) => u.uid === selectedUid);
    const next = ready[(curIdx + 1) % ready.length];
    audioEngine.playSfx('click');
    setSelectedUid(next.uid);
    setPreviewTargetUid(null);
    setPendingMoveTile(null);
    setSuggestedAttackTargetUid(null);
    setActiveDualInfo(null);
    setActionMode(!next.hasMoved ? 'move' : 'attack');
    focusCameraOnGrid(next.x, next.y);
  };

  // 타일/메달리온 클릭(탭) 처리
  const handleTileTap = (x: number, y: number, isTouchInput = false, directUnit: TacticalUnit | null = null) => {
    if (phase !== 'playing' || isEnemyTurnPlaying || pendingClash || cutinData) return;
    const occupant = directUnit && directUnit.hp > 0
      ? directUnit
      : units.find((u) => u.hp > 0 && u.x === x && u.y === y);

    // 1) 공격 / 책략 / 오의 / 합체오의 대상 클릭
    if (selectedUnit && occupant && attackableUids.has(occupant.uid)) {
      if (actionMode === 'attack') {
        if (previewTargetUid === occupant.uid) {
          // 2탭 확정!
          executeConfirmedAttack(selectedUnit, occupant);
        } else {
          // 1탭 예측 HUD 오픈
          audioEngine.playSfx('click');
          setPreviewTargetUid(occupant.uid);
        }
        return;
      }

      if (actionMode === 'stratagem') {
        const sDef = STRATAGEMS.find((s) => s.id === activeStratagem)!;
        const executeStratagem = () => {
          const stratRes = applyStratagem(
            selectedUnit,
            occupant,
            activeStratagem,
            grid,
            state.equippedTreasures,
            state.officerProgress,
          );
          addProjectile(
            selectedUnit.x,
            selectedUnit.y,
            occupant.x,
            occupant.y,
            activeStratagem === 'fire' ? 'fire' : activeStratagem === 'freeze' ? 'ice' : 'heal',
          );
          audioEngine.playSfx(
            activeStratagem === 'fire'
              ? 'fire'
              : activeStratagem === 'freeze'
                ? 'ice'
                : activeStratagem === 'cheer'
                  ? 'charm'
                  : 'heal',
          );
          triggerHaptic(22, hapticsOn);
          if (stage.isTutorialSkirmish) {
            setSkirmishTasks((t) => ({ ...t, specialUsed: true }));
          }
          const stratExp = Math.round(stratRes.expGain * (state.warDoctrine === 'spoils_hunt' ? 1.2 : 1));
          const { updatedUnit: expCaster, leveledUp } = grantUnitExp(
            {
              ...selectedUnit,
              mp: Math.max(0, selectedUnit.mp - stratRes.mpCost),
              hasActed: true,
              spirit: Math.min(100, selectedUnit.spirit + 22),
              isoFacing: vectorToIsoDirection(occupant.x - selectedUnit.x, occupant.y - selectedUnit.y),
            },
            stratExp,
          );
          const nextUnits = units.map((u) => {
            if (u.uid === occupant.uid && u.uid === selectedUnit.uid) {
              return {
                ...expCaster,
                hp: stratRes.updatedTarget.hp,
                statuses: stratRes.updatedTarget.statuses,
                morale: stratRes.updatedTarget.morale,
              };
            }
            if (u.uid === occupant.uid) return stratRes.updatedTarget;
            if (u.uid === selectedUnit.uid) return expCaster;
            return u;
          });
          const isMonarch = occupant.officerId === 'xiangyu' || occupant.officerId === 'liubang';
          if (occupant.side === 'enemy' && occupant.hp > 0 && stratRes.updatedTarget.hp <= 0 && !isMonarch && Math.random() < 0.4) {
            setCapturedOfficerIds((prev) => (prev.includes(occupant.officerId) ? prev : [...prev, occupant.officerId]));
            addPopup(occupant.x, occupant.y - 0.5, '생포 성공!', '#ffd778', 1.15);
            pushLog(`【포로 생포】 책략 격파 혼란 중 ${OFFICER_MAP[occupant.officerId]?.name ?? occupant.officerId}을(를) 생포했습니다!`);
          }
          setUnits(nextUnits);
          setGrid(stratRes.nextGrid);
          addPopup(
            occupant.x,
            occupant.y,
            activeStratagem === 'heal'
              ? `+${stratRes.amount.toLocaleString()}`
              : activeStratagem === 'cheer'
                ? '재행동!'
                : `-${stratRes.amount.toLocaleString()}`,
            activeStratagem === 'heal' ? '#7ef0a6' : '#ffad5c',
          );
          if (leveledUp) addPopup(selectedUnit.x, selectedUnit.y - 0.6, `LEVEL UP! Lv.${expCaster.level}`, '#ffe985', 1.2);
          pushLog(stratRes.log);
          setUndoSnap(null);
          setActionMode('move');
          checkBattleState(nextUnits, turn);
        };

        if (shouldPlayCutscene('stratagem', cutsceneScope)) {
          setCutinData({
            kind: 'stratagem',
            officer: selectedOfficer,
            title: sDef.name,
            hanja:
              activeStratagem === 'fire'
                ? '紅蓮火計'
                : activeStratagem === 'freeze'
                  ? '玄氷水計'
                  : activeStratagem === 'heal'
                    ? '淸音治癒'
                    : '傾國鼓舞',
            line: selectedOfficer.lines.attack,
            element:
              activeStratagem === 'fire'
                ? 'crimson_fire'
                : activeStratagem === 'freeze'
                  ? 'frost_jade'
                  : activeStratagem === 'heal'
                    ? 'lotus_flute'
                    : 'plum',
            onAfter: executeStratagem,
          });
        } else {
          executeStratagem();
        }
        return;
      }

      if (actionMode === 'ultimate' && selectedOfficer?.ultimate) {
        setCutinData({
          kind: 'ultimate',
          officer: selectedOfficer,
          targetX: occupant.x,
          targetY: occupant.y,
          casterUid: selectedUnit.uid,
        });
        return;
      }

      if (actionMode === 'dual' && activeDualInfo) {
        const partner = units.find((u) => u.uid === activeDualInfo.partnerUid);
        const partnerOff = partner ? OFFICER_MAP[partner.officerId] : undefined;
        if (partner && partnerOff) {
          setCutinData({
            kind: 'dual',
            officer: selectedOfficer,
            partnerOfficer: partnerOff,
            dualSkill: activeDualInfo.skill,
            targetX: occupant.x,
            targetY: occupant.y,
            casterUid: selectedUnit.uid,
            partnerUid: partner.uid,
          });
        }
        return;
      }
    }

    // 1-b) 공격/책략/오의/합체오의 모드에서 사거리 밖 타일/적을 탭한 경우 모드를 유지하고 피드백 제공
    if (
      selectedUnit &&
      selectedUnit.side === 'ally' &&
      (actionMode === 'attack' || actionMode === 'stratagem' || actionMode === 'ultimate' || actionMode === 'dual')
    ) {
      if (occupant && occupant.side === 'ally' && actionMode === 'attack') {
        audioEngine.playSfx('click');
        setSelectedUid(occupant.uid);
        setPreviewTargetUid(null);
        setPendingMoveTile(null);
        setSuggestedAttackTargetUid(null);
        setActiveDualInfo(null);
        setActionMode(!occupant.hasMoved ? 'move' : !occupant.hasActed ? 'attack' : 'move');
        focusCameraOnGrid(occupant.x, occupant.y);
        return;
      }
      addPopup(x, y, '사거리 밖', '#ffb59c', 0.92);
      showToast('사거리 밖입니다. 다른 표적을 선택하거나 [이동]으로 접근하세요.');
      return;
    }

    // 2) 이동 모드에서 적 부대(메달리온/타일)를 탭한 경우: 스마트 공격 전환 / 접근 경로 제안 / 적 정보 안내
    if (actionMode === 'move' && occupant && occupant.side === 'enemy') {
      const eOff = OFFICER_MAP[occupant.officerId];
      if (selectedUnit && selectedUnit.side === 'ally' && !selectedUnit.hasActed) {
        const directAtk = getAttackableTargets(selectedUnit, units).some((t) => t.uid === occupant.uid);
        if (directAtk) {
          audioEngine.playSfx('click');
          setActionMode('attack');
          setPreviewTargetUid(occupant.uid);
          setPendingMoveTile(null);
          setSuggestedAttackTargetUid(null);
          showToast(`${eOff.name} — 교전 예측 확인 후 다시 탭해 공격!`);
          return;
        }
        if (!selectedUnit.hasMoved) {
          const atkRange = getUnitEffectiveRange(selectedUnit);
          const reachable = getReachableTiles(selectedUnit, units, grid, state.officerProgress);
          const approachCandidates = reachable
            .filter((t) => !(t.x === selectedUnit.x && t.y === selectedUnit.y))
            .filter((t) => Math.abs(t.x - occupant.x) + Math.abs(t.y - occupant.y) <= atkRange)
            .map((t) => {
              const ang = getAttackAngleRelation(t.x, t.y, occupant.x, occupant.y, occupant.isoFacing);
              const score = (ang === 'back' ? 300 : ang === 'flank' ? 200 : 100) - (Math.abs(t.x - selectedUnit.x) + Math.abs(t.y - selectedUnit.y)) * 5;
              return { t, score, ang };
            })
            .sort((a, b) => b.score - a.score);
          if (approachCandidates.length > 0) {
            const best = approachCandidates[0];
            audioEngine.playSfx('click');
            setPendingMoveTile(best.t);
            setSuggestedAttackTargetUid(occupant.uid);
            focusCameraOnGrid(best.t.x, best.t.y, undefined, 220);
            showToast(`${eOff.name} ${ANGLE_LABEL[best.ang]} 접근 경로 표시! 다시 탭해 행군하세요.`);
            return;
          }
        }
      }
      audioEngine.playSfx('click');
      showToast(`${eOff.name} · 병력 ${occupant.hp.toLocaleString()}명 (사거리 밖)`);
      return;
    }

    // 3) 이동 타일 클릭 (모바일/터치는 1탭 경로 미리보기 → 같은 타일 2탭 또는 [행군 확정] 실행, 데스크톱 마우스는 즉시 행군)
    if (
      selectedUnit &&
      selectedUnit.side === 'ally' &&
      !selectedUnit.hasMoved &&
      actionMode === 'move' &&
      reachableKeys.has(`${x},${y}`) &&
      !occupant
    ) {
      if (x === selectedUnit.x && y === selectedUnit.y) {
        setPendingMoveTile(null);
        setSuggestedAttackTargetUid(null);
        return;
      }
      const needConfirm = isTouchInput || isCompactLayout;
      if (needConfirm && (!pendingMoveTile || pendingMoveTile.x !== x || pendingMoveTile.y !== y)) {
        audioEngine.playSfx('click');
        setPendingMoveTile({ x, y });
        setSuggestedAttackTargetUid(null);
        showToast('표시된 경로를 한 번 더 탭하거나 [행군 확정]을 누르세요.');
        return;
      }
      executeUnitMove(selectedUnit, x, y);
      return;
    }

    // 4) 아군 유닛 선택
    if (occupant) {
      audioEngine.playSfx('click');
      setSelectedUid(occupant.uid);
      setPreviewTargetUid(null);
      setPendingMoveTile(null);
      setSuggestedAttackTargetUid(null);
      setActiveDualInfo(null);
      setActionMode(occupant.side === 'ally' && !occupant.hasMoved ? 'move' : occupant.side === 'ally' && !occupant.hasActed ? 'attack' : 'move');
      focusCameraOnGrid(occupant.x, occupant.y);
    } else {
      setPreviewTargetUid(null);
      setPendingMoveTile(null);
      setSuggestedAttackTargetUid(null);
    }
  };

  // 멀티 포인터 이벤트 (한 손가락 드래그 팬 / 두 손가락 핀치 줌 / 메달리온 통합 탭 판정)
  const hadMultiTouchRef = useRef(false);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    cameraTweenRef.current = null;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 일부 합성 이벤트 환경 무시
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      pinchRef.current = {
        active: true,
        startDist: dist,
        startZoom: cameraRef.current.zoom,
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
        basePanX: cameraRef.current.panX,
        basePanY: cameraRef.current.panY,
      };
      dragRef.current.active = false;
      hadMultiTouchRef.current = true;
      return;
    }

    if (pointersRef.current.size === 1) {
      hadMultiTouchRef.current = false;
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        basePanX: cameraRef.current.panX,
        basePanY: cameraRef.current.panY,
        moved: false,
      };
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pinchRef.current.active && pointersRef.current.size >= 2 && canvas) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = Math.max(0.32, Math.min(1.65, Number((pinchRef.current.startZoom * (dist / pinchRef.current.startDist)).toFixed(3))));
      const panX = pinchRef.current.basePanX + (midX - pinchRef.current.midX);
      const panY = pinchRef.current.basePanY + (midY - pinchRef.current.midY);
      const rect = canvas.getBoundingClientRect();
      const clamped = clampCameraPan({ panX, panY, zoom: nextZoom }, rect.width, rect.height, grid[0].length, grid.length);
      const nextCam = { zoom: nextZoom, panX: clamped.panX, panY: clamped.panY };
      cameraRef.current = nextCam;
      setCamera(nextCam);
      return;
    }

    if (canvas && !dragRef.current.active) {
      if (e.pointerType !== 'touch') {
        const rect = canvas.getBoundingClientRect();
        const hit = hitTestBattlefield(
          e.clientX - rect.left,
          e.clientY - rect.top,
          units,
          cameraRef.current,
          rect.width,
          rect.height,
          grid[0].length,
          grid.length,
          elevationGrid,
        );
        const prev = hoverTileRef.current;
        hoverTileRef.current = hit.tile;
        if (prev?.x !== hit.tile?.x || prev?.y !== hit.tile?.y) {
          setHoverTileState(hit.tile);
        }
      }
      return;
    }

    if (!dragRef.current.active || !canvas) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 7) {
      dragRef.current.moved = true;
      const rect = canvas.getBoundingClientRect();
      const clamped = clampCameraPan(
        {
          panX: dragRef.current.basePanX + dx,
          panY: dragRef.current.basePanY + dy,
          zoom: cameraRef.current.zoom,
        },
        rect.width,
        rect.height,
        grid[0].length,
        grid.length,
      );
      const nextCam = { ...cameraRef.current, panX: clamped.panX, panY: clamped.panY };
      cameraRef.current = nextCam;
      setCamera(nextCam);
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLCanvasElement>, allowTap: boolean) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current.active = false;
    }
    const wasDrag = dragRef.current.moved;
    const wasMulti = hadMultiTouchRef.current;
    if (pointersRef.current.size === 0) {
      dragRef.current.active = false;
      hadMultiTouchRef.current = false;
    }
    if (!allowTap || wasDrag || wasMulti) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hit = hitTestBattlefield(
      sx,
      sy,
      units,
      cameraRef.current,
      rect.width,
      rect.height,
      grid[0].length,
      grid.length,
      elevationGrid,
    );
    if (hit.tile) {
      handleTileTap(hit.tile.x, hit.tile.y, e.pointerType === 'touch', hit.unit);
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => finishPointer(e, true);
  const onPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => finishPointer(e, false);

  // 휴대 군수품 전장 사용
  const handleUseConsumable = (id: ConsumableId) => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || selectedUnit.hasActed) return;
    if ((state.consumables[id] ?? 0) <= 0) return;
    audioEngine.playSfx('heal');
    onConsumeBattleItem(id);

    if (id === 'field_ration') {
      setBattleFood((f) => f + 380);
      addPopup(selectedUnit.x, selectedUnit.y, '군량 +380석!', '#a4f0a8', 1.1);
      pushLog(`${selectedOfficer.name}, 비상군량 사용! 행군 군량 +380석 긴급 보급.`);
      setActionMode('move');
      return;
    }

    const nextUnits = units.map((u) => {
      if (u.uid !== selectedUnit.uid) return u;
      if (id === 'herb_pack') {
        addPopup(u.x, u.y, '+1,500명', '#7ef0a6', 1.1);
        pushLog(`${selectedOfficer.name}, 회복약초 복용! 실병력 +1,500명 회복.`);
        return { ...u, hp: Math.min(u.maxHp, u.hp + 1500), hasActed: true };
      }
      if (id === 'clear_pill') {
        const clean = { ...u.statuses };
        delete clean.burning;
        delete clean.frozen;
        delete clean.confused;
        delete clean.weakened;
        addPopup(u.x, u.y, '정화 · MP+25', '#8ae5ff', 1.05);
        pushLog(`${selectedOfficer.name}, 청심단 복용! 기력 +25 및 상태이상 정화.`);
        return { ...u, mp: Math.min(u.maxMp, u.mp + 25), statuses: clean, hasActed: true };
      }
      // fire_oil
      addPopup(u.x, u.y, '투지 +45!', '#ffd66b', 1.1);
      pushLog(`${selectedOfficer.name}, 맹화유 고양! 투지 +45 · 사기 +12.`);
      return { ...u, spirit: Math.min(100, u.spirit + 45), morale: Math.min(120, u.morale + 12), hasActed: true };
    });
    setUnits(nextUnits);
    setUndoSnap(null);
    setActionMode('move');
  };

  // 방향 전환 & 대기
  const handleFaceAndWait = (dir: IsoDirection) => {
    if (!selectedUnit || selectedUnit.side !== 'ally') return;
    audioEngine.playSfx('click');
    setUnits((prev) =>
      prev.map((u) => (u.uid === selectedUnit.uid ? { ...u, isoFacing: dir, hasActed: true } : u)),
    );
    setUndoSnap(null);
    setPreviewTargetUid(null);
    setActionMode('move');
    pushLog(`${selectedOfficer.name} 부대가 ${ISO_DIRECTION_LABEL[dir]} 방향 방어 태세로 대기합니다.`);
  };

  const skipWaitResolveRef = useRef<(() => void) | null>(null);

  const waitStepMs = (ms: number) =>
    new Promise<void>((resolve) => {
      if (enemySkipRef.current || enemyCancelRef.current || ms <= 0) {
        resolve();
        return;
      }
      const timer = window.setTimeout(() => {
        if (skipWaitResolveRef.current === done) skipWaitResolveRef.current = null;
        resolve();
      }, ms);
      const done = () => {
        window.clearTimeout(timer);
        if (skipWaitResolveRef.current === done) skipWaitResolveRef.current = null;
        resolve();
      };
      skipWaitResolveRef.current = done;
    });

  const handleSkipEnemyTurn = () => {
    enemySkipRef.current = true;
    moveAnimRef.current = null;
    skipWaitResolveRef.current?.();
  };

  // 턴 종료 (행군 군량 차감 -> 적 순차 행군/카메라 추적/경보 연출 -> 증원 -> 턴 개시 효과 -> 스냅샷 기록)
  const handleEndTurn = async () => {
    if (phase !== 'playing' || isEnemyTurnPlaying || pendingClash || cutinData) return;
    audioEngine.playSfx('drum');
    setUndoSnap(null);
    setPreviewTargetUid(null);
    setPendingMoveTile(null);
    setSuggestedAttackTargetUid(null);
    setBattleToolsOpen(false);
    enemySkipRef.current = false;

    const foodRes = consumeTurnFood(battleFood, units, {
      agriculture: state.domestic.agriculture,
      doctrine: state.warDoctrine,
      extraSavePct: garrisonEffects.extraFoodSavePct,
    });
    setBattleFood(foodRes.nextFood);
    setFoodSpent((s) => s + foodRes.consumed);
    const nextFoodSpent = foodSpent + foodRes.consumed;
    pushLog(`행군 군량 -${foodRes.consumed}석 소모 (잔여 ${foodRes.nextFood.toLocaleString()}석).`);

    const aiStart = processTurnStartEffects(units, 'enemy', grid, false);
    const aiRes = planEnemyTurnSteps(
      aiStart.nextUnits,
      grid,
      state.equippedTreasures,
      state.bonds,
      elevationGrid,
      state.difficulty,
    );
    const nextTurn = turn + 1;

    let mergedUnits = aiRes.nextUnits;
    const added = spawnTurnReinforcements(stage, nextTurn, state.faction, mergedUnits, state.recruitedIds);
    if (added.length > 0) {
      mergedUnits = [...mergedUnits, ...added];
    }

    const allyStart = processTurnStartEffects(mergedUnits, 'ally', aiRes.nextGrid, foodRes.isStarving);
    const recordedTrails: EnemyMoveTrail[] = aiRes.steps
      .filter((s) => s.path.length >= 2 || (s.targetX !== undefined && s.targetY !== undefined))
      .map((s) => ({
        uid: s.actorUid,
        path: s.path,
        attackedPos:
          s.targetX !== undefined && s.targetY !== undefined && s.actionKind !== 'none'
            ? { x: s.targetX, y: s.targetY }
            : undefined,
      }));

    if (aiRes.steps.length > 0) {
      setIsEnemyTurnPlaying(true);
      setUnits(aiStart.nextUnits);
      const total = aiRes.steps.length;

      for (let i = 0; i < total; i++) {
        if (enemySkipRef.current || enemyCancelRef.current) break;
        const step = aiRes.steps[i];
        const eOff = OFFICER_MAP[step.officerId];
        const speedFactor = enemySpeedRef.current === 2 ? 0.5 : 1;

        setActingEnemyUid(step.actorUid);
        setEnemyTurnBanner({
          progress: `${i + 1}/${total}`,
          officerName: eOff?.name ?? '적장',
          title: step.alertBanner?.title,
          subtitle: step.alertBanner?.subtitle,
          isAlert: Boolean(step.alertBanner),
        });

        // 1) 행동 적 부대 위치로 카메라 부드럽게 이동
        focusCameraOnGrid(step.fromX, step.fromY, undefined, Math.round(220 * speedFactor));
        if (step.path.length >= 2) {
          const moveDuration = Math.max(240, Math.round((step.path.length - 1) * 140 * speedFactor));
          // 이동 직전 위치 유지한 상태에서 타일별 행군 애니메이션 실행
          moveAnimRef.current = {
            uid: step.actorUid,
            fromX: step.fromX,
            fromY: step.fromY,
            toX: step.toX,
            toY: step.toY,
            path: step.path,
            side: 'enemy',
            startTime: performance.now(),
            durationMs: moveDuration,
          };
          // 이동 경로 중간/도착점으로 카메라 추적
          focusCameraOnGrid(step.toX, step.toY, undefined, moveDuration);
          await waitStepMs(moveDuration + Math.round(60 * speedFactor));
          if (enemySkipRef.current || enemyCancelRef.current) break;
        } else {
          await waitStepMs(Math.round(140 * speedFactor));
          if (enemySkipRef.current || enemyCancelRef.current) break;
        }

        // 2) 행동 후 스냅샷 반영 및 공격/책략 타격·경보 연출
        setGrid(step.gridAfterStep);
        setUnits(step.unitsAfterStep);
        moveAnimRef.current = null;

        if (step.actionKind === 'attack' && step.targetX !== undefined && step.targetY !== undefined) {
          const projKind = eOff?.unitClass === 'archer' ? 'arrow' : 'slash';
          addProjectile(step.toX, step.toY, step.targetX, step.targetY, projKind);
          audioEngine.playSfx(step.alertBanner?.sfx ?? 'sword');
          triggerHaptic(step.targetDefeated || step.isCritical ? [30, 25, 40] : 14, hapticsOn);
          if (step.damage) {
            addPopup(
              step.targetX,
              step.targetY,
              `${step.isCritical ? '★' : ''}-${step.damage.toLocaleString()}`,
              step.angle === 'back' ? '#ff9f4d' : '#ff7961',
              step.isCritical || step.angle === 'back' ? 1.2 : 1,
            );
          }
          if (step.counterDamage && step.counterDamage > 0) {
            addPopup(step.toX, step.toY, `-${step.counterDamage.toLocaleString()}`, '#ffd0a6', 0.9);
          }
          if (step.targetDefeated) {
            addPopup(step.targetX, step.targetY - 0.55, '부대 궤멸!', '#ff6050', 1.28);
          }
          if (step.log) pushLog(step.log);
          await waitStepMs(Math.round((step.alertBanner ? 620 : 420) * speedFactor));
        } else if (step.actionKind === 'stratagem' && step.targetX !== undefined && step.targetY !== undefined) {
          const projKind = step.stratagemId === 'fire' ? 'fire' : step.stratagemId === 'freeze' ? 'ice' : 'heal';
          addProjectile(step.toX, step.toY, step.targetX, step.targetY, projKind);
          audioEngine.playSfx(step.alertBanner?.sfx ?? (step.stratagemId === 'heal' ? 'heal' : 'fire'));
          triggerHaptic(step.stratagemId === 'heal' ? 12 : 24, hapticsOn);
          if (step.amount !== undefined) {
            addPopup(
              step.targetX,
              step.targetY,
              step.stratagemId === 'heal' ? `+${step.amount.toLocaleString()}` : `-${step.amount.toLocaleString()}`,
              step.stratagemId === 'heal' ? '#7ef0a6' : '#ffad5c',
              1.1,
            );
          }
          if (step.targetDefeated) {
            addPopup(step.targetX, step.targetY - 0.55, '부대 궤멸!', '#ff6050', 1.28);
          }
          if (step.log) pushLog(step.log);
          await waitStepMs(Math.round(640 * speedFactor));
        } else if (step.log) {
          pushLog(step.log);
          await waitStepMs(Math.round(160 * speedFactor));
        }
      }
    }

    if (enemyCancelRef.current) return;

    moveAnimRef.current = null;
    setActingEnemyUid(null);
    setEnemyTurnBanner(null);
    setIsEnemyTurnPlaying(false);
    setEnemyMoveTrails(recordedTrails);

    const reinfLog = added.length > 0
      ? [`【적 증원 출현!】 ${added.map((a) => OFFICER_MAP[a.officerId]?.name).join('·')} 부대가 전장에 도착했습니다!`]
      : [];
    const nextLogs = [...reinfLog, ...allyStart.logs, ...aiRes.logs].slice(0, 8);
    const mergedLogs = [...nextLogs, ...logs].slice(0, 26);

    setGrid(aiRes.nextGrid);
    setUnits(allyStart.nextUnits);
    setTurn(nextTurn);
    setLogs(mergedLogs);
    setTurnHistory((prev) =>
      pushTurnSnapshot(prev, {
        turn: nextTurn,
        units: allyStart.nextUnits,
        grid: aiRes.nextGrid,
        battleFood: foodRes.nextFood,
        foodSpent: nextFoodSpent,
        foodLooted,
        goldLooted,
        lootedChestIds: Array.from(lootedChestIds),
        lootedDepotKeys: Array.from(lootedDepotKeys),
        lootedConsumables,
        lootedEquipmentIds,
        capturedOfficerIds,
        logs: mergedLogs,
      }),
    );

    const firstAliveAlly = allyStart.nextUnits.find((u) => u.side === 'ally' && u.hp > 0);
    if (firstAliveAlly) {
      setSelectedUid(firstAliveAlly.uid);
      setActionMode('move');
      focusCameraOnGrid(firstAliveAlly.x, firstAliveAlly.y);
    }
    checkBattleState(allyStart.nextUnits, nextTurn);
  };

  // 오의 / 합체 오의 / 책략 / 치명타 컷인 종료 처리
  const handleCutinComplete = () => {
    if (!cutinData) return;
    if (cutinData.onAfter) {
      const nextAction = cutinData.onAfter;
      setCutinData(null);
      nextAction();
      return;
    }
    const caster = units.find((u) => u.uid === cutinData.casterUid);
    if (!caster || cutinData.targetX === undefined || cutinData.targetY === undefined) {
      setCutinData(null);
      return;
    }

    triggerHaptic([40, 30, 60], hapticsOn);
    if (stage.isTutorialSkirmish) {
      setSkirmishTasks((t) => ({ ...t, specialUsed: true }));
    }

    const expMult = state.warDoctrine === 'spoils_hunt' ? 1.2 : 1;
    let res: { nextUnits: TacticalUnit[]; nextGrid: TerrainType[][]; log: string };
    if (cutinData.dualSkill && cutinData.partnerUid) {
      const partner = units.find((u) => u.uid === cutinData.partnerUid)!;
      res = executeDualBondSkill(
        caster,
        partner,
        cutinData.dualSkill,
        cutinData.targetX,
        cutinData.targetY,
        units,
        grid,
      );
      addPopup(cutinData.targetX, cutinData.targetY, `連環 -${cutinData.dualSkill.powerTroops.toLocaleString()}`, '#ffe875', 1.35);
    } else {
      res = executeUltimateSkill(caster, cutinData.targetX, cutinData.targetY, units, grid, expMult);
      addPopup(cutinData.targetX, cutinData.targetY, '奧義 炸裂!', '#ffdf75', 1.3);
    }

    // 오의/합체 오의로 격파된 비군주 적장 40% 생포 판정
    const newlyCaptured: string[] = [];
    for (const nextU of res.nextUnits) {
      if (nextU.side !== 'enemy' || nextU.hp > 0) continue;
      const prevU = units.find((u) => u.uid === nextU.uid);
      if (!prevU || prevU.hp <= 0) continue;
      const isMonarch = nextU.officerId === 'xiangyu' || nextU.officerId === 'liubang';
      if (!isMonarch && Math.random() < 0.4) {
        newlyCaptured.push(nextU.officerId);
        addPopup(nextU.x, nextU.y - 0.5, '생포 성공!', '#ffd778', 1.15);
      }
    }
    if (newlyCaptured.length > 0) {
      setCapturedOfficerIds((prev) => {
        const merged = [...prev];
        for (const id of newlyCaptured) {
          if (!merged.includes(id)) merged.push(id);
        }
        return merged;
      });
      pushLog(`【포로 생포】 오의 충격 속 ${newlyCaptured.map((id) => OFFICER_MAP[id]?.name ?? id).join('·')}을(를) 생포했습니다!`);
    }

    setUnits(res.nextUnits);
    setGrid(res.nextGrid);
    pushLog(res.log);
    setCutinData(null);
    setActiveDualInfo(null);
    setActionMode('move');
    checkBattleState(res.nextUnits, turn);
  };

  // 인접 단기접전 결과 처리 (승리 시 100% 생포!)
  const handleDuelFinish = (res: 'ally' | 'enemy' | 'draw') => {
    if (!activeDuel) return;
    const allyUnit = units.find((u) => u.uid === activeDuel.allyUid);
    const enemyUnit = units.find((u) => u.uid === activeDuel.enemyUid);
    setActiveDuel(null);
    if (!allyUnit || !enemyUnit) return;

    if (stage.isTutorialSkirmish) {
      setSkirmishTasks((t) => ({ ...t, specialUsed: true }));
    }
    const eOff = OFFICER_MAP[enemyUnit.officerId];
    const isMonarch = enemyUnit.officerId === 'xiangyu' || enemyUnit.officerId === 'liubang';

    let nextUnits = units;
    if (res === 'ally') {
      triggerHaptic([30, 30, 55], hapticsOn);
      const duelExp = Math.round(65 * (state.warDoctrine === 'spoils_hunt' ? 1.2 : 1));
      const { updatedUnit: expAlly } = grantUnitExp(
        { ...allyUnit, morale: Math.min(120, allyUnit.morale + 15), spirit: Math.min(100, allyUnit.spirit + 35), hasActed: true },
        duelExp,
      );
      nextUnits = units.map((u) => {
        if (u.uid === enemyUnit.uid) return { ...u, hp: 0 };
        if (u.uid === allyUnit.uid) return expAlly;
        return u;
      });
      if (!isMonarch) {
        setCapturedOfficerIds((prev) => (prev.includes(eOff.id) ? prev : [...prev, eOff.id]));
      }
      addPopup(enemyUnit.x, enemyUnit.y, isMonarch ? '격파!' : '생포!!', '#ffe57a', 1.3);
      pushLog(`단기접전 완승! ${eOff.name} 부대 궤멸 (+${duelExp} EXP${isMonarch ? '' : ' · 100% 생포 성공!'})`);
    } else if (res === 'enemy') {
      nextUnits = units.map((u) =>
        u.uid === allyUnit.uid ? { ...u, hp: Math.max(400, Math.round(u.hp * 0.5)), morale: Math.max(30, u.morale - 15), hasActed: true } : u,
      );
      pushLog(`단기접전 패배… ${OFFICER_MAP[allyUnit.officerId].name} 부대가 병력 절반 손실.`);
    } else {
      nextUnits = units.map((u) => (u.uid === allyUnit.uid ? { ...u, hasActed: true } : u));
      pushLog('단기접전이 무승부로 마무리되었습니다.');
    }
    setUnits(nextUnits);
    checkBattleState(nextUnits, turn);
  };

  // 인접 전장 회유(설전) 결과 처리
  const handlePersuadeFinish = (res: 'ally' | 'enemy' | 'draw') => {
    if (!activeDebate) return;
    const allyUnit = units.find((u) => u.uid === activeDebate.allyUid);
    const enemyUnit = units.find((u) => u.uid === activeDebate.enemyUid);
    setActiveDebate(null);
    if (!allyUnit || !enemyUnit) return;

    if (stage.isTutorialSkirmish) {
      setSkirmishTasks((t) => ({ ...t, specialUsed: true }));
    }
    const eOff = OFFICER_MAP[enemyUnit.officerId];
    let nextUnits = units;
    if (res === 'ally') {
      triggerHaptic([24, 30, 24], hapticsOn);
      const persuadeExp = Math.round(55 * (state.warDoctrine === 'spoils_hunt' ? 1.2 : 1));
      const { updatedUnit: expAlly } = grantUnitExp({ ...allyUnit, hasActed: true }, persuadeExp);
      nextUnits = units.map((u) => {
        if (u.uid === enemyUnit.uid) return { ...u, hp: 0 };
        if (u.uid === allyUnit.uid) return expAlly;
        return u;
      });
      setCapturedOfficerIds((prev) => (prev.includes(eOff.id) ? prev : [...prev, eOff.id]));
      addPopup(enemyUnit.x, enemyUnit.y, '전장 투항!', '#8ef0ab', 1.25);
      pushLog(`전장 회유 성공! ${eOff.name} 부대가 무기를 내려놓고 투항했습니다! (+${persuadeExp} EXP)`);
    } else {
      nextUnits = units.map((u) => (u.uid === allyUnit.uid ? { ...u, hasActed: true } : u));
      pushLog(`${eOff.name}이(가) 회유에 응하지 않았습니다.`);
    }
    setUnits(nextUnits);
    checkBattleState(nextUnits, turn);
  };

  // 전장 결산 페이로드 생성
  const emitVictorySummary = () => {
    clearBattleCheckpoint();
    onClearCheckpoint?.();
    const featTurns = stage.feat.maxTurns ?? (stage.isTraining ? 6 : 8);
    const featAchieved = turn <= featTurns;
    onBattleEnd({
      victory: true,
      isTraining: Boolean(stage.isTraining),
      isTutorialSkirmish: Boolean(stage.isTutorialSkirmish),
      turns: turn,
      featAchieved,
      foodSpent,
      foodLooted,
      goldLooted,
      lootedConsumables,
      lootedEquipmentIds,
      capturedOfficerIds,
      survivingUnits: units
        .filter((u) => u.side === 'ally')
        .map((u) => ({
          officerId: u.officerId,
          troops: Math.max(0, u.hp),
          level: u.level,
          exp: u.exp,
        })),
    });
  };

  // 데스크톱 전장 키보드 단축키 (1~6 명령, Space 순환, Z 이동 취소, R 되감기, T 위협, E 턴 종료, H/? 도움말)
  const shortcutRef = useRef({
    phase,
    blocked: Boolean(isEnemyTurnPlaying || pendingClash || cutinData || activeDuel || activeDebate),
    selectedUnit,
    selectedOfficer,
    activeStratagem,
    undoSnap,
    units,
    handleRewindTurn,
    handleEndTurn,
    handleSelectNextReadyAlly,
    onOpenGuide,
  });
  shortcutRef.current = {
    phase,
    blocked: Boolean(isEnemyTurnPlaying || pendingClash || cutinData || activeDuel || activeDebate),
    selectedUnit,
    selectedOfficer,
    activeStratagem,
    undoSnap,
    units,
    handleRewindTurn,
    handleEndTurn,
    handleSelectNextReadyAlly,
    onOpenGuide,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const s = shortcutRef.current;
      if (s.phase !== 'playing' || s.blocked) return;

      const key = e.key;
      const sel = s.selectedUnit;

      if (key === '1' && sel && sel.side === 'ally' && !sel.hasMoved) {
        setPreviewTargetUid(null);
        setPendingMoveTile(null);
        setActionMode('move');
      } else if (key === '2' && sel && sel.side === 'ally' && !sel.hasActed) {
        setPendingMoveTile(null);
        setActionMode('attack');
      } else if (key === '3' && sel && sel.side === 'ally' && !sel.hasActed) {
        const cur = STRATAGEMS.find((st) => st.id === s.activeStratagem);
        if (!cur || sel.mp < cur.mpCost) {
          const firstAffordable = STRATAGEMS.find((st) => sel.mp >= st.mpCost);
          if (firstAffordable) setActiveStratagem(firstAffordable.id);
        }
        setPendingMoveTile(null);
        setActionMode('stratagem');
      } else if (key === '4' && sel && sel.side === 'ally' && !sel.hasActed && s.selectedOfficer?.ultimate && sel.spirit >= 100) {
        setPendingMoveTile(null);
        setActionMode('ultimate');
      } else if (key === '5' && sel && sel.side === 'ally' && !sel.hasActed) {
        setPendingMoveTile(null);
        setActionMode('item');
      } else if (key === '6' && sel && sel.side === 'ally') {
        setPendingMoveTile(null);
        setActionMode('face');
      } else if (key === ' ') {
        e.preventDefault();
        s.handleSelectNextReadyAlly();
      } else if (key === 'z' || key === 'Z') {
        const snap = s.undoSnap;
        if (snap && sel && snap.uid === sel.uid) {
          setUnits((prev) =>
            prev.map((u) =>
              u.uid === snap.uid
                ? { ...u, x: snap.x, y: snap.y, isoFacing: snap.isoFacing, hasMoved: false }
                : u,
            ),
          );
          setUndoSnap(null);
          setActionMode('move');
        }
      } else if (key === 'r' || key === 'R') {
        s.handleRewindTurn();
      } else if (key === 't' || key === 'T') {
        setShowThreat((v) => !v);
      } else if (key === 'e' || key === 'E') {
        s.handleEndTurn();
      } else if (key === 'h' || key === 'H' || key === '?') {
        s.onOpenGuide?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // 개전 / 종전 스크립트 씬
  if (phase === 'intro' || phase === 'outro') {
    const script = phase === 'intro' ? introScript : outroScript;
    const idx = phase === 'intro' ? introIdx : outroIdx;
    const line = script[idx] ?? script[0];
    const speaker = OFFICER_MAP[line.speakerId] ?? selectedOfficer;
    const isLast = idx >= script.length - 1;

    return (
      <main className="dialogue-stage" style={{ backgroundImage: `url('./assets/bg/duel_arena.webp')`, flex: 1 }}>
        <div className="dialogue-character-layer">
          <div style={{ width: 'min(480px, 84vw)', height: '72vh' }}>
            <FullBodyStage officer={speaker} />
          </div>
        </div>
        <div className="dialogue-box">
          <div className="dialogue-speaker">
            <span className="seal-stamp">{phase === 'intro' ? '開戰' : '勝戰'}</span>
            {stage.title} · {speaker.name}
          </div>
          <p className="dialogue-text">“{line.text}”</p>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: '0.78rem', color: '#c2b296' }}>
              승리 조건: {stage.victoryDesc} · 보물상자 {(stage.chests ?? []).length}개
            </span>
            <button
              id={phase === 'intro' ? 'btn-battle-intro-next' : 'btn-battle-outro-finish'}
              type="button"
              className="btn-koei btn-koei-primary"
              onClick={() => {
                audioEngine.playSfx('click');
                if (!isLast) {
                  if (phase === 'intro') setIntroIdx(idx + 1);
                  else setOutroIdx(idx + 1);
                } else if (phase === 'intro') {
                  setPhase('playing');
                } else {
                  emitVictorySummary();
                }
              }}
            >
              {!isLast ? '다음 대사' : phase === 'intro' ? '2.5D 전장 개시' : '군막 결산 · 포로 인계'}
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (phase === 'defeat') {
    return (
      <main className="dialogue-stage" style={{ backgroundImage: `url('./assets/bg/council_hall.webp')`, flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <div className="koei-frame" style={{ padding: 28, textAlign: 'center', maxWidth: 460 }}>
          <h2 style={{ fontFamily: 'var(--font-serif)', color: '#ff8a75', margin: '0 0 8px' }}>전선 붕괴 · 재정비 필요</h2>
          <p style={{ color: '#cfc0a6', lineHeight: 1.6 }}>
            전투에 패배하거나 제한 턴을 초과했습니다. 시계 되감기로 직전 턴에 재도전하거나 군막 본영으로 물러나 재정비하십시오.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            {rewindsLeft > 0 && turnHistory.length > 0 && (
              <button
                id="btn-defeat-rewind"
                type="button"
                className="btn-koei btn-koei-jade"
                onClick={handleRewindTurn}
              >
                <RotateCcw size={14} /> 시계 되감기로 직전 턴 복구 ({rewindsLeft})
              </button>
            )}
            <button
              type="button"
              className="btn-koei btn-koei-primary"
              onClick={() => {
                clearBattleCheckpoint();
                onClearCheckpoint?.();
                onRetreatToCouncil();
              }}
            >
              군막 본영으로 후퇴
            </button>
          </div>
        </div>
      </main>
    );
  }

  const selClassTitle = selectedUnit
    ? getPromotedClassTitle(selectedOfficer.unitClass, selectedUnit.classTier)
    : getPromotedClassTitle(selectedOfficer.unitClass, 1);

  const selTierRangeBonus = selectedUnit
    ? getClassTierDef(selectedOfficer.unitClass, selectedUnit.classTier ?? 1).rangeBonus
    : 0;

  const isOverviewZoom = camera.zoom <= overviewZoom + 0.08;
  const sideWord = isCompactLayout ? '아래' : '우측';

  // 실시간 1줄 전술 안내 코치 메시지
  let contextHint = '상단 아군 칩이나 전장의 파란 아군을 탭해 이동·행동을 지시하세요.';
  if (isEnemyTurnPlaying) {
    contextHint = '적군 턴 진행 중입니다. 상단 배너의 [배속] / [스킵] 버튼으로 속도를 조절하세요.';
  } else if (allAlliesDone) {
    contextHint = '모든 아군이 행동을 마쳤습니다! 황금빛 [턴 종료] 버튼을 눌러 다음 턴으로 진행하세요.';
  } else if (selectedUnit && selectedUnit.side === 'ally') {
    if (pendingMoveTile && actionMode === 'move') {
      contextHint = suggestedAttackTargetUid
        ? '🎯 접근 경로가 표시되었습니다! 같은 타일을 다시 탭하거나 [✓ 행군 확정]을 누르세요.'
        : '경로 미리보기 중 — 같은 타일을 다시 탭하거나 [✓ 행군 확정]을 누르세요.';
    } else if (actionMode === 'attack') {
      contextHint = previewTargetUid
        ? '⚔ 교전 예측 확인! 적을 다시 탭하거나 [교전 확정] 버튼을 누르세요.'
        : attackableUids.size > 0
          ? '🎯 붉게 빛나는 적(또는 아래 표적 칩)을 탭해 피해 예측을 열고 측·배후를 노리세요.'
          : '사거리 내 적이 없습니다. [이동]으로 접근하거나 [책략]을 사용하세요.';
    } else if (actionMode === 'stratagem') {
      const sDef = STRATAGEMS.find((s) => s.id === activeStratagem)!;
      contextHint = selectedUnit.mp < sDef.mpCost
        ? `기력이 부족합니다 (필요 MP ${sDef.mpCost}). 다른 책략을 고르거나 [군수품] 청심단을 쓰세요.`
        : sDef.target === 'enemy'
          ? `🔥 책략 「${sDef.name}」 — 사거리(${sDef.range + selTierRangeBonus}) 내 강조된 적을 탭하세요.`
          : `💚 책략 「${sDef.name}」 — ${activeStratagem === 'cheer' ? '다른 아군' : '회복할 아군'}을 탭하세요.`;
    } else if (actionMode === 'ultimate') {
      contextHint = `✨ 오의 「${selectedOfficer.ultimate?.name ?? ''}」 — 강조된 표적을 탭해 발동하세요!`;
    } else if (actionMode === 'dual' && activeDualInfo) {
      contextHint = `⚡ 합체 오의 「${activeDualInfo.skill.name}」 — 강조된 표적을 탭해 발동하세요!`;
    } else if (selectedUnit.hasMoved && selectedUnit.hasActed) {
      contextHint = '이 부대는 행동을 마쳤습니다. [다음] 아군을 선택하거나 [턴 종료]를 누르세요.';
    } else if (adjacentDuelTargets.length > 0) {
      contextHint = `⚔ 적과 인접! ${sideWord} [단기접전]으로 승리 시 비군주 적장을 100% 생포합니다!`;
    } else if (!selectedUnit.hasMoved) {
      contextHint = isCompactLayout
        ? '청옥 타일 1탭=경로, 2탭=행군 · 두 손가락 핀치로 확대/축소!'
        : '청옥 타일을 클릭해 행군 · 마우스 휠 확대/축소 · 병참고(倉)·상자(寶) 확보!';
    } else {
      contextHint = '이동 완료! [공격]·[책략]·[단기접전] 실행 또는 [방향·대기]로 시선을 고정하세요.';
    }
  }

  const handleTargetChipClick = (targetUnit: TacticalUnit) => {
    if (!selectedUnit || isEnemyTurnPlaying) return;
    focusCameraOnGrid(targetUnit.x, targetUnit.y, undefined, 200);
    handleTileTap(targetUnit.x, targetUnit.y, false, targetUnit);
  };

  return (
    <main className={`battle-layout ${isCompactLayout ? 'is-compact-battle' : ''}`}>
      {/* 좌측(모바일 상단): 2.5D 쿼터뷰 Canvas 전장 영역 */}
      <section className="koei-frame battle-board-wrap">
        <div className="battle-hud-strip">
          <div className="battle-hud-meta">
            <strong className="battle-stage-title">
              {isCompactLayout ? `${turn}/${stage.maxTurns}턴` : `${stage.title} · 제 ${turn}/${stage.maxTurns} 턴`}
            </strong>
            <span className={`food-hud-pill ${isStarving ? 'starving' : ''}`}>
              <Wheat size={12} /> {battleFood.toLocaleString()}석
              {!isCompactLayout && ` (턴당 -${estTurnFoodCost})`}
              {isStarving ? ' · 기아!' : ''}
            </span>
            {capturedOfficerIds.length > 0 && (
              <span className="capture-hud-pill">생포 {capturedOfficerIds.length}</span>
            )}
          </div>

          <div className="battle-hud-actions">
            <button
              type="button"
              className="btn-koei btn-koei-sm"
              aria-label="축소"
              onClick={() => zoomAnchoredAt(-0.16)}
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              className="btn-koei btn-koei-sm"
              aria-label="확대"
              onClick={() => zoomAnchoredAt(0.16)}
            >
              <ZoomIn size={13} />
            </button>
            <button
              id="btn-toggle-overview"
              type="button"
              className="btn-koei btn-koei-sm"
              onClick={handleToggleOverviewZoom}
              title="전선 확대 / 전체 조망 전환"
            >
              {isOverviewZoom ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
              <span className="hud-btn-label">{isOverviewZoom ? '확대' : '전체'}</span>
            </button>
            <button
              id="btn-toggle-enemy-trails"
              type="button"
              className={`btn-koei btn-koei-sm ${showEnemyTrails ? 'btn-koei-jade' : ''}`}
              onClick={() => setShowEnemyTrails((v) => !v)}
              title="직전 적군 턴 이동 궤적 화살표 표시 전환"
            >
              <Route size={12} />
              <span className="hud-btn-label">궤적</span>
            </button>
            {!isCompactLayout && (
              <>
                <button
                  type="button"
                  className="btn-koei btn-koei-sm"
                  onClick={() => {
                    cameraTweenRef.current = {
                      startX: cameraRef.current.panX,
                      startY: cameraRef.current.panY,
                      startZoom: cameraRef.current.zoom,
                      targetX: 0,
                      targetY: 0,
                      targetZoom: defaultZoom,
                      startTime: performance.now(),
                      durationMs: 240,
                    };
                  }}
                >
                  <Compass size={13} /> 중앙
                </button>
                <button
                  id="btn-toggle-territory"
                  type="button"
                  className={`btn-koei btn-koei-sm ${showTerritory ? 'btn-koei-jade' : ''}`}
                  onClick={() => setShowTerritory((v) => !v)}
                >
                  영토·병참
                </button>
                <button
                  type="button"
                  className={`btn-koei btn-koei-sm ${showThreat ? 'btn-koei-primary' : ''}`}
                  onClick={() => setShowThreat((v) => !v)}
                >
                  <Eye size={13} /> 위협
                </button>
                <button
                  type="button"
                  className={`btn-koei btn-koei-sm ${state.fastCombat ? 'btn-koei-jade' : ''}`}
                  onClick={onToggleFastCombat}
                >
                  <FastForward size={13} /> {state.fastCombat ? '단축ON' : '일반'}
                </button>
                {onOpenGuide && (
                  <button
                    id="btn-battle-help"
                    type="button"
                    className="btn-koei btn-koei-sm"
                    onClick={onOpenGuide}
                  >
                    <HelpCircle size={13} /> 도움말
                  </button>
                )}
                <button
                  id="btn-rewind-turn"
                  type="button"
                  className="btn-koei btn-koei-sm"
                  disabled={rewindsLeft <= 0 || turnHistory.length === 0 || isEnemyTurnPlaying}
                  onClick={handleRewindTurn}
                  title="현재 턴 또는 직전 턴 시작 시점으로 전장을 되감습니다 (단축키 R)"
                >
                  <RotateCcw size={13} /> 되감기 ({rewindsLeft})
                </button>
                <button
                  type="button"
                  className="btn-koei btn-koei-sm"
                  disabled={isEnemyTurnPlaying}
                  onClick={() => {
                    clearBattleCheckpoint();
                    onClearCheckpoint?.();
                    onRetreatToCouncil();
                  }}
                >
                  <Flag size={13} /> 후퇴
                </button>
              </>
            )}

            <button
              id="btn-next-ready-ally"
              type="button"
              className="btn-koei btn-koei-sm"
              disabled={readyAlliesCount === 0 || isEnemyTurnPlaying}
              onClick={handleSelectNextReadyAlly}
              title="다음 미행동 아군 부대로 이동 (단축키 Space)"
            >
              <ChevronRight size={13} />
              <span className="hud-btn-label">{readyAlliesCount}</span>
            </button>

            {isCompactLayout && (
              <div className="battle-tools-wrap">
                <button
                  id="btn-battle-tools-toggle"
                  type="button"
                  className="btn-koei btn-koei-sm"
                  onClick={() => setBattleToolsOpen((v) => !v)}
                >
                  도구 <ChevronDown size={12} />
                </button>
                {battleToolsOpen && (
                  <div className="battle-tools-popover koei-frame">
                    <button
                      id="btn-toggle-territory"
                      type="button"
                      className={`btn-koei btn-koei-sm ${showTerritory ? 'btn-koei-jade' : ''}`}
                      onClick={() => setShowTerritory((v) => !v)}
                    >
                      영토·병참
                    </button>
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${showThreat ? 'btn-koei-primary' : ''}`}
                      onClick={() => setShowThreat((v) => !v)}
                    >
                      <Eye size={13} /> 위협 범위
                    </button>
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${state.fastCombat ? 'btn-koei-jade' : ''}`}
                      onClick={onToggleFastCombat}
                    >
                      <FastForward size={13} /> {state.fastCombat ? '전투 단축ON' : '전투 일반속도'}
                    </button>
                    <button
                      id="btn-rewind-turn"
                      type="button"
                      className="btn-koei btn-koei-sm"
                      disabled={rewindsLeft <= 0 || turnHistory.length === 0 || isEnemyTurnPlaying}
                      onClick={() => {
                        setBattleToolsOpen(false);
                        handleRewindTurn();
                      }}
                    >
                      <RotateCcw size={13} /> 되감기 ({rewindsLeft})
                    </button>
                    {onOpenGuide && (
                      <button
                        id="btn-battle-help"
                        type="button"
                        className="btn-koei btn-koei-sm"
                        onClick={() => {
                          setBattleToolsOpen(false);
                          onOpenGuide();
                        }}
                      >
                        <HelpCircle size={13} /> 병법 도움말
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-koei btn-koei-sm"
                      disabled={isEnemyTurnPlaying}
                      onClick={() => {
                        setBattleToolsOpen(false);
                        clearBattleCheckpoint();
                        onClearCheckpoint?.();
                        onRetreatToCouncil();
                      }}
                    >
                      <Flag size={13} /> 군막 후퇴
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              id="btn-end-turn"
              type="button"
              className={`btn-koei btn-koei-sm btn-koei-primary ${allAlliesDone ? 'end-turn-ready-pulse' : ''}`}
              disabled={isEnemyTurnPlaying}
              onClick={handleEndTurn}
            >
              <SkipForward size={13} /> 턴 종료
            </button>
          </div>
        </div>

        {/* 출진 부대 빠른 선택 바 (탭 시 선택 + 해당 부대로 카메라 자동 이동) */}
        <div className="squad-quick-bar" aria-label="출진 부대 빠른 선택">
          {aliveAllies.map((u) => {
            const off = OFFICER_MAP[u.officerId];
            if (!off) return null;
            const isActive = u.uid === selectedUid;
            return (
              <button
                key={u.uid}
                id={`squad-chip-${u.officerId}`}
                type="button"
                className={`squad-chip ${isActive ? 'active' : ''} ${u.hasActed ? 'done' : ''}`}
                disabled={isEnemyTurnPlaying}
                onClick={() => {
                  audioEngine.playSfx('click');
                  setSelectedUid(u.uid);
                  setPreviewTargetUid(null);
                  setPendingMoveTile(null);
                  setSuggestedAttackTargetUid(null);
                  setActiveDualInfo(null);
                  setActionMode(!u.hasMoved ? 'move' : !u.hasActed ? 'attack' : 'move');
                  focusCameraOnGrid(u.x, u.y);
                }}
              >
                <img src={off.bustUrl} alt={off.name} />
                <span className="squad-chip-meta">
                  <strong>{off.name}</strong>
                  <small>{u.hp.toLocaleString()}{u.hasActed ? ' ✓' : ''}</small>
                </span>
              </button>
            );
          })}
        </div>

        {/* 실습형 3합 교습전 3대 과제 체크리스트 HUD */}
        {stage.isTutorialSkirmish && (
          <div id="skirmish-drill-hud" className="skirmish-drill-hud" aria-label="3합 입문 교습전 과제">
            <span className="skirmish-drill-title">교습전:</span>
            <span className={`skirmish-task-chip ${skirmishTasks.movedOrLooted ? 'done' : ''}`}>
              {skirmishTasks.movedOrLooted ? '✓' : '○'} ① 기동·보급
            </span>
            <span className={`skirmish-task-chip ${skirmishTasks.flankAttacked ? 'done' : ''}`}>
              {skirmishTasks.flankAttacked ? '✓' : '○'} ② 측·배후
            </span>
            <span className={`skirmish-task-chip ${skirmishTasks.specialUsed ? 'done' : ''}`}>
              {skirmishTasks.specialUsed ? '✓' : '○'} ③ 특수기
            </span>
          </div>
        )}

        {/* 실시간 상황별 1줄 전술 코치 바 */}
        <div className="battle-context-hint" role="status" aria-live="polite">
          <span>{contextHint}</span>
        </div>

        {/* 2.5D Isometric Canvas */}
        <div ref={wrapRef} className="iso-battlefield-wrap">
          <canvas
            ref={canvasRef}
            id="iso-battle-canvas"
            className="iso-battle-canvas"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
          />

          <div className="zoom-level-pill" aria-hidden="true">
            {Math.round(camera.zoom * 100)}%
          </div>

          {/* 적군 순차 턴 진행 · 책략/기습 경보 배너 */}
          {isEnemyTurnPlaying && enemyTurnBanner && (
            <div
              id="enemy-phase-banner"
              className={`enemy-phase-banner ${enemyTurnBanner.isAlert ? 'is-alert' : ''}`}
              role="status"
            >
              <div className="enemy-phase-text">
                <strong>
                  {enemyTurnBanner.title
                    ? enemyTurnBanner.title
                    : `적군 행동 중 (${enemyTurnBanner.progress}) · ${enemyTurnBanner.officerName}`}
                </strong>
                {enemyTurnBanner.subtitle && <span>{enemyTurnBanner.subtitle}</span>}
              </div>
              <div className="enemy-phase-controls">
                <button
                  id="btn-enemy-speed"
                  type="button"
                  className="btn-koei btn-koei-sm"
                  onClick={() => setEnemyTurnSpeed((s) => (s === 1 ? 2 : 1))}
                >
                  {enemyTurnSpeed}×
                </button>
                <button
                  id="btn-enemy-skip"
                  type="button"
                  className="btn-koei btn-koei-sm btn-koei-primary"
                  onClick={handleSkipEnemyTurn}
                >
                  스킵 <SkipForward size={12} />
                </button>
              </div>
            </div>
          )}

          {/* 조작 피드백 토스트 */}
          {toastText && !isEnemyTurnPlaying && (
            <div className="battle-toast" id="battle-toast" role="status">
              {toastText}
            </div>
          )}

          {/* 사전 교전 예측 HUD (1탭 프리뷰 -> 2탭 확정) */}
          {combatPreview && selectedUnit && (
            <div className="combat-preview-card koei-frame" id="combat-preview-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', fontSize: '0.92rem' }}>
                  교전 예측 · {ANGLE_LABEL[combatPreview.angle]}
                </strong>
                <span className={`angle-tag angle-${combatPreview.angle}`}>
                  ×{combatPreview.angleMult.toFixed(2)}
                </span>
              </div>
              <div className="preview-stats-grid">
                <span>예상 피해: <strong style={{ color: '#ff8a75' }}>-{combatPreview.expectedDamage.toLocaleString()}명</strong></span>
                <span>적 반격: <strong style={{ color: combatPreview.canCounter ? '#ffc280' : '#7ef0a6' }}>
                  {combatPreview.canCounter ? `-${combatPreview.expectedCounter.toLocaleString()}명` : '반격 봉쇄'}
                </strong></span>
                <span>고지대: <strong>{combatPreview.elevationDiff > 0 ? `+${combatPreview.elevationDiff * 8}%` : combatPreview.elevationDiff < 0 ? `${combatPreview.elevationDiff * 6}%` : '평지'}</strong></span>
                <span>치명타: <strong>{Math.round(combatPreview.critChance * 100)}%</strong></span>
                <span>획득 EXP: <strong>+{combatPreview.expectedExp}</strong></span>
                <span>생포율: <strong>{combatPreview.captureChance > 0 ? `${Math.round(combatPreview.captureChance * 100)}%` : '-'}</strong></span>
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <button
                  id="btn-confirm-attack"
                  type="button"
                  className="btn-koei btn-koei-sm btn-koei-primary"
                  style={{ flex: 1 }}
                  onClick={() => {
                    const target = units.find((u) => u.uid === combatPreview.defenderUid);
                    if (target) executeConfirmedAttack(selectedUnit, target);
                  }}
                >
                  <Swords size={13} /> 교전 확정
                </button>
                <button type="button" className="btn-koei btn-koei-sm" onClick={() => setPreviewTargetUid(null)}>
                  취소
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 데스크톱 전투 로그 (모바일은 한 화면 수납을 위해 최근 1줄 미니 로그) */}
        <div className={`battle-log-box ${isCompactLayout ? 'is-compact-log' : ''}`}>
          {logs.slice(0, isCompactLayout ? 2 : 5).map((l, i) => (
            <div key={i}>• {l}</div>
          ))}
        </div>
      </section>

      {/* 데스크톱 우측: 전신 지휘관 패널 (중복 ID 방지를 위해 !isCompactLayout 단일 렌더링) */}
      {!isCompactLayout && (
        <aside className="koei-frame battle-commander-panel">
          <div className="commander-portrait-box">
            <FullBodyStage officer={selectedOfficer} />
          </div>

          <div className="commander-controls">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.12rem', color: '#fff3d1' }}>
                {selectedOfficer.name}
              </strong>
              <span style={{ fontSize: '0.75rem', color: '#ebd08c' }}>
                Lv.{selectedUnit?.level ?? 1} · {selClassTitle}
              </span>
            </div>

            {selectedUnit ? (
              <>
                <div style={{ fontSize: '0.77rem', color: '#d4c4a4', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 8px' }}>
                  <span>병력: <strong style={{ color: '#85e0a3' }}>{selectedUnit.hp.toLocaleString()}/{selectedUnit.maxHp.toLocaleString()}</strong></span>
                  <span>EXP: <strong>{selectedUnit.exp}/100</strong></span>
                  <span>기력: <strong>{selectedUnit.mp}/{selectedUnit.maxMp}</strong></span>
                  <span>투지: <strong style={{ color: selectedUnit.spirit >= 100 ? '#ffdf70' : '#ebd08c' }}>{selectedUnit.spirit}/100</strong></span>
                  <span>사기: <strong>{selectedUnit.morale}</strong></span>
                  <span>시선: <strong>{ISO_DIRECTION_LABEL[selectedUnit.isoFacing]}</strong></span>
                </div>

                {selectedUnit.side === 'ally' && (
                  <>
                    <div className="battle-cmd-grid">
                      <button
                        type="button"
                        className={`btn-koei btn-koei-sm ${actionMode === 'move' ? 'btn-koei-jade' : ''}`}
                        disabled={selectedUnit.hasMoved || isEnemyTurnPlaying}
                        onClick={() => {
                          setPreviewTargetUid(null);
                          setPendingMoveTile(null);
                          setActionMode('move');
                        }}
                      >
                        이동{showKbd && <kbd className="kbd-inline">1</kbd>}
                      </button>
                      <button
                        id="btn-mode-attack"
                        type="button"
                        className={`btn-koei btn-koei-sm ${actionMode === 'attack' ? 'btn-koei-primary' : ''}`}
                        disabled={selectedUnit.hasActed || isEnemyTurnPlaying}
                        onClick={() => {
                          setPendingMoveTile(null);
                          setActionMode('attack');
                        }}
                      >
                        <Crosshair size={13} /> 공격{showKbd && <kbd className="kbd-inline">2</kbd>}
                      </button>
                      <button
                        type="button"
                        className={`btn-koei btn-koei-sm ${actionMode === 'stratagem' ? 'btn-koei-jade' : ''}`}
                        disabled={selectedUnit.hasActed || isEnemyTurnPlaying}
                        onClick={() => {
                          const cur = STRATAGEMS.find((s) => s.id === activeStratagem);
                          if (!cur || selectedUnit.mp < cur.mpCost) {
                            const firstAffordable = STRATAGEMS.find((s) => selectedUnit.mp >= s.mpCost);
                            if (firstAffordable) setActiveStratagem(firstAffordable.id);
                          }
                          setPendingMoveTile(null);
                          setActionMode('stratagem');
                        }}
                      >
                        <Flame size={13} /> 책략{showKbd && <kbd className="kbd-inline">3</kbd>}
                      </button>
                      <button
                        type="button"
                        className={`btn-koei btn-koei-sm ${actionMode === 'ultimate' ? 'btn-koei-primary' : ''}`}
                        disabled={selectedUnit.hasActed || !selectedOfficer.ultimate || selectedUnit.spirit < 100 || isEnemyTurnPlaying}
                        onClick={() => {
                          setPendingMoveTile(null);
                          setActionMode('ultimate');
                        }}
                      >
                        <Sparkles size={13} /> 오의{showKbd && <kbd className="kbd-inline">4</kbd>}
                      </button>
                      <button
                        type="button"
                        className={`btn-koei btn-koei-sm ${actionMode === 'item' ? 'btn-koei-jade' : ''}`}
                        disabled={selectedUnit.hasActed || isEnemyTurnPlaying}
                        onClick={() => {
                          setPendingMoveTile(null);
                          setActionMode('item');
                        }}
                      >
                        <Package size={13} /> 군수품{showKbd && <kbd className="kbd-inline">5</kbd>}
                      </button>
                      <button
                        type="button"
                        className={`btn-koei btn-koei-sm ${actionMode === 'face' ? 'btn-koei-primary' : ''}`}
                        disabled={isEnemyTurnPlaying}
                        onClick={() => {
                          setPendingMoveTile(null);
                          setActionMode('face');
                        }}
                      >
                        <Compass size={13} /> 방향·대기{showKbd && <kbd className="kbd-inline">6</kbd>}
                      </button>
                      {undoSnap && undoSnap.uid === selectedUnit.uid && (
                        <button
                          type="button"
                          className="btn-koei btn-koei-sm"
                          style={{ gridColumn: '1 / -1' }}
                          disabled={isEnemyTurnPlaying}
                          onClick={() => {
                            setUnits((prev) =>
                              prev.map((u) =>
                                u.uid === undoSnap.uid
                                  ? { ...u, x: undoSnap.x, y: undoSnap.y, isoFacing: undoSnap.isoFacing, hasMoved: false }
                                  : u,
                              ),
                            );
                            setUndoSnap(null);
                            setActionMode('move');
                          }}
                        >
                          <Undo2 size={13} /> 이동 취소
                        </button>
                      )}
                    </div>

                    {/* 인접 전용 컨텍스트 명령 (단기접전 · 전장 회유 · 2인 합체 오의) */}
                    {(adjacentDuelTargets.length > 0 || adjacentPersuadeTargets.length > 0 || availableDualSkills.length > 0) && (
                      <div className="adjacent-actions-box">
                        {adjacentDuelTargets.map((enemy) => (
                          <button
                            key={`duel_${enemy.uid}`}
                            id="btn-adjacent-duel"
                            type="button"
                            className="btn-koei btn-koei-sm btn-koei-primary"
                            style={{ width: '100%' }}
                            disabled={isEnemyTurnPlaying}
                            onClick={() => setActiveDuel({ allyUid: selectedUnit.uid, enemyUid: enemy.uid })}
                          >
                            <Swords size={13} /> 단기접전: {OFFICER_MAP[enemy.officerId]?.name} (승리 시 생포!)
                          </button>
                        ))}
                        {adjacentPersuadeTargets.map((enemy) => (
                          <button
                            key={`persuade_${enemy.uid}`}
                            id="btn-adjacent-persuade"
                            type="button"
                            className="btn-koei btn-koei-sm btn-koei-jade"
                            style={{ width: '100%' }}
                            disabled={isEnemyTurnPlaying}
                            onClick={() => setActiveDebate({ allyUid: selectedUnit.uid, enemyUid: enemy.uid })}
                          >
                            <MessageSquareQuote size={13} /> 전장 회유: {OFFICER_MAP[enemy.officerId]?.name}
                          </button>
                        ))}
                        {availableDualSkills.map(({ skill, partner }) => (
                          <button
                            key={skill.id}
                            id="btn-dual-ultimate"
                            type="button"
                            className="btn-koei btn-koei-sm btn-koei-primary"
                            style={{ width: '100%' }}
                            disabled={isEnemyTurnPlaying}
                            onClick={() => {
                              setActiveDualInfo({ skill, partnerUid: partner.uid });
                              setActionMode('dual');
                              pushLog(`합체 오의 「${skill.name}」 표적 타일을 선택하세요!`);
                            }}
                          >
                            <Sparkles size={13} /> 합체 오의: {skill.name}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* 책략 선택 서브 패널 */}
                    {actionMode === 'stratagem' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {STRATAGEMS.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            className={`filter-chip ${activeStratagem === s.id ? 'active' : ''}`}
                            style={{ textAlign: 'left', padding: '5px 8px' }}
                            disabled={selectedUnit.mp < s.mpCost}
                            onClick={() => setActiveStratagem(s.id)}
                          >
                            {s.name} (MP {s.mpCost} · 사거리 {s.range + selTierRangeBonus}) — {s.description}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* 휴대 군수품 가방 */}
                    {actionMode === 'item' && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {CONSUMABLE_DEFS.filter((c) => c.inBattleUsable).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            className="btn-koei btn-koei-sm"
                            style={{ justifyContent: 'space-between' }}
                            disabled={(state.consumables[c.id] ?? 0) <= 0}
                            onClick={() => handleUseConsumable(c.id)}
                          >
                            <span>{c.name}</span>
                            <span>×{state.consumables[c.id] ?? 0}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* 4방향 방어 시선 패드 */}
                    {actionMode === 'face' && (
                      <div className="facing-pad">
                        {(['NW', 'NE', 'SW', 'SE'] as IsoDirection[]).map((d) => (
                          <button
                            key={d}
                            type="button"
                            className={`btn-koei btn-koei-sm ${selectedUnit.isoFacing === d ? 'btn-koei-primary' : ''}`}
                            onClick={() => handleFaceAndWait(d)}
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (
              <p style={{ margin: '4px 0', fontSize: '0.82rem', color: '#c2b296', lineHeight: 1.55 }}>
                2.5D 전장의 아군 메달리온을 탭해 이동·공격·방향 전환을 지시하십시오.
                <br />
                드래그로 카메라를 이동하고, 적의 측면·배후를 치면 큰 피해와 반격 봉쇄 효과를 얻습니다!
              </p>
            )}
          </div>
        </aside>
      )}

      {/* 모바일/태블릿 한 화면 고정 컴팩트 명령 독 (위아래 스크롤 없이 전장과 명령 동시 조작) */}
      {isCompactLayout && (
        <section className="koei-frame mobile-command-dock" id="mobile-command-dock" aria-label="전장 명령 독">
          <div className="dock-unit-row">
            <button
              id="btn-open-heroine-sheet"
              type="button"
              className="dock-portrait-btn"
              onClick={() => {
                audioEngine.playSfx('tab');
                setHeroineSheetOpen(true);
              }}
              aria-label="장수 전신 일러스트 및 상세 보기"
            >
              <img src={selectedOfficer.bustUrl} alt={selectedOfficer.name} />
              <span className="dock-portrait-hint">전신</span>
            </button>

            <div className="dock-unit-stats">
              <div className="dock-unit-head">
                <strong>{selectedOfficer.name}</strong>
                <span>Lv.{selectedUnit?.level ?? 1} · {selClassTitle}</span>
              </div>
              {selectedUnit && (
                <div className="dock-stat-pills">
                  <span>병력 <b>{selectedUnit.hp.toLocaleString()}</b></span>
                  <span>기력 <b>{selectedUnit.mp}</b></span>
                  <span>투지 <b style={{ color: selectedUnit.spirit >= 100 ? '#ffdf70' : undefined }}>{selectedUnit.spirit}</b></span>
                  <span>{ISO_DIRECTION_LABEL[selectedUnit.isoFacing].split('(')[0]}</span>
                </div>
              )}
            </div>

            <div className="dock-quick-action">
              {selectedUnit && selectedUnit.side === 'ally' && pendingMoveTile && actionMode === 'move' ? (
                <button
                  id="btn-confirm-move"
                  type="button"
                  className="btn-koei btn-koei-sm btn-koei-primary"
                  onClick={() => executeUnitMove(selectedUnit, pendingMoveTile.x, pendingMoveTile.y)}
                >
                  <Check size={13} /> 행군
                </button>
              ) : selectedUnit && undoSnap && undoSnap.uid === selectedUnit.uid ? (
                <button
                  type="button"
                  className="btn-koei btn-koei-sm"
                  disabled={isEnemyTurnPlaying}
                  onClick={() => {
                    setUnits((prev) =>
                      prev.map((u) =>
                        u.uid === undoSnap.uid
                          ? { ...u, x: undoSnap.x, y: undoSnap.y, isoFacing: undoSnap.isoFacing, hasMoved: false }
                          : u,
                      ),
                    );
                    setUndoSnap(null);
                    setActionMode('move');
                  }}
                >
                  <Undo2 size={12} /> 취소
                </button>
              ) : null}
            </div>
          </div>

          {selectedUnit && selectedUnit.side === 'ally' && (
            <>
              <div className="dock-cmd-row">
                <button
                  type="button"
                  className={`btn-koei btn-koei-sm ${actionMode === 'move' ? 'btn-koei-jade' : ''}`}
                  disabled={selectedUnit.hasMoved || isEnemyTurnPlaying}
                  onClick={() => {
                    setPreviewTargetUid(null);
                    setActionMode('move');
                  }}
                >
                  이동
                </button>
                <button
                  id="btn-mode-attack"
                  type="button"
                  className={`btn-koei btn-koei-sm ${actionMode === 'attack' ? 'btn-koei-primary' : ''}`}
                  disabled={selectedUnit.hasActed || isEnemyTurnPlaying}
                  onClick={() => {
                    setPendingMoveTile(null);
                    setActionMode('attack');
                  }}
                >
                  공격
                </button>
                <button
                  type="button"
                  className={`btn-koei btn-koei-sm ${actionMode === 'stratagem' ? 'btn-koei-jade' : ''}`}
                  disabled={selectedUnit.hasActed || isEnemyTurnPlaying}
                  onClick={() => {
                    const cur = STRATAGEMS.find((s) => s.id === activeStratagem);
                    if (!cur || selectedUnit.mp < cur.mpCost) {
                      const firstAffordable = STRATAGEMS.find((s) => selectedUnit.mp >= s.mpCost);
                      if (firstAffordable) setActiveStratagem(firstAffordable.id);
                    }
                    setPendingMoveTile(null);
                    setActionMode('stratagem');
                  }}
                >
                  책략
                </button>
                <button
                  type="button"
                  className={`btn-koei btn-koei-sm ${actionMode === 'ultimate' ? 'btn-koei-primary' : ''}`}
                  disabled={selectedUnit.hasActed || !selectedOfficer.ultimate || selectedUnit.spirit < 100 || isEnemyTurnPlaying}
                  onClick={() => {
                    setPendingMoveTile(null);
                    setActionMode('ultimate');
                  }}
                >
                  오의
                </button>
                <button
                  type="button"
                  className={`btn-koei btn-koei-sm ${actionMode === 'item' ? 'btn-koei-jade' : ''}`}
                  disabled={selectedUnit.hasActed || isEnemyTurnPlaying}
                  onClick={() => {
                    setPendingMoveTile(null);
                    setActionMode('item');
                  }}
                >
                  군수
                </button>
                <button
                  type="button"
                  className={`btn-koei btn-koei-sm ${actionMode === 'face' ? 'btn-koei-primary' : ''}`}
                  disabled={isEnemyTurnPlaying}
                  onClick={() => {
                    setPendingMoveTile(null);
                    setActionMode('face');
                  }}
                >
                  방향
                </button>
              </div>

              {/* 컨텍스트 원탭 칩 줄 (책략/군수품/방향/인접접전/사거리 내 표적) */}
              {(actionMode === 'stratagem' ||
                actionMode === 'item' ||
                actionMode === 'face' ||
                targetChips.length > 0 ||
                adjacentDuelTargets.length > 0 ||
                adjacentPersuadeTargets.length > 0 ||
                availableDualSkills.length > 0) && (
                <div className="mobile-target-strip">
                  {actionMode === 'stratagem' &&
                    STRATAGEMS.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`dock-chip ${activeStratagem === s.id ? 'active' : ''}`}
                        disabled={selectedUnit.mp < s.mpCost}
                        onClick={() => setActiveStratagem(s.id)}
                      >
                        {s.name}({s.mpCost})
                      </button>
                    ))}
                  {actionMode === 'item' &&
                    CONSUMABLE_DEFS.filter((c) => c.inBattleUsable).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="dock-chip"
                        disabled={(state.consumables[c.id] ?? 0) <= 0}
                        onClick={() => handleUseConsumable(c.id)}
                      >
                        {c.name} ×{state.consumables[c.id] ?? 0}
                      </button>
                    ))}
                  {actionMode === 'face' &&
                    (['NW', 'NE', 'SW', 'SE'] as IsoDirection[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={`dock-chip ${selectedUnit.isoFacing === d ? 'active' : ''}`}
                        onClick={() => handleFaceAndWait(d)}
                      >
                        {d} 대기
                      </button>
                    ))}
                  {targetChips.map((tc) => (
                    <button
                      key={`tgt_${tc.unit.uid}`}
                      type="button"
                      className={`dock-chip ${tc.isSupport ? 'is-support' : 'is-target'} ${previewTargetUid === tc.unit.uid ? 'active' : ''}`}
                      onClick={() => handleTargetChipClick(tc.unit)}
                    >
                      {tc.isSupport ? '✚' : '🎯'} {tc.name} {tc.detail} ({tc.badge})
                    </button>
                  ))}
                  {adjacentDuelTargets.map((enemy) => (
                    <button
                      key={`mduel_${enemy.uid}`}
                      id="btn-adjacent-duel"
                      type="button"
                      className="dock-chip is-special"
                      disabled={isEnemyTurnPlaying}
                      onClick={() => setActiveDuel({ allyUid: selectedUnit.uid, enemyUid: enemy.uid })}
                    >
                      ⚔ 접전: {OFFICER_MAP[enemy.officerId]?.name}
                    </button>
                  ))}
                  {adjacentPersuadeTargets.map((enemy) => (
                    <button
                      key={`mpersuade_${enemy.uid}`}
                      id="btn-adjacent-persuade"
                      type="button"
                      className="dock-chip is-support"
                      disabled={isEnemyTurnPlaying}
                      onClick={() => setActiveDebate({ allyUid: selectedUnit.uid, enemyUid: enemy.uid })}
                    >
                      💬 회유: {OFFICER_MAP[enemy.officerId]?.name}
                    </button>
                  ))}
                  {availableDualSkills.map(({ skill, partner }) => (
                    <button
                      key={`mdual_${skill.id}`}
                      id="btn-dual-ultimate"
                      type="button"
                      className="dock-chip is-special"
                      disabled={isEnemyTurnPlaying}
                      onClick={() => {
                        setActiveDualInfo({ skill, partnerUid: partner.uid });
                        setActionMode('dual');
                        showToast(`합체 오의 「${skill.name}」 표적 선택!`);
                      }}
                    >
                      ⚡ {skill.name}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* 모바일 장수 전신 일러스트 · 상세 능력치 시트 */}
      {isCompactLayout && heroineSheetOpen && (
        <div
          className="heroine-sheet-overlay"
          id="heroine-sheet-modal"
          role="dialog"
          aria-modal="true"
          onClick={() => setHeroineSheetOpen(false)}
        >
          <div className="koei-frame heroine-sheet-card" onClick={(e) => e.stopPropagation()}>
            <button
              id="btn-close-heroine-sheet"
              type="button"
              className="btn-koei btn-koei-sm heroine-sheet-close"
              onClick={() => setHeroineSheetOpen(false)}
              aria-label="닫기"
            >
              <X size={14} /> 닫기
            </button>
            <div className="heroine-sheet-portrait">
              <FullBodyStage officer={selectedOfficer} />
            </div>
            <div className="heroine-sheet-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.2rem', color: '#fff3d1' }}>
                  {selectedOfficer.name}
                </strong>
                <span style={{ color: '#ebd08c', fontSize: '0.8rem' }}>
                  Lv.{selectedUnit?.level ?? 1} · {selClassTitle}
                </span>
              </div>
              {selectedUnit && (
                <div className="heroine-sheet-stats">
                  <span>병력 <b>{selectedUnit.hp.toLocaleString()}/{selectedUnit.maxHp.toLocaleString()}</b></span>
                  <span>EXP <b>{selectedUnit.exp}/100</b></span>
                  <span>기력 <b>{selectedUnit.mp}/{selectedUnit.maxMp}</b></span>
                  <span>투지 <b>{selectedUnit.spirit}/100</b></span>
                  <span>사기 <b>{selectedUnit.morale}</b></span>
                  <span>시선 <b>{ISO_DIRECTION_LABEL[selectedUnit.isoFacing]}</b></span>
                </div>
              )}
              {selectedOfficer.ultimate && (
                <p className="heroine-sheet-ult">
                  <strong>오의 「{selectedOfficer.ultimate.name}」</strong> — {selectedOfficer.ultimate.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2.5D 부대 격돌 디오라마 오버레이 */}
      {pendingClash && (
        <BattleClashOverlay
          attacker={pendingClash.attacker}
          defender={pendingClash.defender}
          attackerSide={pendingClash.attackerSide}
          attackerTroopsBefore={pendingClash.attackerTroopsBefore}
          defenderTroopsBefore={pendingClash.defenderTroopsBefore}
          damage={pendingClash.damage}
          counterDamage={pendingClash.counterDamage}
          angle={pendingClash.angle}
          isCritical={pendingClash.isCritical}
          fastCombat={state.fastCombat}
          onToggleFastCombat={onToggleFastCombat}
          onComplete={pendingClash.onDone}
        />
      )}

      {/* 단독/합체 오의 · 책략 · 치명타 시네마틱 영상 컷인 */}
      {cutinData && (
        <SpecialCutinOverlay
          kind={cutinData.kind}
          officer={cutinData.officer}
          partnerOfficer={cutinData.partnerOfficer}
          dualSkill={cutinData.dualSkill}
          title={cutinData.title}
          hanja={cutinData.hanja}
          line={cutinData.line}
          element={cutinData.element}
          onComplete={handleCutinComplete}
        />
      )}

      {/* 인접 단기접전 모달 */}
      {activeDuel && (() => {
        const a = units.find((u) => u.uid === activeDuel.allyUid);
        const e = units.find((u) => u.uid === activeDuel.enemyUid);
        if (!a || !e) return null;
        return (
          <DuelModal
            allyId={a.officerId}
            enemyId={e.officerId}
            equippedTreasures={state.equippedTreasures}
            officerProgress={state.officerProgress}
            cutsceneScope={cutsceneScope}
            onFinish={handleDuelFinish}
          />
        );
      })()}

      {/* 인접 전장 회유 설전 모달 */}
      {activeDebate && (() => {
        const a = units.find((u) => u.uid === activeDebate.allyUid);
        const e = units.find((u) => u.uid === activeDebate.enemyUid);
        if (!a || !e) return null;
        return (
          <DebateModal
            allyId={a.officerId}
            enemyId={e.officerId}
            purpose="battle"
            equippedTreasures={state.equippedTreasures}
            officerProgress={state.officerProgress}
            cutsceneScope={cutsceneScope}
            onFinish={handlePersuadeFinish}
          />
        );
      })()}
    </main>
  );
};

export default TacticalBoardView;
