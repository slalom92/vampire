// 스테이지별 지도. 한 글자가 24칸짜리 구역(교차로) 하나다.
//   숫자 = 땅 높이(1당 1.4칸, 점프 한 번 높이)   ~ = 물길(바닥)   . = 갈 수 없는 곳
// 이웃 구역과 높이가 다르면 길에 턱이나 디딤돌이 생겨 점프해야만 오르내릴 수 있다.
// grave, church, park = 네 귀퉁이 구역의 높이가 같은 블록의 [열, 행] (왼쪽 위 구역 기준)
export const STEP = 1.4, CELL24 = 24;
export const MAPS = [
  { name: '언덕 마을', theme: 'village', grave: [0, 0], church: [4, 1], park: [3, 4], rows: [
    '0011...',
    '001122.',
    '111222.',
    '.112200',
    '.331100',
    '.33110.',
    '..331..'] },
  { name: '운하 항구', theme: 'harbor', grave: [0, 0], church: [4, 3], park: [5, 5], rows: [
    '22~111.',
    '22~111.',
    '11~~~~~',
    '331~222',
    '331~222',
    '~~~~111',
    '..22111'] },
  { name: '설산 성채', theme: 'snow', grave: [2, 0], church: [2, 3], park: [5, 3], rows: [
    '..111..',
    '.11111.',
    '1333311',
    '1355311',
    '1355311',
    '.333311',
    '..0000.'] },
];
export const THEMES = {
  autumn: { grass: ['#8a7a45', '#7c6a3c'], cliff: '#84705f', wall: 4, wallC: '#85776f', base: '#4a4128', hill: '#5e5136', trees: ['#c4682e', '#d39a3c', '#a84a30', '#b98038'], plants: 0.8 },
  canyon: { grass: ['#c08a5c', '#b27c50'], cliff: '#a5614a', wall: 4, wallC: '#a8765c', base: '#7a4a38', hill: '#9a5a44', trees: ['#8a8a4a', '#7a7c46'], bare: 0.55, plants: 0.25, crates: 0.7 },
  village: { grass: ['#557a45', '#4c6f41'], cliff: '#7d7488', wall: 5, wallC: '#7a7686', base: '#33482f', hill: '#4a5b42', plants: 1 },
  harbor: { grass: ['#8a7a5c', '#7d6f55'], cliff: '#8a7566', wall: 1.1, wallC: '#8f8478', base: '#22506e', sea: true, plants: 0.3, crates: 0.9 },
  snow: { grass: ['#d3dcec', '#c3cee2'], cliff: '#6f7a94', wall: 3.2, wallC: '#8790a8', base: '#a9b6cf', hill: '#8b97b3', roof: '#e3eaf6', leaf: '#dfe8f5', plants: 0.16, snow: true },
};
