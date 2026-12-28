import React, { useMemo, useState } from 'react';
import { Swords, Flame, Sparkles, Undo2, SkipForward, MessageSquareQuote, Flag } from 'lucide-react';
import { getStageByChapter } from '../data/campaigns';
import { OFFICER_MAP, UNIT_CLASS_LABELS } from '../data/officers';
import { audioEngine } from '../engine/audioEngine';
import {
  applyStratagem,
  executeUltimateSkill,
  getAttackableTargets,
  getReachableTiles,
  initBattleUnits,
  processTurnStartEffects,
  resolveBasicAttack,
  runEnemyTurnAll,
  STRATAGEMS,
  TERRAIN_META,
  type StratagemId,
} from '../engine/tacticalEngine';
import type { GameState, Officer, TacticalUnit, TerrainType } from '../types/game';
import { DebateModal } from './DebateModal';
import { DuelModal } from './DuelModal';
import { FullBodyStage } from './FullBodyStage';
import { UltimateCutinOverlay } from './UltimateCutinOverlay';

interface TacticalBoardViewProps {
  state: GameState;
  onBattleEnd: (victory: boolean, turns: number, featAchieved: boolean) => void;
  onRetreatToCouncil: () => void;
}

const STATUS_KO: Record<string, string> = {
  frozen: '빙',
  confused: '혼',
  burning: '화',
  rallied: '고',
  weakened: '약',
};

export const TacticalBoardView: React.FC<TacticalBoardViewProps> = ({
  state,
  onBattleEnd,
  onRetreatToCouncil,
}) => {
  const stage = getStageByChapter(state.chapter);
  const introScript = state.faction === 'chu' ? stage.introChu : stage.introHan;
  const outroScript = state.faction === 'chu' ? stage.outroChu : stage.outroHan;

  const [phase, setPhase] = useState<'intro' | 'playing' | 'outro' | 'defeat'>('intro');
  const [introIdx, setIntroIdx] = useState(0);
  const [outroIdx, setOutroIdx] = useState(0);

  const [turn, setTurn] = useState(1);
  const [grid, setGrid] = useState<TerrainType[][]>(() => stage.grid.map((r) => [...r]));
  const [units, setUnits] = useState<TacticalUnit[]>(() =>
    initBattleUnits(
      stage,
      state.faction,
      state.difficulty,
      state.domestic.training,
      state.equippedTreasures,
      state.enemyMoralePenaltyNext,
    ),
  );
  const [logs, setLogs] = useState<string[]>([`${stage.title} 개전! 아군 부대를 선택해 이동·공격·책략을 내리세요.`]);
  const [selectedUid, setSelectedUid] = useState<string | null>(() => null);
  const [actionMode, setActionMode] = useState<'move' | 'attack' | 'stratagem' | 'ultimate'>('move');
  const [activeStratagem, setActiveStratagem] = useState<StratagemId>('fire');
  const [undoSnap, setUndoSnap] = useState<{ uid: string; x: number; y: number } | null>(null);

  const [cutinOfficer, setCutinOfficer] = useState<{ officer: Officer; targetX: number; targetY: number; casterUid: string } | null>(null);
  const [activeDuel, setActiveDuel] = useState<[string, string] | null>(null);
  const [duelUsed, setDuelUsed] = useState(false);
  const [activeDebate, setActiveDebate] = useState<[string, string] | null>(null);
  const [debateUsed, setDebateUsed] = useState(false);

  const pushLog = (msg: string) => setLogs((prev) => [msg, ...prev].slice(0, 24));

  const selectedUnit = useMemo(() => units.find((u) => u.uid === selectedUid) ?? null, [units, selectedUid]);
  const selectedOfficer = selectedUnit ? OFFICER_MAP[selectedUnit.officerId] : OFFICER_MAP[state.faction === 'chu' ? 'yuji' : 'lvzhi'];

  const reachableKeys = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || selectedUnit.hasMoved || actionMode !== 'move') {
      return new Set<string>();
    }
    return new Set(getReachableTiles(selectedUnit, units, grid).map((p) => `${p.x},${p.y}`));
  }, [selectedUnit, units, grid, actionMode]);

  const attackableUids = useMemo(() => {
    if (!selectedUnit || selectedUnit.side !== 'ally' || selectedUnit.hasActed) return new Set<string>();
    if (actionMode === 'attack') {
      return new Set(getAttackableTargets(selectedUnit, units).map((u) => u.uid));
    }
    if (actionMode === 'stratagem') {
      const def = STRATAGEMS.find((s) => s.id === activeStratagem)!;
      return new Set(
        units
          .filter((u) => {
            if (u.hp <= 0) return false;
            const d = Math.abs(u.x - selectedUnit.x) + Math.abs(u.y - selectedUnit.y);
            if (d > def.range) return false;
            return def.target === 'enemy' ? u.side === 'enemy' : u.side === 'ally';
          })
          .map((u) => u.uid),
      );
    }
    if (actionMode === 'ultimate' && selectedOfficer?.ultimate && selectedUnit.spirit >= 100) {
      return new Set(
        units
          .filter((u) => u.hp > 0 && Math.abs(u.x - selectedUnit.x) + Math.abs(u.y - selectedUnit.y) <= selectedOfficer.ultimate!.range)
          .map((u) => u.uid),
      );
    }
    return new Set<string>();
  }, [selectedUnit, units, actionMode, activeStratagem, selectedOfficer]);

  const checkBattleState = (nextUnits: TacticalUnit[], nextTurn: number) => {
    const aliveAllies = nextUnits.filter((u) => u.side === 'ally' && u.hp > 0);
    const aliveEnemies = nextUnits.filter((u) => u.side === 'enemy' && u.hp > 0);
    const bossUidPrefix = 'enemy_0_';
    const bossDead = !nextUnits.some((u) => u.uid.startsWith(bossUidPrefix) && u.hp > 0);

    if (aliveEnemies.length === 0 || bossDead) {
      audioEngine.playSfx('drum');
      setPhase('outro');
      setOutroIdx(0);
      return true;
    }
    if (aliveAllies.length === 0 || nextTurn > stage.maxTurns) {
      setPhase('defeat');
      return true;
    }
    return false;
  };

  const handleCellClick = (x: number, y: number) => {
    if (phase !== 'playing') return;
    const occupant = units.find((u) => u.hp > 0 && u.x === x && u.y === y);

    // 1) 공격 / 책략 / 오의 대상 클릭
    if (selectedUnit && occupant && attackableUids.has(occupant.uid)) {
      if (actionMode === 'attack') {
        audioEngine.playSfx('sword');
        const res = resolveBasicAttack(
          selectedUnit,
          occupant,
          units,
          grid,
          state.equippedTreasures,
          state.bonds,
        );
        const nextUnits = units.map((u) => {
          if (u.uid === occupant.uid) return { ...u, hp: Math.max(0, u.hp - res.damage) };
          if (u.uid === selectedUnit.uid) {
            return {
              ...u,
              hp: Math.max(0, u.hp - res.counterDamage),
              hasActed: true,
              hasMoved: true,
              spirit: Math.min(100, u.spirit + 25),
            };
          }
          return u;
        });
        setUnits(nextUnits);
        setUndoSnap(null);
        setActionMode('move');
        pushLog(res.summary);
        checkBattleState(nextUnits, turn);
        return;
      }

      if (actionMode === 'stratagem') {
        const def = STRATAGEMS.find((s) => s.id === activeStratagem)!;
        if (selectedUnit.mp < def.mpCost) {
          pushLog('기력(MP)이 부족합니다.');
          return;
        }
        audioEngine.playSfx(activeStratagem === 'fire' ? 'fire' : activeStratagem === 'freeze' ? 'ice' : 'heal');
        const res = applyStratagem(selectedUnit, occupant, activeStratagem, grid, state.equippedTreasures);
        const nextUnits = units.map((u) => {
          if (u.uid === occupant.uid) return res.updatedTarget;
          if (u.uid === selectedUnit.uid) {
            return {
              ...u,
              mp: u.mp - res.mpCost,
              hasActed: true,
              hasMoved: true,
              spirit: Math.min(100, u.spirit + 22),
            };
          }
          return u;
        });
        setGrid(res.nextGrid);
        setUnits(nextUnits);
        setUndoSnap(null);
        setActionMode('move');
        pushLog(res.log);
        checkBattleState(nextUnits, turn);
        return;
      }

      if (actionMode === 'ultimate' && selectedOfficer.ultimate) {
        audioEngine.playSfx('drum');
        setCutinOfficer({
          officer: selectedOfficer,
          targetX: x,
          targetY: y,
          casterUid: selectedUnit.uid,
        });
        return;
      }
    }

    // 2) 빈 칸으로 이동
    if (selectedUnit && !occupant && actionMode === 'move' && reachableKeys.has(`${x},${y}`)) {
      audioEngine.playSfx('click');
      setUndoSnap({ uid: selectedUnit.uid, x: selectedUnit.x, y: selectedUnit.y });
      setUnits((prev) =>
        prev.map((u) => (u.uid === selectedUnit.uid ? { ...u, x, y, hasMoved: true } : u)),
      );
      setActionMode('attack');
      pushLog(`${OFFICER_MAP[selectedUnit.officerId].name}이(가) (${x + 1}, ${y + 1}) ${TERRAIN_META[grid[y][x]].name}으로 이동.`);
      return;
    }

    // 3) 다른 유닛 선택
    if (occupant) {
      audioEngine.playSfx('click');
      setSelectedUid(occupant.uid);
      setActionMode(occupant.side === 'ally' && !occupant.hasMoved ? 'move' : 'attack');
    }
  };

  const handleCutinFinish = () => {
    if (!cutinOfficer) return;
    const caster = units.find((u) => u.uid === cutinOfficer.casterUid);
    const { targetX, targetY } = cutinOfficer;
    setCutinOfficer(null);
    if (!caster) return;
    const res = executeUltimateSkill(caster, targetX, targetY, units, grid);
    setUnits(res.nextUnits);
    setGrid(res.nextGrid);
    setActionMode('move');
    setUndoSnap(null);
    pushLog(res.log);
    checkBattleState(res.nextUnits, turn);
  };

  const handleUndoMove = () => {
    if (!undoSnap) return;
    setUnits((prev) =>
      prev.map((u) =>
        u.uid === undoSnap.uid ? { ...u, x: undoSnap.x, y: undoSnap.y, hasMoved: false } : u,
      ),
    );
    setActionMode('move');
    setUndoSnap(null);
    pushLog('이동을 취소했습니다.');
  };

  const handleEndTurn = () => {
    audioEngine.playSfx('drum');
    setUndoSnap(null);
    const enemyStart = processTurnStartEffects(units, 'enemy', grid);
    const aiRes = runEnemyTurnAll(enemyStart.nextUnits, grid, state.equippedTreasures, state.bonds);
    const allyStart = processTurnStartEffects(aiRes.nextUnits, 'ally', aiRes.nextGrid);
    const nextTurn = turn + 1;
    setUnits(allyStart.nextUnits);
    setGrid(aiRes.nextGrid);
    setTurn(nextTurn);
    setLogs((prev) => [...allyStart.logs, ...aiRes.logs, `--- 제${nextTurn}턴 개시 ---`, ...prev].slice(0, 28));
    checkBattleState(allyStart.nextUnits, nextTurn);
  };

  const duelPair = state.faction === 'chu' ? stage.duelPairChu : stage.duelPairHan;
  const debatePair = state.faction === 'chu' ? stage.debatePairChu : stage.debatePairHan;

  return (
    <main className="battle-layout">
      {/* 좌측 12x10 격자 전장 */}
      <section className="koei-frame battle-board-wrap">
        <div className="battle-hud-strip">
          <strong style={{ fontFamily: 'var(--font-serif)', color: '#ebd08c', fontSize: '0.96rem' }}>
            {stage.title} · 제 {turn} / {stage.maxTurns} 턴
          </strong>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {duelPair && !duelUsed && (
              <button
                type="button"
                className="btn-koei btn-koei-sm btn-koei-primary"
                onClick={() => setActiveDuel(duelPair)}
              >
                <Swords size={13} /> 일기토 신청
              </button>
            )}
            {debatePair && !debateUsed && (
              <button
                type="button"
                className="btn-koei btn-koei-sm btn-koei-jade"
                onClick={() => setActiveDebate(debatePair)}
              >
                <MessageSquareQuote size={13} /> 전장 설전
              </button>
            )}
            <button type="button" className="btn-koei btn-koei-sm" onClick={handleEndTurn}>
              <SkipForward size={13} /> 턴 종료
            </button>
            <button type="button" className="btn-koei btn-koei-sm" onClick={onRetreatToCouncil}>
              <Flag size={13} /> 회군
            </button>
          </div>
        </div>

        <div className="mobile-scroll-hint">
          ↔ 전장을 좌우로 밀어 전체 지형 확인 · 타일 터치로 이동/공격
        </div>
        <div className="tactical-grid">
          {grid.map((row, y) =>
            row.map((terrain, x) => {
              const occ = units.find((u) => u.hp > 0 && u.x === x && u.y === y);
              const isReach = reachableKeys.has(`${x},${y}`);
              const isAtk = occ ? attackableUids.has(occ.uid) : false;
              const isSel = occ ? occ.uid === selectedUid : false;
              return (
                <div
                  key={`${x}_${y}`}
                  className={`tactical-cell terrain-${terrain} ${isReach ? 'reachable' : ''} ${isAtk ? 'attackable' : ''} ${isSel ? 'selected-cell' : ''}`}
                  onClick={() => handleCellClick(x, y)}
                  title={`(${x + 1},${y + 1}) ${TERRAIN_META[terrain].name} 방어 +${TERRAIN_META[terrain].defBonus}%`}
                >
                  <span className="terrain-glyph">{TERRAIN_META[terrain].glyph}</span>
                  {occ && (
                    <div
                      className={`unit-token ${occ.side} ${occ.hasActed ? 'done' : ''}`}
                    >
                      <img src={OFFICER_MAP[occ.officerId].bustUrl} alt={OFFICER_MAP[occ.officerId].name} />
                      <div className="unit-hp-bar">
                        <div
                          className={occ.side === 'ally' ? 'unit-hp-fill-ally' : 'unit-hp-fill-enemy'}
                          style={{ width: `${(occ.hp / occ.maxHp) * 100}%` }}
                        />
                      </div>
                      {Object.keys(occ.statuses).length > 0 && (
                        <span className="unit-status-badge">
                          {STATUS_KO[Object.keys(occ.statuses)[0]] ?? '!' }
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            }),
          )}
        </div>

        <div style={{ marginTop: 8, fontSize: '0.76rem', color: '#c2b296', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <span>승리: {stage.victoryDesc}</span>
          <span>특무: {stage.feat.title} ({stage.feat.description})</span>
        </div>

        <div className="battle-log-box">
          {logs.slice(0, 8).map((l, i) => (
            <div key={i}>• {l}</div>
          ))}
        </div>
      </section>

      {/* 우측 전신 지휘관 전술 패널 */}
      <aside className="koei-frame battle-commander-panel">
        <div className="commander-portrait-box">
          <FullBodyStage officer={selectedOfficer} />
        </div>
        <div className="commander-controls">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.12rem', color: '#fff3d1' }}>
              {selectedOfficer.name}
            </strong>
            <span className={`faction-badge faction-${selectedUnit?.side === 'enemy' ? 'chu' : state.faction}`}>
              {UNIT_CLASS_LABELS[selectedOfficer.unitClass]}
            </span>
          </div>
          {selectedUnit ? (
            <>
              <div style={{ fontSize: '0.8rem', color: '#d8c8aa', display: 'flex', justifyContent: 'space-between' }}>
                <span>병력 {selectedUnit.hp}/{selectedUnit.maxHp}</span>
                <span>기력 {selectedUnit.mp}/{selectedUnit.maxMp}</span>
                <span>투지 {selectedUnit.spirit}</span>
              </div>
              <div style={{ fontSize: '0.76rem', color: '#c2b296' }}>
                특기: {selectedOfficer.traitName} · 사기 {selectedUnit.morale}
              </div>

              {selectedUnit.side === 'ally' && (
                <>
                  <div className="battle-cmd-grid">
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${actionMode === 'move' ? 'btn-koei-jade' : ''}`}
                      disabled={selectedUnit.hasMoved}
                      onClick={() => setActionMode('move')}
                    >
                      이동
                    </button>
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${actionMode === 'attack' ? 'btn-koei-primary' : ''}`}
                      disabled={selectedUnit.hasActed}
                      onClick={() => setActionMode('attack')}
                    >
                      <Swords size={13} /> 공격
                    </button>
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${actionMode === 'stratagem' ? 'btn-koei-jade' : ''}`}
                      disabled={selectedUnit.hasActed}
                      onClick={() => setActionMode('stratagem')}
                    >
                      <Flame size={13} /> 책략
                    </button>
                    <button
                      type="button"
                      className={`btn-koei btn-koei-sm ${actionMode === 'ultimate' ? 'btn-koei-primary' : ''}`}
                      disabled={!selectedOfficer.ultimate || selectedUnit.spirit < 100 || selectedUnit.hasActed}
                      onClick={() => setActionMode('ultimate')}
                    >
                      <Sparkles size={13} /> 오의
                    </button>
                  </div>

                  {actionMode === 'stratagem' && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {STRATAGEMS.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          className={`filter-chip ${activeStratagem === st.id ? 'active' : ''}`}
                          onClick={() => setActiveStratagem(st.id)}
                          title={st.description}
                        >
                          {st.name}({st.mpCost})
                        </button>
                      ))}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn-koei btn-koei-sm"
                      style={{ flex: 1 }}
                      disabled={!undoSnap}
                      onClick={handleUndoMove}
                    >
                      <Undo2 size={13} /> 이동 취소
                    </button>
                    <button
                      type="button"
                      className="btn-koei btn-koei-sm"
                      style={{ flex: 1 }}
                      disabled={selectedUnit.hasActed}
                      onClick={() => {
                        setUnits((prev) =>
                          prev.map((u) => (u.uid === selectedUnit.uid ? { ...u, hasActed: true, hasMoved: true, spirit: Math.min(100, u.spirit + 15) } : u)),
                        );
                        setUndoSnap(null);
                      }}
                    >
                      대기(투지+15)
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            <p style={{ fontSize: '0.82rem', color: '#c2b296', margin: 0 }}>
              좌측 전장의 아군 부대를 클릭하여 이동, 공격, 책략, 전신 오의를 지휘하십시오.
            </p>
          )}
        </div>
      </aside>

      {/* 개전 회화 오버레이 */}
      {phase === 'intro' && (
        <div className="modal-backdrop">
          <div className="modal-shell koei-frame" style={{ maxWidth: 880 }}>
            <div className="dialogue-stage" style={{ minHeight: 460, backgroundImage: `url('./assets/bg/duel_arena.webp')` }}>
              <div className="dialogue-character-layer">
                <div style={{ width: 'min(52vw, 390px)', height: '100%' }}>
                  <FullBodyStage officer={OFFICER_MAP[introScript[introIdx].speakerId]} hideMist />
                </div>
              </div>
              <div className="dialogue-box">
                <div className="dialogue-speaker">
                  <span className="seal-stamp">開戰</span>
                  {OFFICER_MAP[introScript[introIdx].speakerId].name}
                </div>
                <p className="dialogue-text">“{introScript[introIdx].text}”</p>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    id="btn-intro-next"
                    type="button"
                    className="btn-koei btn-koei-primary"
                    onClick={() => {
                      if (introIdx + 1 < introScript.length) setIntroIdx(introIdx + 1);
                      else setPhase('playing');
                    }}
                  >
                    {introIdx + 1 < introScript.length ? '다음 대사' : '전투 개시!'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 종전 회화 및 결산 오버레이 */}
      {phase === 'outro' && (
        <div className="modal-backdrop">
          <div className="modal-shell koei-frame" style={{ maxWidth: 880 }}>
            <div className="dialogue-stage" style={{ minHeight: 460, backgroundImage: `url('./assets/bg/council_hall.webp')` }}>
              <div className="dialogue-character-layer">
                <div style={{ width: 'min(52vw, 390px)', height: '100%' }}>
                  <FullBodyStage officer={OFFICER_MAP[outroScript[outroIdx].speakerId]} hideMist />
                </div>
              </div>
              <div className="dialogue-box">
                <div className="dialogue-speaker">
                  <span className="seal-stamp">勝戰</span>
                  {OFFICER_MAP[outroScript[outroIdx].speakerId].name}
                </div>
                <p className="dialogue-text">“{outroScript[outroIdx].text}”</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#ebd08c', fontSize: '0.86rem' }}>
                    {turn <= 8 ? `특무 달성! (${stage.feat.title})` : `클리어 턴: ${turn}턴`}
                  </span>
                  <button
                    type="button"
                    className="btn-koei btn-koei-primary"
                    onClick={() => {
                      if (outroIdx + 1 < outroScript.length) setOutroIdx(outroIdx + 1);
                      else onBattleEnd(true, turn, turn <= 9);
                    }}
                  >
                    {outroIdx + 1 < outroScript.length ? '다음' : '결산 및 다음 전역으로'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 패배 오버레이 */}
      {phase === 'defeat' && (
        <div className="modal-backdrop">
          <div className="modal-shell koei-frame" style={{ maxWidth: 520, padding: 28, textAlign: 'center' }}>
            <h2 style={{ fontFamily: 'var(--font-serif)', color: '#e67867', margin: '0 0 12px' }}>전열이 붕괴되었습니다</h2>
            <p style={{ color: '#d5c4a1' }}>정청으로 회군하여 내정과 병력을 재정비한 뒤 다시 도전하십시오.</p>
            <button type="button" className="btn-koei btn-koei-primary" onClick={onRetreatToCouncil}>
              정청으로 회군
            </button>
          </div>
        </div>
      )}

      {/* 오의 컷인 */}
      {cutinOfficer && (
        <UltimateCutinOverlay officer={cutinOfficer.officer} onComplete={handleCutinFinish} />
      )}

      {/* 일기토 모달 */}
      {activeDuel && (
        <DuelModal
          allyId={activeDuel[0]}
          enemyId={activeDuel[1]}
          equippedTreasures={state.equippedTreasures}
          onFinish={(res) => {
            const enemyId = activeDuel[1];
            setActiveDuel(null);
            setDuelUsed(true);
            if (res === 'ally') {
              setUnits((prev) =>
                prev.map((u) =>
                  u.officerId === enemyId && u.side === 'enemy'
                    ? { ...u, hp: Math.max(10, Math.round(u.hp * 0.5)), morale: Math.max(30, u.morale - 25) }
                    : u,
                ),
              );
              pushLog(`일기토 승리! ${OFFICER_MAP[enemyId].name} 부대의 병력과 사기가 반감되었습니다!`);
            } else {
              pushLog('일기토가 종료되어 본진으로 복귀했습니다.');
            }
          }}
        />
      )}

      {/* 전장 설전 모달 */}
      {activeDebate && (
        <DebateModal
          allyId={activeDebate[0]}
          enemyId={activeDebate[1]}
          purpose="battle"
          equippedTreasures={state.equippedTreasures}
          onFinish={(res) => {
            const enemyId = activeDebate[1];
            setActiveDebate(null);
            setDebateUsed(true);
            if (res === 'ally') {
              setUnits((prev) =>
                prev.map((u) =>
                  u.side === 'enemy' && u.officerId === enemyId
                    ? { ...u, statuses: { ...u.statuses, confused: 2 }, morale: Math.max(25, u.morale - 22) }
                    : u,
                ),
              );
              pushLog(`전장 설전 승리! ${OFFICER_MAP[enemyId].name} 부대가 큰 혼란에 빠졌습니다!`);
            } else {
              pushLog('설전을 마치고 전열로 복귀했습니다.');
            }
          }}
        />
      )}
    </main>
  );
};
