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
  speed: 12, turn: 1.9, maxPitch: 0.95, duration: 14, // duration: 가득 찬 게이지로 나는 시간(초)
};

export const FEED = { range: 2.4, time: 1.7, hp: 30, blood: 55, goal: 3 };

export const HUNTER = {
  hp: 70, walk: 2.4, chase: 5.3, sight: 17, sightLit: 26,
  damage: 24, darkMul: 0.55, windup: 0.55, range: 2.7, recover: 0.85, lose: 7,
};

export const PRIEST = { hp: 28, walk: 1.8, crossRange: 20, crossDamage: 13 };

export const SUN = { damage: 22, warnAt: 30 };

export const GYRO = {
  dead: 3,        // 이 각도(도)까지는 무시
  full: 24,       // 이 각도(도)만큼 기울이면 최대 회전
  look: 1.25,     // 걸을 때 폰을 돌린 각도 대비 시점 회전 배율
};
