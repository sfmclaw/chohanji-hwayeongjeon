import type { TacticalStageDef, TerrainType } from '../types/game';

/**
 * 문자 코드 -> 12x10 격자 지형 맵 변환기
 * P:평원 G:초원 F:삼림 M:산악 C:성채 B:교량 R:하천 D:병참고 X:화염지대
 */
function parseGrid(rows: string[]): TerrainType[][] {
  const map: Record<string, TerrainType> = {
    P: 'plain',
    G: 'grass',
    F: 'forest',
    M: 'mountain',
    C: 'castle',
    B: 'bridge',
    R: 'river',
    D: 'depot',
    X: 'fire',
  };
  return rows.map((row) =>
    row
      .trim()
      .split('')
      .map((ch) => map[ch] ?? 'plain'),
  );
}

/**
 * 《초한지 화영전》 전 6장 대하 캠페인 (서초 패왕군 / 한 천명군 양 진영 선택 대응)
 */
export const CAMPAIGN_STAGES: TacticalStageDef[] = [
  {
    chapter: 1,
    title: '제1장: 패상과 홍문연',
    subtitle: '진의 몰락, 천명을 가르는 연회의 검무',
    locationName: '함양 · 홍문',
    mapX: 28,
    mapY: 42,
    width: 12,
    height: 10,
    grid: parseGrid([
      'MMFFPPPPMMCC',
      'MFFPGGGGPPCC',
      'FFPPPDDPPPPF',
      'GPPPRBBBRPPG',
      'GPPPRBBBRPPG',
      'FFPPGGGGPPFF',
      'PGGPFFPFGGPP',
      'PPGPFPPFPGDP',
      'CCPPGGGGPPPP',
      'CCMMFFFFPPMM',
    ]),
    maxTurns: 12,
    victoryDesc: '적 총대장 격파 또는 적 전 부대 제압',
    defeatDesc: '아군 전멸 또는 12턴 초과',
    feat: {
      id: 'feat_ch1',
      title: '홍문의 기세 제압',
      description: '8턴 이내에 승전하여 함양·홍문의 주도권을 장악',
      rewardGold: 350,
      rewardTreasureId: 'hongmen_jade',
    },
    chuAllies: [
      { officerId: 'xiangyu', x: 1, y: 8 },
      { officerId: 'yuji', x: 2, y: 7 },
      { officerId: 'fanzeng', x: 1, y: 6 },
      { officerId: 'xiangxue', x: 3, y: 7 },
      { officerId: 'xiangbo', x: 4, y: 8 },
      { officerId: 'fanling', x: 2, y: 6 },
      { officerId: 'yulian', x: 0, y: 7 },
    ],
    chuEnemies: [
      { officerId: 'liubang', x: 10, y: 1, boss: true },
      { officerId: 'zhangliang', x: 9, y: 1 },
      { officerId: 'fankuai', x: 8, y: 2 },
      { officerId: 'lvzhi', x: 10, y: 2 },
      { officerId: 'lvxu', x: 7, y: 2 },
      { officerId: 'xiaohe', x: 9, y: 3 },
    ],
    hanAllies: [
      { officerId: 'liubang', x: 1, y: 8 },
      { officerId: 'lvzhi', x: 2, y: 7 },
      { officerId: 'xufu', x: 1, y: 6 },
      { officerId: 'qiji', x: 0, y: 7 },
      { officerId: 'lvxu', x: 3, y: 7 },
      { officerId: 'zhangliang', x: 2, y: 6 },
      { officerId: 'fankuai', x: 4, y: 8 },
    ],
    hanEnemies: [
      { officerId: 'xiangyu', x: 10, y: 1, boss: true },
      { officerId: 'fanzeng', x: 9, y: 1 },
      { officerId: 'yuji', x: 10, y: 2 },
      { officerId: 'xiangxue', x: 8, y: 2 },
      { officerId: 'xiangbo', x: 7, y: 2 },
      { officerId: 'fanling', x: 9, y: 3 },
    ],
    diplomacyTargetId: 'ziyingfei',
    introChu: [
      { speakerId: 'fanzeng', text: '대왕, 홍문연의 옥결을 놓치면 훗날 한왕 유방이 가장 큰 화근이 될 것입니다!' },
      { speakerId: 'yuji', text: '힘으로만 억누르려 하면 함양의 민심이 등을 돌립니다. 지혜와 기품으로 제압하시옵소서.' },
      { speakerId: 'xiangxue', text: '말보다 창이 빠르지! 다리 너머 한군 선발대부터 쓸어버리겠다!' },
    ],
    introHan: [
      { speakerId: 'lvzhi', text: '홍문연은 덫입니다. 장량과 허부의 계책대로 패상의 교두보를 먼저 확보해야 합니다.' },
      { speakerId: 'xufu', text: '천문이 우리 한(漢)의 명운을 가리키고 있습니다. 번쾌와 여수가 앞장서 길을 열어주십시오.' },
      { speakerId: 'qiji', text: '제 옥피리 선율로 아군 장병들의 두려움을 말끔히 씻어드리겠습니다.' },
    ],
    outroChu: [
      { speakerId: 'xiangyu', text: '유방 놈은 서쪽 파촉으로 물러났구나! 이제 중원의 패권은 서초의 것이다!' },
      { speakerId: 'yuji', text: '허나 자영비 조씨가 품은 전국옥새와 관중 백성의 마음도 잊지 마소서.' },
    ],
    outroHan: [
      { speakerId: 'liubang', text: '휴우, 간신히 홍문의 칼날을 피했구려! 약법삼장으로 관중의 민심은 우리가 먼저 얻었소.' },
      { speakerId: 'lvzhi', text: '이제 파촉 한중으로 물러나 힘을 기르며 반드시 동진의 날을 준비할 것입니다.' },
    ],
    duelPairChu: ['xiangxue', 'fankuai'],
    duelPairHan: ['lvxu', 'xiangxue'],
    debatePairChu: ['fanzeng', 'zhangliang'],
    debatePairHan: ['lvzhi', 'fanzeng'],
  },
  {
    chapter: 2,
    title: '제2장: 파촉 잔도와 암도진창',
    subtitle: '험준한 잔도를 넘어 관중을 뒤흔든 기습',
    locationName: '한중 · 진창',
    mapX: 19,
    mapY: 56,
    width: 12,
    height: 10,
    grid: parseGrid([
      'MMMMFFPPPPMC',
      'MMFFPPPGGPCC',
      'FFPPDMMFPPFF',
      'GPPPMMMPPGPP',
      'FFPGGFFGGPGP',
      'GPPPRBBBRPGP',
      'FFPPPPPFFPGP',
      'PPDGGPPGPPFF',
      'CCPPFFGGPPPP',
      'CCMMFFFFPPMM',
    ]),
    maxTurns: 12,
    victoryDesc: '적 총대장 격파 또는 적 전 부대 제압',
    defeatDesc: '아군 전멸 또는 12턴 초과',
    feat: {
      id: 'feat_ch2',
      title: '진창의 번개 기동',
      description: '8턴 이내 승전 및 파청아·영음만의 신망 확보',
      rewardGold: 400,
      rewardTreasureId: 'wooden_automaton',
    },
    chuAllies: [
      { officerId: 'xiangyu', x: 1, y: 8 },
      { officerId: 'yuji', x: 2, y: 7 },
      { officerId: 'xiangying', x: 3, y: 7 },
      { officerId: 'chuyue', x: 1, y: 6 },
      { officerId: 'jilan', x: 2, y: 6 },
      { officerId: 'huanchuji', x: 0, y: 7 },
      { officerId: 'longju', x: 4, y: 8 },
    ],
    chuEnemies: [
      { officerId: 'hanxin', x: 10, y: 1, boss: true },
      { officerId: 'zhanghan', x: 9, y: 1 },
      { officerId: 'yingyinman', x: 8, y: 2 },
      { officerId: 'huangsulian', x: 9, y: 3 },
      { officerId: 'baqinger', x: 10, y: 2 },
      { officerId: 'xiaohe', x: 7, y: 2 },
    ],
    hanAllies: [
      { officerId: 'hanxin', x: 1, y: 8 },
      { officerId: 'lvzhi', x: 2, y: 7 },
      { officerId: 'xufu', x: 1, y: 6 },
      { officerId: 'huangsulian', x: 2, y: 6 },
      { officerId: 'boji', x: 0, y: 7 },
      { officerId: 'caocan', x: 3, y: 7 },
      { officerId: 'lvxu', x: 4, y: 8 },
    ],
    hanEnemies: [
      { officerId: 'zhanghan', x: 10, y: 1, boss: true },
      { officerId: 'yingyinman', x: 9, y: 1 },
      { officerId: 'baqinger', x: 10, y: 2 },
      { officerId: 'xiangying', x: 8, y: 2 },
      { officerId: 'zhonglimo', x: 7, y: 2 },
      { officerId: 'jilan', x: 9, y: 3 },
    ],
    diplomacyTargetId: 'yingyinman',
    introChu: [
      { speakerId: 'xiangying', text: '잔도를 불태운 줄 알았더니 한나라 놈들이 진창으로 기습해 왔다!' },
      { speakerId: 'chuyue', text: '산악 너머로 진 비검단과 기관거가 움직이고 있어요. 밤바람을 타서 측면을 치죠!' },
    ],
    introHan: [
      { speakerId: 'hanxin', text: '잔도를 고치는 척하며 진창으로 우회했다. 옹왕 장한의 뒤를 단숨에 찌르자!' },
      { speakerId: 'huangsulian', text: '목우기관거가 험로를 모두 넘었습니다! 파촉의 보급선도 문제없습니다!' },
    ],
    outroChu: [
      { speakerId: 'jilan', text: '진창의 공세를 막아내어 관중 방어선을 굳혔습니다. 다음은 팽성 회전이군요.' },
    ],
    outroHan: [
      { speakerId: 'hanxin', text: '삼진이 평정되었다! 이제 패왕 항우의 본거지 팽성을 향해 동진한다!' },
    ],
    duelPairChu: ['xiangying', 'yingyinman'],
    duelPairHan: ['caocan', 'zhanghan'],
    debatePairChu: ['jilan', 'xiaohe'],
    debatePairHan: ['xufu', 'jilan'],
  },
  {
    chapter: 3,
    title: '제3장: 팽성 대전과 수수의 격류',
    subtitle: '3만 철기로 56만 대군을 뒤흔든 기동 회전',
    locationName: '팽성 · 수수',
    mapX: 64,
    mapY: 46,
    width: 12,
    height: 10,
    grid: parseGrid([
      'CCPPPPGGGGCC',
      'CPPPRRBBBRPC',
      'FFPPRRPPPRPP',
      'GPPPPGGGGPPP',
      'DPGFFPPPPGGP',
      'GPGGPFFPGGPD',
      'PPPRBBBRPPPP',
      'FFPRPPPRPPFF',
      'CCPPGGGGPPPP',
      'CCMMFFFFPPMM',
    ]),
    maxTurns: 12,
    victoryDesc: '적 총대장 격파 또는 적 전 부대 제압',
    defeatDesc: '아군 전멸 또는 12턴 초과',
    feat: {
      id: 'feat_ch3',
      title: '수수 격류의 제압',
      description: '8턴 이내에 팽성 교량선을 장악하고 승전',
      rewardGold: 450,
      rewardTreasureId: 'deep_jade_pendant',
    },
    chuAllies: [
      { officerId: 'xiangyu', x: 1, y: 8 },
      { officerId: 'yuji', x: 2, y: 7 },
      { officerId: 'xiangxue', x: 3, y: 7 },
      { officerId: 'longju', x: 4, y: 8 },
      { officerId: 'fanling', x: 1, y: 6 },
      { officerId: 'yulian', x: 0, y: 7 },
      { officerId: 'jibu', x: 2, y: 6 },
    ],
    chuEnemies: [
      { officerId: 'liubang', x: 10, y: 1, boss: true },
      { officerId: 'chenping', x: 9, y: 1 },
      { officerId: 'lvzhi', x: 10, y: 2 },
      { officerId: 'caocan', x: 8, y: 2 },
      { officerId: 'fankuai', x: 7, y: 2 },
      { officerId: 'luyuan', x: 9, y: 3 },
      { officerId: 'yinji', x: 10, y: 0 },
    ],
    hanAllies: [
      { officerId: 'liubang', x: 1, y: 8 },
      { officerId: 'lvzhi', x: 2, y: 7 },
      { officerId: 'xufu', x: 1, y: 6 },
      { officerId: 'chenping', x: 2, y: 6 },
      { officerId: 'luyuan', x: 0, y: 7 },
      { officerId: 'yinji', x: 3, y: 7 },
      { officerId: 'caocan', x: 4, y: 8 },
    ],
    hanEnemies: [
      { officerId: 'xiangyu', x: 10, y: 1, boss: true },
      { officerId: 'longju', x: 9, y: 1 },
      { officerId: 'yuji', x: 10, y: 2 },
      { officerId: 'xiangxue', x: 8, y: 2 },
      { officerId: 'fanling', x: 7, y: 2 },
      { officerId: 'jibu', x: 9, y: 3 },
      { officerId: 'chuyue', x: 10, y: 0 },
    ],
    diplomacyTargetId: 'weitai',
    introChu: [
      { speakerId: 'xiangyu', text: '한나라가 내 도읍 팽성에서 주연을 벌인다고? 정예 철기 3만이면 족하다!' },
      { speakerId: 'fanling', text: '수수 강변의 교량을 틀어쥐면 제후 연합군은 스스로 무너집니다!' },
    ],
    introHan: [
      { speakerId: 'chenping', text: '항우가 회군하고 있습니다! 서둘러 팽성에서 진형을 수습하지 않으면 수수가 무덤이 됩니다!' },
      { speakerId: 'luyuan', text: '어머니, 제가 아군 장병들의 곁을 지키며 물러서지 않겠습니다!' },
    ],
    outroChu: [
      { speakerId: 'xiangyu', text: '팽성을 되찾고 수수를 붉게 물들였다! 누가 서초의 기병을 막을 수 있겠느냐!' },
    ],
    outroHan: [
      { speakerId: 'lvzhi', text: '치열한 위기를 버텨냈다. 이제 정형 방면의 한신과 양나라의 유격전을 기다릴 차례다.' },
    ],
    duelPairChu: ['xiangyu', 'caocan'],
    duelPairHan: ['caocan', 'longju'],
    debatePairChu: ['fanling', 'lvzhi'],
    debatePairHan: ['lvzhi', 'fanling'],
  },
  {
    chapter: 4,
    title: '제4장: 정형 배수진과 황하 도하',
    subtitle: '강을 등지고 죽음에서 승리를 빚어낸 병법의 정점',
    locationName: '정형구 · 황하',
    mapX: 48,
    mapY: 24,
    width: 12,
    height: 10,
    grid: parseGrid([
      'MMMMFFPPPPMC',
      'MMRRRRBBBRPC',
      'FFRRRRPPPRPP',
      'GPPPPGGGGPPP',
      'DPGFFPPFFGGP',
      'GPGGPPXPPGGP',
      'PPPRBBBRPPPP',
      'FFPPDDDDPPFF',
      'CCPPGGGGPPPP',
      'CCMMFFFFPPMM',
    ]),
    maxTurns: 12,
    victoryDesc: '적 총대장 격파 또는 적 전 부대 제압',
    defeatDesc: '아군 전멸 또는 12턴 초과',
    feat: {
      id: 'feat_ch4',
      title: '배수진의 기적',
      description: '9턴 이내 승전 및 북부 전략 요충지 정형 탈환',
      rewardGold: 500,
      rewardTreasureId: 'han_tally',
    },
    chuAllies: [
      { officerId: 'jibu', x: 1, y: 8 },
      { officerId: 'jilan', x: 2, y: 7 },
      { officerId: 'zhonglimo', x: 3, y: 7 },
      { officerId: 'xiangying', x: 4, y: 8 },
      { officerId: 'chuyue', x: 1, y: 6 },
      { officerId: 'huanchuji', x: 2, y: 6 },
      { officerId: 'yuji', x: 0, y: 7 },
    ],
    chuEnemies: [
      { officerId: 'hanxin', x: 10, y: 1, boss: true },
      { officerId: 'boji', x: 9, y: 1 },
      { officerId: 'zhaoji', x: 10, y: 2 },
      { officerId: 'guanfuren', x: 8, y: 2 },
      { officerId: 'zhangliang', x: 7, y: 2 },
      { officerId: 'pengyue', x: 9, y: 3 },
      { officerId: 'huangsulian', x: 10, y: 0 },
    ],
    hanAllies: [
      { officerId: 'hanxin', x: 1, y: 8 },
      { officerId: 'boji', x: 2, y: 7 },
      { officerId: 'zhaoji', x: 1, y: 6 },
      { officerId: 'guanfuren', x: 0, y: 7 },
      { officerId: 'qiji', x: 2, y: 6 },
      { officerId: 'zhangliang', x: 3, y: 7 },
      { officerId: 'pengyue', x: 4, y: 8 },
    ],
    hanEnemies: [
      { officerId: 'jibu', x: 10, y: 1, boss: true },
      { officerId: 'jilan', x: 9, y: 1 },
      { officerId: 'zhonglimo', x: 10, y: 2 },
      { officerId: 'xiangying', x: 8, y: 2 },
      { officerId: 'chuyue', x: 7, y: 2 },
      { officerId: 'huanchuji', x: 9, y: 3 },
      { officerId: 'fanzeng', x: 10, y: 0 },
    ],
    diplomacyTargetId: 'tianliuer',
    introChu: [
      { speakerId: 'jilan', text: '한신이 강을 등지고 섰습니다. 섣불리 달려들면 배후의 깃발을 빼앗기니 침착히 대응합시다!' },
      { speakerId: 'jibu', text: '장창 방진으로 강변을 굳게 막아 한신의 기동을 봉쇄하겠다!' },
    ],
    introHan: [
      { speakerId: 'hanxin', text: '병법에 이르길 사지에 두어야 비로소 산다 했다. 오늘 강을 등지고 천하를 놀라게 하자!' },
      { speakerId: 'boji', text: '박희와 관부인이 병참과 의술로 장병들의 뒤를 빈틈없이 받치겠습니다.' },
    ],
    outroChu: [
      { speakerId: 'jibu', text: '배수진의 기세를 꺾어냈다! 이제 제나라 유수 전선으로 집결한다!' },
    ],
    outroHan: [
      { speakerId: 'hanxin', text: '정형구 평정 완료! 이제 산동 제나라와 유수의 수공으로 항우의 숨통을 조인다!' },
    ],
    duelPairChu: ['jibu', 'hanxin'],
    duelPairHan: ['hanxin', 'jibu'],
    debatePairChu: ['jilan', 'boji'],
    debatePairHan: ['boji', 'jilan'],
  },
  {
    chapter: 5,
    title: '제5장: 유수 대전과 북방 외교전',
    subtitle: '동해의 격류와 초원·회남이 맞물리는 분수령',
    locationName: '유수 · 제',
    mapX: 80,
    mapY: 32,
    width: 12,
    height: 10,
    grid: parseGrid([
      'CCFFPPPPGGCC',
      'CPPPRRBBBRPC',
      'FFPPRRPPPRPP',
      'GPPPRRPPPRPP',
      'DPGFFRBRRFGP',
      'GPGGPPXPPGGP',
      'PPPRBBBRPPPP',
      'FFPPGGGGPPFF',
      'CCPPDDDDPPPP',
      'CCMMFFFFPPMM',
    ]),
    maxTurns: 13,
    victoryDesc: '적 총대장 격파 또는 적 전 부대 제압',
    defeatDesc: '아군 전멸 또는 13턴 초과',
    feat: {
      id: 'feat_ch5',
      title: '유수 수공의 돌파',
      description: '9턴 이내 승전 및 북방·회남 세력 규합',
      rewardGold: 550,
      rewardTreasureId: 'steppe_crown',
    },
    chuAllies: [
      { officerId: 'longju', x: 1, y: 8 },
      { officerId: 'zhonglimo', x: 2, y: 7 },
      { officerId: 'fanling', x: 3, y: 7 },
      { officerId: 'xiangxue', x: 4, y: 8 },
      { officerId: 'yulian', x: 0, y: 7 },
      { officerId: 'yuji', x: 1, y: 6 },
      { officerId: 'fanzeng', x: 2, y: 6 },
    ],
    chuEnemies: [
      { officerId: 'yingbu', x: 10, y: 1, boss: true },
      { officerId: 'hanxin', x: 9, y: 1 },
      { officerId: 'xufu', x: 10, y: 2 },
      { officerId: 'chenping', x: 8, y: 2 },
      { officerId: 'lvxu', x: 7, y: 2 },
      { officerId: 'yinji', x: 9, y: 3 },
      { officerId: 'fankuai', x: 10, y: 0 },
    ],
    hanAllies: [
      { officerId: 'hanxin', x: 1, y: 8 },
      { officerId: 'xufu', x: 2, y: 7 },
      { officerId: 'lvxu', x: 3, y: 7 },
      { officerId: 'yingbu', x: 4, y: 8 },
      { officerId: 'qiji', x: 0, y: 7 },
      { officerId: 'chenping', x: 2, y: 6 },
      { officerId: 'fankuai', x: 1, y: 6 },
    ],
    hanEnemies: [
      { officerId: 'longju', x: 10, y: 1, boss: true },
      { officerId: 'fanzeng', x: 9, y: 1 },
      { officerId: 'zhonglimo', x: 10, y: 2 },
      { officerId: 'xiangxue', x: 8, y: 2 },
      { officerId: 'fanling', x: 7, y: 2 },
      { officerId: 'yulian', x: 9, y: 3 },
      { officerId: 'xiangyu', x: 10, y: 0 },
    ],
    diplomacyTargetId: 'moduyanji',
    introChu: [
      { speakerId: 'longju', text: '한신과 배신자 영포가 강 건너에 포진했다! 오늘 유수에서 서초의 무명을 세우겠다!' },
      { speakerId: 'fanzeng', text: '강 상류의 물길을 반드시 경계하고 허부의 화공과 진평의 이간을 꿰뚫어야 하오.' },
    ],
    introHan: [
      { speakerId: 'xufu', text: '바람이 동쪽으로 불고 있습니다. 유수 강변에서 주작우선과 한신 대장군의 계책이 만납니다!' },
      { speakerId: 'yingbu', text: '옛 앙금을 씻고 돌격해 주마! 용저의 목은 내 것이다!' },
    ],
    outroChu: [
      { speakerId: 'longju', text: '유수를 지켜냈다! 이제 마지막 결전지 해하에서 모든 승부를 가리자!' },
    ],
    outroHan: [
      { speakerId: 'hanxin', text: '이제 초나라의 날개가 모두 꺾였다. 전군 해하로 집결하라!' },
    ],
    duelPairChu: ['longju', 'yingbu'],
    duelPairHan: ['yingbu', 'longju'],
    debatePairChu: ['fanzeng', 'chenping'],
    debatePairHan: ['xufu', 'fanzeng'],
  },
  {
    chapter: 6,
    title: '최종장: 해하 결전과 사면초가',
    subtitle: '천하의 패자와 여걸들이 운명을 건 최후의 일전',
    locationName: '해하 · 오강',
    mapX: 68,
    mapY: 66,
    width: 12,
    height: 10,
    grid: parseGrid([
      'CCMMFFGGMMCC',
      'CPPPRBBBRPPC',
      'FFPGGXGGGPFF',
      'GPPFFCCFFPPG',
      'DPGFFCCFFGPD',
      'GPPGGXXGGPPG',
      'FFPPRBBBRPFF',
      'PPGPGGGGPGPP',
      'CCPPFFGGPPCC',
      'CCMMFFFFMMCC',
    ]),
    maxTurns: 15,
    victoryDesc: '적 최고 사령관 격파 및 해하 중앙 성채 장악',
    defeatDesc: '아군 전멸 또는 15턴 초과',
    feat: {
      id: 'feat_ch6',
      title: '천하귀일 · 사면초가 돌파',
      description: '10턴 이내에 최종 결전을 완승하여 진정한 태평을 개창',
      rewardGold: 1000,
      rewardTreasureId: 'imperial_seal',
    },
    chuAllies: [
      { officerId: 'xiangyu', x: 5, y: 8 },
      { officerId: 'yuji', x: 6, y: 8 },
      { officerId: 'fanzeng', x: 4, y: 8 },
      { officerId: 'longju', x: 3, y: 7 },
      { officerId: 'xiangxue', x: 7, y: 7 },
      { officerId: 'fanling', x: 4, y: 7 },
      { officerId: 'xiangying', x: 8, y: 7 },
      { officerId: 'jilan', x: 2, y: 7 },
    ],
    chuEnemies: [
      { officerId: 'liubang', x: 5, y: 1, boss: true },
      { officerId: 'hanxin', x: 6, y: 1 },
      { officerId: 'lvzhi', x: 4, y: 1 },
      { officerId: 'xufu', x: 7, y: 2 },
      { officerId: 'qiji', x: 3, y: 2 },
      { officerId: 'zhangliang', x: 6, y: 2 },
      { officerId: 'lvxu', x: 8, y: 2 },
      { officerId: 'caocan', x: 2, y: 2 },
    ],
    hanAllies: [
      { officerId: 'liubang', x: 5, y: 8 },
      { officerId: 'hanxin', x: 6, y: 8 },
      { officerId: 'lvzhi', x: 4, y: 8 },
      { officerId: 'xufu', x: 7, y: 7 },
      { officerId: 'qiji', x: 3, y: 7 },
      { officerId: 'lvxu', x: 4, y: 7 },
      { officerId: 'zhangliang', x: 8, y: 7 },
      { officerId: 'boji', x: 2, y: 7 },
    ],
    hanEnemies: [
      { officerId: 'xiangyu', x: 5, y: 1, boss: true },
      { officerId: 'yuji', x: 6, y: 1 },
      { officerId: 'fanzeng', x: 4, y: 1 },
      { officerId: 'longju', x: 7, y: 2 },
      { officerId: 'xiangxue', x: 3, y: 2 },
      { officerId: 'fanling', x: 6, y: 2 },
      { officerId: 'jibu', x: 8, y: 2 },
      { officerId: 'zhonglimo', x: 2, y: 2 },
    ],
    diplomacyTargetId: 'xiangbo',
    introChu: [
      { speakerId: 'yuji', text: '사면에서 초나라 노래가 들려오나… 대왕, 저는 결코 쓰러지지 않고 마지막까지 함께 춤추겠습니다!' },
      { speakerId: 'xiangyu', text: '좋다! 오강으로 물러나지 않으리라! 오늘 해하에서 서초의 새 천하를 세운다!' },
    ],
    introHan: [
      { speakerId: 'qiji', text: '사면초가의 선율이 울려 퍼집니다. 피를 줄이고 대업을 매듭지을 마지막 밤이군요.' },
      { speakerId: 'lvzhi', text: '여걸과 영웅들이여, 마침내 사백 년 태평의 문을 여는 최후의 진군이다!' },
    ],
    outroChu: [
      { speakerId: 'xiangyu', text: '해하의 밤이 밝았다! 우희와 아부, 강동의 여걸들 덕분에 패왕의 이름이 영원히 빛나리라!' },
      { speakerId: 'yuji', text: '이제 칼을 거두고, 백성이 눈물 없는 봄을 맞이하도록 어진 정치를 펼쳐주소서.' },
    ],
    outroHan: [
      { speakerId: 'liubang', text: '패왕 항우조차 꺾었구려! 여치, 허부, 척희, 한신, 장량, 소하… 모두가 천하를 열었소!' },
      { speakerId: 'lvzhi', text: '이제 전란을 끝내고 천하의 법도와 휴양생식의 시대를 선포하리라.' },
    ],
    duelPairChu: ['xiangyu', 'hanxin'],
    duelPairHan: ['hanxin', 'xiangyu'],
    debatePairChu: ['yuji', 'qiji'],
    debatePairHan: ['qiji', 'yuji'],
  },
];

/**
 * 지형 격자 기반 2.5D 아이소메트릭 고저차 맵(0~2) 생성
 * 산악은 고도 2, 성채·삼림·병참고는 고도 1, 하천·교량·평원·화염은 고도 0, 산악 인접 초원은 언덕(고도 1)
 */
export function deriveElevationGrid(grid: TerrainType[][]): number[][] {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  return grid.map((row, y) =>
    row.map((t, x) => {
      if (t === 'mountain') return 2;
      if (t === 'river' || t === 'bridge' || t === 'fire') return 0;
      if (t === 'castle' || t === 'forest' || t === 'depot') return 1;
      if (t === 'grass') {
        const nearMtn = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const nx = x + dx;
          const ny = y + dy;
          return ny >= 0 && ny < h && nx >= 0 && nx < w && grid[ny][nx] === 'mountain';
        });
        return nearMtn ? 1 : 0;
      }
      return 0;
    }),
  );
}

const STAGE_META_V2: Record<number, Pick<TacticalStageDef, 'chests' | 'depotFood' | 'maxDeploySlots' | 'reinforcements'>> = {
  1: {
    depotFood: 320,
    maxDeploySlots: 7,
    chests: [
      { id: 'ch1_chest_1', x: 5, y: 2, gold: 220, consumableId: 'herb_pack', label: '홍문 비약함' },
      { id: 'ch1_chest_2', x: 10, y: 7, gold: 260, consumableId: 'promotion_seal', label: '함양 관인함' },
    ],
    reinforcements: [
      { turn: 5, spawns: [{ officerId: 'zhonglimo', x: 11, y: 3 }] },
    ],
  },
  2: {
    depotFood: 340,
    maxDeploySlots: 7,
    chests: [
      { id: 'ch2_chest_1', x: 4, y: 2, gold: 260, consumableId: 'fire_oil', label: '진창 화약함' },
      { id: 'ch2_chest_2', x: 10, y: 6, gold: 280, equipmentId: 'wpn_iron_blade', label: '관중 무기고' },
    ],
    reinforcements: [
      { turn: 4, spawns: [{ officerId: 'jibu', x: 11, y: 5 }] },
    ],
  },
  3: {
    depotFood: 360,
    maxDeploySlots: 7,
    chests: [
      { id: 'ch3_chest_1', x: 0, y: 4, gold: 300, consumableId: 'field_ration', label: '수수 군량궤' },
      { id: 'ch3_chest_2', x: 11, y: 5, gold: 320, consumableId: 'promotion_seal', label: '팽성 병부함' },
    ],
    reinforcements: [
      { turn: 4, spawns: [{ officerId: 'fankuai', x: 11, y: 2 }] },
    ],
  },
  4: {
    depotFood: 380,
    maxDeploySlots: 7,
    chests: [
      { id: 'ch4_chest_1', x: 0, y: 4, gold: 320, equipmentId: 'arm_iron_scale', label: '정형 갑주함' },
      { id: 'ch4_chest_2', x: 5, y: 7, gold: 300, consumableId: 'clear_pill', label: '황하 의약궤' },
    ],
    reinforcements: [
      { turn: 5, spawns: [{ officerId: 'pengyue', x: 11, y: 3 }] },
    ],
  },
  5: {
    depotFood: 400,
    maxDeploySlots: 7,
    chests: [
      { id: 'ch5_chest_1', x: 0, y: 4, gold: 340, consumableId: 'promotion_seal', label: '유수 봉인함' },
      { id: 'ch5_chest_2', x: 5, y: 8, gold: 360, equipmentId: 'mnt_scout_pony', label: '북방 마구함' },
    ],
    reinforcements: [
      { turn: 5, spawns: [{ officerId: 'yingbu', x: 11, y: 2 }, { officerId: 'caocan', x: 11, y: 4 }] },
    ],
  },
  6: {
    depotFood: 420,
    maxDeploySlots: 8,
    chests: [
      { id: 'ch6_chest_1', x: 0, y: 4, gold: 450, consumableId: 'herb_pack', label: '해하 비보함' },
      { id: 'ch6_chest_2', x: 11, y: 4, gold: 450, consumableId: 'fire_oil', label: '오강 신기함' },
      { id: 'ch6_chest_3', x: 5, y: 3, gold: 500, consumableId: 'promotion_seal', label: '천명 옥함' },
    ],
    reinforcements: [
      { turn: 5, spawns: [{ officerId: 'fankuai', x: 1, y: 1 }, { officerId: 'longju', x: 10, y: 1 }] },
    ],
  },
};

const FEAT_MAX_TURNS: Record<number, number> = {
  1: 8,
  2: 8,
  3: 8,
  4: 9,
  5: 9,
  6: 10,
};

// 전 6장에 v2.0 고저차·보물상자·증원·특훈 목표 턴 메타데이터 주입
for (const st of CAMPAIGN_STAGES) {
  const extra = STAGE_META_V2[st.chapter];
  st.elevationGrid = deriveElevationGrid(st.grid);
  st.feat.maxTurns = FEAT_MAX_TURNS[st.chapter] ?? 8;
  if (extra) {
    st.chests = extra.chests;
    st.depotFood = extra.depotFood;
    st.maxDeploySlots = extra.maxDeploySlots;
    st.reinforcements = extra.reinforcements;
  }
}

/**
 * 제0장: 본영 연무장 모의 수련전 (반복 플레이용 EXP · 군자금 · 전직인수 파밍)
 */
const TRAINING_GRID = parseGrid([
  'MMFFPPPPMMCC',
  'MFFPGGGGPPCC',
  'FFPPDGGPPPDF',
  'GPPPPGGPPPPG',
  'GPPPGGGGPPPG',
  'FFGGFPPFGGFF',
  'PGGPGGGGPGGP',
  'PPGPFPPFPGPP',
  'CCPPGGGGPPPP',
  'CCMMFFFFPPMM',
]);

export const TRAINING_STAGE: TacticalStageDef = {
  chapter: 0,
  isTraining: true,
  maxDeploySlots: 6,
  title: '연무장: 군막 합동 수련전',
  subtitle: '실전 감각과 경험치·전직인수를 쌓는 반복 모의 전역',
  locationName: '본영 연무장',
  mapX: 50,
  mapY: 50,
  width: 12,
  height: 10,
  grid: TRAINING_GRID,
  elevationGrid: deriveElevationGrid(TRAINING_GRID),
  depotFood: 300,
  chests: [
    { id: 'tr_chest_1', x: 4, y: 2, gold: 200, consumableId: 'herb_pack', label: '수련 약초궤' },
    { id: 'tr_chest_2', x: 10, y: 2, gold: 240, consumableId: 'promotion_seal', label: '교관 인수함' },
  ],
  maxTurns: 10,
  victoryDesc: '연무장 교관 부대 제압 또는 총대장 격파',
  defeatDesc: '아군 전멸 또는 10턴 초과',
  feat: {
    id: 'feat_training',
    title: '일취월장 연무',
    description: '6턴 이내에 교관진을 제압하면 전직인수 + 군자금 추가 포상',
    maxTurns: 6,
    rewardGold: 280,
  },
  chuAllies: [
    { officerId: 'xiangyu', x: 2, y: 8 },
    { officerId: 'yuji', x: 3, y: 7 },
    { officerId: 'xiangxue', x: 4, y: 7 },
    { officerId: 'fanling', x: 2, y: 6 },
    { officerId: 'yulian', x: 1, y: 7 },
    { officerId: 'jibu', x: 3, y: 6 },
  ],
  chuEnemies: [
    { officerId: 'zhanghan', x: 9, y: 1, boss: true },
    { officerId: 'yingyinman', x: 8, y: 2 },
    { officerId: 'baqinger', x: 7, y: 2 },
    { officerId: 'tianliuer', x: 9, y: 3 },
    { officerId: 'weitai', x: 6, y: 3 },
  ],
  hanAllies: [
    { officerId: 'liubang', x: 2, y: 8 },
    { officerId: 'lvzhi', x: 3, y: 7 },
    { officerId: 'xufu', x: 2, y: 6 },
    { officerId: 'qiji', x: 1, y: 7 },
    { officerId: 'lvxu', x: 4, y: 7 },
    { officerId: 'fankuai', x: 3, y: 6 },
  ],
  hanEnemies: [
    { officerId: 'zhanghan', x: 9, y: 1, boss: true },
    { officerId: 'yingyinman', x: 8, y: 2 },
    { officerId: 'baqinger', x: 7, y: 2 },
    { officerId: 'tianliuer', x: 9, y: 3 },
    { officerId: 'weitai', x: 6, y: 3 },
  ],
  diplomacyTargetId: 'weitai',
  introChu: [
    { speakerId: 'yuji', text: '출진 전 연무장에서 합을 맞춰 병력을 다지고 새 무장들의 실력을 키워 두시지요.' },
    { speakerId: 'xiangxue', text: '측면과 배후 기습, 고지대 사격의 감각을 오늘 확실히 익히겠다!' },
  ],
  introHan: [
    { speakerId: 'lvzhi', text: '새로 합류한 여걸들과 함께 실전 모의훈련을 진행합니다. 상자 속 전직인수도 챙기십시오.' },
    { speakerId: 'xufu', text: '지형의 고저차와 4방향 기습을 몸에 익히면 어떤 강적도 두렵지 않습니다.' },
  ],
  outroChu: [
    { speakerId: 'xiangyu', text: '좋다! 전군의 기세가 하늘을 찌르는구나. 이제 본 전역으로 나아가자!' },
  ],
  outroHan: [
    { speakerId: 'liubang', text: '다들 훌륭했소! 군막으로 돌아가 병력을 보충하고 장비를 다듬읍시다!' },
  ],
};

const SKIRMISH_GRID = parseGrid([
  'MMFFPPPPMMCC',
  'MFFPPGGPPPCC',
  'FFPPPGCPPPFF',
  'GPPPPPPPPPPG',
  'GPPPPGGPPPPG',
  'FFPPDPGPPFFF',
  'PGGPGGGGPGGP',
  'PPGPPPPPGGPP',
  'CCPPGGGGPPPP',
  'CCMMFFFFPPMM',
]);

/**
 * 제-1장: 장량·범증의 3합 실습형 미니 교습전 (기동·보급 → 측/배후 → 단기접전·책략·오의 체험)
 */
export const TUTORIAL_SKIRMISH_STAGE: TacticalStageDef = {
  chapter: -1,
  isTraining: true,
  isTutorialSkirmish: true,
  maxDeploySlots: 2,
  title: '입문 교습전: 장량·범증의 3합 실전 병법',
  subtitle: '이동·보급, 측·배후 기습, 단기접전·책략·오의를 3턴 안에 체험하는 실습형 전장',
  locationName: '본영 교습 협곡',
  mapX: 46,
  mapY: 54,
  width: 12,
  height: 10,
  grid: SKIRMISH_GRID,
  elevationGrid: deriveElevationGrid(SKIRMISH_GRID),
  depotFood: 300,
  chests: [
    { id: 'skirmish_chest_1', x: 4, y: 5, gold: 180, consumableId: 'herb_pack', label: '교습 보급함' },
  ],
  maxTurns: 8,
  victoryDesc: '수석 교관 장한 격파 또는 교관 부대 전원 제압',
  defeatDesc: '아군 전멸 또는 8턴 초과',
  feat: {
    id: 'feat_skirmish',
    title: '병법 삼합 통달',
    description: '4턴 이내에 실전 3대 과제를 익히고 교관진을 제압',
    maxTurns: 4,
    rewardGold: 260,
  },
  chuAllies: [
    { officerId: 'xiangyu', x: 3, y: 6 },
    { officerId: 'yuji', x: 1, y: 7 },
  ],
  chuEnemies: [
    { officerId: 'caocan', x: 5, y: 4 },
    { officerId: 'zhanghan', x: 6, y: 2, boss: true },
  ],
  hanAllies: [
    { officerId: 'hanxin', x: 3, y: 6 },
    { officerId: 'xufu', x: 1, y: 7 },
  ],
  hanEnemies: [
    { officerId: 'zhonglimo', x: 5, y: 4 },
    { officerId: 'zhanghan', x: 6, y: 2, boss: true },
  ],
  diplomacyTargetId: 'zhonglimo',
  introChu: [
    { speakerId: 'yuji', text: '대왕, 오늘은 병참고(倉)·보물상자(寶)와 측·배후 기습, 그리고 제 오의와 단기접전을 익히는 3합 교습전입니다.' },
    { speakerId: 'xiangyu', text: '좋다! 아군 투지가 100으로 충만하니 우희의 연환무 컷신과 패왕참을 마음껏 시험해 보자꾸나!' },
  ],
  introHan: [
    { speakerId: 'xufu', text: '처음 전장에 오신 주공을 위해 ① 기동·보급 ② 측·배후 공격 ③ 책략·오의·단기접전 3대 과제를 준비했습니다.' },
    { speakerId: 'hanxin', text: '허부의 홍련 화계와 제 배수사면 컷신을 직접 펼쳐 보며 명장의 감각을 익혀 보십시오!' },
  ],
  outroChu: [
    { speakerId: 'yuji', text: '훌륭하옵니다! 이제 본 전역에 나가셔도 패왕과 화영의 병법을 거침없이 펼치실 수 있습니다.' },
  ],
  outroHan: [
    { speakerId: 'xufu', text: '완벽합니다! 첫 교습 정착 포상으로 군자금 300냥과 회복약초를 군막에 보내드립니다.' },
  ],
};

export function getStageByChapter(chapter: number): TacticalStageDef {
  if (chapter === -1) return TUTORIAL_SKIRMISH_STAGE;
  if (chapter === 0) return TRAINING_STAGE;
  return CAMPAIGN_STAGES.find((s) => s.chapter === chapter) ?? CAMPAIGN_STAGES[0];
}
