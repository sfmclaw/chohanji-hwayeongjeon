import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN_STAGES } from '../src/data/campaigns';
import { getBondDialogueForOfficer } from '../src/data/dialogues';
import { ALL_OFFICERS, OFFICER_MAP } from '../src/data/officers';
import { TREASURES } from '../src/data/treasures';
import {
  addBondPoints,
  createInitialGameState,
  equipTreasure,
  executeDomesticCommand,
  getBondAssistRate,
  getEffectiveStats,
} from '../src/engine/domesticEngine';
import { initDebate, initDuel, stepDebateRound, stepDuelRound } from '../src/engine/duelAndDebateEngine';
import {
  applyStratagem,
  executeUltimateSkill,
  getClassMatchupMult,
  getReachableTiles,
  initBattleUnits,
  resolveBasicAttack,
  runEnemyTurnAll,
} from '../src/engine/tacticalEngine';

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
});

describe('코에이 내정 · 보물 · 인연 엔진 검증', () => {
  it('초기 진영 로스터(서초 14인 / 한 17인) 및 내정 명령·보물 장착이 정상 동작한다', () => {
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
  });

  it('인연 등급 Lv.1~4 승급 및 합심 추격 확률, 범용 대화가 정상 작동한다', () => {
    const s = createInitialGameState('chu');
    const upgraded = addBondPoints(s.bonds, 'yuji', 80);
    expect(upgraded.yuji.level).toBe(4);
    expect(getBondAssistRate(4)).toBeCloseTo(0.4);
    const dlg = getBondDialogueForOfficer('baqinger', 1);
    expect(dlg.choices.length).toBeGreaterThanOrEqual(3);
  });
});

describe('코에이 전술 격자 · 일기토 · 설전 · 6장 캠페인 검증', () => {
  it('6장 캠페인 모두 12x10 격자이며 모든 배치 무장이 OFFICER_MAP에 실존한다', () => {
    expect(CAMPAIGN_STAGES).toHaveLength(6);
    for (const st of CAMPAIGN_STAGES) {
      expect(st.grid).toHaveLength(10);
      expect(st.grid[0]).toHaveLength(12);
      const ids = [
        ...st.chuAllies.map((a) => a.officerId),
        ...st.chuEnemies.map((e) => e.officerId),
        ...st.hanAllies.map((a) => a.officerId),
        ...st.hanEnemies.map((e) => e.officerId),
        st.diplomacyTargetId,
      ];
      for (const id of ids) {
        expect(OFFICER_MAP[id], `제${st.chapter}장 알 수 없는 무장 ID: ${id}`).toBeDefined();
      }
    }
  });

  it('BFS 이동·병과 상성·공격·책략(격려무 재행동)·오의·적 AI가 오류 없이 동작한다', () => {
    const s = createInitialGameState('han', 'koei');
    const units = initBattleUnits(CAMPAIGN_STAGES[0], 'han', 'koei', 55, s.equippedTreasures);
    const grid = CAMPAIGN_STAGES[0].grid;
    const reach = getReachableTiles(units[0], units, grid);
    expect(reach.length).toBeGreaterThan(1);
    expect(getClassMatchupMult('cavalry', 'spearman')).toBeGreaterThan(1);

    const ally = units.find((u) => u.side === 'ally')!;
    const enemy = units.find((u) => u.side === 'enemy')!;
    const atk = resolveBasicAttack(ally, enemy, units, grid, s.equippedTreasures, s.bonds, () => 0.1);
    expect(atk.damage).toBeGreaterThan(0);

    const cheer = applyStratagem(ally, { ...ally, hasActed: true, hasMoved: true }, 'cheer', grid, s.equippedTreasures);
    expect(cheer.updatedTarget.hasActed).toBe(false);
    expect(cheer.updatedTarget.hasMoved).toBe(false);

    const xufu = units.find((u) => u.officerId === 'xufu')!;
    const ult = executeUltimateSkill({ ...xufu, spirit: 100 }, enemy.x, enemy.y, units, grid);
    expect(ult.log).toContain('오의 발동');

    const ai = runEnemyTurnAll(units, grid, s.equippedTreasures, s.bonds);
    expect(ai.nextUnits.length).toBe(units.length);
  });

  it('일기토 5합 및 설전 3상성+특수패가 승패를 정상 판정한다', () => {
    let duel = initDuel('xiangyu', 'hanxin');
    for (let i = 0; i < 5 && !duel.finished; i++) {
      duel = stepDuelRound(duel, 'heavy', {}, 'guard', () => 0.5);
    }
    expect(duel.finished).toBe(true);
    expect(['ally', 'enemy', 'draw']).toContain(duel.winner);

    let debate = initDebate('zhangliang', 'fanzeng', 'diplomacy', {}, () => 0.2);
    for (let i = 0; i < 5 && !debate.finished; i++) {
      debate = stepDebateRound(debate, 0, {}, () => 0.4);
    }
    expect(debate.finished).toBe(true);
    expect(['ally', 'enemy', 'draw']).toContain(debate.winner);
  });
});
