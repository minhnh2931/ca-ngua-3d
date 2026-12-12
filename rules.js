// Pure game rules: no DOM, no three.js (tested by test_rules.mjs).
export const COLORS = ['red', 'blue', 'yellow', 'green']; // clockwise: TL, TR, BR, BL
export const NAMES = { red: 'Đỏ - Chiến Mã', blue: 'Xanh dương - Thiên Mã', yellow: 'Vàng - Hoàng Mã', green: 'Xanh lá - Ngọc Mã' };

export const YARD = -1;
export const RING_SIZE = 60;
export const START = 8;      // a horse enters this many cells past its own arm tip
export const TIP = RING_SIZE - START; // own arm tip, the circle numbered 1
export const LAST = TIP + 5; // lane square 6

// play runs counter-clockwise, so the arm tips of red, blue, yellow, green come in reverse track order
export const tipCell = (color) => ((4 - color) % 4) * 15;
export const nextColor = (color) => (color + 3) % 4;

/** Cell id: 0..59 on the ring, 100 + colour * 10 + k for lane square k (1..5). */
export const cellOf = (color, p) => (p <= TIP ? (tipCell(color) + START + p) % RING_SIZE : 100 + color * 10 + p - TIP);

export const createState = () => ({ pos: COLORS.map(() => [YARD, YARD, YARD, YARD]) });

// a 6 brings a horse out of the yard, and a roll containing a 6 is followed by another roll
export const isLucky = (dice) => dice.includes(6);

export function occupant(state, cell) {
  for (let c = 0; c < 4; c++) {
    for (let h = 0; h < 4; h++) {
      const p = state.pos[c][h];
      if (p !== YARD && cellOf(c, p) === cell) return { color: c, horse: h };
    }
  }
  return null;
}

/** Move of one horse with one die value, or null. */
export function moveFor(state, color, horse, die) {
  const from = state.pos[color][horse];
  let to;
  if (from === YARD) {
    if (die !== 6) return null;
    to = 0;
  } else {
    to = from + die;
    if (to > LAST) return null;
    for (let p = from + 1; p < to; p++) if (occupant(state, cellOf(color, p))) return null;
  }
  const hit = occupant(state, cellOf(color, to));
  if (hit && hit.color === color) return null;
  return { color, horse, from, to, die, kick: hit };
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
export const hasWon = (state, color) => state.pos[color].every((p) => p >= TIP + 2);

export function chooseMove(moves) {
  const score = (m) => {
    if (m.kick) return 1000 + m.to;
    if (m.from === YARD) return 500;
    if (m.to > TIP) return 300 + m.to - m.from;
    return m.to;
  };
  return moves.reduce((best, m) => (score(m) > score(best) ? m : best));
}
