import React from 'react';
import { BookOpen, HelpCircle, Play, FolderOpen, Swords } from 'lucide-react';
import { OFFICER_MAP } from '../data/officers';
import type { DifficultyId, PlayableFactionId } from '../types/game';
import { FullBodyStage } from './FullBodyStage';

interface TitleScreenProps {
  selectedFaction: PlayableFactionId;
  selectedDifficulty: DifficultyId;
  hasSave: boolean;
  onSelectFaction: (f: PlayableFactionId) => void;
  onSelectDifficulty: (d: DifficultyId) => void;
  onStartNew: () => void;
  onOpenContinue: () => void;
  onOpenCodex: () => void;
  onOpenGuide: () => void;
}

const DIFFICULTIES: Array<{ id: DifficultyId; label: string; hint: string }> = [
  { id: 'story', label: '연의 입문', hint: '여유로운 병력·자금' },
  { id: 'koei', label: '코에이 정통', hint: '균형 잡힌 전략' },
  { id: 'hegemon', label: '난세 패왕', hint: '강화된 적 정예' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedFaction,
  selectedDifficulty,
  hasSave,
  onSelectFaction,
  onSelectDifficulty,
  onStartNew,
  onOpenContinue,
  onOpenCodex,
  onOpenGuide,
}) => {
  const yuji = OFFICER_MAP.yuji;
  const lvzhi = OFFICER_MAP.lvzhi;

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
        <div className="title-kicker">楚漢志 花影傳 · KOEI HYBRID SRPG</div>
        <h1 className="title-main">초한지 화영전</h1>
        <p className="title-subtitle">패왕과 여걸의 천하쟁패록</p>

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

        <div className="title-cta-group">
          <button id="btn-start-game" type="button" className="btn-koei btn-koei-primary" onClick={onStartNew}>
            <Play size={16} /> 천하쟁패 개시
          </button>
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
        </div>
      </div>

      <footer className="title-footer-meta">
        <Swords size={13} style={{ verticalAlign: 'middle', marginRight: 6 }} />
        전 무장 40인(여성 여걸 24인 전신 + 정사 남성 영웅 16인) 사기·한서 열전 완비 · 정청 내정 · 인연 교류 · 일기토 · 설전 · 6장 캠페인
      </footer>
    </section>
  );
};
