import type { CampTabId } from '../components/CouncilView';

export const TUTORIAL_STORAGE_KEY = 'chohanji_hwayeongjeon_tutorial_v1';

export interface TutorialProgressState {
  councilDone: boolean;
  battleDone: boolean;
}

export interface TutorialStepDef {
  id: string;
  title: string;
  body: string;
  tip?: string;
  targetSelector: string;
  requiredCampTab?: CampTabId;
  actionHint?: string;
}

export const COUNCIL_TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'council_stepper',
    title: '1/6 · 출전 전 군막은 딱 3단계!',
    body: '군막 화면이 복잡해 보이지만 ① 내정 집행(AP) → ② 장비·병력 정비 → ③ 전술 출진, 이 3단계만 순서대로 진행하면 완벽합니다.',
    tip: '어려우시면 상단 1단계 옆 [⚡ 자동 위임] 버튼만 누르셔도 됩니다.',
    targetSelector: '#council-prep-stepper',
    requiredCampTab: 'overview',
  },
  {
    id: 'council_ministry',
    title: '2/6 · 명령서(AP) 내정 & 자동 위임',
    body: '매 장마다 AP 4장이 주어집니다. 최적 담당관(소하·여치 등)이 이미 자동 선택되어 있으므로 [상업 진흥]을 누르거나 [⚡ 남은 AP 자동 위임]으로 한 번에 끝내 보세요!',
    tip: '상업은 세수·할인, 둔전은 군량 절감, 치안은 출진 초기 사기·의용병으로 연결됩니다.',
    targetSelector: '#ministry-section',
    requiredCampTab: 'overview',
  },
  {
    id: 'council_doctrine',
    title: '3/6 · 출진 군략(전투 보너스) 선택',
    body: '다음 전투에 적용될 방침 1개를 고릅니다. 입문자라면 기본 선택된 ★입문추천 [질풍선봉령](초기 투지 +20)으로 필살 오의를 빠르게 써보세요.',
    tip: '군량이 부족한 장기전에는 [견벽병참령](군량 소모 -25%)이 유리합니다.',
    targetSelector: '#doctrine-section',
    requiredCampTab: 'overview',
  },
  {
    id: 'council_blacksmith',
    title: '4/6 · 대장간 장비 장착과 5성 담금질',
    body: '기본 보급 무기·갑옷이나 구매한 장비를 [⚡ 보유 재고 자동 장착] 또는 [구매·장착] 한 번으로 입힐 수 있습니다. 강화한 무기는 일기토에도 반영됩니다.',
    tip: '상업 70 이상이면 전 품목 5% 할인, 90 이상이면 10% 할인이 자동 적용됩니다.',
    targetSelector: '#forge-anvil-panel',
    requiredCampTab: 'blacksmith',
  },
  {
    id: 'council_deploy',
    title: '5/6 · 출진 편성 & 일괄 완편',
    body: '전투 후 줄어든 병력은 [출진 부대 일괄 완편] 한 번으로 복구하세요. (관직·전직은 Lv.4 이후, 포로 심문옥은 적장 생포 후에 열립니다!)',
    tip: '1번 슬롯이 본진 총대장이며 [자동 정예 편성]으로 밸런스 조합도 즉시 완성됩니다.',
    targetSelector: '#deploy-toolbar',
    requiredCampTab: 'deploy',
  },
  {
    id: 'council_launch',
    title: '6/6 · 준비 완료! 전장으로 출진하세요',
    body: '이제 [전술 출진]으로 제1장을 시작하거나, 패배 불이익이 없는 [연무장 수련전]에서 가볍게 연습해 보세요. 전장에 진입하면 전투 조작법도 바로 안내해 드립니다!',
    tip: '언제든 상단 [? 병법서]에서 이 가이드를 다시 열거나 재실행할 수 있습니다.',
    targetSelector: '#btn-start-battle',
    requiredCampTab: 'overview',
  },
];

export const BATTLE_TUTORIAL_STEPS: TutorialStepDef[] = [
  {
    id: 'battle_squad',
    title: '1/5 · 아군 선택과 청옥색 이동',
    body: '상단 아군 칩이나 전장의 파란 아군을 탭하면 이동 가능한 청옥색 타일이 열립니다. 타일을 탭해 이동하고, 배경을 드래그해 카메라를 움직이세요.',
    tip: '잘못 이동했다면 공격 전 [이동 취소]로 되돌릴 수 있습니다.',
    targetSelector: '.squad-quick-bar',
  },
  {
    id: 'battle_attack',
    title: '2/5 · 1탭 예측 → 2탭 확정 & 측·배후 기습',
    body: '[공격] 상태에서 적을 1번 탭하면 피해량·반격·생포율 예측창이 열리고, 한 번 더 탭하면 확정됩니다. 적의 옆(1.2배)이나 뒤(1.35배 · 반격 봉쇄!)를 노리세요.',
    tip: '배후 기습으로 격파하면 적장 생포 확률이 40% → 65%로 크게 오릅니다.',
    targetSelector: '#btn-mode-attack',
  },
  {
    id: 'battle_context',
    title: '3/5 · 인접 단기접전(100% 생포) & 책략',
    body: '적 바로 옆(1칸)에 붙으면 우측 지휘 패널에 [단기접전(일기토)]과 [전장 회유] 버튼이 나타납니다. 일기토 승리 시 적 여걸·명장을 100% 생포합니다!',
    tip: '책략 [격려무]는 다른 아군에게 재행동을, [청음치유]는 병력 회복·정화를 부여합니다.',
    targetSelector: '.commander-controls',
  },
  {
    id: 'battle_food',
    title: '4/5 · 행군 군량과 병참고·보물상자',
    body: '매 턴 군량이 소모되며 0석이 되면 기아로 사기와 공격력이 떨어집니다. 전장의 병참고(倉)에서 군량을, 보물상자(寶)에서 금과 전직인수를 챙기세요.',
    tip: '상단 [군수품] 가방의 비상군량으로도 즉시 보급할 수 있습니다.',
    targetSelector: '.food-hud-pill',
  },
  {
    id: 'battle_endturn',
    title: '5/5 · 위협 범위 확인과 턴 종료',
    body: '상단 [위협] 버튼으로 적의 실제 이동+공격 위험 구역을 미리 볼 수 있습니다. 아군 행동을 마쳤다면 [턴 종료]로 적 턴을 진행하세요!',
    tip: '전장 상단 [? 도움말]에서 언제든 이 가이드를 다시 볼 수 있습니다.',
    targetSelector: '#btn-end-turn',
  },
];

export function loadTutorialState(): TutorialProgressState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { councilDone: false, battleDone: false };
  }
  try {
    const raw = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
    if (!raw) return { councilDone: false, battleDone: false };
    const parsed = JSON.parse(raw) as Partial<TutorialProgressState>;
    return {
      councilDone: Boolean(parsed.councilDone),
      battleDone: Boolean(parsed.battleDone),
    };
  } catch {
    return { councilDone: false, battleDone: false };
  }
}

export function saveTutorialState(next: TutorialProgressState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 저장 공간 제한 환경 안전 무시
  }
}

export function markTutorialDone(kind: 'council' | 'battle'): TutorialProgressState {
  const prev = loadTutorialState();
  const next: TutorialProgressState = {
    ...prev,
    councilDone: kind === 'council' ? true : prev.councilDone,
    battleDone: kind === 'battle' ? true : prev.battleDone,
  };
  saveTutorialState(next);
  return next;
}

export function resetTutorialState(): TutorialProgressState {
  const next: TutorialProgressState = { councilDone: false, battleDone: false };
  saveTutorialState(next);
  return next;
}
