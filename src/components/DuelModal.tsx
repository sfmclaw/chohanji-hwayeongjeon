import React, { useEffect, useState } from 'react';
import { Swords } from 'lucide-react';
import { OFFICER_MAP } from '../data/officers';
import { audioEngine } from '../engine/audioEngine';
import { DUEL_CMD_LABEL, initDuel, stepDuelRound } from '../engine/duelAndDebateEngine';
import { shouldPlayCutscene, type CutsceneScopeId } from '../engine/settingsEngine';
import type { DuelCommand, DuelState, OfficerProgress } from '../types/game';
import { FullBodyStage } from './FullBodyStage';
import { SpecialCutinOverlay } from './SpecialCutinOverlay';

interface DuelModalProps {
  allyId: string;
  enemyId: string;
  equippedTreasures: Record<string, string>;
  officerProgress?: Record<string, OfficerProgress>;
  cutsceneScope?: CutsceneScopeId;
  onFinish: (result: 'ally' | 'enemy' | 'draw') => void;
}

const DUEL_CMD_SUB: Record<DuelCommand, string> = {
  heavy: '방어 제압 · 고피해',
  guard: '견제 반격 · 피해 경감',
  feint: '강공 역습 · 투지+25',
  arcane: '투지50 소모 · 필살기',
};

export const DuelModal: React.FC<DuelModalProps> = ({
  allyId,
  enemyId,
  equippedTreasures,
  officerProgress = {},
  cutsceneScope = 'all',
  onFinish,
}) => {
  const [duel, setDuel] = useState<DuelState>(() =>
    initDuel(allyId, enemyId, equippedTreasures, officerProgress),
  );
  const [pendingArcane, setPendingArcane] = useState<boolean>(false);
  const ally = OFFICER_MAP[allyId];
  const enemy = OFFICER_MAP[enemyId];

  useEffect(() => {
    audioEngine.pushTemporaryBgm('duel');
    return () => {
      audioEngine.popTemporaryBgm('battle');
    };
  }, []);

  const executeRound = (cmd: DuelCommand) => {
    const next = stepDuelRound(duel, cmd, equippedTreasures, undefined, Math.random, officerProgress);
    setDuel(next);
    if (next.finished) {
      audioEngine.playSfx(next.winner === 'ally' ? 'fanfare' : 'drum');
    }
  };

  const handleCmd = (cmd: DuelCommand) => {
    if (cmd === 'arcane' && duel.allySpirit >= 50 && shouldPlayCutscene('duel_arcane', cutsceneScope)) {
      setPendingArcane(true);
      return;
    }
    audioEngine.playSfx(cmd === 'arcane' ? 'crit' : 'sword');
    executeRound(cmd);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="단기접전 일기토">
      <div className="modal-shell koei-frame" style={{ maxWidth: 1080 }}>
        <div className="modal-header">
          <h2><Swords size={18} /> 일기토(單騎接戰) · 제 {duel.round} / {duel.maxRounds} 합</h2>
          <span style={{ fontSize: '0.8rem', color: '#c9a050' }}>강공 &gt; 방어 &gt; 견제 &gt; 강공</span>
        </div>

        <div className="versus-guide-banner">
          ⚔ 승리 시 적 부대 즉시 격파 + 비군주 적장 <strong>100% 생포!</strong> (강화 무기·레벨 능력치 반영)
        </div>

        <div
          className="versus-stage"
          style={{ backgroundImage: `url('./assets/bg/duel_arena.webp')` }}
        >
          <div className="versus-tint" />

          <div className="versus-hud">
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-serif)', fontSize: '0.9rem' }}>
                <strong>{ally.name} (무력 {ally.stats.war})</strong>
                <span>{duel.allyHp}/{duel.allyMaxHp} · 투지 {duel.allySpirit}</span>
              </div>
              <div className="versus-bar-track">
                <div className="versus-bar-fill-ally" style={{ width: `${(duel.allyHp / duel.allyMaxHp) * 100}%` }} />
              </div>
            </div>
            <span className="seal-stamp" style={{ fontSize: '1rem', padding: '4px 10px' }}>對</span>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: 'var(--font-serif)', fontSize: '0.9rem' }}>
                <span>{duel.enemyHp}/{duel.enemyMaxHp}</span>
                <strong>{enemy.name} (무력 {enemy.stats.war})</strong>
              </div>
              <div className="versus-bar-track">
                <div className="versus-bar-fill-enemy" style={{ width: `${(duel.enemyHp / duel.enemyMaxHp) * 100}%` }} />
              </div>
            </div>
          </div>

          <div className="versus-fighters">
            <div className="versus-fighter-slot">
              <FullBodyStage officer={ally} hideMist />
            </div>
            <div className="versus-fighter-slot">
              <FullBodyStage officer={enemy} mirrored hideMist />
            </div>
          </div>

          <div className="versus-console">
            <div className="battle-log-box" style={{ marginTop: 0, marginBottom: 10, maxHeight: 96 }}>
              {duel.log.slice(-4).map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </div>
            {!duel.finished ? (
              <div className="duel-cmd-grid">
                {(['heavy', 'guard', 'feint', 'arcane'] as DuelCommand[]).map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    className={`btn-koei duel-cmd-btn ${cmd === 'arcane' ? 'btn-koei-primary' : ''}`}
                    disabled={cmd === 'arcane' && duel.allySpirit < 50}
                    onClick={() => handleCmd(cmd)}
                  >
                    <strong>{DUEL_CMD_LABEL[cmd]}</strong>
                    <small>{DUEL_CMD_SUB[cmd]}</small>
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn-koei btn-koei-primary"
                  onClick={() => onFinish(duel.winner ?? 'draw')}
                >
                  결투 결과 반영 ({duel.winner === 'ally' ? '승리!' : duel.winner === 'enemy' ? '패배' : '무승부'})
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {pendingArcane && (
        <SpecialCutinOverlay
          kind="duel_arcane"
          officer={ally}
          title={`${ally.name} · 필살 비기`}
          hanja="秘技無雙"
          line={ally.ultimate?.cutinLine ?? ally.lines.duelStart}
          element={ally.ultimate?.element ?? (ally.gender === 'female' ? 'plum' : 'azure_blade')}
          onComplete={() => {
            setPendingArcane(false);
            executeRound('arcane');
          }}
        />
      )}
    </div>
  );
};
