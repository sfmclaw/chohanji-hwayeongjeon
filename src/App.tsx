import React, { useEffect, useState } from 'react';
import { BookOpen, Save, Volume2, VolumeX, Home } from 'lucide-react';
import { getStageByChapter } from './data/campaigns';
import { OFFICER_MAP } from './data/officers';
import { audioEngine } from './engine/audioEngine';
import {
  addBondPoints,
  createInitialGameState,
  equipTreasure,
  executeDomesticCommand,
  type DomesticCommandId,
} from './engine/domesticEngine';
import { hasAnySave, saveGame } from './engine/saveEngine';
import type { DialogueChoice, DifficultyId, GameState, PlayableFactionId } from './types/game';
import { BondDialogueModal } from './components/BondDialogueModal';
import { CouncilView } from './components/CouncilView';
import { DebateModal } from './components/DebateModal';
import { EndingGalleryModal } from './components/EndingGalleryModal';
import { OfficerCodexModal } from './components/OfficerCodexModal';
import { SaveSlotModal } from './components/SaveSlotModal';
import { TacticalBoardView } from './components/TacticalBoardView';
import { TitleScreen } from './components/TitleScreen';
import { TreasureModal } from './components/TreasureModal';

export const App: React.FC = () => {
  const [selectedFaction, setSelectedFaction] = useState<PlayableFactionId>('han');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>('koei');
  const [gameState, setGameState] = useState<GameState | null>(null);

  const [codexOpen, setCodexOpen] = useState(false);
  const [codexInitialId, setCodexInitialId] = useState<string>('yuji');
  const [saveOpen, setSaveOpen] = useState(false);
  const [treasureOpen, setTreasureOpen] = useState(false);
  const [bondOfficerId, setBondOfficerId] = useState<string | null>(null);
  const [diploDebateOpen, setDiploDebateOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [saveExists, setSaveExists] = useState(() => hasAnySave());

  useEffect(() => {
    if (!gameState) {
      audioEngine.stopBgm();
      return;
    }
    if (gameState.phase === 'battle') audioEngine.startBgm('battle');
    else if (gameState.phase === 'council') audioEngine.startBgm('council');
  }, [gameState?.phase]);

  const startNewCampaign = () => {
    audioEngine.playSfx('drum');
    const init = createInitialGameState(selectedFaction, selectedDifficulty);
    saveGame('auto', init);
    setSaveExists(true);
    setGameState(init);
  };

  const handleRunDomestic = (cmd: DomesticCommandId, officerId: string) => {
    if (!gameState) return;
    audioEngine.playSfx('click');
    const { nextState } = executeDomesticCommand(gameState, cmd, officerId);
    saveGame('auto', nextState);
    setGameState(nextState);
  };

  const handleBondComplete = (choice: DialogueChoice) => {
    if (!gameState || !bondOfficerId) return;
    audioEngine.playSfx('heal');
    const nextBonds = addBondPoints(gameState.bonds, bondOfficerId, choice.bondDelta);
    const offName = OFFICER_MAP[bondOfficerId]?.name ?? bondOfficerId;
    const nextState: GameState = {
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
      ].slice(0, 12),
    };
    saveGame('auto', nextState);
    setBondOfficerId(null);
    setGameState(nextState);
  };

  const handleDiplomacyFinish = (res: 'ally' | 'enemy' | 'draw') => {
    if (!gameState) return;
    setDiploDebateOpen(false);
    const stage = getStageByChapter(gameState.chapter);
    const targetId = stage.diplomacyTargetId;
    const targetOff = OFFICER_MAP[targetId];
    let nextRecruited = [...gameState.recruitedIds];
    const nextOwnedTreasures = [...gameState.ownedTreasureIds];
    const nextEquipped = { ...gameState.equippedTreasures };
    let moralePenalty = gameState.enemyMoralePenaltyNext;
    let msg = '';

    if (res === 'ally') {
      if (!nextRecruited.includes(targetId)) {
        nextRecruited.push(targetId);
        msg = `외교 설전 완승! ${targetOff.name}이(가) 천하의 명분에 감복하여 휘하에 합류했습니다!`;
        if (targetOff.treasureId && !nextOwnedTreasures.includes(targetOff.treasureId)) {
          nextOwnedTreasures.push(targetOff.treasureId);
          nextEquipped[targetId] = targetOff.treasureId;
        }
      } else {
        moralePenalty += 15;
        msg = `외교 설전 완승! 적 전선의 사기가 크게 흔들려 다음 전역 적 사기 -15!`;
      }
    } else {
      msg = `외교 교섭이 결렬되어 ${targetOff.name}을(를) 설득하지 못했습니다.`;
    }

    const nextState: GameState = {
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
      tacticalLog: [msg, ...gameState.tacticalLog].slice(0, 12),
    };
    saveGame('auto', nextState);
    setGameState(nextState);
  };

  const handleBattleEnd = (victory: boolean, turns: number, featAchieved: boolean) => {
    if (!gameState || !victory) return;
    const stage = getStageByChapter(gameState.chapter);
    const grade: 'S' | 'A' | 'B' = turns <= 7 ? 'S' : turns <= 10 ? 'A' : 'B';
    const nextOwned = [...gameState.ownedTreasureIds];
    if (featAchieved && stage.feat.rewardTreasureId && !nextOwned.includes(stage.feat.rewardTreasureId)) {
      nextOwned.push(stage.feat.rewardTreasureId);
    }

    // 장 클리어 시 스토리 합류 여걸 추가 (파청아·팽월·영포 등)
    const nextRecruited = [...gameState.recruitedIds];
    if (gameState.chapter === 2 && !nextRecruited.includes('baqinger')) nextRecruited.push('baqinger');
    if (gameState.chapter === 4 && !nextRecruited.includes('pengyue')) nextRecruited.push('pengyue');
    if (gameState.chapter === 5 && !nextRecruited.includes('yingbu')) nextRecruited.push('yingbu');

    const cleared = [...gameState.clearedChapters, { chapter: gameState.chapter, grade, turns, featAchieved }];
    const isFinal = gameState.chapter >= 6;
    const nextState: GameState = {
      ...gameState,
      phase: isFinal ? 'ending' : 'council',
      chapter: isFinal ? 6 : gameState.chapter + 1,
      recruitedIds: nextRecruited,
      ownedTreasureIds: nextOwned,
      clearedChapters: cleared,
      enemyMoralePenaltyNext: 0,
      domestic: {
        ...gameState.domestic,
        gold: gameState.domestic.gold + (featAchieved ? stage.feat.rewardGold : 180),
        food: gameState.domestic.food + 350,
        actionPoints: gameState.domestic.maxActionPoints,
      },
      tacticalLog: [
        `${stage.title} 승전! (${grade}등급 · ${turns}턴) — 다음 전역 정청이 열렸습니다.`,
        ...gameState.tacticalLog,
      ].slice(0, 12),
    };
    saveGame('auto', nextState);
    setGameState(nextState);
  };

  const openCodex = (id = 'yuji') => {
    setCodexInitialId(id);
    setCodexOpen(true);
  };

  const currentStage = gameState ? getStageByChapter(gameState.chapter) : null;
  const bestDebaterId = gameState
    ? [...gameState.recruitedIds].sort((a, b) => (OFFICER_MAP[b]?.stats.int ?? 0) - (OFFICER_MAP[a]?.stats.int ?? 0))[0]
    : 'zhangliang';

  return (
    <div className="app-shell">
      {!gameState ? (
        <TitleScreen
          selectedFaction={selectedFaction}
          selectedDifficulty={selectedDifficulty}
          hasSave={saveExists}
          onSelectFaction={setSelectedFaction}
          onSelectDifficulty={setSelectedDifficulty}
          onStartNew={startNewCampaign}
          onOpenContinue={() => setSaveOpen(true)}
          onOpenCodex={() => openCodex(selectedFaction === 'chu' ? 'yuji' : 'lvzhi')}
        />
      ) : (
        <>
          <header className="top-bar">
            <div className="top-bar-brand">
              <span className="seal-stamp">{gameState.faction === 'chu' ? '楚' : '漢'}</span>
              <span>초한지 화영전</span>
              <span style={{ fontSize: '0.78rem', color: '#c2b296', fontWeight: 400 }}>
                {gameState.chapter}/6장 · {currentStage?.locationName}
              </span>
            </div>
            <div className="top-bar-actions">
              <button id="btn-topbar-codex" type="button" className="btn-koei btn-koei-sm btn-koei-jade" onClick={() => openCodex(gameState.faction === 'chu' ? 'yuji' : 'lvzhi')}>
                <BookOpen size={14} /> 40인 열전
              </button>
              <button type="button" className="btn-koei btn-koei-sm" onClick={() => setSaveOpen(true)}>
                <Save size={14} /> 기록첩
              </button>
              <button
                type="button"
                className="btn-koei btn-koei-sm"
                onClick={() => setMuted(audioEngine.toggleMute())}
                aria-label="배경음 토글"
              >
                {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
              </button>
              <button type="button" className="btn-koei btn-koei-sm" onClick={() => setGameState(null)}>
                <Home size={14} /> 타이틀
              </button>
            </div>
          </header>

          {gameState.phase === 'council' && (
            <CouncilView
              state={gameState}
              onRunDomestic={handleRunDomestic}
              onOpenBond={(oid) => setBondOfficerId(oid)}
              onOpenDiplomacy={() => setDiploDebateOpen(true)}
              onOpenTreasures={() => setTreasureOpen(true)}
              onOpenCodex={openCodex}
              onStartBattle={() => setGameState({ ...gameState, phase: 'battle' })}
            />
          )}

          {gameState.phase === 'battle' && (
            <TacticalBoardView
              state={gameState}
              onBattleEnd={handleBattleEnd}
              onRetreatToCouncil={() => setGameState({ ...gameState, phase: 'council' })}
            />
          )}

          {gameState.phase === 'ending' && (
            <EndingGalleryModal state={gameState} onRestart={() => setGameState(null)} />
          )}
        </>
      )}

      {codexOpen && (
        <OfficerCodexModal
          initialOfficerId={codexInitialId}
          equippedTreasures={gameState?.equippedTreasures}
          onClose={() => setCodexOpen(false)}
        />
      )}

      {saveOpen && (
        <SaveSlotModal
          currentState={gameState ?? undefined}
          onLoad={(loaded) => {
            setGameState(loaded);
            setSaveOpen(false);
          }}
          onClose={() => {
            setSaveOpen(false);
            setSaveExists(hasAnySave());
          }}
        />
      )}

      {treasureOpen && gameState && (
        <TreasureModal
          state={gameState}
          onEquip={(oid, tid) => setGameState(equipTreasure(gameState, oid, tid))}
          onClose={() => setTreasureOpen(false)}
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

      {diploDebateOpen && gameState && currentStage && (
        <DebateModal
          allyId={bestDebaterId}
          enemyId={currentStage.diplomacyTargetId}
          purpose="diplomacy"
          equippedTreasures={gameState.equippedTreasures}
          onFinish={handleDiplomacyFinish}
        />
      )}
    </div>
  );
};

export default App;
