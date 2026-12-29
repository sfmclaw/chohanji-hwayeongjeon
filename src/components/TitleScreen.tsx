import React from 'react';
import { BookOpen, FolderOpen, HelpCircle, Play, Settings, Sparkles, Swords, Volume2, Zap } from 'lucide-react';
import { OFFICER_MAP } from '../data/officers';
import type { MetaProgressionState } from '../engine/metaEngine';
import { computeCodexCompletionBonuses } from '../engine/metaEngine';
import type { DifficultyId, PlayableFactionId } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

interface TitleScreenProps {
  selectedFaction: PlayableFactionId;
  selectedDifficulty: DifficultyId;
  hasSave: boolean;
  hasBattleCheckpoint?: boolean;
  audioUnlocked?: boolean;
  muted?: boolean;
  meta?: MetaProgressionState;
  ngPlusEnabled?: boolean;
  onToggleNgPlus?: () => void;
  onSelectFaction: (f: PlayableFactionId) => void;
  onSelectDifficulty: (d: DifficultyId) => void;
  onStartNew: () => void;
  onStartSkirmish?: () => void;
  onResumeCheckpoint?: () => void;
  onOpenContinue: () => void;
  onOpenCodex: () => void;
  onOpenGuide: () => void;
  onOpenSettings?: () => void;
  onUnlockAudio?: () => void;
}

const DIFFICULTIES: Array<{ id: DifficultyId; label: string; hint: string }> = [
  { id: 'story', label: '연의 입문', hint: '여유로운 병력·자금 · 완화 AI' },
  { id: 'koei', label: '코에이 정통', hint: '균형 잡힌 전략 · 치유·기습 AI' },
  { id: 'hegemon', label: '난세 패왕', hint: '강화된 적 정예 · 배후/킬각 최상위 AI' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedFaction,
  selectedDifficulty,
  hasSave,
  hasBattleCheckpoint = false,
  audioUnlocked = true,
  muted = false,
  meta,
  ngPlusEnabled = false,
  onToggleNgPlus,
  onSelectFaction,
  onSelectDifficulty,
  onStartNew,
  onStartSkirmish,
  onResumeCheckpoint,
  onOpenContinue,
  onOpenCodex,
  onOpenGuide,
  onOpenSettings,
  onUnlockAudio,
}) => {
  const yuji = OFFICER_MAP.yuji;
  const lvzhi = OFFICER_MAP.lvzhi;
  const codexBonus = meta ? computeCodexCompletionBonuses(meta) : null;

  return (
    <section
      className="title-screen"
      style={{ backgroundImage: `url('./assets/bg/title_chohan.webp')` }}
    >
      <div className="title-vignette" />

      {/* 좌·우 대표 여걸 전신 대치 */}
      <div className="title-heroines-layer">
        <div className={`title-heroine-slot ${selectedFaction === 'chu' ? 'active' : 'inactive'}`}>
          <FullBodyStage officer={yuji} />
        </div>
        <div className={`title-heroine-slot ${selectedFaction === 'han' ? 'active' : 'inactive'}`}>
          <FullBodyStage officer={lvzhi} mirrored />
        </div>
      </div>

      {/* 중앙 타이틀 & 진영 선택 */}
      <div className="title-content koei-frame">
        <div className="title-kicker">楚漢志 花影傳 · KOEI HYBRID SRPG · v2.5</div>
        <h1 className="title-main">초한지 화영전</h1>
        <p className="title-subtitle">패왕과 여걸의 천하쟁패록</p>

        {!muted && !audioUnlocked && (
          <button
            id="audio-unlock-pill"
            type="button"
            className="audio-unlock-pill"
            onClick={onUnlockAudio}
          >
            <Volume2 size={13} /> 화면을 터치하면 초한 국악 BGM이 시작됩니다
          </button>
        )}

        {meta && codexBonus && (
          <div className="title-meta-bar">
            <span>열전 해금 <strong>{codexBonus.totalUnlocked}/40</strong></span>
            <span>여걸 <strong>{codexBonus.femaleUnlocked}/24</strong></span>
            <span>천하통일 <strong>{meta.clearCount}회</strong></span>
            {codexBonus.allStatBonus > 0 && (
              <span className="meta-bonus-pill">전능력치 +{codexBonus.allStatBonus}</span>
            )}
          </div>
        )}

        <div className="faction-picker">
          <button
            id="btn-faction-chu"
            type="button"
            className={`faction-card ${selectedFaction === 'chu' ? 'selected-chu' : ''}`}
            onClick={() => onSelectFaction('chu')}
          >
            <h3>西楚 · 서초 패왕군</h3>
            <p>우희·항설·범령·항우·범증과 함께 해하의 비극을 넘어 패왕의 새 천하를 개창한다.</p>
          </button>
          <button
            id="btn-faction-han"
            type="button"
            className={`faction-card ${selectedFaction === 'han' ? 'selected-han' : ''}`}
            onClick={() => onSelectFaction('han')}
          >
            <h3>大漢 · 한 천명군</h3>
            <p>여치·허부·척희·여수·한신·장량과 함께 민심과 지략으로 400년 제국을 세운다.</p>
          </button>
        </div>

        <div className="difficulty-row">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              type="button"
              className={`diff-pill ${selectedDifficulty === d.id ? 'active' : ''}`}
              onClick={() => onSelectDifficulty(d.id)}
              title={d.hint}
            >
              {d.label}
            </button>
          ))}
        </div>

        {meta && onToggleNgPlus && (
          <div className="title-ngplus-row">
            <button
              id="btn-toggle-ngplus"
              type="button"
              className={`filter-chip ${ngPlusEnabled && meta.clearCount > 0 ? 'active' : ''}`}
              disabled={meta.clearCount <= 0}
              onClick={onToggleNgPlus}
            >
              <Sparkles size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              {meta.clearCount > 0
                ? `다회차 계승(NG+) ${ngPlusEnabled ? '적용중' : '사용 가능'}`
                : '다회차 계승(NG+) — 천하통일 1회 후 개방'}
            </button>
          </div>
        )}

        <div className="title-cta-group">
          <button id="btn-start-game" type="button" className="btn-koei btn-koei-primary" onClick={onStartNew}>
            <Play size={16} /> {ngPlusEnabled && (meta?.clearCount ?? 0) > 0 ? '다회차 계승 개시' : '천하쟁패 개시'}
          </button>
          {hasBattleCheckpoint && onResumeCheckpoint && (
            <button
              id="btn-resume-battle-title"
              type="button"
              className="btn-koei btn-koei-jade"
              onClick={onResumeCheckpoint}
            >
              <Zap size={16} /> 진행 중 전장 즉시 복구
            </button>
          )}
          {onStartSkirmish && (
            <button
              id="btn-start-skirmish-title"
              type="button"
              className="btn-koei"
              onClick={onStartSkirmish}
            >
              <Swords size={15} /> 실습형 3합 교습전
            </button>
          )}
          <button
            id="btn-open-guide-title"
            type="button"
            className="btn-koei"
            onClick={onOpenGuide}
          >
            <HelpCircle size={16} /> 초보자 입문 병법서
          </button>
          <button
            id="btn-open-codex-title"
            type="button"
            className="btn-koei btn-koei-jade"
            onClick={onOpenCodex}
          >
            <BookOpen size={16} /> 초한 40인 인물 열전 도감
          </button>
          {hasSave && (
            <button id="btn-continue-game" type="button" className="btn-koei" onClick={onOpenContinue}>
              <FolderOpen size={16} /> 이어하기
            </button>
          )}
          {onOpenSettings && (
            <button id="btn-open-settings-title" type="button" className="btn-koei" onClick={onOpenSettings}>
              <Settings size={15} /> 환경설정
            </button>
          )}
        </div>
      </div>

      <footer className="title-footer-meta">
        <Swords size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
        전 무장 40인(여성 여걸 24인 전신 + 정사 남성 영웅 16인) 열전 완비 · 후방 방면군 위임 · 시계 되감기 · 다회차 NG+ · 환경설정
      </footer>
    </section>
  );
};
