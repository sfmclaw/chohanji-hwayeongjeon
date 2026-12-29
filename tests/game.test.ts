import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN_STAGES, deriveElevationGrid, getStageByChapter, TRAINING_STAGE } from '../src/data/campaigns';
import { getBondDialogueForOfficer } from '../src/data/dialogues';
import { ALL_OFFICERS, OFFICER_MAP } from '../src/data/officers';
import {
  BLACKSMITH_ITEMS,
  CLASS_PROMOTION_TREE,
  CONSUMABLE_DEFS,
  COURT_RANKS,
  DUAL_BOND_SKILLS,
} from '../src/data/progression';
import { TREASURES } from '../src/data/treasures';
import {
  addBondPoints,
  autoEquipBestStock,
  autoExecuteDomesticTurn,
  autoOptimizeDeployRoster,
  buyAndEquipBlacksmithItem,
  buyConsumable,
  buyEquipment,
  computeDomesticBonuses,
  createInitialGameState,
  equipBlacksmithItem,
  equipTreasure,
  executeDomesticCommand,
  forgeOfficerEquipment,
  getBondAssistRate,
  getDiscountedPrice,
  getEffectiveStats,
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
import { migrateLoadedGameState } from '../src/engine/saveEngine';
import {
  applyStratagem,
  canTriggerAdjacentDuel,
  canTriggerFieldPersuade,
  computeCombatPreview,
  computeEnemyThreatTiles,
  consumeTurnFood,
  executeDualBondSkill,
  executeUltimateSkill,
  getAttackAngleRelation,
  getAvailableDualSkills,
  getClassMatchupMult,
  getReachableTiles,
  grantUnitExp,
  initBattleUnits,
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
import { gridToIsoScreen, isoScreenToGrid } from '../src/renderer/isometricRenderer';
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


