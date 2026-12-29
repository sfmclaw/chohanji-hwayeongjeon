import React from 'react';
import { Film, Keyboard, Play, RotateCcw, Settings, Smartphone, Sparkles, Type, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { audioEngine } from '../engine/audioEngine';
import {
  isVibrationSupported,
  type CutsceneScopeId,
  type FontScaleId,
  type UserSettingsState,
} from '../engine/settingsEngine';

interface SettingsModalProps {
  settings: UserSettingsState;
  onChange: (next: UserSettingsState) => void;
  onReset: () => void;
  onClose: () => void;
}

const FONT_OPTIONS: Array<{ id: FontScaleId; label: string; desc: string }> = [
  { id: 'normal', label: '보통 (100%)', desc: '기본 비율' },
  { id: 'large', label: '크게 (106%)', desc: '모바일 가독성 강화' },
  { id: 'xlarge', label: '매우 크게 (112%)', desc: '큰 글씨 모드' },
];

const SHORTCUTS: Array<[string, string]> = [
  ['1 ~ 6', '전장 명령 전환 (이동·공격·책략·오의·군수품·방향)'],
  ['Space', '다음 미행동 아군 부대 자동 선택'],
  ['Z', '직전 이동 취소 (공격 전)'],
  ['R', '시계 되감기 (턴 스냅샷 복구)'],
  ['T', '적 이동+공격 위협 범위 토글'],
  ['E', '턴 종료'],
  ['H / ?', '초한 병법서(도움말) 열기'],
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onReset,
  onClose,
}) => {
  const vibSupported = isVibrationSupported();
  const patch = (partial: Partial<UserSettingsState>) => onChange({ ...settings, ...partial });

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="환경설정 및 접근성">
      <div className="modal-shell koei-frame settings-modal-shell">
        <div className="modal-header">
          <h2>
            <span className="seal-stamp">設定</span>
            <Settings size={17} /> 환경설정 · 오디오 · 접근성
          </h2>
          <button id="btn-close-settings" type="button" className="btn-koei btn-koei-sm" onClick={onClose}>
            <X size={15} /> 닫기
          </button>
        </div>

        <div className="settings-body">
          {/* 오디오 섹션 */}
          <section className="settings-card">
            <div className="settings-card-head">
              <strong>
                {settings.muted ? <VolumeX size={14} /> : <Volume2 size={14} />} 오디오 볼륨 설정
              </strong>
              <button
                id="btn-settings-mute"
                type="button"
                className={`filter-chip ${settings.muted ? 'active' : ''}`}
                onClick={() => patch({ muted: !settings.muted })}
              >
                {settings.muted ? '전체 음소거 켜짐' : '음소거 꺼짐'}
              </button>
            </div>

            <label className="settings-slider-row">
              <span>배경음 (BGM)</span>
              <input
                id="slider-bgm-volume"
                type="range"
                min={0}
                max={100}
                value={settings.bgmVolume}
                disabled={settings.muted}
                onChange={(e) => patch({ bgmVolume: Number(e.target.value) })}
              />
              <strong>{settings.muted ? '0%' : `${settings.bgmVolume}%`}</strong>
            </label>

            <label className="settings-slider-row">
              <span>효과음 (SFX)</span>
              <input
                id="slider-sfx-volume"
                type="range"
                min={0}
                max={100}
                value={settings.sfxVolume}
                disabled={settings.muted}
                onChange={(e) => patch({ sfxVolume: Number(e.target.value) })}
              />
              <strong>{settings.muted ? '0%' : `${settings.sfxVolume}%`}</strong>
            </label>

            <div className="settings-preview-row">
              <button
                id="btn-test-bgm"
                type="button"
                className="btn-koei btn-koei-sm btn-koei-jade"
                disabled={settings.muted}
                onClick={() => audioEngine.previewBgm('title')}
              >
                <Play size={12} /> 배경음 시험 재생
              </button>
              <button
                id="btn-test-sfx"
                type="button"
                className="btn-koei btn-koei-sm btn-koei-primary"
                disabled={settings.muted}
                onClick={() => audioEngine.playCutinSfx(true, 'plum')}
              >
                <Sparkles size={12} /> 여걸 컷인·효과음 시험
              </button>
            </div>
          </section>

          {/* 글자 크기 · 접근성 */}
          <section className="settings-card">
            <div className="settings-card-head">
              <strong><Type size={14} /> 화면 글자 크기 (가독성)</strong>
              <span style={{ fontSize: '0.7rem', color: '#cbb896' }}>즉시 반영</span>
            </div>
            <div className="settings-font-grid">
              {FONT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  id={`btn-font-${opt.id}`}
                  type="button"
                  className={`btn-koei btn-koei-sm ${settings.fontScale === opt.id ? 'btn-koei-primary' : ''}`}
                  onClick={() => patch({ fontScale: opt.id })}
                >
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </section>

          {/* 컷신 연출 범위 */}
          <section className="settings-card">
            <div className="settings-card-head">
              <strong><Film size={14} /> 특수 행동 영상 · 여걸 컷신 범위</strong>
              <span style={{ fontSize: '0.7rem', color: '#cbb896' }}>즉시 반영</span>
            </div>
            <div className="settings-font-grid">
              {([
                { id: 'all', label: '모든 특수행동' },
                { id: 'ultimate_only', label: '오의·필살기만' },
                { id: 'minimal', label: '간략 (오의만)' },
              ] as Array<{ id: CutsceneScopeId; label: string }>).map((opt) => (
                <button
                  key={opt.id}
                  id={`btn-cutscene-${opt.id}`}
                  type="button"
                  className={`btn-koei btn-koei-sm ${settings.cutsceneScope === opt.id ? 'btn-koei-primary' : ''}`}
                  onClick={() => patch({ cutsceneScope: opt.id })}
                >
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </section>

          {/* 햅틱 · 전투 편의 */}
          <section className="settings-card">
            <div className="settings-row">
              <div>
                <strong><Smartphone size={13} style={{ verticalAlign: 'middle' }} /> 모바일 진동 피드백 (햅틱)</strong>
                <small>
                  {vibSupported
                    ? '교전·치명타·오의·레벨업 시 짧은 진동으로 손맛을 강화합니다.'
                    : '현재 브라우저/기기는 진동 API를 지원하지 않아 자동 무시됩니다.'}
                </small>
              </div>
              <button
                id="btn-toggle-haptics"
                type="button"
                className={`filter-chip ${settings.hapticsEnabled ? 'active' : ''}`}
                onClick={() => patch({ hapticsEnabled: !settings.hapticsEnabled })}
              >
                {settings.hapticsEnabled ? '켜짐' : '꺼짐'}
              </button>
            </div>

            <div className="settings-row">
              <div>
                <strong><Zap size={13} style={{ verticalAlign: 'middle' }} /> 기본 교전 연출 단축</strong>
                <small>켜면 2.5D 격돌 컷신이 간결하게 재생되어 템포가 빨라집니다.</small>
              </div>
              <button
                id="btn-toggle-default-fast"
                type="button"
                className={`filter-chip ${settings.defaultFastCombat ? 'active' : ''}`}
                onClick={() => patch({ defaultFastCombat: !settings.defaultFastCombat })}
              >
                {settings.defaultFastCombat ? '단축 ON' : '일반'}
              </button>
            </div>

            <div className="settings-row">
              <div>
                <strong><Keyboard size={13} style={{ verticalAlign: 'middle' }} /> 전장 단축키 키캡 표시</strong>
                <small>데스크톱 전장 명령 버튼 옆에 [1]~[6] 단축키 배지를 표시합니다.</small>
              </div>
              <button
                id="btn-toggle-kbd-hints"
                type="button"
                className={`filter-chip ${settings.showKeyboardHints ? 'active' : ''}`}
                onClick={() => patch({ showKeyboardHints: !settings.showKeyboardHints })}
              >
                {settings.showKeyboardHints ? '표시' : '숨김'}
              </button>
            </div>
          </section>

          {/* 데스크톱 단축키 일람 */}
          <section className="settings-card">
            <div className="settings-card-head">
              <strong><Keyboard size={14} /> 데스크톱 전장 단축키 안내</strong>
            </div>
            <div className="shortcut-grid">
              {SHORTCUTS.map(([k, desc]) => (
                <div key={k} className="shortcut-item">
                  <kbd className="kbd-badge">{k}</kbd>
                  <span>{desc}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="settings-footer-actions">
            <button id="btn-reset-settings" type="button" className="btn-koei btn-koei-sm" onClick={onReset}>
              <RotateCcw size={13} /> 기본값 초기화
            </button>
            <button type="button" className="btn-koei btn-koei-sm btn-koei-primary" onClick={onClose}>
              설정 적용 완료
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
