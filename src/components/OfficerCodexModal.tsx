import React, { useMemo, useState } from 'react';
import { Film, X, Search, Sparkles } from 'lucide-react';
import { ALL_OFFICERS, FACTION_LABELS, UNIT_CLASS_LABELS } from '../data/officers';
import { COURT_RANK_MAP, getPromotedClassTitle } from '../data/progression';
import { TREASURE_MAP } from '../data/treasures';
import { audioEngine } from '../engine/audioEngine';
import { getEffectiveStats } from '../engine/domesticEngine';
import { computeCodexCompletionBonuses, type MetaProgressionState } from '../engine/metaEngine';
import type { FactionId, KoeiStats, Officer, OfficerProgress, StatKey } from '../types/game';
import { FullBodyStage } from './FullBodyStage';
import { SpecialCutinOverlay } from './SpecialCutinOverlay';

interface OfficerCodexModalProps {
  initialOfficerId?: string;
  equippedTreasures?: Record<string, string>;
  officerProgress?: Record<string, OfficerProgress>;
  meta?: MetaProgressionState;
  recruitedIds?: string[];
  onClose: () => void;
}

const STAT_META: Array<{ key: StatKey; label: string }> = [
  { key: 'ldr', label: '통솔' },
  { key: 'war', label: '무력' },
  { key: 'int', label: '지력' },
  { key: 'pol', label: '정치' },
  { key: 'cha', label: '매력' },
];

const PentagonRadar: React.FC<{ stats: KoeiStats }> = ({ stats }) => {
  const cx = 110;
  const cy = 110;
  const rMax = 76;

  const pointAt = (i: number, ratio: number) => {
    const angle = (-90 + i * 72) * (Math.PI / 180);
    return {
      x: cx + Math.cos(angle) * rMax * ratio,
      y: cy + Math.sin(angle) * rMax * ratio,
    };
  };

  const ringPoints = (ratio: number) =>
    STAT_META.map((_, i) => {
      const p = pointAt(i, ratio);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  const valuePoints = STAT_META.map((m, i) => {
    const p = pointAt(i, Math.min(1.08, stats[m.key] / 100));
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(' ');

  return (
    <svg width="220" height="220" viewBox="0 0 220 220" aria-label="5각 능력치 레이더 차트">
      {[0.25, 0.5, 0.75, 1].map((lv) => (
        <polygon
          key={lv}
          points={ringPoints(lv)}
          fill={lv === 1 ? 'rgba(201,160,80,0.08)' : 'none'}
          stroke="rgba(201,160,80,0.34)"
          strokeWidth={lv === 1 ? 1.4 : 0.8}
        />
      ))}
      {STAT_META.map((m, i) => {
        const edge = pointAt(i, 1);
        const label = pointAt(i, 1.24);
        return (
          <g key={m.key}>
            <line x1={cx} y1={cy} x2={edge.x} y2={edge.y} stroke="rgba(201,160,80,0.28)" strokeWidth={0.8} />
            <text
              x={label.x}
              y={label.y + 4}
              textAnchor="middle"
              fill="#ebd08c"
              fontSize="12"
              fontFamily="'Noto Serif KR', serif"
              fontWeight="700"
            >
              {m.label}
            </text>
          </g>
        );
      })}
      <polygon
        points={valuePoints}
        fill="rgba(201, 59, 43, 0.38)"
        stroke="#ebd08c"
        strokeWidth={2}
      />
      {STAT_META.map((m, i) => {
        const p = pointAt(i, Math.min(1.08, stats[m.key] / 100));
        return <circle key={m.key} cx={p.x} cy={p.y} r={3.2} fill="#fff3d1" />;
      })}
    </svg>
  );
};

export const OfficerCodexModal: React.FC<OfficerCodexModalProps> = ({
  initialOfficerId = 'yuji',
  equippedTreasures = {},
  officerProgress = {},
  meta,
  recruitedIds = [],
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState(initialOfficerId);
  const [factionFilter, setFactionFilter] = useState<'all' | FactionId>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | 'female' | 'male'>('all');
  const [sortBy, setSortBy] = useState<'default' | StatKey>('default');
  const [query, setQuery] = useState('');
  const [previewCutin, setPreviewCutin] = useState(false);

  const unlockedSet = useMemo(
    () => new Set([...(meta?.unlockedOfficerIds ?? []), ...recruitedIds]),
    [meta?.unlockedOfficerIds, recruitedIds],
  );
  const completion = useMemo(
    () =>
      meta
        ? computeCodexCompletionBonuses(meta, recruitedIds)
        : null,
    [meta, recruitedIds],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = ALL_OFFICERS.filter((o) => {
      if (factionFilter !== 'all' && o.faction !== factionFilter) return false;
      if (genderFilter !== 'all' && o.gender !== genderFilter) return false;
      if (q && !(`${o.name}${o.hanja}${o.epithet}${o.traitName}${o.historicalBio}`.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
    if (sortBy !== 'default') {
      list.sort((a, b) => b.stats[sortBy] - a.stats[sortBy]);
    }
    return list;
  }, [factionFilter, genderFilter, sortBy, query]);

  const current: Officer =
    filtered.find((o) => o.id === selectedId) ?? filtered[0] ?? ALL_OFFICERS[0];
  const prog = officerProgress[current.id];
  const stats = getEffectiveStats(current.id, equippedTreasures, officerProgress);
  const classTitle = prog ? getPromotedClassTitle(current.unitClass, prog.classTier) : UNIT_CLASS_LABELS[current.unitClass];
  const rankTitle = prog ? COURT_RANK_MAP[prog.rankId]?.title : undefined;
  const treasureId = equippedTreasures[current.id] ?? current.treasureId;
  const treasure = treasureId ? TREASURE_MAP[treasureId] : undefined;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="초한 40인 인물 열전 도감">
      <div className="modal-shell koei-frame">
        <div className="modal-header">
          <h2>
            <span className="seal-stamp">史記</span>
            초한 40인 인물 열전 도감 (여성 여걸 24 · 영웅 16)
          </h2>
          <button id="btn-close-codex" type="button" className="btn-koei btn-koei-sm" onClick={onClose}>
            <X size={15} /> 닫기
          </button>
        </div>

        {completion && (
          <div id="codex-completion-bar" className="codex-completion-bar">
            <div className="codex-comp-top">
              <strong>
                열전 수집률: {completion.totalUnlocked}/{completion.totalOfficers}인 ({Math.round((completion.totalUnlocked / completion.totalOfficers) * 100)}%) · 여걸 {completion.femaleUnlocked}/{completion.femaleTotal}인
              </strong>
              <div className="codex-comp-badges">
                <span className={`comp-badge ${completion.tier20 ? 'done' : ''}`}>20인 초한명감(+2)</span>
                <span className={`comp-badge ${completion.allHeroines ? 'done' : ''}`}>여걸24 군방록(+3·IF)</span>
                <span className={`comp-badge ${completion.all40 ? 'done' : ''}`}>40인 영웅록(+5)</span>
              </div>
            </div>
            <div className="camp-mini-bar">
              <div
                style={{
                  width: `${Math.round((completion.totalUnlocked / completion.totalOfficers) * 100)}%`,
                  background: completion.all40
                    ? 'linear-gradient(90deg, #e6b84c, #ffe88a)'
                    : 'linear-gradient(90deg, #3ea672, #7ee6b0)',
                }}
              />
            </div>
          </div>
        )}

        <div className="codex-body">
          {/* 좌측 목록 & 필터 */}
          <aside className="codex-sidebar">
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 9, top: 9, color: '#a89678' }} />
              <input
                type="text"
                className="codex-input"
                style={{ paddingLeft: 28 }}
                placeholder="이름·이명·특기·고사 검색"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="codex-filter-row">
              {(['all', 'female', 'male'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  className={`filter-chip ${genderFilter === g ? 'active' : ''}`}
                  onClick={() => setGenderFilter(g)}
                >
                  {g === 'all' ? '전체 40' : g === 'female' ? '여걸 24' : '영웅 16'}
                </button>
              ))}
            </div>

            <div className="codex-filter-row">
              {(['all', 'chu', 'han', 'neutral'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`filter-chip ${factionFilter === f ? 'active' : ''}`}
                  onClick={() => setFactionFilter(f)}
                >
                  {f === 'all' ? '전 진영' : f === 'chu' ? '서초' : f === 'han' ? '한' : '진·제후'}
                </button>
              ))}
            </div>

            <select
              className="codex-input"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'default' | StatKey)}
              aria-label="능력치 정렬"
            >
              <option value="default">기본 정렬 (진영·역사순)</option>
              <option value="ldr">통솔 순</option>
              <option value="war">무력 순</option>
              <option value="int">지력 순</option>
              <option value="pol">정치 순</option>
              <option value="cha">매력 순</option>
            </select>

            <div className="codex-list">
              {filtered.map((o) => (
                <button
                  key={o.id}
                  id={`codex-officer-${o.id}`}
                  type="button"
                  className={`mini-officer-row ${current.id === o.id ? 'active' : ''}`}
                  onClick={() => setSelectedId(o.id)}
                >
                  <img src={o.bustUrl} alt={o.name} loading="lazy" />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <span>{o.name}</span>
                      <span style={{ color: '#c2b296', fontSize: '0.74rem' }}>{o.hanja}</span>
                      {meta && unlockedSet.has(o.id) && (
                        <span className="codex-unlocked-pill">해금</span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#c2b296', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {UNIT_CLASS_LABELS[o.unitClass]} · {o.traitName}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </aside>

          {/* 중앙 대형 전신/초상 뷰어 */}
          <div className="codex-visual-pane">
            <FullBodyStage officer={current} allowAltBgToggle />
            <div style={{ padding: '12px 14px', borderTop: '1px solid var(--gold-line)', background: 'rgba(13,10,8,0.92)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span className={`faction-badge faction-${current.faction}`}>
                  {FACTION_LABELS[current.faction]}
                </span>
                <span style={{ fontSize: '0.75rem', color: '#ebd08c', fontFamily: 'var(--font-serif)' }}>
                  {prog ? `Lv.${prog.level} · ${classTitle}` : classTitle}
                </span>
              </div>
              <div style={{ marginTop: 6, fontFamily: 'var(--font-serif)', fontSize: '1.28rem', fontWeight: 700, color: '#fff3d1' }}>
                {current.name} <span style={{ fontSize: '0.9rem', color: '#c9a050' }}>{current.hanja}</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: '#c2b296' }}>
                {rankTitle ? `${rankTitle} · ` : ''}{current.courtesyOrTitle} · {current.epithet}
              </div>
            </div>
          </div>

          {/* 우측 5각 능력치 & 정사·비록 열전 */}
          <div className="codex-detail-pane">
            <div className="codex-stats-wrap">
              <PentagonRadar stats={stats} />
              <div className="stat-bar-list">
                {STAT_META.map((m) => (
                  <div key={m.key} className="stat-bar-row">
                    <span style={{ fontFamily: 'var(--font-serif)', color: '#ebd08c', fontWeight: 700 }}>
                      {m.label}
                    </span>
                    <div className="stat-bar-track">
                      <div className="stat-bar-fill" style={{ width: `${Math.min(100, stats[m.key])}%` }} />
                    </div>
                    <strong style={{ textAlign: 'right', color: '#fff3d1' }}>{stats[m.key]}</strong>
                  </div>
                ))}
                <div style={{ marginTop: 6, fontSize: '0.82rem', color: '#c9a050' }}>
                  <strong>고유 특기 · {current.traitName}:</strong>{' '}
                  <span style={{ color: '#e6dac4' }}>{current.traitDesc}</span>
                </div>
              </div>
            </div>

            {current.ultimate && (
              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 6,
                  border: '1px solid rgba(224,188,108,0.52)',
                  background: 'linear-gradient(90deg, rgba(120,30,22,0.34), rgba(20,14,11,0.9))',
                  fontSize: '0.84rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#ebd08c', fontFamily: 'var(--font-serif)', fontWeight: 700 }}>
                    <Sparkles size={14} /> 전용 오의: 『{current.ultimate.name}』 ({current.ultimate.hanja})
                  </div>
                  <button
                    id="btn-preview-codex-cutin"
                    type="button"
                    className="btn-koei btn-koei-sm btn-koei-primary"
                    onClick={() => {
                      audioEngine.playSfx('click');
                      setPreviewCutin(true);
                    }}
                  >
                    <Film size={12} /> 오의 영상·컷신 감상
                  </button>
                </div>
                <div style={{ marginTop: 4, color: '#e9dcc6' }}>{current.ultimate.description}</div>
              </div>
            )}

            {treasure && (
              <div style={{ fontSize: '0.82rem', padding: '8px 12px', background: 'rgba(46,107,126,0.22)', borderRadius: 4, border: '1px solid rgba(92,164,184,0.45)' }}>
                <strong style={{ color: '#a8e1ef' }}>관련 명보물 · {treasure.name} ({treasure.hanja}):</strong>{' '}
                <span>{treasure.specialEffect}</span>
              </div>
            )}

            <div className="bio-scroll-box parchment-panel">
              <h4>[사기·한서 정사 열전]</h4>
              <p>{current.historicalBio}</p>
            </div>

            <div className="bio-chronicle-box">
              <strong style={{ color: '#ebd08c', fontFamily: 'var(--font-serif)', display: 'block', marginBottom: 4 }}>
                [초한 화영전 비록]
              </strong>
              {current.chronicleBio}
            </div>

            <div style={{ display: 'grid', gap: 6, fontSize: '0.82rem', color: '#cfc0a6' }}>
              <div><strong style={{ color: '#ebd08c' }}>출전 어록:</strong> “{current.lines.deploy}”</div>
              <div><strong style={{ color: '#ebd08c' }}>일기토 어록:</strong> “{current.lines.duelStart}”</div>
              <div><strong style={{ color: '#ebd08c' }}>설전 어록:</strong> “{current.lines.debateStart}”</div>
            </div>
          </div>
        </div>
      </div>

      {previewCutin && current.ultimate && (
        <SpecialCutinOverlay
          kind="ultimate"
          officer={current}
          onComplete={() => setPreviewCutin(false)}
        />
      )}
    </div>
  );
};

export default OfficerCodexModal;
