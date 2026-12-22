// 밸런스 수치 모음. 재미를 조절할 때는 이 파일만 고치면 됩니다.
export const STAGES = [
  { name: '첫 번째 밤', night: 180, citizens: 9, hunters: 1, priests: 1, lampRate: 0.75 },
  { name: '두 번째 밤', night: 160, citizens: 8, hunters: 2, priests: 2, lampRate: 0.9 },
  { name: '세 번째 밤', night: 140, citizens: 7, hunters: 3, priests: 2, lampRate: 1 },
];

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

export const FEED = { range: 2.4, time: 1.7, hp: 30, blood: 55, goal: 3 };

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
  goal: 3, hp: 100, hpPerLv: 10, dmgPerLv: 0.08,
  dark: { deal: 0.4, taken: 1.4 },                       // 어둠 속: 주는 피해, 받는 피해 배율
  stake: { damage: 24, range: 2.9, cooldown: 0.42, crit: 3 }, // crit: 비틀거리는 적에게 처형 배율
  gun: { damage: 27, range: 28, cooldown: 0.55, clip: 6, reload: 1.9, assist: 8 }, // assist: 자동 조준 각도
  lantern: { time: 70, refill: 30, radius: 5.5 },        // time: 기름이 다 타는 시간, refill: 가로등 옆 초당 충전
  items: { garlic: 2, cross: 1 }, reveal: 6,             // reveal: 은닉 아이템 발동 후 위치 공유 시간
  xp: { thrall: 50, vampire: 200 }, xpPerLv: 50, maxMates: 4,
};
export const THRALL = { hp: 62, walk: 1.7, chase: 5.0, damage: 12, windup: 0.6, range: 2.3, recover: 0.9, lose: 7 };
export const VAMP = { hp: [320, 450, 580], crit: 2, walk: 2.2, chase: 5.7, damage: 21, windup: 0.46, range: 2.7, recover: 0.75, lose: 12, batSpeed: 14, batEvery: 5.5 };
export const HUNT_STAGE = { thralls: [5, 6, 7], citizens: [7, 6, 5], hp: [1, 1.35, 1.75], damage: [1, 1.25, 1.5] }; // 밤마다 부하 수와 적의 강함
export const MATES = {
  fire: { name: '불', desc: '횃불로 주변을 밝혀 어둠 속에서도 힘을 유지', hp: 70, damage: 10, every: 1.1, range: 2.2 },
  holy: { name: '신성', desc: '나와 동료의 체력을 천천히 회복', hp: 60, damage: 5, every: 1.3, range: 2.2, heal: 2.6 },
  silver: { name: '은', desc: '은검으로 강한 근접 피해', hp: 85, damage: 17, every: 1.2, range: 2.3 },
  wind: { name: '바람', desc: '멀리서 화살을 쏘고 박쥐를 격추', hp: 50, damage: 10, every: 1.6, range: 20 },
};
