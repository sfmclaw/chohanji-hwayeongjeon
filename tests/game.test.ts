import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN_STAGES, deriveElevationGrid, getStageByChapter, TRAINING_STAGE, TUTORIAL_SKIRMISH_STAGE } from '../src/data/campaigns';
import { getBondDialogueForOfficer } from '../src/data/dialogues';
import { GARRISON_DEFS, getGarrisonName } from '../src/data/garrisons';
import { ALL_OFFICERS, OFFICER_MAP } from '../src/data/officers';
import {
  BLACKSMITH_ITEMS,
  CLASS_PROMOTION_TREE,
  CONSUMABLE_DEFS,
  COURT_RANKS,
  DUAL_BOND_SKILLS,
} from '../src/data/progression';
import { TREASURES } from '../src/data/treasures';
import { audioEngine } from '../src/engine/audioEngine';
import {
  clearBattleCheckpoint,
  getInitialRewindCharges,
  loadBattleCheckpoint,
  pushTurnSnapshot,
  rewindToSnapshot,
  saveBattleCheckpoint,
  type BattleTurnSnapshot,
} from '../src/engine/battleCheckpointEngine';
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
  createInitialGameState,
  equipBlacksmithItem,
  equipTreasure,
  executeDomesticCommand,
  forgeOfficerEquipment,
  getBondAssistRate,
  getDiscountedPrice,
  getEffectiveStats,
  grantOfficerProgressExp,
  previewDomesticCommand,
  promoteOfficerClass,
  promoteOfficerRank,
  recommendDomesticOfficers,
  reorderDeployOfficer,
  replenishOfficerTroops,
  resolvePrisonerAction,
  setWarDoctrine,
  swearDualBond,
  toggleDeployOfficer,
} from '../src/engine/domesticEngine';
import { initDebate, initDuel, stepDebateRound, stepDuelRound } from '../src/engine/duelAndDebateEngine';
import {
  applyNewGamePlusToState,
  computeCodexCompletionBonuses,
  createEmptyMetaProgression,
  recordCampaignClear,
  syncMetaFromGameState,
} from '../src/engine/metaEngine';
import { migrateLoadedGameState } from '../src/engine/saveEngine';
import {
  DEFAULT_USER_SETTINGS,
  loadUserSettings,
  resetUserSettings,
  saveUserSettings,
} from '../src/engine/settingsEngine';
import {
  applyStratagem,
  canTriggerAdjacentDuel,
  canTriggerFieldPersuade,
  chooseBestDefensiveFacing,
  computeCombatPreview,
  computeEnemyThreatTiles,
  consumeTurnFood,
  executeDualBondSkill,
  executeUltimateSkill,
  findMovePath,
  getAiTacticalProfile,
  getAttackAngleRelation,
  getAvailableDualSkills,
  getClassMatchupMult,
  getRangeDiamondTiles,
  getReachableTiles,
  grantUnitExp,
  initBattleUnits,
  planEnemyTurnSteps,
  resolveBasicAttack,
  runEnemyTurnAll,
  spawnTurnReinforcements,
  STRATAGEMS,
} from '../src/engine/tacticalEngine';
import {
  BATTLE_TUTORIAL_STEPS,
  COUNCIL_TUTORIAL_STEPS,
  loadTutorialState,
  markTutorialDone,
  resetTutorialState,
  saveTutorialState,
} from '../src/engine/tutorialEngine';
import {
  computeCameraPanForGrid,
  deoverlapNameplates,
  gridToIsoScreen,
  hitTestBattlefield,
  isoScreenToGrid,
} from '../src/renderer/isometricRenderer';
import { ALL_MAP_ASSET_KEYS } from '../src/renderer/mapAssetLoader';
import {
  buildOuterSkirtTiles,
  computeRoadGraph,
  computeRtk14Territory,
} from '../src/renderer/rtk14MapEffects';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

function assetExists(relUrl: string): boolean {
  const clean = relUrl.replace(/^\.\//, '');
  return fs.existsSync(path.join(PUBLIC_DIR, clean));
}

describe('《초한지 화영전》 40인 로스터 및 에셋 무결성 검증', () => {
  it('총 40인(여성 24인 전신 + 남성 16인 초상)이 빠짐없이 등록되어 있다', () => {
    expect(ALL_OFFICERS).toHaveLength(40);
    const females = ALL_OFFICERS.filter((o) => o.gender === 'female');
    const males = ALL_OFFICERS.filter((o) => o.gender === 'male');
    expect(females).toHaveLength(24);
    expect(males).toHaveLength(16);
    expect(females.every((f) => f.isFullBody && Boolean(f.fullBodyUrl))).toBe(true);
    expect(males.every((m) => !m.isFullBody)).toBe(true);
  });

  it('40인 전원 및 5종 무대 배경 WebP 에셋이 public/assets 하위에 실존한다', () => {
    for (const off of ALL_OFFICERS) {
      expect(assetExists(off.bustUrl), `누락 초상: ${off.id} (${off.bustUrl})`).toBe(true);
      if (off.fullBodyUrl) {
        expect(assetExists(off.fullBodyUrl), `누락 전신: ${off.id} (${off.fullBodyUrl})`).toBe(true);
      }
      if (off.altBgUrl) {
        expect(assetExists(off.altBgUrl), `누락 배경본: ${off.id} (${off.altBgUrl})`).toBe(true);
      }
    }
    for (const bg of ['title_chohan', 'council_hall', 'bond_garden', 'duel_arena', 'debate_pavilion']) {
      expect(assetExists(`./assets/bg/${bg}.webp`), `누락 배경: ${bg}`).toBe(true);
    }
  });

  it('아이폰(iOS Safari / PWA 홈 화면 추가) 필수 아이콘·매니페스트·메타 태그가 구비되어 있다', () => {
    expect(fs.existsSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, 'icon-192.png'))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, 'icon-512.png'))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, 'manifest.webmanifest'))).toBe(true);
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('apple-mobile-web-app-capable');
    expect(html).toContain('apple-touch-icon.png');
    expect(html).toContain('manifest.webmanifest');
  });

  it('40인 전원에게 충실한 사기·한서 정사 열전(120자+)과 화영전 비록(60자+)이 작성되어 있다', () => {
    for (const off of ALL_OFFICERS) {
      expect(off.historicalBio.length, `${off.name} 정사 열전 길이 부족`).toBeGreaterThanOrEqual(120);
      expect(off.chronicleBio.length, `${off.name} 비록 길이 부족`).toBeGreaterThanOrEqual(60);
      expect(off.epilogue.length).toBeGreaterThanOrEqual(20);
    }
    expect(TREASURES).toHaveLength(14);
  });

  it('v2.0 5대 관직·27개 전직 클래스·18종 장비·5종 소모품·8쌍 합체 오의 데이터가 무결하다', () => {
    expect(COURT_RANKS).toHaveLength(5);
    const classEntries = Object.values(CLASS_PROMOTION_TREE);
    expect(classEntries).toHaveLength(9);
    expect(classEntries.flat()).toHaveLength(27);
    expect(BLACKSMITH_ITEMS).toHaveLength(18);
    expect(CONSUMABLE_DEFS).toHaveLength(5);
    expect(DUAL_BOND_SKILLS).toHaveLength(8);
    for (const ds of DUAL_BOND_SKILLS) {
      expect(OFFICER_MAP[ds.partners[0]]).toBeDefined();
      expect(OFFICER_MAP[ds.partners[1]]).toBeDefined();
    }
  });
});

describe('코에이 v2.0 군막 경제 · 대장간 · 관직/전직 · 포로 심문 검증', () => {
  it('초기 진영 로스터(서초 14인 / 한 17인) 및 내정 명령·보물 장착·편성이 정상 동작한다', () => {
    const chu = createInitialGameState('chu', 'koei');
    const han = createInitialGameState('han', 'koei');
    expect(chu.recruitedIds).toHaveLength(14);
    expect(han.recruitedIds).toHaveLength(17);

    const beforeGold = han.domestic.gold;
    const comm = executeDomesticCommand(han, 'commerce', 'xiaohe');
    expect(comm.nextState.domestic.gold).toBeGreaterThan(beforeGold + 300);
    expect(comm.nextState.domestic.actionPoints).toBe(3);

    const withSeal = equipTreasure(
      { ...han, ownedTreasureIds: [...han.ownedTreasureIds, 'imperial_seal'] },
      'lvzhi',
      'imperial_seal',
    );
    expect(getEffectiveStats('lvzhi', withSeal.equippedTreasures).cha).toBeGreaterThan(
      OFFICER_MAP.lvzhi.stats.cha,
    );

    // 출진 편성 해제/재편성
    const toggled = toggleDeployOfficer(han, han.deployRoster[han.deployRoster.length - 1], 7);
    expect(toggled.nextState.deployRoster.length).toBe(han.deployRoster.length - 1);
  });

  it('손실 병력을 예비병+군자금으로 충원할 수 있다', () => {
    const s = createInitialGameState('chu', 'koei');
    const damaged = {
      ...s,
      officerProgress: {
        ...s.officerProgress,
        xiangyu: { ...s.officerProgress.xiangyu, troops: 2000 },
      },
    };
    const res = replenishOfficerTroops(damaged, 'xiangyu');
    expect(res.nextState.officerProgress.xiangyu.troops).toBeGreaterThan(2000);
    expect(res.nextState.domestic.reserveTroops).toBeLessThan(damaged.domestic.reserveTroops);
    expect(res.nextState.domestic.gold).toBeLessThan(damaged.domestic.gold);
  });

  it('대장간 장비 구매 → 장착 → +1~+5 담금질 단조로 무력·통솔·병력이 강화된다', () => {
    let s = createInitialGameState('han', 'story');
    const baseStats = getEffectiveStats('lvzhi', s.equippedTreasures, s.officerProgress);
    const baseMaxTroops = s.officerProgress.lvzhi.maxTroops;

    s = buyEquipment(s, 'wpn_twin_swords').nextState;
    expect(s.equipmentStock.wpn_twin_swords).toBe(1);
    s = equipBlacksmithItem(s, 'lvzhi', 'wpn_twin_swords').nextState;
    s = forgeOfficerEquipment(s, 'lvzhi', 'weapon').nextState;
    expect(s.officerProgress.lvzhi.weaponForge).toBe(1);

    s = buyEquipment(s, 'arm_han_lamellar').nextState;
    s = equipBlacksmithItem(s, 'lvzhi', 'arm_han_lamellar').nextState;
    s = forgeOfficerEquipment(s, 'lvzhi', 'armor').nextState;

    const boostedStats = getEffectiveStats('lvzhi', s.equippedTreasures, s.officerProgress);
    expect(boostedStats.war).toBeGreaterThan(baseStats.war);
    expect(boostedStats.ldr).toBeGreaterThan(baseStats.ldr);
    expect(s.officerProgress.lvzhi.maxTroops).toBeGreaterThan(baseMaxTroops);
  });

  it('소모품 구매·5단계 관직 승진·3단 병과 전직이 정상 처리된다', () => {
    let s = createInitialGameState('chu', 'story');
    s = buyConsumable(s, 'promotion_seal', 1).nextState;
    expect(s.consumables.promotion_seal).toBe(2);

    // Lv.10 설정 후 관직 승진 + 2단 전직 테스트
    s = {
      ...s,
      officerProgress: {
        ...s.officerProgress,
        yuji: { ...s.officerProgress.yuji, level: 10 },
      },
    };
    const prevMax = s.officerProgress.yuji.maxTroops;
    s = promoteOfficerRank(s, 'yuji').nextState;
    expect(s.officerProgress.yuji.rankId).toBe('pianjiang');
    expect(s.officerProgress.yuji.maxTroops).toBeGreaterThan(prevMax);

    s = promoteOfficerClass(s, 'yuji').nextState;
    expect(s.officerProgress.yuji.classTier).toBe(2);
    expect(s.consumables.promotion_seal).toBe(1);
  });

  it('포로 심문옥에서 설전 등용 · 황금 예우 귀순 · 명예 석방이 모두 동작한다', () => {
    const base = createInitialGameState('han', 'koei');
    const withCaptives = {
      ...base,
      captives: [
        { officerId: 'xiangxue', capturedChapter: 1, capturedVia: 'duel' as const, resistance: 60 },
        { officerId: 'fanling', capturedChapter: 1, capturedVia: 'battle' as const, resistance: 70 },
        { officerId: 'jilan', capturedChapter: 1, capturedVia: 'battle' as const, resistance: 70 },
      ],
    };

    const won = resolvePrisonerAction(withCaptives, 'xiangxue', 'debate_win').nextState;
    expect(won.recruitedIds).toContain('xiangxue');
    expect(won.captives.some((c) => c.officerId === 'xiangxue')).toBe(false);

    const gifted = resolvePrisonerAction(won, 'fanling', 'gold_gift').nextState;
    expect(gifted.captives.find((c) => c.officerId === 'fanling')?.resistance).toBe(30);
    const gifted2 = resolvePrisonerAction(gifted, 'fanling', 'gold_gift').nextState;
    expect(gifted2.recruitedIds).toContain('fanling');

    const released = resolvePrisonerAction(gifted2, 'jilan', 'release').nextState;
    expect(released.domestic.gold).toBe(gifted2.domestic.gold + 160);
    expect(released.captives.some((c) => c.officerId === 'jilan')).toBe(false);
  });

  it('인연 Lv.4 승급 · 천명지교 서약 및 범용 화원 대화가 정상 작동한다', () => {
    let s = createInitialGameState('chu');
    s = {
      ...s,
      bonds: addBondPoints(addBondPoints(s.bonds, 'yuji', 80), 'xiangyu', 80),
    };
    expect(s.bonds.yuji.level).toBe(4);
    expect(getBondAssistRate(4)).toBeCloseTo(0.4);
    s = swearDualBond(s, 'dual_yuji_xiangyu').nextState;
    expect(s.swornDualIds).toContain('dual_yuji_xiangyu');

    const dlg = getBondDialogueForOfficer('baqinger', 1);
    expect(dlg.choices.length).toBeGreaterThanOrEqual(3);
  });

  it('구버전(v1) 세이브 데이터를 v2.0 스키마로 안전하게 마이그레이션한다', () => {
    const legacy = {
      faction: 'han' as const,
      difficulty: 'koei' as const,
      chapter: 2,
      phase: 'council' as const,
      domestic: {
        gold: 900,
        food: 1200,
        reserveTroops: 2200,
        commerce: 55,
        agriculture: 52,
        order: 65,
        training: 58,
        actionPoints: 3,
        maxActionPoints: 4,
      },
      recruitedIds: ['liubang', 'lvzhi', 'hanxin'],
    };
    const migrated = migrateLoadedGameState(legacy);
    expect(migrated.officerProgress.liubang.maxTroops).toBeGreaterThanOrEqual(3500);
    expect(migrated.consumables.herb_pack).toBeGreaterThanOrEqual(1);
    expect(migrated.captives).toEqual([]);
  });
});

describe('2.5D 쿼터뷰 전장 · 4방향 기습 · 군량 · 합체 오의 검증', () => {
  it('6장 캠페인과 연무장 수련전(0장) 모두 12x10 격자·고저차·보물상자 무결성을 갖춘다', () => {
    expect(CAMPAIGN_STAGES).toHaveLength(6);
    expect(getStageByChapter(0).isTraining).toBe(true);
    for (const st of [TRAINING_STAGE, ...CAMPAIGN_STAGES]) {
      expect(st.grid).toHaveLength(10);
      expect(st.grid[0]).toHaveLength(12);
      const elev = st.elevationGrid ?? deriveElevationGrid(st.grid);
      expect(elev).toHaveLength(10);
      const ids = [
        ...st.chuAllies.map((a) => a.officerId),
        ...st.chuEnemies.map((e) => e.officerId),
        ...st.hanAllies.map((a) => a.officerId),
        ...st.hanEnemies.map((e) => e.officerId),
        st.diplomacyTargetId,
        ...(st.reinforcements?.flatMap((r) => r.spawns.map((sp) => sp.officerId)) ?? []),
      ];
      for (const id of ids) {
        expect(OFFICER_MAP[id], `제${st.chapter}장 알 수 없는 무장 ID: ${id}`).toBeDefined();
      }
    }
  });

  it('gridToIsoScreen ↔ isoScreenToGrid 왕복 좌표가 전 12x10 타일(고도 0~2)에서 100% 일치한다', () => {
    const cam = { panX: 12, panY: -8, zoom: 0.92 };
    const elevGrid = deriveElevationGrid(CAMPAIGN_STAGES[0].grid);
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 12; x++) {
        const pt = gridToIsoScreen(x, y, elevGrid[y][x], cam, 960, 640, 12, 10);
        const hit = isoScreenToGrid(pt.x, pt.y, cam, 960, 640, 12, 10, elevGrid);
        expect(hit, `타일 (${x},${y}) 왕복 실패`).toEqual({ x, y });
      }
    }
  });

  it('4방향 정면(1.0x) < 측면(1.20x) < 배후(1.35x, 반격 0) 및 고지대 피해 보너스가 정확히 계산된다', () => {
    const s = createInitialGameState('han', 'koei');
    const stage = CAMPAIGN_STAGES[0];
    const units = initBattleUnits(stage, 'han', 'koei', 55, s.equippedTreasures, 0, s.officerProgress);
    const plainGrid = stage.grid.map((r) => r.map(() => 'plain' as const));
    const defender = { ...units.find((u) => u.side === 'enemy')!, x: 5, y: 5, isoFacing: 'SW' as const };
    const baseAtk = { ...units.find((u) => u.side === 'ally')!, isoFacing: 'NE' as const };

    // 정면: 방어자가 SW(y+1)를 보고 있으므로 (5,6)에서 공격
    const frontAtk = { ...baseAtk, x: 5, y: 6 };
    // 측면: (4,5)에서 공격
    const flankAtk = { ...baseAtk, x: 4, y: 5 };
    // 배후: (5,4)에서 공격 (진행방향 SW === 방어자 시선 SW)
    const backAtk = { ...baseAtk, x: 5, y: 4 };

    expect(getAttackAngleRelation(frontAtk.x, frontAtk.y, defender.x, defender.y, defender.isoFacing)).toBe('front');
    expect(getAttackAngleRelation(flankAtk.x, flankAtk.y, defender.x, defender.y, defender.isoFacing)).toBe('flank');
    expect(getAttackAngleRelation(backAtk.x, backAtk.y, defender.x, defender.y, defender.isoFacing)).toBe('back');

    const pFront = computeCombatPreview(frontAtk, defender, units, plainGrid, s.equippedTreasures, s.bonds);
    const pFlank = computeCombatPreview(flankAtk, defender, units, plainGrid, s.equippedTreasures, s.bonds);
    const pBack = computeCombatPreview(backAtk, defender, units, plainGrid, s.equippedTreasures, s.bonds);

    expect(pFlank.expectedDamage).toBeGreaterThan(pFront.expectedDamage);
    expect(pBack.expectedDamage).toBeGreaterThan(pFlank.expectedDamage);
    expect(pBack.canCounter).toBe(false);
    expect(pBack.expectedCounter).toBe(0);

    // 고지대(2 -> 0) 우위 보너스 검증
    const flatElev = plainGrid.map((r) => r.map(() => 0));
    const highElev = plainGrid.map((r) => r.map(() => 0));
    highElev[6][5] = 2;
    const pHigh = computeCombatPreview(frontAtk, defender, units, plainGrid, s.equippedTreasures, s.bonds, {
      elevationGrid: highElev,
    });
    const pFlat = computeCombatPreview(frontAtk, defender, units, plainGrid, s.equippedTreasures, s.bonds, {
      elevationGrid: flatElev,
    });
    expect(pHigh.expectedDamage).toBeGreaterThan(pFlat.expectedDamage);
  });

  it('실병력 · 행군 군량 차감 · 기아 패널티 · 실시간 EXP 레벨업이 정상 동작한다', () => {
    const s = createInitialGameState('han', 'koei');
    const units = initBattleUnits(CAMPAIGN_STAGES[0], 'han', 'koei', 55, s.equippedTreasures, 0, s.officerProgress);
    const foodOk = consumeTurnFood(1200, units);
    expect(foodOk.consumed).toBeGreaterThan(100);
    expect(foodOk.isStarving).toBe(false);

    const foodEmpty = consumeTurnFood(10, units);
    expect(foodEmpty.nextFood).toBe(0);
    expect(foodEmpty.isStarving).toBe(true);

    const ally = units.find((u) => u.side === 'ally')!;
    const lvRes = grantUnitExp({ ...ally, exp: 80 }, 40);
    expect(lvRes.leveledUp).toBe(true);
    expect(lvRes.updatedUnit.level).toBe(ally.level + 1);
    expect(lvRes.updatedUnit.exp).toBe(20);
    expect(lvRes.updatedUnit.maxHp).toBeGreaterThan(ally.maxHp);
  });

  it('인접 조건부 단기접전·회유 및 2인 인연 합체 오의 발동이 정상 작동한다', () => {
    let s = createInitialGameState('chu', 'koei');
    s = {
      ...s,
      bonds: addBondPoints(addBondPoints(s.bonds, 'yuji', 85), 'xiangyu', 85),
    };
    const stage = CAMPAIGN_STAGES[0];
    const units = initBattleUnits(stage, 'chu', 'koei', 55, s.equippedTreasures, 0, s.officerProgress);
    const xiangyu = { ...units.find((u) => u.officerId === 'xiangyu')!, x: 5, y: 5, spirit: 90 };
    const yuji = { ...units.find((u) => u.officerId === 'yuji')!, x: 6, y: 5, spirit: 70 };
    const farEnemy = { ...units.find((u) => u.side === 'enemy')!, x: 9, y: 5, boss: false, morale: 65 };
    const nearEnemy = { ...farEnemy, x: 5, y: 4 };

    expect(canTriggerAdjacentDuel(xiangyu, farEnemy)).toBe(false);
    expect(canTriggerAdjacentDuel(xiangyu, nearEnemy)).toBe(true);
    expect(canTriggerFieldPersuade(yuji, farEnemy, stage.diplomacyTargetId)).toBe(false);
    expect(canTriggerFieldPersuade(xiangyu, nearEnemy, stage.diplomacyTargetId)).toBe(true);

    const dualList = getAvailableDualSkills(xiangyu, [xiangyu, yuji, nearEnemy], s.bonds, s.swornDualIds);
    expect(dualList.length).toBeGreaterThanOrEqual(1);
    const dualRes = executeDualBondSkill(
      xiangyu,
      yuji,
      dualList[0].skill,
      nearEnemy.x,
      nearEnemy.y,
      [xiangyu, yuji, nearEnemy],
      stage.grid,
    );
    expect(dualRes.log).toContain('인연 합체 오의');
    expect(dualRes.nextUnits.find((u) => u.uid === nearEnemy.uid)!.hp).toBeLessThan(nearEnemy.hp);
  });

  it('BFS 이동·병과 상성·공격·책략(격려무 재행동)·오의·적 기습 AI 및 일기토/설전이 오류 없이 동작한다', () => {
    const s = createInitialGameState('han', 'koei');
    const units = initBattleUnits(CAMPAIGN_STAGES[0], 'han', 'koei', 55, s.equippedTreasures);
    const grid = CAMPAIGN_STAGES[0].grid;
    const reach = getReachableTiles(units[0], units, grid);
    expect(reach.length).toBeGreaterThan(1);
    expect(getClassMatchupMult('cavalry', 'spearman')).toBeGreaterThan(1);

    const ally = units.find((u) => u.side === 'ally')!;
    const enemy = units.find((u) => u.side === 'enemy')!;
    const atk = resolveBasicAttack(ally, enemy, units, grid, s.equippedTreasures, s.bonds, () => 0.1);
    expect(atk.damage).toBeGreaterThan(200);

    const cheer = applyStratagem(ally, { ...ally, hasActed: true, hasMoved: true }, 'cheer', grid, s.equippedTreasures);
    expect(cheer.updatedTarget.hasActed).toBe(false);
    expect(cheer.updatedTarget.hasMoved).toBe(false);

    const xufu = units.find((u) => u.officerId === 'xufu')!;
    const ult = executeUltimateSkill({ ...xufu, spirit: 100 }, enemy.x, enemy.y, units, grid);
    expect(ult.log).toContain('오의 발동');

    const ai = runEnemyTurnAll(units, grid, s.equippedTreasures, s.bonds, CAMPAIGN_STAGES[0].elevationGrid);
    expect(ai.nextUnits.length).toBe(units.length);

    let duel = initDuel('xiangyu', 'hanxin');
    for (let i = 0; i < 5 && !duel.finished; i++) {
      duel = stepDuelRound(duel, 'heavy', {}, 'guard', () => 0.5);
    }
    expect(duel.finished).toBe(true);
    let debate = initDebate('zhangliang', 'fanzeng', 'diplomacy', {}, () => 0.2);
    for (let i = 0; i < 5 && !debate.finished; i++) {
      debate = stepDebateRound(debate, 0, {}, () => 0.4);
    }
    expect(debate.finished).toBe(true);
  });
});

describe('《초한지 화영전》 삼국지 14(RTK14)급 전장 그래픽 에셋 · 영토 · 군도 검증', () => {
  it('14종 RTK14 맵 파노라마·심리스 텍스처·투명 랜드마크 WebP가 모두 public/assets/map 하위에 실존한다', () => {
    expect(ALL_MAP_ASSET_KEYS).toHaveLength(14);
    for (const key of ALL_MAP_ASSET_KEYS) {
      expect(assetExists(`./assets/map/${key}.webp`), `누락 RTK14 맵 에셋: ${key}`).toBe(true);
    }
  });

  it('외곽 확장 대륙 스커트 · 고대 군도 그래프 · 실시간 영토 도색이 정상 계산된다', () => {
    const s = createInitialGameState('han', 'koei');
    const stage = CAMPAIGN_STAGES[0];
    const elev = deriveElevationGrid(stage.grid);
    const units = initBattleUnits(stage, 'han', 'koei', 55, s.equippedTreasures, 0, s.officerProgress);

    const skirt = buildOuterSkirtTiles(stage.grid, elev, 2);
    expect(skirt.length).toBeGreaterThan(80);

    const roads = computeRoadGraph(stage.grid);
    expect(roads.length).toBeGreaterThan(3);

    const territory = computeRtk14Territory(stage.grid, units, 'han');
    expect(territory).toHaveLength(10);
    expect(territory[0]).toHaveLength(12);
    const flat = territory.flat();
    expect(flat.some((t) => t === 'han')).toBe(true);
    expect(flat.some((t) => t === 'chu')).toBe(true);
  });
});

describe('《초한지 화영전》 v2.2.0 내정 전면 개편 · 군략 · 편의 기능 검증', () => {
  it('내정·시설 고해상도 WebP 4종이 public/assets/domestic 하위에 실존한다', () => {
    for (const name of [
      'chohan_continent_map',
      'bg_barracks_drill',
      'bg_blacksmith_forge',
      'bg_prison_pavilion',
    ]) {
      expect(assetExists(`./assets/domestic/${name}.webp`), `누락 내정 에셋: ${name}`).toBe(true);
    }
  });

  it('상업·개간·민심 실효 보너스 및 상점 할인(70+ 5%, 90+ 10%)이 정확히 동작한다', () => {
    const s = createInitialGameState('han', 'koei');
    expect(getDiscountedPrice(200, s.domestic.commerce)).toBe(200);
    expect(getDiscountedPrice(200, 75)).toBe(190);
    expect(getDiscountedPrice(200, 95)).toBe(180);

    const highDom = { ...s.domestic, commerce: 92, agriculture: 85, order: 90, training: 75 };
    const b = computeDomesticBonuses(highDom);
    expect(b.shopDiscountPct).toBe(10);
    expect(b.marchingFoodSavePct).toBeGreaterThanOrEqual(12);
    expect(b.moraleBonus).toBeGreaterThan(8);
    expect(b.spiritBonus).toBe(10);
    expect(b.chapterTaxGold).toBeGreaterThan(350);
    expect(b.chapterHarvestFood).toBeGreaterThan(500);
    expect(b.chapterVolunteerTroops).toBeGreaterThan(900);
  });

  it('최적 담당관 추천·예상치 미리보기·회심 대성공(×1.45)·치안 의용병 지급이 동작한다', () => {
    const han = createInitialGameState('han', 'koei');
    const ranked = recommendDomesticOfficers(han, 'commerce');
    expect(ranked.length).toBe(han.recruitedIds.length);
    expect(ranked[0].officerId).toBe('xiaohe');

    const prev = previewDomesticCommand(han, 'commerce', 'xiaohe');
    const normal = executeDomesticCommand(han, 'commerce', 'xiaohe', () => 0.99);
    const great = executeDomesticCommand(han, 'commerce', 'xiaohe', () => 0.01);
    expect(normal.nextState.domestic.gold - han.domestic.gold).toBe(prev.goldGain);
    expect(great.nextState.domestic.gold - han.domestic.gold).toBe(Math.round(prev.goldGain * 1.45));
    expect(great.nextState.lastCouncilReport?.isGreatSuccess).toBe(true);

    const orderRes = executeDomesticCommand(han, 'order', 'lvzhi', () => 0.99);
    expect(orderRes.nextState.domestic.reserveTroops).toBeGreaterThan(han.domestic.reserveTroops);
  });

  it('원클릭 구매·장착, 진용 순서 교대, 자동 정예 편성, 군략 채택이 동작한다', () => {
    let s = createInitialGameState('han', 'story');
    const boughtEquipped = buyAndEquipBlacksmithItem(s, 'lvzhi', 'wpn_bronze_halberd');
    expect(boughtEquipped.nextState.officerProgress.lvzhi.equipment.weapon).toBe('wpn_bronze_halberd');
    expect(boughtEquipped.nextState.equipmentStock.wpn_bronze_halberd ?? 0).toBe(0);

    const beforeFirst = s.deployRoster[0];
    const beforeSecond = s.deployRoster[1];
    s = reorderDeployOfficer(boughtEquipped.nextState, beforeSecond, 'left').nextState;
    expect(s.deployRoster[0]).toBe(beforeSecond);
    expect(s.deployRoster[1]).toBe(beforeFirst);

    s = autoOptimizeDeployRoster(s, 7).nextState;
    expect(s.deployRoster).toHaveLength(7);
    expect(s.deployRoster[0]).toBe('liubang');

    s = setWarDoctrine(s, 'supply_guard').nextState;
    expect(s.warDoctrine).toBe('supply_guard');
  });

  it('전장 초기화와 군량 소비에 민심·개간·출진 군략 효과가 실제로 반영된다', () => {
    const s = createInitialGameState('han', 'koei');
    const stage = CAMPAIGN_STAGES[0];
    const baseUnits = initBattleUnits(stage, 'han', 'koei', 55, s.equippedTreasures, 0, s.officerProgress, s.deployRoster);
    const rushUnits = initBattleUnits(stage, 'han', 'koei', 55, s.equippedTreasures, 0, s.officerProgress, s.deployRoster, {
      order: 90,
      doctrine: 'vanguard_rush',
    });
    const heartUnits = initBattleUnits(stage, 'han', 'koei', 55, s.equippedTreasures, 0, s.officerProgress, s.deployRoster, {
      order: 90,
      doctrine: 'hearts_and_minds',
    });

    expect(rushUnits[0].spirit).toBeGreaterThan(baseUnits[0].spirit + 20);
    expect(heartUnits[0].morale).toBeGreaterThan(baseUnits[0].morale);
    expect(heartUnits[0].morale).toBe(Math.min(120, baseUnits[0].morale + 21));
    const baseEnemy = baseUnits.find((u) => u.side === 'enemy')!;
    const heartEnemy = heartUnits.find((u) => u.side === 'enemy')!;
    expect(heartEnemy.morale).toBeLessThan(baseEnemy.morale);

    const foodBase = consumeTurnFood(2000, baseUnits);
    const foodSaved = consumeTurnFood(2000, baseUnits, { agriculture: 90, doctrine: 'supply_guard' });
    expect(foodSaved.consumed).toBeLessThan(foodBase.consumed);
  });
});

describe('《초한지 화영전》 v2.3.0 튜토리얼 · 자동화 · 코드리뷰 버그 수정 검증', () => {
  it('군막 6단계 + 전장 5단계 튜토리얼 정의와 저장/완료/초기화가 Node·브라우저 환경에서 안전하게 동작한다', () => {
    expect(COUNCIL_TUTORIAL_STEPS).toHaveLength(6);
    expect(BATTLE_TUTORIAL_STEPS).toHaveLength(5);
    expect(COUNCIL_TUTORIAL_STEPS.every((s) => s.targetSelector && s.requiredCampTab)).toBe(true);
    expect(BATTLE_TUTORIAL_STEPS.every((s) => s.targetSelector && s.title.length > 0)).toBe(true);

    expect(loadTutorialState()).toEqual({ councilDone: false, battleDone: false });
    saveTutorialState({ councilDone: true, battleDone: false });
    markTutorialDone('council');
    resetTutorialState();
  });

  it('autoExecuteDomesticTurn이 남은 AP를 모두 집행하고 국력 지표를 상승시킨다', () => {
    const base = createInitialGameState('han', 'koei');
    const out = autoExecuteDomesticTurn(base, () => 0.99);
    expect(out.nextState.domestic.actionPoints).toBe(0);
    expect(out.message).toContain('자동 내정 위임 완료');
    const gained =
      out.nextState.domestic.commerce - base.domestic.commerce +
      out.nextState.domestic.agriculture - base.domestic.agriculture +
      out.nextState.domestic.order - base.domestic.order +
      out.nextState.domestic.reserveTroops - base.domestic.reserveTroops;
    expect(gained).toBeGreaterThan(0);
    expect(out.nextState.lastCouncilReport?.title).toContain('자동 내정');
  });

  it('autoEquipBestStock이 보유 재고 중 최고 성능 무기·갑옷·군마를 빈 슬롯에 자동 장착한다', () => {
    let s = createInitialGameState('han', 'story');
    s = {
      ...s,
      equipmentStock: {
        ...s.equipmentStock,
        wpn_bronze_halberd: 1,
        wpn_twin_swords: 1,
        arm_han_lamellar: 1,
        mnt_scout_pony: 1,
      },
      officerProgress: {
        ...s.officerProgress,
        lvzhi: {
          ...s.officerProgress.lvzhi,
          equipment: {},
        },
      },
    };
    const res = autoEquipBestStock(s, 'lvzhi');
    expect(res.message).toContain('자동 장착 완료');
    expect(res.nextState.officerProgress.lvzhi.equipment.weapon).toBe('wpn_twin_swords');
    expect(res.nextState.officerProgress.lvzhi.equipment.armor).toBe('arm_han_lamellar');
    expect(res.nextState.officerProgress.lvzhi.equipment.mount).toBe('mnt_scout_pony');
  });

  it('전장 0~6장 모두 stage.feat.maxTurns가 일관되게 정의되어 있다', () => {
    expect(TRAINING_STAGE.feat.maxTurns).toBe(6);
    for (const st of CAMPAIGN_STAGES) {
      expect(st.feat.maxTurns, `제${st.chapter}장 feat.maxTurns 누락`).toBeDefined();
      expect(st.feat.maxTurns!).toBeGreaterThanOrEqual(8);
      expect(st.feat.maxTurns!).toBeLessThanOrEqual(st.maxTurns);
    }
  });

  it('spawnTurnReinforcements가 이미 합류한 아군 중복 스폰을 막고 빈 타일에 예비 풀로 대체 배치한다', () => {
    const stageWithReinf = CAMPAIGN_STAGES.find((st) => (st.reinforcements?.length ?? 0) > 0)!;
    const reinf = stageWithReinf.reinforcements![0];
    const alreadyRecruited = reinf.spawns.map((sp) => sp.officerId);
    const currUnits = [
      {
        uid: 'blocker_1',
        officerId: 'liubang',
        side: 'ally' as const,
        x: reinf.spawns[0].x,
        y: reinf.spawns[0].y,
        hp: 4000,
        maxHp: 4000,
        mp: 40,
        maxMp: 40,
        morale: 100,
        spirit: 0,
        hasMoved: false,
        hasActed: false,
        statuses: {},
        facing: 'right' as const,
        isoFacing: 'NE' as const,
        level: 1,
        exp: 0,
        classTier: 1 as const,
        rankId: 'zahao' as const,
      },
    ];
    const spawned = spawnTurnReinforcements(stageWithReinf, reinf.turn, 'han', currUnits, alreadyRecruited);
    expect(spawned.length).toBe(reinf.spawns.length);
    for (const sp of spawned) {
      expect(alreadyRecruited).not.toContain(sp.officerId);
      expect(`${sp.x},${sp.y}`).not.toBe(`${currUnits[0].x},${currUnits[0].y}`);
    }
  });

  it('computeEnemyThreatTiles가 궁병 사거리(2)를 포함해 단순 이동 범위보다 넓게 계산한다', () => {
    const stage = CAMPAIGN_STAGES[0];
    const plainGrid = stage.grid.map((r) => r.map(() => 'plain' as const));
    const archerId = ALL_OFFICERS.find((o) => o.unitClass === 'archer')!.id;
    const enemyArcher = {
      uid: 'e_arch',
      officerId: archerId,
      side: 'enemy' as const,
      x: 6,
      y: 5,
      hp: 3000,
      maxHp: 3000,
      mp: 30,
      maxMp: 30,
      morale: 90,
      spirit: 0,
      hasMoved: false,
      hasActed: false,
      statuses: {},
      facing: 'left' as const,
      isoFacing: 'SW' as const,
      level: 1,
      exp: 0,
      classTier: 1 as const,
      rankId: 'zahao' as const,
    };
    const moveOnly = getReachableTiles(enemyArcher, [enemyArcher], plainGrid);
    const threat = computeEnemyThreatTiles([enemyArcher], plainGrid);
    expect(threat.size).toBeGreaterThan(moveOnly.length);
  });

  it('executeUltimateSkill이 시전자에게 EXP(+45 × 배율)를 정상 지급한다', () => {
    const s = createInitialGameState('han', 'koei');
    const units = initBattleUnits(CAMPAIGN_STAGES[0], 'han', 'koei', 55, s.equippedTreasures);
    const xufu = { ...units.find((u) => u.officerId === 'xufu')!, spirit: 100, exp: 0 };
    const enemy = units.find((u) => u.side === 'enemy')!;
    const out = executeUltimateSkill(xufu, enemy.x, enemy.y, units.map((u) => (u.uid === xufu.uid ? xufu : u)), CAMPAIGN_STAGES[0].grid, 1);
    const afterCaster = out.nextUnits.find((u) => u.uid === xufu.uid)!;
    expect(afterCaster.exp).toBe(45);
    expect(afterCaster.spirit).toBe(0);
    expect(afterCaster.hasActed).toBe(true);
  });

  it('일기토(initDuel/stepDuelRound)와 설전(initDebate/stepDebateRound)에 장비·강화(officerProgress)가 반영된다', () => {
    let s = createInitialGameState('han', 'story');
    s = buyAndEquipBlacksmithItem(s, 'hanxin', 'wpn_twin_swords').nextState;
    s = forgeOfficerEquipment(s, 'hanxin', 'weapon').nextState;

    const duelBase = initDuel('hanxin', 'xiangyu', {});
    const duelGeared = initDuel('hanxin', 'xiangyu', {}, s.officerProgress);
    expect(duelGeared.allyMaxHp).toBeGreaterThan(duelBase.allyMaxHp);

    const debateBase = initDebate('hanxin', 'fanzeng', 'diplomacy', {}, () => 0.3);
    const debateGeared = initDebate('hanxin', 'fanzeng', 'diplomacy', {}, () => 0.3, s.officerProgress);
    expect(debateGeared.allyMaxMental).toBeGreaterThan(debateBase.allyMaxMental);
  });

  it('책략 정의(STRATAGEMS) 중 격려무(cheer)는 아군 대상이며 MP 비용이 양수이다', () => {
    const cheer = STRATAGEMS.find((s) => s.id === 'cheer')!;
    expect(cheer.target).toBe('ally');
    expect(cheer.mpCost).toBeGreaterThan(0);
    expect(STRATAGEMS.every((s) => s.mpCost > 0 && s.range >= 1)).toBe(true);
  });

  it('autoEquipBestStock은 장착 중인 장비보다 약한 재고는 교체하지 않는다', () => {
    let s = createInitialGameState('han', 'story');
    s = buyAndEquipBlacksmithItem(s, 'lvzhi', 'wpn_twin_swords').nextState;
    s = {
      ...s,
      equipmentStock: { ...s.equipmentStock, wpn_bronze_halberd: 1 },
    };
    const res = autoEquipBestStock(s, 'lvzhi');
    expect(res.nextState.officerProgress.lvzhi.equipment.weapon).toBe('wpn_twin_swords');
  });
});

describe('《초한지 화영전》 v2.4.0 6대 고도화 검증', () => {
  it('settingsEngine이 볼륨·글자 배율을 안전하게 정규화·저장·초기화한다', () => {
    const saved = saveUserSettings({
      ...DEFAULT_USER_SETTINGS,
      bgmVolume: 145,
      sfxVolume: -20,
      fontScale: 'large',
      muted: true,
    });
    expect(saved.bgmVolume).toBe(100);
    expect(saved.sfxVolume).toBe(0);
    expect(saved.fontScale).toBe('large');
    expect(saved.muted).toBe(true);
    expect(loadUserSettings().fontScale).toBe('large');

    const reset = resetUserSettings();
    expect(reset).toEqual(DEFAULT_USER_SETTINGS);
  });

  it('audioEngine BGM·SFX 볼륨 setter가 0~1 범위로 클램프된다', () => {
    audioEngine.setBgmVolume(1.7);
    audioEngine.setSfxVolume(-0.4);
    expect(audioEngine.getBgmVolume()).toBe(1);
    expect(audioEngine.getSfxVolume()).toBe(0);
    audioEngine.setBgmVolume(0.7);
    audioEngine.setSfxVolume(0.8);
    expect(audioEngine.getBgmVolume()).toBeCloseTo(0.7);
    expect(audioEngine.getSfxVolume()).toBeCloseTo(0.8);
  });

  it('metaEngine이 캠페인 클리어·영입 무장·보물·등급을 영구 누적한다', () => {
    let s = createInitialGameState('han', 'koei');
    s = {
      ...s,
      clearedChapters: [{ chapter: 1, grade: 'A', turns: 7, featAchieved: true }],
    };
    let meta = createEmptyMetaProgression();
    meta = syncMetaFromGameState(meta, s);
    expect(meta.unlockedOfficerIds.length).toBeGreaterThanOrEqual(s.recruitedIds.length);
    expect(meta.bestGrades[1]).toBe('A');

    s = {
      ...s,
      clearedChapters: [{ chapter: 1, grade: 'S', turns: 5, featAchieved: true }],
    };
    meta = recordCampaignClear(meta, s);
    expect(meta.clearCount).toBe(1);
    expect(meta.clearedFactions).toContain('han');
    expect(meta.bestGrades[1]).toBe('S');
  });

  it('computeCodexCompletionBonuses가 20인/여걸24/40인 단계별 특전과 IF 결말 해금을 산출한다', () => {
    const empty = createEmptyMetaProgression();
    expect(computeCodexCompletionBonuses(empty).allStatBonus).toBe(0);
    expect(computeCodexCompletionBonuses(empty).ifEndingUnlocked).toBe(false);

    const twentyIds = ALL_OFFICERS.slice(0, 20).map((o) => o.id);
    const tier20 = computeCodexCompletionBonuses({ ...empty, unlockedOfficerIds: twentyIds });
    expect(tier20.tier20).toBe(true);
    expect(tier20.allStatBonus).toBe(2);

    const heroineIds = ALL_OFFICERS.filter((o) => o.gender === 'female').map((o) => o.id);
    const allHero = computeCodexCompletionBonuses({ ...empty, unlockedOfficerIds: heroineIds });
    expect(allHero.allHeroines).toBe(true);
    expect(allHero.ldrChaBonus).toBe(3);
    expect(allHero.ifEndingUnlocked).toBe(true);

    const all40Ids = ALL_OFFICERS.map((o) => o.id);
    const full = computeCodexCompletionBonuses({ ...empty, unlockedOfficerIds: all40Ids });
    expect(full.all40).toBe(true);
    expect(full.allStatBonus).toBe(5);
    expect(full.reserveBonus).toBe(1500);
  });

  it('applyNewGamePlusToState가 명보물·인연 Lv.2·초기 자원을 신규 회차에 계승한다', () => {
    const base = createInitialGameState('chu', 'koei');
    const treasureId = TREASURES[0].id;
    const meta = {
      ...createEmptyMetaProgression(),
      clearCount: 1,
      clearedFactions: ['han' as const],
      unlockedOfficerIds: ALL_OFFICERS.slice(0, 22).map((o) => o.id),
      unlockedTreasureIds: [treasureId],
      maxBondLevels: { yuji: 3 as const },
    };
    const ng = applyNewGamePlusToState(base, meta);
    expect(ng.ngPlusCycle).toBe(2);
    expect(ng.ownedTreasureIds).toContain(treasureId);
    expect(ng.bonds.yuji?.level).toBeGreaterThanOrEqual(2);
    expect(ng.domestic.gold).toBe(base.domestic.gold + 1000);
    expect(ng.domestic.food).toBe(base.domestic.food + 800);
    expect(ng.domestic.reserveTroops).toBe(base.domestic.reserveTroops + 1500);
    expect(ng.consumables.promotion_seal).toBe((base.consumables.promotion_seal ?? 0) + 2);
    expect(ng.codexStatBonus).toBe(2);
  });

  it('GARRISON_DEFS 4개 거점과 진영별 명칭이 모두 올바르게 정의되어 있다', () => {
    expect(GARRISON_DEFS).toHaveLength(4);
    expect(GARRISON_DEFS.map((g) => g.unlockChapter)).toEqual([1, 2, 3, 4]);
    for (const def of GARRISON_DEFS) {
      expect(getGarrisonName(def.id, 'han').length).toBeGreaterThan(2);
      expect(getGarrisonName(def.id, 'chu').length).toBeGreaterThan(2);
    }
  });

  it('assignGarrisonCommander가 출진 중 무장 및 미개방 장 배정을 거부하고 비출진 무장은 배정한다', () => {
    let s = createInitialGameState('han', 'koei');
    s = { ...s, recruitedIds: Array.from(new Set([...s.recruitedIds, 'boji', 'baqinger'])) };
    const deployedId = s.deployRoster[0];

    const rejectDeployed = assignGarrisonCommander(s, 'rear_granary', deployedId);
    expect(rejectDeployed.nextState.garrisonAssignments?.rear_granary).toBeUndefined();
    expect(rejectDeployed.message).toContain('출진');

    const rejectLocked = assignGarrisonCommander(s, 'capital_market', 'baqinger');
    expect(rejectLocked.nextState.garrisonAssignments?.capital_market).toBeUndefined();
    expect(rejectLocked.message).toContain('제2장');

    const ok = assignGarrisonCommander(s, 'rear_granary', 'boji');
    expect(ok.nextState.garrisonAssignments?.rear_granary).toBe('boji');
  });

  it('toggleDeployOfficer로 후방 태수를 출진 편입하면 방면군 배정이 자동 해제된다', () => {
    let s = createInitialGameState('han', 'koei');
    s = {
      ...s,
      deployRoster: s.deployRoster.slice(0, 5),
      recruitedIds: Array.from(new Set([...s.recruitedIds, 'boji'])),
    };
    s = assignGarrisonCommander(s, 'rear_granary', 'boji').nextState;
    expect(s.garrisonAssignments?.rear_granary).toBe('boji');

    s = toggleDeployOfficer(s, 'boji', 7).nextState;
    expect(s.deployRoster).toContain('boji');
    expect(s.garrisonAssignments?.rear_granary).toBeUndefined();
  });

  it('autoAssignGarrisons·computeGarrisonEffects·상점 할인 최대 20% 클램프가 정상 동작한다', () => {
    let s = createInitialGameState('han', 'koei');
    s = {
      ...s,
      chapter: 4,
      deployRoster: s.deployRoster.slice(0, 4),
      recruitedIds: Array.from(new Set([...s.recruitedIds, 'boji', 'baqinger', 'guanying', 'pengyue'])),
    };
    const out = autoAssignGarrisons(s);
    const fx = computeGarrisonEffects(out.nextState);
    expect(fx.assignedOfficerIds.length).toBe(4);
    expect(fx.extraHarvestFood).toBeGreaterThan(200);
    expect(fx.extraTaxGold).toBeGreaterThan(150);
    expect(fx.extraVolunteerTroops).toBeGreaterThan(800);
    expect(fx.extraShopDiscountPct).toBe(5);
    expect(fx.extraFoodSavePct).toBe(6);
    expect(fx.enemyMoraleDrain).toBe(6);
    expect(fx.bonusConsumables).toContain('herb_pack');

    expect(getDiscountedPrice(200, 95, 5)).toBe(170);
    expect(getDiscountedPrice(200, 95, 20)).toBe(160);
  });

  it('grantOfficerProgressExp가 100 EXP 초과 시 레벨업과 최대 병력 갱신을 처리한다', () => {
    const s = createInitialGameState('han', 'koei');
    const oid = s.recruitedIds[0];
    const base = { ...s.officerProgress[oid], level: 1, exp: 80 };
    const next = grantOfficerProgressExp(base, oid, 65, s.domestic.training);
    expect(next.level).toBe(2);
    expect(next.exp).toBe(45);
    expect(next.maxTroops).toBeGreaterThanOrEqual(base.maxTroops);
  });

  it('난이도별 AI 프로파일(getAiTacticalProfile)과 방어 시선 정렬(chooseBestDefensiveFacing)이 차등 동작한다', () => {
    const story = getAiTacticalProfile('story');
    const koei = getAiTacticalProfile('koei');
    const hegemon = getAiTacticalProfile('hegemon');
    expect(hegemon.backBonus).toBeGreaterThan(koei.backBonus);
    expect(koei.backBonus).toBeGreaterThan(story.backBonus);
    expect(hegemon.smartFacing).toBe(true);
    expect(story.allowFreezeHeal).toBe(false);

    const facing = chooseBestDefensiveFacing(
      { x: 5, y: 5, isoFacing: 'SW' },
      [{ x: 7, y: 5, hp: 3000 }],
    );
    expect(facing).toBe('SE');
  });

  it('난세 패왕(hegemon) AI는 배후 공격 타일이 사거리 내이면 배후 기습을 선택한다', () => {
    const plainGrid = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 'plain' as const));
    const ally = {
      uid: 'a_front',
      officerId: 'liubang',
      side: 'ally' as const,
      x: 4,
      y: 4,
      hp: 4000,
      maxHp: 4000,
      mp: 40,
      maxMp: 40,
      morale: 100,
      spirit: 0,
      hasMoved: false,
      hasActed: false,
      statuses: {},
      facing: 'right' as const,
      isoFacing: 'SE' as const, // 등 뒤는 (-1, 0) => (3, 4) 쪽 (NW 방향이 배후)
      level: 1,
      exp: 0,
      classTier: 1 as const,
      rankId: 'zahao' as const,
    };
    const enemy = {
      uid: 'e_cav',
      officerId: 'xiangyu',
      side: 'enemy' as const,
      x: 4,
      y: 3,
      hp: 4200,
      maxHp: 4200,
      mp: 40,
      maxMp: 40,
      morale: 100,
      spirit: 0,
      hasMoved: false,
      hasActed: false,
      statuses: {},
      facing: 'left' as const,
      isoFacing: 'SW' as const,
      level: 1,
      exp: 0,
      classTier: 1 as const,
      rankId: 'zahao' as const,
    };
    const res = runEnemyTurnAll([ally, enemy], plainGrid, {}, {}, undefined, 'hegemon');
    const afterEnemy = res.nextUnits.find((u) => u.uid === 'e_cav')!;
    const angle = getAttackAngleRelation(afterEnemy.x, afterEnemy.y, ally.x, ally.y, ally.isoFacing);
    expect(angle).toBe('back');
  });

  it('실습형 3합 교습전(chapter: -1)이 고정 2아군 투지 100% 및 보물·병참고와 함께 초기화된다', () => {
    const s = createInitialGameState('han', 'koei');
    const stage = getStageByChapter(-1);
    expect(stage.chapter).toBe(-1);
    expect(stage.title).toBe(TUTORIAL_SKIRMISH_STAGE.title);
    expect(stage.isTutorialSkirmish).toBe(true);
    expect((stage.chests ?? []).length).toBeGreaterThanOrEqual(1);
    expect(stage.grid.flat().includes('depot')).toBe(true);

    const units = initBattleUnits(stage, 'han', 'koei', 55, s.equippedTreasures);
    const allies = units.filter((u) => u.side === 'ally');
    expect(allies).toHaveLength(2);
    expect(allies.every((u) => u.spirit === 100)).toBe(true);
  });

  it('battleCheckpointEngine의 되감기 횟수·스냅샷 보관·복구·저장/삭제가 정확히 동작한다', () => {
    expect(getInitialRewindCharges('story')).toBe(5);
    expect(getInitialRewindCharges('koei')).toBe(3);
    expect(getInitialRewindCharges('hegemon')).toBe(2);

    const baseSnap = (turn: number): BattleTurnSnapshot => ({
      turn,
      units: [],
      grid: [['plain']],
      battleFood: 1000 - turn * 50,
      foodSpent: turn * 50,
      foodLooted: 0,
      goldLooted: 0,
      lootedChestIds: [],
      lootedDepotKeys: [],
      lootedConsumables: [],
      lootedEquipmentIds: [],
      capturedOfficerIds: [],
      logs: [`턴 ${turn}`],
    });

    let hist: BattleTurnSnapshot[] = [];
    for (let t = 1; t <= 7; t++) hist = pushTurnSnapshot(hist, baseSnap(t), 5);
    expect(hist).toHaveLength(5);
    expect(hist[0].turn).toBe(3);

    const sameTurn = rewindToSnapshot(hist, 7, true);
    expect(sameTurn.target?.turn).toBe(7);

    const prevTurn = rewindToSnapshot(hist, 7, false);
    expect(prevTurn.target?.turn).toBe(6);

    saveBattleCheckpoint({
      stageChapter: 2,
      faction: 'chu',
      rewindsLeft: 3,
      current: baseSnap(4),
      history: hist,
      savedAt: '12:00:00',
    });
    expect(loadBattleCheckpoint()?.stageChapter).toBe(2);
    clearBattleCheckpoint();
    expect(loadBattleCheckpoint()).toBeNull();
  });
});

describe('《초한지 화영전》 v2.5.0 실음원 BGM/SFX · 비디오 컷신 · 40인 전원 오의 검증', () => {
  const pubDir = path.resolve(process.cwd(), 'public/assets');

  it('실음원 BGM 5곡(>100KB)과 SFX 14종(>2KB) 총 19개 MP3 파일이 public/assets/audio에 실존한다', () => {
    const bgms = ['bgm_title', 'bgm_council', 'bgm_battle', 'bgm_duel', 'bgm_bond'];
    for (const name of bgms) {
      const p = path.join(pubDir, 'audio', `${name}.mp3`);
      expect(fs.existsSync(p), `누락 BGM: ${name}.mp3`).toBe(true);
      expect(fs.statSync(p).size).toBeGreaterThan(100 * 1024);
    }
    const sfxs = [
      'sfx_click', 'sfx_tab', 'sfx_coin', 'sfx_anvil', 'sfx_fanfare', 'sfx_drum',
      'sfx_cutin_female', 'sfx_cutin_hero', 'sfx_sword', 'sfx_crit',
      'sfx_fire', 'sfx_ice', 'sfx_heal', 'sfx_charm',
    ];
    for (const name of sfxs) {
      const p = path.join(pubDir, 'audio', `${name}.mp3`);
      expect(fs.existsSync(p), `누락 SFX: ${name}.mp3`).toBe(true);
      expect(fs.statSync(p).size).toBeGreaterThan(2 * 1024);
    }
  });

  it('시네마틱 컷신 MP4 6종이 public/assets/cutscenes에 실존하며 유효한 MP4 시그니처(ftyp)를 갖는다', () => {
    const videos = [
      'cutscene_plum.mp4',
      'cutscene_crimson_fire.mp4',
      'cutscene_frost_jade.mp4',
      'cutscene_azure_blade.mp4',
      'cutscene_hegemon_gold.mp4',
      'cutscene_dual_bond.mp4',
    ];
    for (const file of videos) {
      const p = path.join(pubDir, 'cutscenes', file);
      expect(fs.existsSync(p), `누락 MP4: ${file}`).toBe(true);
      const stat = fs.statSync(p);
      expect(stat.size).toBeGreaterThan(25 * 1024);
      const buf = fs.readFileSync(p);
      expect(buf.subarray(4, 8).toString('ascii')).toBe('ftyp');
    }
  });

  it('ALL_OFFICERS 40인 전원(여성 24인 + 남성 16인)이 고유 오의(ultimate)를 100% 보유한다', () => {
    expect(ALL_OFFICERS).toHaveLength(40);
    for (const off of ALL_OFFICERS) {
      expect(off.ultimate, `${off.id}(${off.name}) 오의 누락`).toBeDefined();
      expect(off.ultimate!.name.length).toBeGreaterThan(2);
      expect(off.ultimate!.cutinLine.length).toBeGreaterThan(5);
    }
  });

  it('audioEngine 전 BGM 모드 전환, 임시 BGM push/pop 복귀 및 14종 SFX 호출이 예외 없이 동작한다', () => {
    audioEngine.startBgm('title');
    expect(audioEngine.getCurrentMode()).toBe('title');
    audioEngine.pushTemporaryBgm('duel');
    expect(audioEngine.getCurrentMode()).toBe('duel');
    audioEngine.popTemporaryBgm('battle');
    expect(audioEngine.getCurrentMode()).toBe('title');
    audioEngine.stopBgm();
    expect(audioEngine.getCurrentMode()).toBe('none');

    expect(() => {
      audioEngine.playSfx('cutin_female');
      audioEngine.playSfx('anvil');
      audioEngine.playSfx('fanfare');
      audioEngine.playCutinSfx(true, 'plum');
    }).not.toThrow();
  });

  it('settingsEngine cutsceneScope 정규화·저장 및 shouldPlayCutscene 분기가 정확히 동작한다', async () => {
    const { shouldPlayCutscene } = await import('../src/engine/settingsEngine');
    const saved = saveUserSettings({ ...DEFAULT_USER_SETTINGS, cutsceneScope: 'ultimate_only' });
    expect(saved.cutsceneScope).toBe('ultimate_only');
    expect(loadUserSettings().cutsceneScope).toBe('ultimate_only');

    expect(shouldPlayCutscene('stratagem', 'all')).toBe(true);
    expect(shouldPlayCutscene('critical', 'all')).toBe(true);
    expect(shouldPlayCutscene('stratagem', 'ultimate_only')).toBe(false);
    expect(shouldPlayCutscene('duel_arcane', 'ultimate_only')).toBe(true);
    expect(shouldPlayCutscene('duel_arcane', 'minimal')).toBe(false);
    expect(shouldPlayCutscene('dual', 'minimal')).toBe(true);

    resetUserSettings();
  });

  it('실습형 3합 교습전 고정 2아군에 여성 여걸(우희·허부)이 포함되며 좌표가 겹치지 않는다', () => {
    const chuStage = TUTORIAL_SKIRMISH_STAGE;
    expect(chuStage.chuAllies.some((a) => OFFICER_MAP[a.officerId]?.gender === 'female')).toBe(true);
    expect(chuStage.hanAllies.some((a) => OFFICER_MAP[a.officerId]?.gender === 'female')).toBe(true);

    const dChu = Math.abs(chuStage.chuAllies[0].x - chuStage.chuAllies[1].x) + Math.abs(chuStage.chuAllies[0].y - chuStage.chuAllies[1].y);
    const dHan = Math.abs(chuStage.hanAllies[0].x - chuStage.hanAllies[1].x) + Math.abs(chuStage.hanAllies[0].y - chuStage.hanAllies[1].y);
    expect(dChu).toBeGreaterThanOrEqual(2);
    expect(dHan).toBeGreaterThanOrEqual(2);
  });

  it('resolveCutsceneVideoUrl이 속성 및 합체 오의별로 올바른 상대 MP4 경로를 반환한다', async () => {
    const { resolveCutsceneVideoUrl } = await import('../src/components/SpecialCutinOverlay');
    expect(resolveCutsceneVideoUrl('plum', 'ultimate')).toBe('./assets/cutscenes/cutscene_plum.mp4');
    expect(resolveCutsceneVideoUrl('crimson_fire', 'stratagem')).toBe('./assets/cutscenes/cutscene_crimson_fire.mp4');
    expect(resolveCutsceneVideoUrl('frost_jade', 'ultimate')).toBe('./assets/cutscenes/cutscene_frost_jade.mp4');
    expect(resolveCutsceneVideoUrl('plum', 'dual')).toBe('./assets/cutscenes/cutscene_dual_bond.mp4');
    expect(resolveCutsceneVideoUrl('plum', 'ultimate', './assets/cutscenes/custom.mp4')).toBe('./assets/cutscenes/custom.mp4');
  });
});

describe('v2.6.0 타일별 행군 경로 · 적 순차 플래너 · 카메라 추적 · 메달리온 히트테스트 · 명패 분산 검증', () => {
  it('findMovePath가 하천 장애물을 우회하고 모든 연속 좌표의 맨해튼 거리가 1이다', () => {
    const grid = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 'plain' as const));
    // 중앙을 가로막는 하천 (x=2, y=1..4) -> y=0으로 우회해야 함
    (grid as string[][])[1][2] = 'river';
    (grid as string[][])[2][2] = 'river';
    (grid as string[][])[3][2] = 'river';

    const unit = initBattleUnits(TUTORIAL_SKIRMISH_STAGE, 'chu', 'koei', 50, {}, 0)[0];
    const testUnit = { ...unit, x: 1, y: 1 };
    const path = findMovePath(testUnit, 3, 1, [testUnit], grid);

    expect(path[0]).toEqual({ x: 1, y: 1 });
    expect(path[path.length - 1]).toEqual({ x: 3, y: 1 });
    expect(path.length).toBeGreaterThanOrEqual(5); // 직선(3칸)이 아니라 (1,0)->(2,0)->(3,0) 우회
    for (let i = 1; i < path.length; i++) {
      const dist = Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y);
      expect(dist).toBe(1);
      expect(grid[path[i].y][path[i].x]).not.toBe('river');
    }
  });

  it('planEnemyTurnSteps가 스텝별 BFS 경로와 스냅샷을 제공하고 runEnemyTurnAll과 완전히 동일한 결과를 낸다', () => {
    const stage = CAMPAIGN_STAGES[0];
    const elev = stage.elevationGrid ?? deriveElevationGrid(stage.grid);
    const units = initBattleUnits(stage, 'chu', 'koei', 60, {}, 0);

    const planned = planEnemyTurnSteps(units, stage.grid, {}, {}, elev, 'koei', () => 0.42);
    const direct = runEnemyTurnAll(units, stage.grid, {}, {}, elev, 'koei', () => 0.42);

    expect(planned.steps.length).toBeGreaterThan(0);
    expect(planned.nextUnits).toEqual(direct.nextUnits);
    expect(planned.nextGrid).toEqual(direct.nextGrid);
    expect(planned.logs).toEqual(direct.logs);

    for (const step of planned.steps) {
      expect(step.path[0]).toEqual({ x: step.fromX, y: step.fromY });
      expect(step.path[step.path.length - 1]).toEqual({ x: step.toX, y: step.toY });
      for (let i = 1; i < step.path.length; i++) {
        const d = Math.abs(step.path[i].x - step.path[i - 1].x) + Math.abs(step.path[i].y - step.path[i - 1].y);
        expect(d).toBe(1);
      }
      expect(step.unitsAfterStep.length).toBe(units.length);
    }
  });

  it('computeCameraPanForGrid가 임의 좌표(고지대 포함)를 캔버스 정중앙에 정확히 정렬한다', () => {
    const canvasW = 390;
    const canvasH = 480;
    const zoom = 0.68;
    const samples: Array<[number, number, number]> = [
      [0, 8, 2],
      [5, 4, 1],
      [11, 1, 0],
    ];
    for (const [gx, gy, elev] of samples) {
      const pan = computeCameraPanForGrid(gx, gy, elev, zoom, 12, 10);
      const pos = gridToIsoScreen(gx, gy, elev, { panX: pan.panX, panY: pan.panY, zoom }, canvasW, canvasH, 12, 10);
      expect(Math.abs(pos.x - canvasW / 2)).toBeLessThan(0.5);
      expect(Math.abs(pos.y - canvasH / 2)).toBeLessThan(0.5);
    }
  });

  it('hitTestBattlefield가 바닥 마름모 위쪽 초상 메달리온 탭 시 뒤 타일이 아닌 해당 유닛을 반환한다', () => {
    const stage = CAMPAIGN_STAGES[0];
    const elev = stage.elevationGrid ?? deriveElevationGrid(stage.grid);
    const units = initBattleUnits(stage, 'chu', 'koei', 60, {}, 0);
    const target = units.find((u) => u.side === 'enemy')!;
    const cam = { panX: 0, panY: 0, zoom: 0.68 };
    const unitPt = gridToIsoScreen(target.x, target.y, elev[target.y]?.[target.x] ?? 0, cam, 390, 480, 12, 10);

    // 초상 메달리온 정중앙(cy - 23 * zoom)을 탭
    const hit = hitTestBattlefield(unitPt.x, unitPt.y - 23 * cam.zoom, units, cam, 390, 480, 12, 10, elev);
    expect(hit.unit?.uid).toBe(target.uid);
    expect(hit.tile).toEqual({ x: target.x, y: target.y });
  });

  it('deoverlapNameplates가 동일 좌표에 밀집한 부대 이름표 박스 겹침을 완전히 해소한다', () => {
    const items = [0, 1, 2, 3, 4].map((idx) => ({
      uid: `u_${idx}`,
      x: 200,
      y: 220 + idx * 4,
      w: 64,
      h: 16,
      priority: idx === 0 ? 90 : 30,
    }));
    const placed = deoverlapNameplates(items);
    expect(placed).toHaveLength(5);

    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const overlapX = Math.abs(a.drawX - b.drawX) < (a.w + b.w) / 2;
        const overlapY = !(a.drawY + a.h <= b.drawY || b.drawY + b.h <= a.drawY);
        expect(overlapX && overlapY).toBe(false);
      }
    }
  });

  it('getRangeDiamondTiles가 경계 내 맨해튼 사거리 마름모 타일을 정확히 반환한다', () => {
    const range2 = getRangeDiamondTiles(0, 0, 1, 2, 12, 10);
    expect(range2.has('0,0')).toBe(false);
    expect(range2.has('1,0')).toBe(true);
    expect(range2.has('0,2')).toBe(true);
    expect(range2.has('1,1')).toBe(true);
    expect(range2.has('2,1')).toBe(false);
    expect(range2.size).toBe(5);
  });
});
