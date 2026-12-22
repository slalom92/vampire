// 밸런스 수치 모음. 재미를 조절할 때는 이 파일만 고치면 됩니다.
// 스테이지별 목표와 난이도는 src/stages.js에 있다.

export const PLAYER = {
  hp: 100, blood: 100, startBlood: 100,
  walk: 6.4, carryMul: 0.75, jump: 9, gravity: 24,
  dashSpeed: 20, dashTime: 0.18, dashCooldown: 0.7,
  clawDamage: 14, clawRange: 2.9, clawCooldown: 0.34, clawBlood: 7,
};

export const BAT = {
  speed: 12, lift: 8, turn: 1.9, // 수평 속도, 상승·하강 속도, 자이로 회전 속도
  duration: 14, // duration: 가득 찬 게이지로 나는 시간(초)
};

export const ZOOM = { min: 0.55, max: 2, step: 0.14, speed: 1.1 }; // 카메라 거리 배율: 가장 가까이, 가장 멀리, 한 번 누를 때, 누르고 있을 때 초당

export const FEED = { range: 2.4, time: 1.7, hp: 30, blood: 55 };

export const HUNTER = {
  hp: 70, walk: 2.4, chase: 5.3, sight: 17, sightLit: 26,
  damage: 24, darkMul: 0.55, windup: 0.55, range: 2.7, recover: 0.85, lose: 7,
};

export const PRIEST = { hp: 28, walk: 1.8, crossRange: 20, crossDamage: 13 };

export const SUN = { damage: 22, warnAt: 30 };

export const GYRO = {
  dead: 6,        // 이 각도(도)까지는 무시
  full: 24,       // 이 각도(도)만큼 기울이면 최대 회전
  look: 1.25,     // 걸을 때 폰을 돌린 각도 대비 시점 회전 배율
};

/* ---------- 사냥꾼 진영 ---------- */
export const HUNT = {
  hp: 100, hpPerLv: 10, dmgPerLv: 0.08,
  dark: { deal: 0.4, taken: 1.4 },                       // 어둠 속: 주는 피해, 받는 피해 배율
  stake: { damage: 24, range: 2.9, cooldown: 0.42, crit: 3 }, // crit: 비틀거리는 적에게 처형 배율
  gun: { damage: 27, range: 28, cooldown: 0.55, clip: 6, reload: 1.9, assist: 8 }, // assist: 자동 조준 각도
  lantern: { time: 70, refill: 30, radius: 5.5 },        // time: 기름이 다 타는 시간, refill: 가로등 옆 초당 충전
  items: { garlic: 2, cross: 1 }, reveal: 6,             // reveal: 은닉 아이템 발동 후 위치 공유 시간
  xp: { thrall: 50, vampire: 200 }, xpPerLv: 50, maxMates: 4,
};
export const THRALL = { hp: 62, walk: 1.7, chase: 5.0, damage: 12, windup: 0.6, range: 2.3, recover: 0.9, lose: 7 };
export const VAMP = { crit: 2, walk: 2.2, chase: 5.7, damage: 21, windup: 0.46, range: 2.7, recover: 0.75, lose: 12, batSpeed: 14, batEvery: 5.5 };
export const MATES = {
  fire: { name: '불', desc: '횃불로 주변을 밝혀 어둠 속에서도 힘을 유지', hp: 70, damage: 10, every: 1.1, range: 2.2 },
  holy: { name: '신성', desc: '나와 동료의 체력을 천천히 회복', hp: 60, damage: 5, every: 1.3, range: 2.2, heal: 2.6 },
  silver: { name: '은', desc: '은검으로 강한 근접 피해', hp: 85, damage: 17, every: 1.2, range: 2.3 },
  wind: { name: '바람', desc: '멀리서 화살을 쏘고 박쥐를 격추', hp: 50, damage: 10, every: 1.6, range: 20 },
};

/* ---------- 미니게임 전투 (보관 중) ---------- */
// true로 바꾸면 미니게임 대결, 연습·2인 대전 메뉴, 전투 방식 설정이 다시 나타난다. 코드는 src/backup-minigame 폴더에 있다.
export const USE_MINIGAME = false;
// goal/time은 [쉬움, 보통, 어려움, 매우 어려움]. 밤이 깊을수록, 뱀파이어일수록 단계가 올라간다.
export const MINI = {
  rhythm: { name: '밤의 연주', rule: '내려오는 음표가 선에 닿을 때 누르세요', goal: [0.5, 0.56, 0.62, 0.68], bpm: [96, 108, 120, 132] }, // goal: 만점 대비 비율
  mash: { name: '힘겨루기', rule: '왼쪽과 오른쪽을 번갈아 빠르게 누르세요', goal: [36, 42, 48, 54], time: [8, 8, 8, 8] },
  jump: { name: '지붕 위 추격', rule: '눌러서 뛰고, 길게 누르면 더 높이, 공중에서 한 번 더 뛸 수 있습니다', goal: [260, 330, 390, 450], time: [30, 30, 30, 30], speed: [150, 168, 186, 204] },
  sudoku: { name: '봉인 해독', rule: '가로, 세로, 굵은 칸마다 숫자가 겹치지 않게 채우세요', goal: [150, 190, 190, 240], time: [80, 80, 110, 110] },
  omok: { name: '운명의 오목', rule: '돌 다섯 개를 먼저 한 줄로 놓으세요', turn: 20, slip: [0.35, 0.2, 0.08, 0] }, // turn: 한 수 제한 시간, slip: 상대가 실수할 확률
};
export const DUEL = {
  loss: 38, safe: 3,                 // 졌을 때 피해, 이후 무적 시간
  dark: 1.25, lit: 0.85,             // 목표 배율: 불리한 자리, 유리한 자리
  first: 0.85, weak: 0.12, level: 0.03, silver: 0.9, wind: 1.15, holy: 0.5, // 선제공격, 약화 1단계당, 레벨당, 은 동료, 바람 동료(시간), 신성 동료(피해)
};

/* ---------- 온라인 1:1 대전 ---------- */
export const VS = {
  goal: 5, night: 240, citizens: 14,        // 뱀파이어의 흡혈 목표, 밤 길이(초), 시민 수
  hunterHp: 125, claw: 15, stake: 0.72, gun: 0.6, // 사냥꾼 체력, 할퀴기 피해, 쇠말뚝·총 피해 배율(1인용 대비)
  inv: 0.45, respawn: 9,                     // 맞은 뒤 무적, 사냥꾼이 쓰러진 뒤 다시 나타나기까지(초)
  trace: 10, garlic: [10, 2.2], cross: [28, 0.8], // 사냥꾼에게 흔적이 갱신되는 간격, 함정의 [피해, 멈춤 시간]
  thralls: 6,                                // 동시에 돌아다니는 부하 수
  reach: 0.4, rate: 20,                                  // 초당 위치 전송 횟수
};
// 중계(TURN) 서버. LTE·5G처럼 기기끼리 바로 연결되지 않는 통신망에서 필요하다.
// metered.ca 무료 계정의 앱 이름과 TURN API Key를 넣는다. 비워 두면 직접 연결만 시도한다(같은 와이파이용).
export const TURN = {
  app: 'slalom92',   // 예: 'dongteugi'  (dongteugi.metered.live 라면 앞부분만)
  key: '50aca638c7a29a65ac9a547de85633f8698b',   // TURN Server 화면의 API Key
};
export const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
  /*
  Username: 828e58f4be040af7d989490e
  Password: 9qF71Za0Mag5vEEs

  */
