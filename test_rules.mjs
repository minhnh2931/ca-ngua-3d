// node ca-ngua/test_rules.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./rules.js', import.meta.url), 'utf8');
const R = await import('data:text/javascript,' + encodeURIComponent(src));

for (const variant of ['goc', 'custom']) {
R.setVariant(variant);
const tips = [0, 1, 2, 3].map((c) => R.cellOf(c, R.TIP));
const quarter = R.RING_SIZE / 4;
assert.deepEqual(tips, [0, 3, 2, 1].map((i) => i * quarter));
for (let c = 0; c < 4; c++) assert.equal(R.cellOf(c, 0), (tips[c] + R.START) % R.RING_SIZE);
assert.deepEqual([0, 3, 2, 1].map(R.nextColor), [3, 2, 1, 0]);

const s = R.createState();
assert.equal(R.legalMoves(s, 0, [3, 5]).length, 0, 'cannot leave the yard without a 6');
assert.equal(R.legalMoves(s, 0, [4, 4]).length, 0, 'a double is not enough');
assert.ok(R.legalMoves(s, 0, [2, 6]).every((m) => m.die === 6), 'only the 6 brings a horse out');
assert.deepEqual(R.rerolls([0, 1], [3, 6]), [1], 'only the die showing 6 is rolled again');
assert.deepEqual(R.rerolls([0, 1], [6, 6]), [0, 1]);
assert.deepEqual(R.rerolls([1], [2]), []);
{
  // blue's start cell is skipped by red, whether a horse waits there or not
  const gate = 3 * quarter; // red progress of blue's start cell
  for (const waiting of [false, true]) {
    const g = R.createState();
    if (waiting) g.pos[1][0] = 0;
    g.pos[0][0] = gate - 1;
    assert.deepEqual(R.moveFor(g, 0, 0, 2).path, [gate + 1, gate + 2]);
    assert.equal(R.moveFor(g, 0, 0, 1).to, gate + 1);
    assert.equal(R.moveFor(g, 0, 0, 1).kick, null, 'a horse on its start cell cannot be kicked');
  }
}
{
  // going home: exact count to the tip cell, then the die names the square
  const number = variant === 'goc' ? 0 : 1; // what the tip cell counts as
  const square = (n) => R.TIP + n - number;
  const to = (state, horse, die) => R.moveFor(state, 0, horse, die)?.to ?? null;
  const h = R.createState();
  h.pos[0][0] = R.TIP - 2;
  assert.equal(to(h, 0, 2), R.TIP);
  assert.equal(to(h, 0, 1), R.TIP - 1);
  for (const die of [3, 4, 5, 6]) assert.equal(to(h, 0, die), null, 'must not overshoot the tip cell');
  h.pos[0][0] = R.TIP;
  for (const n of [2, 3, 4, 5, 6]) assert.equal(to(h, 0, n), square(n), 'from the tip cell the die names the square');
  h.pos[0][0] = square(3);
  assert.equal(to(h, 0, 4), square(4));
  for (const die of [1, 2, 3, 5, 6]) assert.equal(to(h, 0, die), null, 'higher up only the next number');
  // every square against every die: only the very next number moves a horse up
  for (let at = 1 + number; at <= 6; at++) {
    const one = R.createState();
    one.pos[0][0] = square(at);
    for (let die = 1; die <= 6; die++) assert.equal(to(one, 0, die), die === at + 1 ? square(die) : null, `${variant}: square ${at}, die ${die}`);
  }
  h.pos[0][1] = R.TIP;
  assert.equal(to(h, 1, 2), square(2));
  for (const die of [3, 4, 5, 6]) assert.equal(to(h, 1, die), null, 'cannot reach or pass the horse above');
}
s.pos[0][0] = 0;
s.pos[0][1] = 3;
assert.equal(R.moveFor(s, 0, 0, 5), null, 'cannot jump over a horse');
s.pos[1][0] = 1; // blue starts three quarters of the ring after red
s.pos[0][2] = 3 * quarter - 4;
assert.deepEqual(R.moveFor(s, 0, 2, 4).kick, { color: 1, horse: 0 });

let seed = 7;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const die = () => 1 + Math.floor(rnd() * 6);
let kicks = 0;
for (let game = 0; game < 200; game++) {
  const state = R.createState();
  let color = 0, turns = 0, winner = null, rolling = [0, 1];
  while (winner === null) {
    assert.ok(++turns < 20000, 'game must end');
    const roll = rolling.map(die);
    const dice = [...roll];
    while (dice.length) {
      const moves = R.legalMoves(state, color, dice);
      if (!moves.length) break;
      const m = R.chooseMove(state, color, dice, color % 2 ? 'hard' : 'medium', rnd);
      if (m.kick) kicks++;
      R.applyMove(state, m);
      dice.splice(m.dieIndex, 1);
      const cells = [];
      state.pos.forEach((horses, c) => horses.forEach((p) => p >= 0 && cells.push(String(R.cellOf(c, p)))));
      assert.equal(new Set(cells).size, cells.length, 'two horses on one cell');
      if (R.hasWon(state, color)) { winner = color; break; }
    }
    rolling = R.rerolls(rolling, roll);
    if (!rolling.length) { color = R.nextColor(color); rolling = [0, 1]; }
  }
}
assert.ok(kicks > 0);

// two hard against two medium, the levels swapping seats every game
let hard = 0;
const games = 2000;
for (let game = 0; game < games; game++) {
  const state = R.createState();
  const level = (c) => ((c + game) % 2 ? 'hard' : 'medium');
  let color = game % 4, rolling = [0, 1];
  for (let turns = 0; ; turns++) {
    assert.ok(turns < 20000, 'game must end');
    const roll = rolling.map(die);
    const dice = [...roll];
    let m;
    while (dice.length && (m = R.chooseMove(state, color, dice, level(color), rnd))) {
      R.applyMove(state, m);
      dice.splice(m.dieIndex, 1);
      if (R.hasWon(state, color)) break;
    }
    if (R.hasWon(state, color)) break;
    rolling = R.rerolls(rolling, roll);
    if (!rolling.length) { color = R.nextColor(color); rolling = [0, 1]; }
  }
  if (level(color) === 'hard') hard++;
}
console.log(variant, `hard wins ${hard}/${games} against medium`);
assert.ok(hard > games * 0.6, 'hard must beat medium');
console.log(variant, 'OK, kicks in 200 games:', kicks);
}
