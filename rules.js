// Pure game rules: no DOM, no three.js (tested by test_rules.mjs).
export const COLORS = ['red', 'blue', 'yellow', 'green']; // clockwise: TL, TR, BR, BL
export const NAMES = { red: 'Đỏ - Chiến Mã', blue: 'Xanh dương - Thiên Mã', yellow: 'Vàng - Hoàng Mã', green: 'Xanh lá - Ngọc Mã' };

export const YARD = -1;

// goc: the traditional Vietnamese board. custom: the board as painted, with a longer track.
// start = cells past its own arm tip where a horse enters; lane = squares after the tip;
// tip = the number the tip cell itself counts as; corners = turning cells, counted within a quarter
export const VARIANTS = {
  goc: { ring: 56, start: 1, lane: 6, win: 3, tip: 0, corners: [1, 7, 13] }, // tip circle, then squares 1..6
  custom: { ring: 60, start: 8, lane: 5, win: 2, tip: 1, corners: [2, 7, 13] }, // the tip circle is square 1, then 2..6
};

export let RING_SIZE, START, TIP, LAST, WIN_FROM;
let TIP_NUMBER, CORNERS;
export function setVariant(name) {
  const v = VARIANTS[name];
  RING_SIZE = v.ring;
  TIP_NUMBER = v.tip;
  CORNERS = v.corners;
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

export const createState = () => ({ pos: COLORS.map(() => [YARD, YARD, YARD, YARD]), effects: [] });

/** Lane position of home square n. */
export const squareAt = (n) => TIP + n - TIP_NUMBER;
export const isCorner = (cell) => CORNERS.includes(cell % (RING_SIZE / 4));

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

/**
 * A card effect on this colour, or on this horse (an effect with horse null covers them all).
 * `armed` skips effects drawn during the turn that is still running.
 */
export const effectOn = (state, type, color, horse = null, armed = false) => state.effects.find((e) =>
  e.type === type && e.color === color && (horse === null || e.horse === null || e.horse === horse) && !(armed && e.fresh));

const taken = (state, color, p) => occupant(state, cellOf(color, p));

/** `n` steps back along the ring, further still if the cell is taken; never kicks. */
export function retreatFor(state, color, horse, n) {
  const from = state.pos[color][horse];
  if (from === YARD || from > TIP || from <= 0) return null;
  const path = [];
  let steps = 0;
  for (let p = from - 1; p >= 1; p--) {
    if (isGate(cellOf(color, p))) continue;
    path.push(p);
    if (++steps >= n && !taken(state, color, p)) return { color, horse, from, to: p, path, die: n, kick: null };
  }
  // ran out of track: stop on the last free cell passed
  while (path.length && taken(state, color, path[path.length - 1])) path.pop();
  return path.length ? { color, horse, from, to: path[path.length - 1], path, die: n, kick: null } : null;
}

/**
 * Move of one horse with one die value, or null. `path` lists the cells stepped on.
 * `card` marks a move granted by a card (dice restrictions do not apply), `pass` lets it jump.
 */
export function moveFor(state, color, horse, die, { card = false, pass = false } = {}) {
  const from = state.pos[color][horse];
  const on = (type, armed) => effectOn(state, type, color, horse, armed);
  if (on('frozen') || on('locked')) return null;
  if (card ? on('swamp') || on('maze') : (on('swamp') && die % 2) || (on('maze') && die !== 1 && die !== 6)) return null;
  if (!card && on('backward', true)) return retreatFor(state, color, horse, die);
  const jumps = pass || on('pass');
  const path = [];
  if (from === YARD) {
    if (die !== 6 || on('noexit')) return null;
    path.push(0);
  } else if (from < TIP) { // on the ring: the tip cell below the lane must be reached exactly
    for (let p = from + 1; path.length < die; p++) {
      if (p > TIP) return null;
      if (!isGate(cellOf(color, p))) path.push(p);
    }
    if (!jumps && path.slice(0, -1).some((p) => taken(state, color, p))) return null;
  } else { // going up: the die names the square. From the tip cell any one, higher up only the next
    const target = squareAt(die);
    if (die > 6 || (from > TIP && target !== from + 1)) return null;
    for (let p = from + 1; p <= target; p++) path.push(p);
    // nobody climbs over the horse above
    if (!path.length || path.some((p) => p > LAST || taken(state, color, p))) return null;
  }
  const to = path[path.length - 1];
  const hit = taken(state, color, to);
  if (!hit) return { color, horse, from, to, path, die, kick: null };
  if (hit.color === color || effectOn(state, 'nokick', color) || effectOn(state, 'shield', hit.color, hit.horse)) return null;
  const royal = effectOn(state, 'royal', hit.color); // the victim's held card stops the kick
  return { color, horse, from, to, path, die, kick: hit, blocked: !!royal };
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

const drop = (state, test) => { state.effects = state.effects.filter((e) => !test(e)); };

export function applyMove(state, move) {
  const { color, horse, to } = move;
  if (move.blocked) { // the royal card is spent, nobody moves
    const royal = effectOn(state, 'royal', move.kick.color);
    drop(state, (e) => e === royal);
    return;
  }
  if (move.kick) {
    state.pos[move.kick.color][move.kick.horse] = YARD;
    drop(state, (e) => e.color === move.kick.color && e.horse === move.kick.horse);
    drop(state, (e) => e.type === 'noexit' && e.untilKick && e.color !== move.kick.color);
  }
  state.pos[color][horse] = to;
  // back in the yard a horse loses everything; moving at all gets it out of the swamp or the maze
  drop(state, (e) => e.color === color && e.horse === horse && (to === YARD || e.type === 'swamp' || e.type === 'maze'));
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
      const next = { pos: state.pos.map((horses) => [...horses]), effects: state.effects };
      applyMove(next, m);
      value += 40 * (danger(state, color, m.from) - danger(next, color, m.to));
    }
    return value;
  };
  const ranks = moves.map(rank);
  return moves[ranks.indexOf(Math.max(...ranks))];
}
