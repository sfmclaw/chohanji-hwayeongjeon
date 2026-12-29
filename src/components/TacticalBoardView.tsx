import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Eye,
  FastForward,
  Flag,
  Flame,
  HelpCircle,
  MessageSquareQuote,
  Package,
  RotateCcw,
  SkipForward,
  Sparkles,
  Swords,
  Undo2,
  Wheat,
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
  getAttackableTargets,
  getAvailableDualSkills,
  getReachableTiles,
  grantUnitExp,
  initBattleUnits,
  ISO_DIRECTION_LABEL,
  processTurnStartEffects,
  resolveBasicAttack,
  runEnemyTurnAll,
  spawnTurnReinforcements,
  STRATAGEMS,
  TERRAIN_META,
  vectorToIsoDirection,
  type StratagemId,
} from '../engine/tacticalEngine';
import {
  isoScreenToGrid,
  renderIsometricBattlefield,
  type FloatingPopup,
  type IsoCamera,
  type MoveAnimationState,
  type ProjectileEffect,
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

  const [selectedUid, setSelectedUid] = useState<string | null>(() =>
    units.find((u) => u.side === 'ally' && u.hp > 0)?.uid ?? null,
  );
  const [actionMode, setActionMode] = useState<'move' | 'attack' | 'stratagem' | 'ultimate' | 'dual' | 'item' | 'face'>('move');
  const [activeStratagem, setActiveStratagem] = useState<StratagemId>('fire');
  const [activeDualInfo, setActiveDualInfo] = useState<{ skill: DualBondSkill; partnerUid: string } | null>(null);
  const [undoSnap, setUndoSnap] = useState<{ uid: string; x: number; y: number; isoFacing: IsoDirection } | null>(null);
  const [previewTargetUid, setPreviewTargetUid] = useState<string | null>(null);
  const [showThreat, setShowThreat] = useState(false);
  const [showTerritory, setShowTerritory] = useState(true);
  const hoverTileRef = useRef<{ x: number; y: number } | null>(null);
  const mapAssetsRef = useRef<MapAssetBundle>(createEmptyMapAssetBundle());
  const roadSegments = useMemo(() => computeRoadGraph(stage.grid), [stage.grid]);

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

  // 2.5D Canvas 카메라 & 애니메이션 refs (108x54 타일 규격 맞춤)
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [camera, setCamera] = useState<IsoCamera>(() => ({
    panX: 0,
    panY: 0,
    zoom: typeof window !== 'undefined' && window.innerWidth < 640 ? 0.33 : 0.84,
  }));
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const moveAnimRef = useRef<MoveAnimationState | null>(null);
  const projectilesRef = useRef<ProjectileEffect[]>([]);
  const popupsRef = useRef<FloatingPopup[]>([]);
  const portraitCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const portraitLoadingRef = useRef<Set<string>>(new Set());
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; basePanX: number; basePanY: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    basePanX: 0,
    basePanY: 0,
    moved: false,
  });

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

  // 전장 자동 체크포인트 저장 (브라우저 닫힘/새로고침 복구)
  useEffect(() => {
    if (phase !== 'playing' || stage.isTutorialSkirmish) return;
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
    if (rewindsLeft <= 0) return;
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
    setActiveDualInfo(null);
    setActionMode('move');
    setPhase('playing');
    const firstAlive = target.units.find((u) => u.side === 'ally' && u.hp > 0);
    if (firstAlive) setSelectedUid(firstAlive.uid);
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
  };

  // Canvas 리사이즈 & rAF 렌더링 루프
  useEffect(() => {
    if (phase !== 'playing') return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(300, Math.floor(rect.height));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      if (w < 520 && cameraRef.current.zoom > 0.45) {
        setCamera({ panX: 0, panY: 0, zoom: 0.33 });
      }
    };
    resize();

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
        });
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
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

  // 타일 클릭(탭) 처리
  const handleTileTap = (x: number, y: number) => {
    if (phase !== 'playing' || pendingClash || cutinData) return;
    const occupant = units.find((u) => u.hp > 0 && u.x === x && u.y === y);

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

    // 2) 이동 타일 클릭
    if (selectedUnit && selectedUnit.side === 'ally' && !selectedUnit.hasMoved && actionMode === 'move' && reachableKeys.has(`${x},${y}`) && !occupant) {
      audioEngine.playSfx('click');
      setUndoSnap({ uid: selectedUnit.uid, x: selectedUnit.x, y: selectedUnit.y, isoFacing: selectedUnit.isoFacing });
      const moveDir = vectorToIsoDirection(x - selectedUnit.x, y - selectedUnit.y);
      moveAnimRef.current = {
        uid: selectedUnit.uid,
        fromX: selectedUnit.x,
        fromY: selectedUnit.y,
        toX: x,
        toY: y,
        startTime: performance.now(),
        durationMs: 220,
      };
      const nextUnits = units.map((u) =>
        u.uid === selectedUnit.uid ? { ...u, x, y, hasMoved: true, isoFacing: moveDir } : u,
      );
      setUnits(nextUnits);
      setPreviewTargetUid(null);
      if (stage.isTutorialSkirmish) {
        setSkirmishTasks((t) => ({ ...t, movedOrLooted: true }));
      }
      checkTileLoot(selectedUnit, x, y);
      pushLog(`${OFFICER_MAP[selectedUnit.officerId].name} 부대가 (${x},${y}) ${TERRAIN_META[grid[y][x]].name} 고도 ${elevationGrid[y][x]}로 이동.`);
      return;
    }

    // 3) 유닛 선택
    if (occupant) {
      audioEngine.playSfx('click');
      setSelectedUid(occupant.uid);
      setPreviewTargetUid(null);
      setActiveDualInfo(null);
      setActionMode(occupant.side === 'ally' && !occupant.hasMoved ? 'move' : occupant.side === 'ally' && !occupant.hasActed ? 'attack' : 'move');
    } else {
      setPreviewTargetUid(null);
    }
  };

  // Pointer 이벤트 (드래그 팬 vs 탭 구분)
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      basePanX: cameraRef.current.panX,
      basePanY: cameraRef.current.panY,
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas && !dragRef.current.active) {
      const rect = canvas.getBoundingClientRect();
      hoverTileRef.current = isoScreenToGrid(
        e.clientX - rect.left,
        e.clientY - rect.top,
        cameraRef.current,
        rect.width,
        rect.height,
        grid[0].length,
        grid.length,
        elevationGrid,
      );
      return;
    }
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 6) {
      dragRef.current.moved = true;
      setCamera((c) => ({
        ...c,
        panX: dragRef.current.basePanX + dx,
        panY: dragRef.current.basePanY + dy,
      }));
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasDrag) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hit = isoScreenToGrid(
      sx,
      sy,
      cameraRef.current,
      rect.width,
      rect.height,
      grid[0].length,
      grid.length,
      elevationGrid,
    );
    if (hit) {
      handleTileTap(hit.x, hit.y);
    }
  };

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

  // 턴 종료 (행군 군량 차감 -> 적 증원 -> 난이도별 기습 AI -> 턴 개시 효과 -> 스냅샷 기록)
  const handleEndTurn = () => {
    if (phase !== 'playing') return;
    audioEngine.playSfx('drum');
    setUndoSnap(null);
    setPreviewTargetUid(null);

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
    const aiRes = runEnemyTurnAll(
      aiStart.nextUnits,
      grid,
      state.equippedTreasures,
      state.bonds,
      elevationGrid,
      state.difficulty,
    );
    const nextTurn = turn + 1;

    let mergedUnits = aiRes.nextUnits;
    // 중반 적 증원 이벤트 (아군 영입 무장 중복 방지 + 반대 진영 예비 풀 대체)
    const added = spawnTurnReinforcements(stage, nextTurn, state.faction, mergedUnits, state.recruitedIds);
    if (added.length > 0) {
      mergedUnits = [...mergedUnits, ...added];
      pushLog(`【적 증원 출현!】 ${added.map((a) => OFFICER_MAP[a.officerId]?.name).join('·')} 부대가 전장에 도착했습니다!`);
    }

    const allyStart = processTurnStartEffects(mergedUnits, 'ally', aiRes.nextGrid, foodRes.isStarving);
    const nextLogs = [...allyStart.logs, ...aiRes.logs].slice(0, 6);
    const mergedLogs = [...nextLogs, ...logs].slice(0, 26);

    setGrid(aiRes.nextGrid);
    setUnits(allyStart.nextUnits);
    setTurn(nextTurn);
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
    }
    nextLogs.forEach((l) => pushLog(l));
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
    blocked: Boolean(pendingClash || cutinData || activeDuel || activeDebate),
    selectedUnit,
    selectedOfficer,
    activeStratagem,
    undoSnap,
    units,
    handleRewindTurn,
    handleEndTurn,
    onOpenGuide,
  });
  shortcutRef.current = {
    phase,
    blocked: Boolean(pendingClash || cutinData || activeDuel || activeDebate),
    selectedUnit,
    selectedOfficer,
    activeStratagem,
    undoSnap,
    units,
    handleRewindTurn,
    handleEndTurn,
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
        setActionMode('move');
      } else if (key === '2' && sel && sel.side === 'ally' && !sel.hasActed) {
        setActionMode('attack');
      } else if (key === '3' && sel && sel.side === 'ally' && !sel.hasActed) {
        const cur = STRATAGEMS.find((st) => st.id === s.activeStratagem);
        if (!cur || sel.mp < cur.mpCost) {
          const firstAffordable = STRATAGEMS.find((st) => sel.mp >= st.mpCost);
          if (firstAffordable) setActiveStratagem(firstAffordable.id);
        }
        setActionMode('stratagem');
      } else if (key === '4' && sel && sel.side === 'ally' && !sel.hasActed && s.selectedOfficer?.ultimate && sel.spirit >= 100) {
        setActionMode('ultimate');
      } else if (key === '5' && sel && sel.side === 'ally' && !sel.hasActed) {
        setActionMode('item');
      } else if (key === '6' && sel && sel.side === 'ally') {
        setActionMode('face');
      } else if (key === ' ') {
        const ready = s.units.filter((u) => u.side === 'ally' && u.hp > 0 && !u.hasActed);
        if (ready.length === 0) return;
        e.preventDefault();
        const curIdx = ready.findIndex((u) => u.uid === sel?.uid);
        const next = ready[(curIdx + 1) % ready.length];
        audioEngine.playSfx('click');
        setSelectedUid(next.uid);
        setPreviewTargetUid(null);
        setActiveDualInfo(null);
        setActionMode(!next.hasMoved ? 'move' : 'attack');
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

  // 실시간 1줄 전술 안내 코치 메시지
  let contextHint = '상단 아군 칩이나 전장의 파란 아군을 탭해 이동·행동을 지시하세요.';
  if (selectedUnit && selectedUnit.side === 'ally') {
    if (actionMode === 'attack') {
      contextHint = previewTargetUid
        ? '⚔ 교전 예측 확인! 적을 다시 탭하거나 [교전 확정] 버튼을 누르세요.'
        : attackableUids.size > 0
          ? '🎯 붉게 빛나는 적을 1번 탭해 피해 예측을 열고, 측면(1.2×)·배후(1.35×)를 노리세요.'
          : '사거리 내 적이 없습니다. [이동]으로 적에게 접근하거나 [책략]을 사용하세요.';
    } else if (actionMode === 'stratagem') {
      const sDef = STRATAGEMS.find((s) => s.id === activeStratagem)!;
      contextHint = selectedUnit.mp < sDef.mpCost
        ? `기력이 부족합니다 (필요 MP ${sDef.mpCost}). 다른 책략을 고르거나 [군수품] 청심단을 쓰세요.`
        : sDef.target === 'enemy'
          ? `🔥 책략 「${sDef.name}」 — 사거리(${sDef.range + selTierRangeBonus}) 내 적을 탭해 발동하세요.`
          : `💚 책략 「${sDef.name}」 — ${activeStratagem === 'cheer' ? '자신을 제외한 다른 아군' : '회복할 아군'}을 탭해 발동하세요.`;
    } else if (actionMode === 'ultimate') {
      contextHint = `✨ 오의 「${selectedOfficer.ultimate?.name ?? ''}」 — 강조된 표적 타일을 탭해 발동하세요!`;
    } else if (actionMode === 'dual' && activeDualInfo) {
      contextHint = `⚡ 합체 오의 「${activeDualInfo.skill.name}」 — 강조된 표적 타일을 탭해 발동하세요!`;
    } else if (selectedUnit.hasMoved && selectedUnit.hasActed) {
      contextHint = '이 부대는 행동을 마쳤습니다. 다른 아군을 선택하거나 [턴 종료]를 누르세요.';
    } else if (adjacentDuelTargets.length > 0) {
      contextHint = '⚔ 적과 인접! 우측 [단기접전]으로 승리 시 비군주 적장을 100% 생포할 수 있습니다!';
    } else if (!selectedUnit.hasMoved) {
      contextHint = '청옥색 타일을 탭해 이동하세요. 배경 드래그로 카메라 이동, 병참고(倉)·보물상자(寶)도 챙기세요!';
    } else {
      contextHint = '이동을 마쳤습니다. [공격]·[책략]·[단기접전]을 실행하거나 [방향·대기]로 방어 시선을 고정하세요.';
    }
  }

  return (
    <main className="battle-layout">
      {/* 좌측: 2.5D 쿼터뷰 Canvas 전장 영역 */}
      <section className="koei-frame battle-board-wrap">
        <div className="battle-hud-strip">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <strong style={{ fontFamily: 'var(--font-serif)', color: '#ebd08c' }}>
              {stage.title} · 제 {turn}/{stage.maxTurns} 턴
            </strong>
            <span className={`food-hud-pill ${isStarving ? 'starving' : ''}`}>
              <Wheat size={13} /> 군량 {battleFood.toLocaleString()}석 (턴당 -{estTurnFoodCost})
              {isStarving ? ' · 기아!' : ''}
            </span>
            {capturedOfficerIds.length > 0 && (
              <span className="capture-hud-pill">생포 {capturedOfficerIds.length}명</span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn-koei btn-koei-sm"
              aria-label="축소"
              onClick={() => setCamera((c) => ({ ...c, zoom: Math.max(0.28, Number((c.zoom - 0.14).toFixed(2))) }))}
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              className="btn-koei btn-koei-sm"
              aria-label="확대"
              onClick={() => setCamera((c) => ({ ...c, zoom: Math.min(1.5, Number((c.zoom + 0.14).toFixed(2))) }))}
            >
              <ZoomIn size={13} />
            </button>
            <button
              type="button"
              className="btn-koei btn-koei-sm"
              onClick={() => setCamera({ panX: 0, panY: 0, zoom: window.innerWidth < 640 ? 0.33 : 0.84 })}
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
              disabled={rewindsLeft <= 0 || turnHistory.length === 0}
              onClick={handleRewindTurn}
              title="현재 턴 또는 직전 턴 시작 시점으로 전장을 되감습니다 (단축키 R)"
            >
              <RotateCcw size={13} /> 되감기 ({rewindsLeft})
            </button>
            <button id="btn-end-turn" type="button" className="btn-koei btn-koei-sm btn-koei-primary" onClick={handleEndTurn}>
              <SkipForward size={13} /> 턴 종료
            </button>
            <button
              type="button"
              className="btn-koei btn-koei-sm"
              onClick={() => {
                clearBattleCheckpoint();
                onClearCheckpoint?.();
                onRetreatToCouncil();
              }}
            >
              <Flag size={13} /> 후퇴
            </button>
          </div>
        </div>

        {/* 출진 부대 빠른 선택 바 (모바일·아이폰 1탭 지휘 편의) */}
        <div className="squad-quick-bar" aria-label="출진 부대 빠른 선택">
          {units
            .filter((u) => u.side === 'ally' && u.hp > 0)
            .map((u) => {
              const off = OFFICER_MAP[u.officerId];
              if (!off) return null;
              const isActive = u.uid === selectedUid;
              return (
                <button
                  key={u.uid}
                  id={`squad-chip-${u.officerId}`}
                  type="button"
                  className={`squad-chip ${isActive ? 'active' : ''} ${u.hasActed ? 'done' : ''}`}
                  onClick={() => {
                    audioEngine.playSfx('click');
                    setSelectedUid(u.uid);
                    setPreviewTargetUid(null);
                    setActiveDualInfo(null);
                    setActionMode(!u.hasMoved ? 'move' : !u.hasActed ? 'attack' : 'move');
                  }}
                >
                  <img src={off.bustUrl} alt={off.name} />
                  <span className="squad-chip-meta">
                    <strong>{off.name}</strong>
                    <small>{u.hp.toLocaleString()}명{u.hasActed ? ' · 완료' : ''}</small>
                  </span>
                </button>
              );
            })}
        </div>

        {/* 실습형 3합 교습전 3대 과제 체크리스트 HUD */}
        {stage.isTutorialSkirmish && (
          <div id="skirmish-drill-hud" className="skirmish-drill-hud" aria-label="3합 입문 교습전 과제">
            <span className="skirmish-drill-title">교습전 과제:</span>
            <span className={`skirmish-task-chip ${skirmishTasks.movedOrLooted ? 'done' : ''}`}>
              {skirmishTasks.movedOrLooted ? '✓' : '○'} ① 기동·보급점령
            </span>
            <span className={`skirmish-task-chip ${skirmishTasks.flankAttacked ? 'done' : ''}`}>
              {skirmishTasks.flankAttacked ? '✓' : '○'} ② 측·배후 기습(1.2×+)
            </span>
            <span className={`skirmish-task-chip ${skirmishTasks.specialUsed ? 'done' : ''}`}>
              {skirmishTasks.specialUsed ? '✓' : '○'} ③ 단기접전·책략·오의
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
            onPointerCancel={() => {
              dragRef.current.active = false;
            }}
          />

          {/* 사전 교전 예측 HUD (1탭 프리뷰 -> 2탭 확정) */}
          {combatPreview && selectedUnit && (
            <div className="combat-preview-card koei-frame" id="combat-preview-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', fontSize: '0.96rem' }}>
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

        <div className="battle-log-box">
          {logs.slice(0, 5).map((l, i) => (
            <div key={i}>• {l}</div>
          ))}
        </div>
      </section>

      {/* 우측(모바일 하단): 전신 지휘관 · 전술 명령 패널 */}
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
                      disabled={selectedUnit.hasMoved}
                      onClick={() => {
                        setPreviewTargetUid(null);
                        setActionMode('move');
                      }}
                    >
                      이동{showKbd && <kbd className="kbd-inline">1</kbd>}
                    </button>
                    <button
                      id="btn-mode-attack"
                      type="button"
                      className={`btn-koei btn-koei-sm ${actionMode === 'attack' ? 'btn-koei-primary' : ''}`}
                      disabled={selectedUnit.hasActed}
                      onClick={() => setActionMode('attack')}
                    >
                      <Crosshair size={13} /> 공격{showKbd && <kbd className="kbd-inline">2</kbd>}
                    </button>
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${actionMode === 'stratagem' ? 'btn-koei-jade' : ''}`}
                      disabled={selectedUnit.hasActed}
                      onClick={() => {
                        const cur = STRATAGEMS.find((s) => s.id === activeStratagem);
                        if (!cur || selectedUnit.mp < cur.mpCost) {
                          const firstAffordable = STRATAGEMS.find((s) => selectedUnit.mp >= s.mpCost);
                          if (firstAffordable) setActiveStratagem(firstAffordable.id);
                        }
                        setActionMode('stratagem');
                      }}
                    >
                      <Flame size={13} /> 책략{showKbd && <kbd className="kbd-inline">3</kbd>}
                    </button>
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${actionMode === 'ultimate' ? 'btn-koei-primary' : ''}`}
                      disabled={selectedUnit.hasActed || !selectedOfficer.ultimate || selectedUnit.spirit < 100}
                      onClick={() => setActionMode('ultimate')}
                    >
                      <Sparkles size={13} /> 오의{showKbd && <kbd className="kbd-inline">4</kbd>}
                    </button>
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${actionMode === 'item' ? 'btn-koei-jade' : ''}`}
                      disabled={selectedUnit.hasActed}
                      onClick={() => setActionMode('item')}
                    >
                      <Package size={13} /> 군수품{showKbd && <kbd className="kbd-inline">5</kbd>}
                    </button>
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${actionMode === 'face' ? 'btn-koei-primary' : ''}`}
                      onClick={() => setActionMode('face')}
                    >
                      <Compass size={13} /> 방향·대기{showKbd && <kbd className="kbd-inline">6</kbd>}
                    </button>
                    {undoSnap && undoSnap.uid === selectedUnit.uid && (
                      <button
                        type="button"
                        className="btn-koei btn-koei-sm"
                        style={{ gridColumn: '1 / -1' }}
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
