// Pure game rules: no DOM, no three.js (tested by test_rules.mjs).
export const COLORS = ['red', 'blue', 'yellow', 'green']; // clockwise: TL, TR, BR, BL
export const NAMES = { red: 'Đỏ - Chiến Mã', blue: 'Xanh dương - Thiên Mã', yellow: 'Vàng - Hoàng Mã', green: 'Xanh lá - Ngọc Mã' };

export const YARD = -1;

// goc: the traditional Vietnamese board. custom: the board as painted, with a longer track.
// start = cells past its own arm tip where a horse enters; lane = squares after the tip
export const VARIANTS = {
  goc: { ring: 56, start: 1, lane: 6, win: 3 },    // tip circle, then squares 1..6
  custom: { ring: 60, start: 8, lane: 5, win: 2 }, // the tip circle is square 1, then 2..6
};

export let RING_SIZE, START, TIP, LAST, WIN_FROM;
export function setVariant(name) {
  const v = VARIANTS[name];
  RING_SIZE = v.ring;
  START = v.start;
  TIP = v.ring - v.start;  // own arm tip
  LAST = TIP + v.lane;     // lane square 6
  WIN_FROM = TIP + v.win;  // lane square 3
}
setVariant('goc');

// play runs counter-clockwise, so the arm tips of red, blue, yellow, green come in reverse track order
export const tipCell = (color) => ((4 - color) % 4) * (RING_SIZE / 4);
export const nextColor = (color) => (color + 3) % 4;

/** Cell id: 0..RING_SIZE-1 on the ring, 100 + colour * 10 + k for the k-th lane square. */
export const cellOf = (color, p) => (p <= TIP ? (tipCell(color) + START + p) % RING_SIZE : 100 + color * 10 + p - TIP);

export const createState = () => ({ pos: COLORS.map(() => [YARD, YARD, YARD, YARD]) });

// a 6 brings a horse out of the yard, and each die showing 6 is rolled again (only that die)
export const rerolls = (dice, values) => dice.filter((_, i) => values[i] === 6);

export function occupant(state, cell) {
  for (let c = 0; c < 4; c++) {
    for (let h = 0; h < 4; h++) {
      const p = state.pos[c][h];
      if (p !== YARD && cellOf(c, p) === cell) return { color: c, horse: h };
    }
  }
  return null;
}

// a horse waiting on its own start cell: the cell is not counted as a step,
// so nobody can stop there, kick it or be blocked by it
export const isGate = (state, cell) => state.pos.some((horses, c) => horses.includes(0) && cellOf(c, 0) === cell);

/** Move of one horse with one die value, or null. `path` lists the cells stepped on. */
export function moveFor(state, color, horse, die) {
  const from = state.pos[color][horse];
  const path = [];
  if (from === YARD) {
    if (die !== 6) return null;
    path.push(0);
  } else {
    for (let p = from + 1; path.length < die; p++) {
      if (p > LAST) return null;
      if (!isGate(state, cellOf(color, p))) path.push(p);
    }
    if (path.slice(0, -1).some((p) => occupant(state, cellOf(color, p)))) return null;
  }
  const to = path[path.length - 1];
  const hit = occupant(state, cellOf(color, to));
  if (hit && hit.color === color) return null;
  return { color, horse, from, to, path, die, kick: hit };
}

/** All moves for the dice still unused. */
export function legalMoves(state, color, dice) {
  const moves = [];
  dice.forEach((die, dieIndex) => {
    if (dice.indexOf(die) !== dieIndex) return;
    for (let horse = 0; horse < 4; horse++) {
      const move = moveFor(state, color, horse, die);
      if (move) moves.push({ ...move, dieIndex });
    }
  });
  return moves;
}

export function applyMove(state, move) {
  if (move.kick) state.pos[move.kick.color][move.kick.horse] = YARD;
  state.pos[move.color][move.horse] = move.to;
}

// won when the four horses fill the squares 3, 4, 5, 6
export const hasWon = (state, color) => state.pos[color].every((p) => p >= WIN_FROM);

export function chooseMove(moves) {
  const score = (m) => {
    if (m.kick) return 1000 + m.to;
    if (m.from === YARD) return 500;
    if (m.to > TIP) return 300 + m.to - m.from;
    return m.to;
  };
  return moves.reduce((best, m) => (score(m) > score(best) ? m : best));
}
