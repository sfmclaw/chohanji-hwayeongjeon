import React, { useState } from 'react';
import { Award, RotateCcw, Sparkles, Swords } from 'lucide-react';
import { OFFICER_MAP } from '../data/officers';
import { computeCodexCompletionBonuses, type MetaProgressionState } from '../engine/metaEngine';
import type { GameState, PlayableFactionId } from '../types/game';

interface EndingGalleryModalProps {
  state: GameState;
  meta?: MetaProgressionState;
  onStartNgPlus?: (nextFaction: PlayableFactionId) => void;
  onRestart: () => void;
}

export const EndingGalleryModal: React.FC<EndingGalleryModalProps> = ({
  state,
  meta,
  onStartNgPlus,
  onRestart,
}) => {
  const [tab, setTab] = useState<'normal' | 'if'>('normal');
  const heroines = state.recruitedIds
    .map((id) => OFFICER_MAP[id])
    .filter((o): o is NonNullable<typeof o> => Boolean(o));
  const bondLv4Count = Object.values(state.bonds).filter((b) => b.level >= 4).length;
  const codex = meta ? computeCodexCompletionBonuses(meta, state.recruitedIds) : null;
  const ifUnlocked = Boolean(
    codex?.ifEndingUnlocked || state.recruitedIds.length >= 26 || bondLv4Count >= 2,
  );
  const oppositeFaction: PlayableFactionId = state.faction === 'chu' ? 'han' : 'chu';

  return (
    <main
      className="council-view"
      style={{ backgroundImage: `url('./assets/bg/title_chohan.webp')` }}
    >
      <div className="council-backdrop-tint" style={{ padding: '28px 20px' }}>
        <div className="koei-frame" style={{ maxWidth: 1120, margin: '0 auto', padding: 24 }}>
          <div style={{ textAlign: 'center', marginBottom: 16 }}>
            <span className="seal-stamp" style={{ fontSize: '0.96rem', marginBottom: 8 }}>天下統一</span>
            <h1 style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', margin: '8px 0' }}>
              {state.faction === 'chu'
                ? '서초 패왕군, 해하를 넘어 천하를 평정하다'
                : '한 천명군, 사백 년 태평 제국의 문을 열다'}
            </h1>
            <p style={{ color: '#ebd08c', margin: 0 }}>
              <Award size={15} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              달성 전역 {state.clearedChapters.length}/6 · 휘하 무장 {heroines.length}인 · 천명지교 {bondLv4Count}인
              {meta ? ` · 누적 통일 ${meta.clearCount}회` : ''}
            </p>
          </div>

          <div className="ending-tab-row">
            <button
              id="btn-ending-tab-normal"
              type="button"
              className={`camp-tab-btn ${tab === 'normal' ? 'active' : ''}`}
              onClick={() => setTab('normal')}
            >
              정통 천하통일 후일담 화첩
            </button>
            <button
              id="btn-ending-tab-if"
              type="button"
              className={`camp-tab-btn ${tab === 'if' ? 'active' : ''}`}
              disabled={!ifUnlocked}
              onClick={() => setTab('if')}
            >
              <Sparkles size={13} />
              <span>{ifUnlocked ? 'IF 대단원 · 초한화영 태평연회록' : 'IF 대단원 (여걸 24인/양진영/26인+ 해금)'}</span>
            </button>
          </div>

          {tab === 'normal' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
              {heroines.map((o) => (
                <div
                  key={o.id}
                  className="parchment-panel"
                  style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'flex-start' }}
                >
                  <img
                    src={o.bustUrl}
                    alt={o.name}
                    style={{ width: 64, height: 64, borderRadius: 6, objectFit: 'cover', border: '1px solid #8a6935', flexShrink: 0 }}
                  />
                  <div style={{ fontSize: '0.8rem', lineHeight: 1.5 }}>
                    <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '0.95rem', color: '#5b1f18' }}>
                      {o.name} ({o.hanja})
                    </strong>
                    <div style={{ color: '#69573f', fontSize: '0.72rem', marginBottom: 4 }}>{o.epithet}</div>
                    <p style={{ margin: 0, color: '#2b2016' }}>{o.epilogue}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="if-ending-scroll parchment-panel">
              <div className="seal-stamp" style={{ marginBottom: 10 }}>花影太平</div>
              <h3>IF 대단원 — 《초한화영 태평연회록(楚漢花影 太平宴會錄)》</h3>
              <p>
                해하의 붉은 노을이 저물고 사면에서 울리던 초가(楚歌)가 멎던 밤, 서초와 한의 검을 거둔 영웅과 여걸들이
                마침내 한자리에 모였다. 피의 천하통일 대신 화해와 태평의 약속을 택한 이 또 다른 역사에서,
                우희의 옥적과 척희의 비파가 미앙궁 월하 화원에 나란히 울려 퍼졌다.
              </p>
              <p>
                항우는 관중의 군기 대신 사해 교역로를 여는 천하 대장군이 되었고, 유방과 소하·장량은 400년 태평 법도를
                세웠으며, 여치와 범증은 옛 원한을 내려놓고 전란에 지친 백성을 어루만지는 어전 의정회의 쌍벽이 되었다.
                항설과 한신은 북방 초원을 함께 달리고, 허부와 파청아는 촉의 산하에 꽃과 비단을 심었다.
              </p>
              <p>
                후세의 사관들은 이 기적 같은 밤을 《사기》의 행간에 숨겨진 또 하나의 열전,
                <strong> 「화영전(花影傳)」</strong>이라 이름 지었다.
              </p>
              {codex && codex.unlockedTitles.length > 0 && (
                <div className="if-ending-badges">
                  {codex.unlockedTitles.map((t) => (
                    <span key={t} className="meta-bonus-pill">★ {t}</span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginTop: 22 }}>
            {onStartNgPlus && (
              <button
                id="btn-ending-ngplus"
                type="button"
                className="btn-koei btn-koei-jade"
                onClick={() => onStartNgPlus(oppositeFaction)}
              >
                <Swords size={15} /> 다회차 계승(NG+)으로 {oppositeFaction === 'chu' ? '서초' : '한'} 진영 출진
              </button>
            )}
            <button type="button" className="btn-koei btn-koei-primary" onClick={onRestart}>
              <RotateCcw size={15} /> 타이틀로 돌아가기
            </button>
          </div>
        </div>
      </div>
    </main>
  );
};

export default EndingGalleryModal;
