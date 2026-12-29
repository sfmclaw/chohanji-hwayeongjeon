import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  HelpCircle,
  MessageSquareQuote,
  Play,
  Shield,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';

export type GuideTabId = 'flow' | 'council' | 'battle' | 'duel' | 'restart';

interface TutorialGuideModalProps {
  initialTab?: GuideTabId;
  inBattle?: boolean;
  onStartCouncilTutorial?: () => void;
  onStartBattleTutorial?: () => void;
  onStartSkirmish?: () => void;
  onClose: () => void;
}

export const TutorialGuideModal: React.FC<TutorialGuideModalProps> = ({
  initialTab = 'flow',
  inBattle = false,
  onStartCouncilTutorial,
  onStartBattleTutorial,
  onStartSkirmish,
  onClose,
}) => {
  const [tab, setTab] = useState<GuideTabId>(initialTab);

  const tabs: Array<{ id: GuideTabId; label: string; icon: React.ReactNode }> = [
    { id: 'flow', label: '① 1분 핵심 흐름', icon: <Sparkles size={13} /> },
    { id: 'council', label: '② 출격 전 군막', icon: <Shield size={13} /> },
    { id: 'battle', label: '③ 2.5D 전장 전술', icon: <Compass size={13} /> },
    { id: 'duel', label: '④ 일기토·설전·수집', icon: <Swords size={13} /> },
    { id: 'restart', label: '⑤ 실전 안내 재실행', icon: <Play size={13} /> },
  ];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="초한 병법서 입문 가이드">
      <div className="modal-shell koei-frame guide-modal-shell">
        <div className="modal-header">
          <h2>
            <span className="seal-stamp">兵法</span>
            초한 병법서 — 입문자 친절 가이드
          </h2>
          <button id="btn-close-guide" type="button" className="btn-koei btn-koei-sm" onClick={onClose}>
            <X size={15} /> 닫기
          </button>
        </div>

        <nav className="guide-tabs" aria-label="병법서 목차">
          {tabs.map((t) => (
            <button
              key={t.id}
              id={`guide-tab-${t.id}`}
              type="button"
              className={`camp-tab-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        <div className="guide-body">
          {tab === 'flow' && (
            <div className="guide-section">
              <p className="guide-lead">
                《초한지 화영전》은 매 전역마다 <strong>군막 정비 → 전술 전투 → 승전·포로 영입</strong>의 3단계로 진행됩니다.
                모든 시스템을 처음부터 외우실 필요 없습니다!
              </p>
              <div className="guide-flow-grid">
                <div className="guide-step-card">
                  <span className="guide-step-num">STEP 1</span>
                  <h4>군막 본영 (출격 준비)</h4>
                  <p>상단 <strong>[⚡ 자동 위임]</strong>으로 AP 4장을 한 번에 소모하고, 대장간에서 무기를 장착한 뒤 출진하세요.</p>
                </div>
                <div className="guide-step-card">
                  <span className="guide-step-num">STEP 2</span>
                  <h4>2.5D 전장 (턴제 전투)</h4>
                  <p>아군을 옮겨 적의 <strong>측면(1.2배)·배후(1.35배)</strong>를 치거나, 인접 <strong>단기접전</strong>으로 적장을 생포하세요.</p>
                </div>
                <div className="guide-step-card">
                  <span className="guide-step-num">STEP 3</span>
                  <h4>포로 영입 · 성장</h4>
                  <p>생포한 적 여걸·명장을 심문옥에서 귀순시켜 총 <strong>40인</strong>을 모으고, Lv.4/Lv.8에 관직·전직을 여세요.</p>
                </div>
              </div>
              <div className="guide-tip-box">
                <HelpCircle size={15} />
                <span>
                  패배 불이익이 없는 <strong>[연무장 수련전]</strong>이나 <strong>[3합 실습 교습전]</strong>에서 언제든 경험치·군자금·조작감을 익힐 수 있습니다!
                </span>
              </div>
              {onStartSkirmish && (
                <button
                  id="btn-start-skirmish-guide"
                  type="button"
                  className="btn-koei btn-koei-jade"
                  style={{ alignSelf: 'center' }}
                  onClick={() => {
                    onStartSkirmish();
                    onClose();
                  }}
                >
                  <Swords size={15} /> 3턴 실습형 미니 교습전 바로 체험하기
                </button>
              )}
            </div>
          )}

          {tab === 'council' && (
            <div className="guide-section">
              <div className="guide-kv-list">
                <div className="guide-kv-item">
                  <strong>⚡ 명령서(AP) & 4부 내정</strong>
                  <p>매 장마다 4장의 AP가 충전됩니다. <em>상업(세수·할인)</em>, <em>둔전(군량·절감)</em>, <em>모병(예비병·훈련)</em>, <em>치안(초기 사기·의용병)</em> 중 선택하거나, <strong>[⚡ 자동 위임]</strong> 버튼으로 최적 담당관에게 한 번에 맡기세요.</p>
                </div>
                <div className="guide-kv-item">
                  <strong>🚩 출진 군략 4종</strong>
                  <p>초보자는 기본 선택된 <strong>질풍선봉령(초기 투지 +20)</strong>이 가장 편합니다. 장기전이나 군량이 적을 때는 <strong>견벽병참령(-25%)</strong>을 고르세요.</p>
                </div>
                <div className="guide-kv-item">
                  <strong>⚔ 대장간 · 군수고</strong>
                  <p><strong>[⚡ 보유 재고 자동 장착]</strong>으로 기본 지급 장비를 바로 입히고, 여유 금화로 <strong>[구매·장착]</strong>과 <strong>5성 담금질</strong>을 진행하세요. 상업 70+면 5%, 90+면 10% 자동 할인됩니다.</p>
                </div>
                <div className="guide-kv-item">
                  <strong>🛡 편성 · 관직 · 심문옥 · 화원</strong>
                  <p><strong>편성</strong>: 1번 슬롯이 본진 총대장입니다. 손실 병력은 [일괄 완편] 한 번으로 채웁니다.<br /><strong>관직·전직</strong>: 전투 경험치로 Lv.4가 되어야 첫 승진이 열립니다(초반엔 생략 가능!).<br /><strong>심문옥</strong>: 전장에서 포로를 생포한 뒤 열어 설전·황금 예우로 등용합니다.<br /><strong>화원</strong>: 인연 Lv.4 달성 시 2인 합체 오의를 개방합니다.</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'battle' && (
            <div className="guide-section">
              <div className="guide-kv-list">
                <div className="guide-kv-item">
                  <strong>🎯 1탭 예측 → 2탭 확정 공격</strong>
                  <p>적을 <strong>1번 탭</strong>하면 예상 피해·반격·치명타·생포율 카드가 뜨고, <strong>[교전 확정]</strong> 또는 적을 다시 탭하면 전투가 실행됩니다.</p>
                </div>
                <div className="guide-kv-item">
                  <strong>🧭 4방향 측·배후 기습 & 고지대</strong>
                  <p>적의 <strong>정면 1.0×</strong> · <strong>측면 1.20×</strong> · <strong>배후 1.35×(반격 봉쇄 + 생포율 65%)</strong>! 산기슭·성채 등 높은 곳에서 치면 단차당 <strong>+8%</strong> 추가 피해가 들어갑니다.</p>
                </div>
                <div className="guide-kv-item">
                  <strong>🔥 책략 & 오의 · 합체 오의</strong>
                  <p><em>화계·빙계·경국매혹</em>은 적에게, <em>청음치유·격려무(재행동)</em>는 아군에게 사용합니다. 투지 100이 되면 단독 오의가, 인연 Lv.4 파트너가 2칸 이내에 있으면 2인 합체 오의가 열립니다.</p>
                </div>
                <div className="guide-kv-item">
                  <strong>🌾 군량 · 병참고 · 보물상자 · 위협</strong>
                  <p>매 턴 아군 병력에 비례해 군량이 줄어듭니다. 지도의 <strong>병참고(倉)</strong>를 밟아 군량을, <strong>보물상자(寶)</strong>를 밟아 금과 인수를 얻으세요. 상단 <strong>[위협]</strong> 버튼으로 적의 이동+공격 위험 범위를 볼 수 있습니다.</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'duel' && (
            <div className="guide-section">
              <div className="guide-flow-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                <div className="guide-step-card">
                  <span className="guide-step-num"><Swords size={12} /> 단기접전(일기토)</span>
                  <h4>적 바로 옆(1칸)에서 발동</h4>
                  <p>상성: <strong>강공 &gt; 방어 &gt; 견제 &gt; 강공</strong><br />투지 50 이상이면 <strong>필살 비기</strong> 사용 가능! 승리하면 적 부대를 즉시 격파하고 <strong>비군주 적장을 100% 생포</strong>합니다.</p>
                </div>
                <div className="guide-step-card">
                  <span className="guide-step-num"><MessageSquareQuote size={12} /> 설전(외교·회유·심문)</span>
                  <h4>지력·정치 기반 5합 논쟁</h4>
                  <p>상성: <strong>도리 &gt; 시세 &gt; 실리 &gt; 도리</strong><br />특수 패: <em>일갈</em>(강타), <em>궤변</em>(상성 역전), <em>진정</em>(심리 +22 회복). 승리 시 즉시 등용 및 명보물을 획득합니다.</p>
                </div>
                <div className="guide-step-card">
                  <span className="guide-step-num"><Users size={12} /> 40인 수집 · 열전</span>
                  <h4>여걸 24인 + 영웅 16인</h4>
                  <p>단기접전(100%), 배후 격파(65%), 일반 격파(40%), 외교 설전으로 모든 장수를 모아 <BookOpen size={12} style={{ verticalAlign: 'middle' }} /> <strong>40인 열전</strong>과 엔딩 후일담을 완성하세요.</p>
                </div>
              </div>
            </div>
          )}

          {tab === 'restart' && (
            <div className="guide-section" style={{ textAlign: 'center', padding: '16px 8px' }}>
              <p className="guide-lead">
                실제 화면의 버튼 위에 빛나는 가이드를 띄워 단계별로 다시 체험할 수 있습니다.
              </p>
              <div className="guide-restart-btns">
                {onStartCouncilTutorial && !inBattle && (
                  <button
                    id="btn-restart-council-tutorial"
                    type="button"
                    className="btn-koei btn-koei-primary"
                    onClick={() => {
                      onStartCouncilTutorial();
                      onClose();
                    }}
                  >
                    <Play size={15} /> 군막(출격 전) 튜토리얼 다시 시작 (6단계)
                  </button>
                )}
                {onStartBattleTutorial && inBattle && (
                  <button
                    id="btn-restart-battle-tutorial"
                    type="button"
                    className="btn-koei btn-koei-jade"
                    onClick={() => {
                      onStartBattleTutorial();
                      onClose();
                    }}
                  >
                    <Play size={15} /> 2.5D 전장 튜토리얼 다시 시작 (5단계)
                  </button>
                )}
                {onStartSkirmish && !inBattle && (
                  <button
                    id="btn-start-skirmish-restart-tab"
                    type="button"
                    className="btn-koei btn-koei-jade"
                    onClick={() => {
                      onStartSkirmish();
                      onClose();
                    }}
                  >
                    <Swords size={15} /> 실습형 3합 미니 교습전 시작
                  </button>
                )}
                {!onStartCouncilTutorial && !onStartBattleTutorial && !onStartSkirmish && (
                  <div className="guide-tip-box" style={{ justifyContent: 'center' }}>
                    <span>캠페인에 진입하면 상단 <strong>[? 병법서]</strong>에서 현재 화면의 실전 튜토리얼을 언제든 다시 시작할 수 있습니다!</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TutorialGuideModal;
