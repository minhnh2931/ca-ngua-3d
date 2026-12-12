// Pure game rules: no DOM, no three.js (tested by test_rules.mjs).
export const COLORS = ['red', 'blue', 'yellow', 'green']; // clockwise: TL, TR, BR, BL
export const NAMES = { red: 'Đỏ - Chiến Mã', blue: 'Xanh dương - Thiên Mã', yellow: 'Vàng - Hoàng Mã', green: 'Xanh lá - Ngọc Mã' };

export const YARD = -1;

// goc: the traditional Vietnamese board. custom: the board as painted, with a longer track.
// start = cells past its own arm tip where a horse enters; lane = squares after the tip;
// tip = the number the tip cell itself counts as
export const VARIANTS = {
  goc: { ring: 56, start: 1, lane: 6, win: 3, tip: 0 }, // tip circle, then squares 1..6
  custom: { ring: 60, start: 8, lane: 5, win: 2, tip: 1 }, // the tip circle is square 1, then 2..6
};

export let RING_SIZE, START, TIP, LAST, WIN_FROM;
let TIP_NUMBER;
export function setVariant(name) {
  const v = VARIANTS[name];
  RING_SIZE = v.ring;
  TIP_NUMBER = v.tip;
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

// the four start cells are only for coming out of the yard: they are never counted as
// a step, so nobody passes, stops, blocks or gets kicked there
export const isGate = (cell) => COLORS.some((_, color) => cellOf(color, 0) === cell);

/** Move of one horse with one die value, or null. `path` lists the cells stepped on. */
export function moveFor(state, color, horse, die) {
  const from = state.pos[color][horse];
  const path = [];
  const taken = (p) => occupant(state, cellOf(color, p));
  if (from === YARD) {
    if (die !== 6) return null;
    path.push(0);
  } else if (from < TIP) { // on the ring: the tip cell below the lane must be reached exactly
    for (let p = from + 1; path.length < die; p++) {
      if (p > TIP) return null;
      if (!isGate(cellOf(color, p))) path.push(p);
    }
    if (path.slice(0, -1).some(taken)) return null;
  } else { // going up: the die names the square. From the tip cell any one, higher up only the next
    const target = TIP + die - TIP_NUMBER;
    if (from > TIP && target !== from + 1) return null;
    for (let p = from + 1; p <= target; p++) path.push(p);
    if (!path.length || path.some(taken)) return null; // nobody climbs over the horse above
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

// chance that some opponent can land on this horse next turn
function danger(state, color, p) {
  if (p <= 0 || p > TIP) return 0; // yard, start cell and home lane are safe
  const cell = cellOf(color, p);
  let safe = 1;
  state.pos.forEach((horses, other) => {
    if (other === color) return;
    horses.forEach((from) => {
      if (from === YARD || from >= TIP) return;
      let steps = 0;
      for (let q = from + 1; q <= TIP && steps < 12; q++) {
        if (isGate(cellOf(other, q))) continue;
        steps++;
        // exactly with one die (about 1 in 3), or with both dice on the same horse
        if (cellOf(other, q) === cell) { safe *= 1 - (steps <= 6 ? 0.34 : (13 - steps) / 36); break; }
      }
    });
  });
  return 1 - safe;
}

const CARELESS = 0.4; // share of moves a medium computer picks on a whim

/**
 * The computer's move, or null. Order of preference: kick, leave the yard, go up the
 * home lane, push the leader. 'hard' also stays out of reach; 'medium' often does not care.
 */
export function chooseMove(state, color, dice, level = 'medium', random = Math.random) {
  const moves = legalMoves(state, color, dice);
  if (!moves.length) return null;
  const hard = level === 'hard';
  if (!hard && random() < CARELESS) return moves[Math.floor(random() * moves.length)];
  const rank = (m) => {
    let value = (m.kick ? 1000 : 0) + (m.from === YARD ? 500 : 0) + (m.to > TIP ? 300 : 0) + m.to;
    if (hard) {
      const next = { pos: state.pos.map((horses) => [...horses]) };
      applyMove(next, m);
      value += 40 * (danger(state, color, m.from) - danger(next, color, m.to));
    }
    return value;
  };
  const ranks = moves.map(rank);
  return moves[ranks.indexOf(Math.max(...ranks))];
}
