import type { BondDialogueEvent } from '../types/game';
import { OFFICER_MAP } from './officers';

/**
 * 막사·야간 매화 화원 1:1 전신 인연(絆) 회화 시나리오
 */
export const BOND_DIALOGUES: BondDialogueEvent[] = [
  {
    id: 'bond_yuji_1',
    officerId: 'yuji',
    minLevel: 1,
    sceneTitle: '달빛 아래의 매화와 초가',
    lines: [
      { speaker: 'officer', text: '전장의 북소리가 잠시 멎으니, 이 매화 향기가 유독 짙게 다가오옵니다.' },
      { speaker: 'officer', text: '대왕과 패업의 무게는 산보다 무겁지만… 이 밤만큼은 꽃잎 떨어지는 소리에 귀를 기울여 보시겠습니까?' },
    ],
    choices: [
      {
        label: '그대의 춤과 뜻이 있기에 서초의 기개도 꺾이지 않소.',
        bondDelta: 34,
        moraleBonus: 8,
        reply: '송구하옵니다… 그 한마디면 해하의 바람도 두렵지 않을 듯하옵니다.',
      },
      {
        label: '천하가 평온해지면 강동의 매화 정자를 함께 짓겠소.',
        bondDelta: 28,
        goldBonus: 160,
        reply: '약속을 잊지 않으시리라 믿사옵니다. 저도 끝까지 곁을 지키겠어요.',
      },
      {
        label: '군량과 다음 출진 준비를 점검한 뒤 함께 차를 나누지요.',
        bondDelta: 20,
        moraleBonus: 5,
        reply: '역시 빈틈없는 분이시군요. 따뜻한 찻물을 미리 데워 두겠습니다.',
      },
    ],
  },
  {
    id: 'bond_lvzhi_1',
    officerId: 'lvzhi',
    minLevel: 1,
    sceneTitle: '등불 꺼지지 않는 정청의 찻상',
    lines: [
      { speaker: 'officer', text: '모두가 잠든 시각인데도 여기까지 발걸음을 하셨군요. 내일 장부가 마음에 걸리십니까?' },
      { speaker: 'officer', text: '난세를 끝내는 것은 칼날이 아니라 냉철한 저울입니다. 그대는 이 저울을 끝까지 쥘 각오가 있으신가요?' },
    ],
    choices: [
      {
        label: '철혈의 질서와 백성을 살피는 인의, 둘 다 놓지 않겠소.',
        bondDelta: 34,
        moraleBonus: 6,
        reply: '흥, 욕심이 크시군요. 허나 그런 대답을 내놓는 분이라면 곁을 맡길 만합니다.',
      },
      {
        label: '여황후의 안목이 곧 한나라의 반석입니다.',
        bondDelta: 28,
        goldBonus: 200,
        reply: '아첨은 좋아하지 않으나, 신뢰의 말로 받아 두지요. 내일 상업 장부를 더 다듬어 두겠습니다.',
      },
      {
        label: '오늘 밤은 정무를 접고 그저 피로를 푸시지요.',
        bondDelta: 24,
        moraleBonus: 5,
        reply: '…고맙군요. 오랜만에 차 향기가 따뜻하게 느껴집니다.',
      },
    ],
  },
  {
    id: 'bond_xufu_1',
    officerId: 'xufu',
    minLevel: 1,
    sceneTitle: '별자리가 비치는 연못의 풍수론',
    lines: [
      { speaker: 'officer', text: '보름달 옆으로 자미성이 맑게 빛나고 있습니다. 바람의 결이 심상치 않군요.' },
      { speaker: 'officer', text: '주작우선의 깃털이 이토록 따뜻하게 일렁이는 건, 곧 큰 승전의 기운이 찾아온다는 징조입니다.' },
    ],
    choices: [
      {
        label: '명자정후의 안목을 믿고 다음 전술의 바람을 맡기겠소.',
        bondDelta: 34,
        moraleBonus: 8,
        reply: '기쁜 말씀이십니다! 제 불꽃이 길을 비추어 승기를 단숨에 끌어오지요.',
      },
      {
        label: '별자리가 아닌 우리 사람들의 의지가 천명을 바꾸는 법이오.',
        bondDelta: 30,
        goldBonus: 140,
        reply: '후후, 바로 그 기개야말로 제가 읽은 "가장 귀한 상(相)"이랍니다.',
      },
      {
        label: '화공과 풍향 기록을 서고에 함께 정리해 둡시다.',
        bondDelta: 22,
        moraleBonus: 4,
        reply: '치밀한 준비는 천운을 부르는 가장 확실한 방법이지요.',
      },
    ],
  },
  {
    id: 'bond_qiji_1',
    officerId: 'qiji',
    minLevel: 1,
    sceneTitle: '연못에 번지는 옥피리의 여운',
    lines: [
      { speaker: 'officer', text: '잠시 옥피리를 불고 있었습니다. 밤바람이 차가운데 소리가 소란스럽지는 않으셨나요?' },
      { speaker: 'officer', text: '고향을 그리는 병사들이 너무 많습니다… 이 선율로 그 마음을 조금이라도 달래주고 싶었어요.' },
    ],
    choices: [
      {
        label: '그 맑은 옥적 소리가 전군을 하나로 묶고 있소.',
        bondDelta: 35,
        moraleBonus: 10,
        reply: '감사합니다… 다음 전장에서도 모두가 무사히 돌아오길 빌며 연주할게요.',
      },
      {
        label: '초와 한의 구분을 넘어 백성이 웃을 노래를 함께 부릅시다.',
        bondDelta: 30,
        moraleBonus: 6,
        reply: '언젠가 해하의 밤에도 눈물이 아닌 화합의 노래가 흐르겠지요.',
      },
      {
        label: '추운 밤이니 옥적만 챙기고 정자 안으로 드세요.',
        bondDelta: 22,
        goldBonus: 120,
        reply: '세심하신 배려에 마음이 한결 따뜻해졌습니다.',
      },
    ],
  },
  {
    id: 'bond_yingyinman_1',
    officerId: 'yingyinman',
    minLevel: 1,
    sceneTitle: '달빛에 비친 청옥비연검',
    lines: [
      { speaker: 'officer', text: '검은 거짓을 모릅니다. 칼날을 닦을 때마다 함양에서 잃어버린 옛날이 떠오릅니다.' },
      { speaker: 'officer', text: '하지만 이제는 복수가 아니라, 백성이 두려워하지 않는 내일을 위해 이 청옥검을 듭니다.' },
    ],
    choices: [
      {
        label: '진의 잔영이 아닌 그대 자신의 이름으로 새 시대를 열어주오.',
        bondDelta: 36,
        moraleBonus: 8,
        reply: '…고맙습니다. 그 믿음을 결코 저버리지 않겠다고 청옥검에 맹세하겠습니다.',
      },
      {
        label: '한 수 대련을 청해 보아도 되겠소? 검무를 보고 싶소.',
        bondDelta: 28,
        moraleBonus: 7,
        reply: '호오, 담력이 좋으시군요. 기꺼이 상대해 드리겠습니다!',
      },
      {
        label: '선대의 유산과 백성을 지키는 길이 곧 참된 속죄일 것이오.',
        bondDelta: 24,
        goldBonus: 150,
        reply: '그 말씀을 가슴 깊이 새기고 다음 출진에 임하겠습니다.',
      },
    ],
  },
  {
    id: 'bond_ziyingfei_1',
    officerId: 'ziyingfei',
    minLevel: 1,
    sceneTitle: '전국옥새에 담긴 만민의 무게',
    lines: [
      { speaker: 'officer', text: '이 녹색 옥새는 늘 얼음처럼 차갑지만, 수많은 백성의 소망이 깃들어 있습니다.' },
      { speaker: 'officer', text: '참된 군주란 이 도장을 얻은 자가 아니라, 이 도장을 부끄럽지 않게 쓰는 자겠지요.' },
    ],
    choices: [
      {
        label: '옥새의 권위보다 백성의 밥그릇을 먼저 챙기겠다고 맹세하오.',
        bondDelta: 36,
        moraleBonus: 9,
        reply: '그 대답이라면… 진의 마지막 왕실도 안심하고 새 천명을 맡길 수 있겠군요.',
      },
      {
        label: '내정의 기틀을 잡는 데 그대의 지혜가 꼭 필요하오.',
        bondDelta: 28,
        goldBonus: 220,
        reply: '기꺼이 돕겠습니다. 함양의 귀중한 법령과 장부를 정리해 두지요.',
      },
      {
        label: '언제든 무거운 마음은 내게 나누어 주시구려.',
        bondDelta: 24,
        moraleBonus: 5,
        reply: '따뜻한 말씀… 오랜만에 무거운 짐을 조금 내려놓은 듯합니다.',
      },
    ],
  },
  {
    id: 'bond_lvxu_1',
    officerId: 'lvxu',
    minLevel: 1,
    sceneTitle: '활시위를 조이는 강단의 밤',
    lines: [
      { speaker: 'officer', text: '야간 순찰을 마치고 오는 길이다. 화원이라기엔 붉은 등롱이 너무 평온하군.' },
      { speaker: 'officer', text: '내 활과 언니의 지략, 그리고 번쾌의 방패가 모였으니 서초가 아무리 강해도 뚫을 수 있다!' },
    ],
    choices: [
      {
        label: '임광후의 담력과 명중이 우리 군의 가장 날카로운 송곳이오.',
        bondDelta: 33,
        moraleBonus: 8,
        reply: '하하! 칭찬에 약하진 않지만, 기분은 나쁘지 않군! 다음 전투도 기대해라!',
      },
      {
        label: '번쾌와도 다투지 말고 오늘 밤은 편히 쉬시오.',
        bondDelta: 27,
        goldBonus: 140,
        reply: '그 곰 같은 영감과 누가 다툰다고! …그래도 신경 써줘서 고맙군.',
      },
      {
        label: '성채 공방에서 궁병대 배치를 함께 의논합시다.',
        bondDelta: 24,
        moraleBonus: 6,
        reply: '좋다! 높은 지형을 선점하는 법을 바로 짚어주지!',
      },
    ],
  },
  {
    id: 'bond_xiangxue_1',
    officerId: 'xiangxue',
    minLevel: 1,
    sceneTitle: '홍매화 아래 철창을 닦다',
    lines: [
      { speaker: 'officer', text: '어라, 이 밤에 화원에 들르다니 별일이네. 난 창날을 손질 중이었어.' },
      { speaker: 'officer', text: '강동 자제들의 명예를 지키려면 하루도 손을 놓을 수 없거든. 너도 한 수 겨뤄볼래?' },
    ],
    choices: [
      {
        label: '좋소! 그대의 기개 넘치는 창법을 가까이서 배우고 싶소.',
        bondDelta: 34,
        moraleBonus: 9,
        reply: '크하하! 역시 맘에 드는군! 그럼 살살은 안 봐준다!',
      },
      {
        label: '무리하지 말고, 우희와 함께 매화 차 한 잔 어떻소?',
        bondDelta: 28,
        moraleBonus: 6,
        reply: '우희 언니도 같이? 그럼 창을 내려놓고 잠시 쉬어도 좋겠지!',
      },
      {
        label: '강동 선봉대의 무구를 새로 정비할 군자금을 내어주겠소.',
        bondDelta: 24,
        goldBonus: 130,
        reply: '오오, 통 크네! 다음 회전에서 배로 갚아주마!',
      },
    ],
  },
];

/**
 * 개별 시나리오가 없는 무장(40인 전원 대응)에게도 성격·어록 기반 맞춤형 인연 대화를 제공
 */
export function getBondDialogueForOfficer(officerId: string, currentLevel: number): BondDialogueEvent {
  const custom = BOND_DIALOGUES.find((d) => d.officerId === officerId);
  if (custom) {
    return custom;
  }
  const officer = OFFICER_MAP[officerId];
  const name = officer ? officer.name : officerId;
  const epithet = officer?.epithet ?? '초한의 호걸';
  const deployLine = officer?.lines.deploy ?? '좋은 밤이군요. 다음 전장에 대비해 마음을 가다듬고 있습니다.';
  return {
    id: `bond_dyn_${officerId}_lv${currentLevel}`,
    officerId,
    minLevel: 1,
    sceneTitle: `${epithet} ${name}와의 야간 담소`,
    lines: [
      { speaker: 'officer', text: deployLine },
      { speaker: 'officer', text: `${officer?.traitName ?? '충의'}의 뜻으로 뭉친 동료들이 있기에, 다가오는 전투도 두렵지 않군요.` },
    ],
    choices: [
      {
        label: `${name}의 지혜와 무용을 전적으로 믿소. 함께 대업을 이룹시다.`,
        bondDelta: 30,
        moraleBonus: 7,
        reply: officer?.lines.victory ?? '그 신뢰에 부응하여 반드시 승리를 바치겠습니다.',
      },
      {
        label: '군비와 보급을 넉넉히 챙겨 둘 테니 내일을 대비해 주구려.',
        bondDelta: 24,
        goldBonus: 150,
        reply: '세심한 배려에 감사드립니다. 맡은 소임을 빈틈없이 해내겠습니다.',
      },
      {
        label: '오늘은 칼과 죽간을 내려놓고 달빛 아래 잠시 쉬어 갑시다.',
        bondDelta: 26,
        moraleBonus: 5,
        reply: '오랜만에 고요한 숨을 돌렸습니다. 함께한 이 밤을 오래 기억하겠습니다.',
      },
    ],
  };
}
