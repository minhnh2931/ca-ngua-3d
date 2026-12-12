// node ca-ngua/test_cards.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (file, swap = (s) => s) => 'data:text/javascript,' + encodeURIComponent(swap(readFileSync(new URL(file, import.meta.url), 'utf8')));
const rulesUrl = load('./rules.js');
const R = await import(rulesUrl);
const C = await import(load('./cards.js', (s) => s.replace("'./rules.js'", JSON.stringify(rulesUrl))));

assert.equal(C.CARDS.length, 60);
assert.equal(C.CARDS.filter((c) => c.good).length, 30);
assert.equal(new Set(C.shuffled()).size, 60);

let seed = 11;
const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
const die = () => 1 + Math.floor(rnd() * 6);

const oneCellEach = (state, why) => {
  const cells = [];
  state.pos.forEach((horses, c) => horses.forEach((p) => {
    if (p === R.YARD) return;
    assert.ok(p >= 0 && p <= R.LAST, `${why}: progress ${p}`);
    cells.push(String(R.cellOf(c, p)));
  }));
  assert.equal(new Set(cells).size, cells.length, `${why}: two horses on one cell`);
};

for (const variant of ['goc', 'custom']) {
  R.setVariant(variant);
  const at = (red, blue = []) => {
    const state = R.createState();
    red.forEach((p, h) => { state.pos[0][h] = p; });
    blue.forEach((p, h) => { state.pos[1][h] = p; });
    return state;
  };
  // plays option `index` of card `id` for red, as the game does
  const play = (state, id, index = 0, ctx = {}, flags = C.turnFlags()) => {
    const option = C.cardOptions(state, 0, id, ctx)[index];
    assert.ok(option, `${variant}: card ${id} has no option`);
    for (const move of option.moves ?? []) R.applyMove(state, move);
    C.applyOption(state, option, flags);
    oneCellEach(state, `${variant} card ${id}`);
    return { option, flags };
  };
  const none = (state, id) => assert.equal(C.cardOptions(state, 0, id).length, 0, `${variant}: card ${id} should be wasted`);

  let s = at([]);
  play(s, 1);
  assert.equal(s.pos[0].filter((p) => p === 0).length, 1);
  s = at([]);
  play(s, 2);
  assert.deepEqual(s.pos[0].filter((p) => p !== R.YARD).sort(), [0, 1]);
  s = at([5]);
  play(s, 3);
  assert.equal(s.pos[0][0], R.moveFor(at([5]), 0, 0, 6).to);
  none(at([R.TIP]), 3); // cannot overshoot the tip cell
  s = at([4]);
  play(s, 8);
  assert.ok(R.isCorner(R.cellOf(0, s.pos[0][0])), 'the shortcut ends on a corner');
  none(at([4]), 7);
  s = at([4, 5]);
  play(s, 7);
  assert.equal(s.pos[0][0], 6, 'jumped over the horse in front');

  // shields stop kicks until the owner's next turn
  s = at([5]);
  s.pos[1][0] = (R.cellOf(0, 8) - R.tipCell(1) - R.START + 2 * R.RING_SIZE) % R.RING_SIZE;
  assert.ok(R.moveFor(s, 0, 0, 3).kick);
  const theirs = C.cardOptions(s, 1, 17)[0];
  C.applyOption(s, theirs, C.turnFlags());
  assert.equal(R.moveFor(s, 0, 0, 3), null, 'a shielded horse cannot be kicked');
  C.endTurn(s, 1);
  C.beginTurn(s, 0);
  assert.equal(R.moveFor(s, 0, 0, 3), null, 'still shielded during the round');
  C.beginTurn(s, 1);
  assert.ok(R.moveFor(s, 0, 0, 3).kick, 'the shield ends with the round');
  C.applyOption(s, C.cardOptions(s, 1, 20)[0], C.turnFlags());
  const blocked = R.moveFor(s, 0, 0, 3);
  assert.ok(blocked.blocked, 'the royal card blocks the kick');
  R.applyMove(s, blocked);
  assert.equal(s.pos[0][0], 5);
  assert.equal(s.effects.length, 0, 'and is spent');

  // lasting effects: skip, locks, dice bending
  s = at([5]);
  play(s, 41);
  assert.equal(C.beginTurn(s, 0).skip, false, 'the turn that drew it goes on');
  C.endTurn(s, 0);
  assert.equal(C.beginTurn(s, 0).skip, true);
  C.endTurn(s, 0);
  assert.equal(C.beginTurn(s, 0).skip, false);
  s = at([5]);
  play(s, 43);
  for (const turn of [1, 2, 3]) {
    assert.equal(R.moveFor(s, 0, 0, 2), null, `locked on turn ${turn}`);
    C.endTurn(s, 0);
  }
  assert.ok(R.moveFor(s, 0, 0, 2), 'free after two rounds');
  s = at([5]);
  play(s, 52);
  assert.ok(R.moveFor(s, 0, 0, 2).to > 5, 'backwards only from the next turn');
  C.endTurn(s, 0);
  assert.ok(R.moveFor(s, 0, 0, 2).to < 5);
  s = at([5]);
  play(s, 45);
  C.endTurn(s, 0);
  assert.deepEqual(C.bendDice(s, 0, [6, 1]), [3]);
  s = at([5]);
  play(s, 49);
  assert.equal(R.moveFor(s, 0, 0, 3), null, 'stuck on odd dice');
  R.applyMove(s, R.moveFor(s, 0, 0, 2));
  assert.ok(R.moveFor(s, 0, 0, 3), 'out of the swamp after moving');
  s = at([]);
  play(s, 47);
  assert.equal(R.moveFor(s, 0, 0, 6), null, 'no new horses');

  // immunity
  s = at([9, 20]);
  play(s, 19, C.cardOptions(s, 0, 19).findIndex((o) => o.add[0].horse === 1));
  play(s, 32);
  assert.equal(s.pos[0][1], 20, 'the badge saved the leader');
  assert.equal(s.effects.length, 0);

  // follow-ups of the next move
  s = at([5]);
  let { flags } = play(s, 6);
  let move = R.moveFor(s, 0, 0, 3);
  R.applyMove(s, move);
  for (const queue = C.afterMove(s, 0, move, flags); queue.length;) { const next = queue.shift(); R.applyMove(s, next); queue.push(...C.afterMove(s, 0, next, flags)); }
  assert.ok(s.pos[0][0] >= 11, 'moved twice');
  s = at([10]);
  ({ flags } = play(s, 35));
  move = R.moveFor(s, 0, 0, 3);
  R.applyMove(s, move);
  for (const queue = C.afterMove(s, 0, move, flags); queue.length;) { const next = queue.shift(); R.applyMove(s, next); queue.push(...C.afterMove(s, 0, next, flags)); }
  assert.equal(s.pos[0][0], 10);

  // home column cards
  s = at([R.TIP]);
  play(s, 26);
  assert.equal(s.pos[0][0], R.TIP + 1);
  play(s, 27);
  assert.equal(s.pos[0][0], R.TIP + 2);
  play(s, 30);
  assert.equal(s.pos[0][0], R.TIP + 4);
  play(s, 57);
  assert.equal(s.pos[0][0], R.TIP + 3);
  s = at([R.squareAt(5)]);
  play(s, 29);
  assert.equal(s.pos[0][0], R.LAST);

  s = at([8], [3]);
  play(s, 24);
  assert.equal(R.cellOf(0, s.pos[0][0]), R.cellOf(1, 3));
  assert.equal(R.cellOf(1, s.pos[1][0]), R.cellOf(0, 8));

  // any card on any position keeps the board legal
  for (let round = 0; round < 4000; round++) {
    const state = R.createState();
    const taken = new Set();
    state.pos.forEach((horses, c) => horses.forEach((_, h) => {
      if (rnd() < 0.4) return;
      const p = Math.floor(rnd() * (R.LAST + 1));
      const cell = String(R.cellOf(c, p));
      if (!taken.has(cell)) { taken.add(cell); horses[h] = p; }
    }));
    const color = round % 4, id = 1 + (round % 60);
    const options = C.cardOptions(state, color, id, { dice: [die(), die()], extra: [die(), die()] });
    for (const option of options) {
      const trial = { pos: state.pos.map((h) => [...h]), effects: [] };
      for (const move of option.moves ?? []) R.applyMove(trial, move);
      oneCellEach(trial, `${variant} random card ${id}`); // a swap overlaps between its two moves
    }
  }

  // whole games with a card every turn
  let total = 0;
  const games = 300;
  for (let game = 0; game < games; game++) {
    const state = R.createState();
    let color = game % 4, flags = C.turnFlags(), rolling = [0, 1], fresh = true, deck = [], throws = 0;
    for (;;) {
      assert.ok(++throws < 6000, `${variant}: card game ${game} must end`);
      const raw = rolling.map(die);
      let values = [...raw];
      if (fresh && R.effectOn(state, 'forced6', color, null, true)) values[0] = raw[0] = 6;
      let dice = C.bendDice(state, color, values);
      rolling = R.rerolls(rolling, raw);
      if (R.effectOn(state, 'slip', color, null, true)) rolling = [];
      if (fresh) {
        fresh = false;
        if (!deck.length) deck = C.shuffled(rnd);
        const ids = [deck.pop()];
        if (ids[0] === 28 && raw.includes(6)) ids.push(1 + Math.floor(rnd() * 27));
        for (const id of ids) {
          const options = C.cardOptions(state, color, id, { dice, extra: [die(), die()] });
          if (!options.length) continue;
          const option = options[C.chooseOption(state, color, options, dice)];
          for (const move of option.moves ?? []) R.applyMove(state, move);
          C.applyOption(state, option, flags);
          if (option.dice) dice = option.dice;
          oneCellEach(state, `${variant} game card ${id}`);
        }
      }
      if (flags.stop) { dice = []; rolling = []; }
      let move;
      while (!R.hasWon(state, color) && (move = R.chooseMove(state, color, dice, 'hard', rnd))) {
        R.applyMove(state, move);
        dice.splice(move.dieIndex, 1);
        for (const queue = C.afterMove(state, color, move, flags); queue.length;) { const next = queue.shift(); R.applyMove(state, next); queue.push(...C.afterMove(state, color, next, flags)); }
        oneCellEach(state, `${variant} game move`);
      }
      if (R.hasWon(state, color)) break;
      if (rolling.length) continue;
      rolling = [0, 1];
      if (flags.again > 0) { flags.again--; fresh = true; continue; }
      C.endTurn(state, color);
      for (;;) {
        color = R.nextColor(color);
        flags = C.turnFlags();
        const start = C.beginTurn(state, color);
        flags.again = start.again;
        if (!start.skip) break;
        C.endTurn(state, color);
      }
      fresh = true;
    }
    total += throws;
  }
  console.log(variant, 'cards OK, throws per game:', Math.round(total / games));
}
