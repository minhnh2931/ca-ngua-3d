// Turn flow and HUD. URL: ?players=human,ai,ai,off &the=1 (card mode) &choi=1 (skip the lobby)
// &manual=1 (the clock only moves via window.game.advance, no lobby).
import { COLORS, NAMES, setVariant, nextColor, createState, rerolls, legalMoves, applyMove, hasWon, chooseMove, effectOn } from './rules.js';
import { CARDS, shuffled, turnFlags, cardOptions, applyOption, afterMove, beginTurn, endTurn, bendDice, chooseOption } from './cards.js';
import { createScene } from './scene.js';
import { createCardsUI } from './cards-ui.js';
import { createRoom } from './room.js';
import { createMenu, openLobby } from './menu.js';

const params = new URLSearchParams(location.search);
const manual = params.get('manual') === '1';
const $ = (id) => document.getElementById(id);
const variant = params.get('ban') === 'custom' ? 'custom' : 'goc';
setVariant(variant);
const scene = createScene($('view'), { manual, classic: variant === 'goc' });
// the card set aside may lie over a horse the player is being asked to click
const ui = createCardsUI((x, y) => {
  const target = targetOfHorse(scene.pickHorse(x, y));
  if (!target || !clickable(target)) return false;
  clickTarget(target);
  return true;
});

const selects = COLORS.map((color) => $(`p-${color}`));
const preset = params.get('players')?.split(',');
if (preset) selects.forEach((s, i) => { if (['human', 'ai', 'off'].includes(preset[i])) s.value = preset[i]; });
if (params.get('muc') === 'hard') $('level').value = 'hard';
$('cards-mode').checked = params.get('the') === '1';

$('variant').value = variant;
document.querySelectorAll('[data-ban]').forEach((el) => { el.hidden = el.dataset.ban !== variant; });
document.title = `Cờ cá ngựa 3D - ${variant === 'goc' ? 'Nguyên bản' : 'bản Custom'}`;
$('variant').onchange = () => { // another board means another track, so start over
  const next = new URLSearchParams(location.search);
  next.set('ban', $('variant').value);
  next.set('players', selects.map((s) => s.value).join(','));
  next.set('muc', $('level').value);
  next.set('the', $('cards-mode').checked ? '1' : '0');
  location.search = next;
};

let state, turn, dice, rolling, chosenDie, moves, phase, gameId = 0, forced = null, dealt = null;
let kinds = [];
let cubes = [];            // which die on the table each value in `dice` came from
let cardsOn = false;
let flags = turnFlags();   // what cards still owe this turn
let fresh = true;          // the next throw opens a turn, so it draws a card
let choosing = null;       // a card waiting for its target: {options, resolve, first}
let deck = [], deckLeft = 60, turnSerial = 0;
const kind = (color) => kinds[color];

// online: {host, color, send}. The host decides; a guest replays the host's rolls, moves and choices.
let online = null;
let room = null;
let step = 0; // rolls, moves and choices applied in this game, the same number on every device
const inbox = []; // messages waiting for the animation to reach their moment
const isGuest = () => online && !online.host;
const mine = (color) => (online ? color === online.color : kind(color) === 'human');
const isBot = (color) => kind(color) === 'ai' && !isGuest();
const botMove = () => chooseMove(state, turn, dice, $('level').value);
const name = (color) => NAMES[COLORS[color]];
const say = (message) => { $('message').textContent = message; };
const active = () => [0, 1, 2, 3].filter((c) => kind(c) !== 'off');
const die = () => 1 + Math.floor(Math.random() * 6);

const chips = [0, 1, 2].map((i) => {
  const chip = document.createElement('button');
  chip.className = 'chip';
  chip.hidden = true;
  chip.onclick = () => { chosenDie = i; showChoices(); };
  $('dice').append(chip);
  return chip;
});

function hud() {
  $('turn').textContent = phase === 'over' ? 'Hết ván' : `Lượt: ${name(turn)}`;
  $('turn').dataset.color = COLORS[turn];
  $('roll').hidden = !(phase === 'roll' && mine(turn));
  $('you').hidden = !online;
  if (online) $('you').textContent = `Bạn: ${online.color === null ? 'xem' : name(online.color)}`;
  $('roll').textContent = rolling.length < 2 ? 'Lắc lại viên 6' : 'Đổ xúc xắc';
  if (phase !== 'choose') $('choices').replaceChildren();
  chips.forEach((chip, i) => {
    const value = dice[i];
    chip.hidden = value === undefined;
    if (value === undefined) return;
    if (chip.dataset.value !== String(value)) {
      chip.dataset.value = value;
      // two throws added together can pass 6: no die face for that, write the number
      chip.style.backgroundImage = value <= 6 ? `url(./assets/die_${value}.png)` : 'none';
      chip.textContent = value <= 6 ? '' : value;
      chip.title = `Dùng viên ${value}`;
    }
    chip.classList.toggle('on', i === chosenDie);
    chip.disabled = phase !== 'pick' || !moves.some((m) => m.die === value);
  });
}

function showChoices() {
  const forDie = moves.filter((m) => m.die === dice[chosenDie]);
  scene.setRings(forDie.map((m) => ({ color: turn, horse: m.horse })));
  scene.setMarker(null);
  hud();
}

/** Marks on the horses and cards on the right follow the effects in force. */
function syncCards() {
  if (!cardsOn) return;
  scene.setAuras(state.effects);
  ui.sync();
}

/** The next player's turn: effects count here, extra throws do not come through this. */
async function newTurn(id) {
  if (id !== gameId) return;
  flags = turnFlags();
  turnSerial++;
  fresh = true;
  if (cardsOn) {
    const start = beginTurn(state, turn);
    flags.again = start.again;
    syncCards();
    if (start.skip) {
      phase = 'busy';
      dice = [];
      moves = [];
      scene.setRings([]);
      hud();
      say(`${name(turn)} mất lượt.`);
      await scene.wait(1.4);
      if (id !== gameId) return;
      passTurn(id);
      return;
    }
  }
  startThrow(id);
}

function passTurn(id) {
  if (cardsOn) endTurn(state, turn);
  do turn = nextColor(turn); while (kind(turn) === 'off');
  newTurn(id);
}

/** The dice of a throw are used up: a 6 is thrown again, then any extra turn, then the next player. */
function finishThrow(id) {
  if (rolling.length) startThrow(id, rolling);
  else if (flags.again > 0) {
    flags.again--;
    fresh = true;
    startThrow(id);
  } else passTurn(id);
}

async function startThrow(id, which = [0, 1]) {
  if (id !== gameId) return;
  rolling = which; // the cubes to throw
  phase = 'roll';
  dice = [];
  moves = [];
  scene.setRings([]);
  syncCards();
  hud();
  say(!mine(turn) ? (kind(turn) === 'ai' ? 'Máy đang đổ…' : `Chờ ${name(turn)} đổ.`) : which.length < 2 ? 'Bấm lắc lại (hoặc phím cách).' : 'Bấm "Đổ xúc xắc" (hoặc phím cách).');
  if (isBot(turn)) {
    await scene.wait(0.25);
    roll(id);
  } else if (online) queueMicrotask(pump);
}

/** The host settles everything random about a throw at once, so guests can replay it. */
function throwDice() {
  const values = rolling.map((_, i) => forced?.[i] ?? die());
  forced = null;
  const cards = [];
  if (cardsOn && fresh) {
    if (effectOn(state, 'forced6', turn, null, true)) values[0] = 6;
    if (!deck.length) deck = shuffled();
    cards.push(dealt ?? deck.pop());
    dealt = null;
    // "Vó Ngựa Phát Tài": a 6 in this throw brings one more reward card
    if (cards[0] === 28 && values.includes(6)) {
      if (!deck.some((c) => c <= 30)) deck = shuffled();
      cards.push(...deck.splice(deck.findIndex((c) => c <= 30), 1));
    }
  }
  return { t: 'roll', values, cards, extra: [die(), die()] };
}

async function roll(id = gameId, given = null) {
  if (id !== gameId || phase !== 'roll') return;
  phase = 'busy';
  const thrown = rolling;
  const message = given ?? throwDice();
  step++;
  if (online?.host) online.send(message);
  hud();
  const { values } = message;
  await scene.rollDice(values, turn, thrown);
  if (id !== gameId) return;
  const slipped = cardsOn && effectOn(state, 'slip', turn, null, true);
  dice = cardsOn ? bendDice(state, turn, values) : [...values];
  cubes = dice.length === values.length ? [...thrown] : thrown.slice(0, dice.length);
  rolling = slipped ? [] : rerolls(thrown, values);
  say(`Ra ${values.join(' và ')}${rolling.length ? ': viên ra 6 được lắc lại.' : '.'}`);
  fresh = false;
  for (const card of message.cards ?? []) {
    await playCard(id, card, message.extra);
    if (id !== gameId || phase === 'over') return;
  }
  if (flags.stop) { // "Mất Lượt Đổ": nothing left of this turn
    flags.stop = false;
    flags.again = 0;
    dice = [];
    rolling = [];
  }
  nextChoice(id);
}

async function playCard(id, cardId, extra) {
  const card = CARDS[cardId - 1];
  deckLeft = deckLeft > 1 ? deckLeft - 1 : 60;
  ui.setCount(deckLeft);
  phase = 'busy';
  hud();
  await ui.load();
  if (id !== gameId) return;
  ui.reveal(cardId);
  say(`${name(turn)} bốc "${card.name}": ${card.text}`);
  await scene.wait(mine(turn) ? 2.6 : 1.8);
  if (id !== gameId) return;
  const options = cardOptions(state, turn, cardId, { dice, active: active(), extra });
  if (!options.length) {
    say(`"${card.name}": không có quân phù hợp, lá bài vỡ.`);
    ui.finish(cardId, { by: turn, note: 'Không dùng được' });
    await scene.wait(1);
    return;
  }
  let index = 0;
  if (options.length > 1) {
    index = await choose(id, card, options);
    if (id !== gameId) return;
    say(`${name(turn)} dùng "${card.name}": ${card.text}`);
  }
  const option = options[index];
  ui.aside();
  for (const move of option.moves ?? []) {
    scene.burst(move.color, move.horse, card.good);
    await scene.playMove(move);
    if (id !== gameId) return;
    applyMove(state, move);
    syncCards();
  }
  const before = state.uid ?? 0;
  applyOption(state, option, flags);
  const added = state.effects.filter((e) => e.uid > before);
  for (const e of added) if (e.horse !== null) scene.burst(e.color, e.horse, card.good);
  if (option.dice) await rethrow(id, cardId, option, extra);
  if (id !== gameId) return;

  // the card stays on the right for as long as what it does is still in force
  const serial = turnSerial;
  const waiting = Object.entries({ 6: 'double', 21: 'onKick', 35: 'back', 44: 'tired', 11: 'again' }).find(([c]) => Number(c) === cardId)?.[1];
  let alive = null;
  if (added.length) alive = () => added.some((e) => state.effects.includes(e));
  else if (waiting) { // "Hết Sức Dừng Chân" goes on as an effect once the horse has moved
    const drawer = turn;
    alive = () => (serial === turnSerial && !!flags[waiting]) || state.effects.some((e) => e.card === cardId && e.color === drawer);
  }
  ui.finish(cardId, { by: turn, on: added[0]?.color, alive });
  syncCards();
  if (hasWon(state, turn)) win();
  else await scene.wait(0.6);
}

/** Cards that change the dice: show the new throw on the table. */
async function rethrow(id, cardId, option, extra) {
  if (cardId === 12 || cardId === 13) {
    await scene.rollDice(extra, turn, [0, 1]);
    if (id !== gameId) return;
  }
  dice = [...option.dice];
  if (cardId === 12) { // a new throw in place of the old one, 6s included
    cubes = [0, 1].slice(0, dice.length);
    rolling = rerolls([0, 1], extra);
  }
}

function win() {
  phase = 'over';
  choosing = null;
  hud();
  scene.setRings([]);
  say(`${name(turn)} thắng! Mở Sảnh để chơi ván mới.`);
  room.over();
}

/** A card with several targets: wait for the player (or the computer) to name one. */
function choose(id, card, options) {
  return new Promise((resolve) => {
    phase = 'choose';
    choosing = { options, resolve, first: null };
    ui.aside();
    showTargets();
    say(mine(turn)
      ? `"${card.name}": ${options[0].pick && !options.every((o) => o.label) ? 'bấm vào quân có vòng vàng.' : 'chọn một nút.'} ${card.text}`
      : `"${card.name}": chờ ${name(turn)} chọn.`);
    if (isBot(turn)) scene.wait(0.6).then(() => { if (id === gameId && choosing?.resolve === resolve) submitChoice(chooseOption(state, turn, options, dice)); });
    else if (online) queueMicrotask(pump);
  });
}

const same = (a, b) => a.color === b.color && a.horse === b.horse;
// the horses that can be clicked now: the first target of each option, or the second once one is taken
const targets = () => {
  const { options, first } = choosing;
  return options.filter((o) => o.pick && (!first || same(o.pick[0], first))).map((o) => o.pick[first ? 1 : 0]).filter(Boolean);
};

function showTargets() {
  hud();
  $('choices').replaceChildren();
  if (!mine(turn)) return scene.setRings([]);
  scene.setRings(targets());
  choosing.options.forEach((option, index) => {
    if (!option.label) return;
    const button = Object.assign(document.createElement('button'), { textContent: option.label, onclick: () => requestChoice(index) });
    $('choices').append(button);
  });
}

function submitChoice(index) {
  if (phase !== 'choose' || !choosing?.options[index]) return;
  const { resolve } = choosing;
  choosing = null;
  phase = 'busy';
  step++;
  if (online?.host) online.send({ t: 'choose', index });
  scene.setRings([]);
  hud();
  resolve(index);
}

function requestChoice(index) {
  if (phase !== 'choose' || !mine(turn)) return;
  if (isGuest()) online.send({ t: 'choose', n: step, index });
  else submitChoice(index);
}

function clickTarget(horse) {
  const { options, first } = choosing;
  if (first && same(first, horse)) { // click it again to take another one
    choosing.first = null;
    return showTargets();
  }
  const hits = options.map((o, i) => [o, i]).filter(([o]) => o.pick && (first
    ? same(o.pick[0], first) && o.pick[1] && same(o.pick[1], horse)
    : same(o.pick[0], horse)));
  if (!hits.length) return;
  if (hits[0][0].pick.length > 1 && !first) { // a swap: now the other horse
    choosing.first = horse;
    showTargets();
    say('Giờ bấm quân đối phương muốn đổi chỗ.');
    return;
  }
  requestChoice(hits[0][1]);
}

async function nextChoice(id) {
  if (id !== gameId) return;
  moves = dice.length ? legalMoves(state, turn, dice) : [];
  if (!moves.length) {
    phase = 'busy';
    scene.setRings([]);
    if (dice.length) say(`${$('message').textContent} Không đi được.`);
    hud();
    await scene.wait(dice.length ? 1.1 : 0.4);
    if (id !== gameId) return;
    finishThrow(id);
    return;
  }
  phase = 'pick';
  chosenDie = dice.findIndex((v) => moves.some((m) => m.die === v));
  showChoices();
  if (isBot(turn)) {
    await scene.wait(0.2);
    perform(botMove(), id);
  } else if (online) queueMicrotask(pump);
}

async function perform(move, id = gameId) {
  if (id !== gameId || phase !== 'pick') return;
  phase = 'busy';
  step++;
  if (online?.host) online.send({ t: 'move', horse: move.horse, die: move.die });
  scene.setRings([]);
  scene.setMarker(null);
  hud();
  if (move.blocked) say(`${name(move.kick.color)} có Bảo Vật Hoàng Gia, cú đá bị chặn!`);
  else if (move.kick) say(`${name(turn)} đá ${name(move.kick.color)}!`);
  await scene.playMove(move);
  if (id !== gameId) return;
  applyMove(state, move);
  syncCards();
  dice.splice(move.dieIndex, 1);
  const cube = cubes.splice(move.dieIndex, 1)[0];
  if (cube !== undefined) scene.spendNumber(cube);
  chosenDie = 0;
  if (cardsOn) { // cards that act on "the horse just moved"
    for (const queue = afterMove(state, turn, move, flags); queue.length;) {
      const next = queue.shift();
      await scene.wait(0.3);
      await scene.playMove(next);
      if (id !== gameId) return;
      applyMove(state, next);
      queue.push(...afterMove(state, turn, next, flags));
    }
    syncCards();
  }
  if (hasWon(state, turn)) return win();
  nextChoice(id);
}

// a tap on this device: the guest only asks, everyone else acts
function requestRoll() {
  if (phase !== 'roll' || !mine(turn)) return;
  if (isGuest()) online.send({ t: 'roll', n: step });
  else roll();
}
function requestMove(move) {
  if (phase !== 'pick' || !mine(turn)) return;
  if (isGuest()) online.send({ t: 'move', n: step, horse: move.horse, die: move.die });
  else perform(move);
}

// run the next waiting message once the table is ready for it
function pump() {
  const next = inbox[0];
  if (!online || !next) return;
  const wanted = { roll: 'roll', pick: 'move', choose: 'choose' }[phase];
  // a guest's request may be anything: the host keeps it only if it is for this exact
  // moment, from the player whose turn it is, and asks for what the table is waiting for
  if (online.host && (next.n !== step || (wanted && (next.color !== turn || next.t !== wanted)))) {
    inbox.shift();
    pump();
  } else if (next.t === 'roll' && phase === 'roll') {
    inbox.shift();
    roll(gameId, online.host ? null : next);
  } else if (next.t === 'move' && phase === 'pick') {
    inbox.shift();
    const move = moves.find((m) => m.horse === next.horse && m.die === next.die);
    if (move) perform(move);
  } else if (next.t === 'choose' && phase === 'choose') {
    inbox.shift();
    if (Number.isInteger(next.index)) submitChoice(next.index);
  }
}

function newGame(seats, cards = $('cards-mode').checked) {
  $('lobby').close();
  if (!seats && selects.every((s) => s.value === 'off')) selects[0].value = 'human';
  kinds = seats ?? selects.map((s) => s.value);
  inbox.length = 0;
  step = 0;
  cardsOn = cards;
  choosing = null;
  deck = [];
  deckLeft = 60;
  state = createState();
  scene.setCardMode(cardsOn);
  ui.setOn(cardsOn);
  ui.setCount(deckLeft);
  scene.reset(state);
  COLORS.forEach((_, i) => scene.setActive(i, kind(i) !== 'off'));
  turn = COLORS.findIndex((_, i) => kind(i) !== 'off');
  rolling = [0, 1];
  newTurn(++gameId);
}

// a click (not a camera drag) on a horse moves it, or names it for a card
const moveOfHorse = (horse) => {
  if (phase !== 'pick' || !mine(turn) || !horse || horse.color !== turn) return null;
  const choices = moves.filter((m) => m.horse === horse.index);
  return choices.find((m) => m.die === dice[chosenDie]) ?? choices[0] ?? null;
};
const targetOfHorse = (horse) => (phase === 'choose' && mine(turn) && horse ? { color: horse.color, horse: horse.index } : null);
const clickable = (target) => target && (targets().some((t) => same(t, target)) || (choosing.first && same(choosing.first, target)));
let down = null;
$('view').addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
$('view').addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const horse = scene.pickHorse(e.clientX, e.clientY);
  const target = targetOfHorse(horse);
  if (target) return clickTarget(target);
  const move = moveOfHorse(horse);
  if (move) requestMove(move);
});
$('view').addEventListener('pointermove', (e) => {
  const horse = scene.pickHorse(e.clientX, e.clientY);
  const move = moveOfHorse(horse);
  scene.setMarker(move);
  $('view').style.cursor = move || clickable(targetOfHorse(horse)) ? 'pointer' : 'grab';
});
$('roll').onclick = requestRoll;
$('new').onclick = () => newGame();
window.addEventListener('keydown', (e) => {
  // a focused button or an open dialog keeps the space bar to itself
  if (e.code === 'Space' && !document.querySelector('dialog[open]') && !e.target.closest('input, select') && !e.target.matches('button:focus-visible') && mine(turn)) { e.preventDefault(); requestRoll(); }
});

let previous = null;
function frame(now) {
  if (!manual && previous !== null) scene.step(Math.min(0.05, (now - previous) / 1000));
  previous = now;
  scene.render();
  requestAnimationFrame(frame);
}

async function advance(seconds) {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
    scene.step(1 / 60);
    for (let i = 0; i < 8; i++) await null; // let finished animations chain into the next one
  }
  scene.render();
}

// a hidden tab gets no animation frames, which would freeze the whole room
let last = performance.now(), catching = false;
setInterval(async () => {
  const now = performance.now(), seconds = Math.min(5, (now - last) / 1000);
  last = now;
  if (manual || catching || !online || !document.hidden) return;
  catching = true;
  await advance(seconds);
  catching = false;
}, 250);

const table = {
  variant,
  cardsWanted: () => $('cards-mode').checked,
  enterLobby() { // stop whatever is being played on this device
    gameId++;
    phase = 'lobby';
    inbox.length = 0;
    choosing = null;
    scene.setRings([]);
    scene.setMarker(null);
    ui.setOn(false);
    scene.setAuras([]);
    hud();
    $('turn').textContent = 'Phòng online';
    say('Chờ bắt đầu ván.');
  },
  start(seats, link, cards) {
    online = link;
    newGame(seats, cards);
  },
  push(message) {
    inbox.push(message);
    pump();
  },
  botTakeover(color) { // a player left mid-game: the computer finishes their horses
    kinds[color] = 'ai';
    if (turn !== color) return;
    if (phase === 'roll') roll();
    else if (phase === 'pick') perform(botMove());
    else if (phase === 'choose') submitChoice(chooseOption(state, turn, choosing.options, dice));
  },
  closed(message) {
    gameId++;
    phase = 'over';
    choosing = null;
    hud();
    say(message);
  },
};

// test hooks
window.game = {
  get state() { return state; },
  get info() {
    return { turn: COLORS[turn], phase, dice: [...dice], moves, options: choosing?.options ?? null, flags: { ...flags } };
  },
  force(a, b) { forced = [a, b]; },
  deal(card) { dealt = card; },
  place(color, horse, p) { state.pos[color][horse] = p; scene.reset(state); syncCards(); },
  roll: () => { requestRoll(); },
  move: (horse, die_) => { const m = moves.find((x) => x.horse === horse && (die_ === undefined || x.die === die_)); if (m) requestMove(m); return !!m; },
  choose: (index) => requestChoice(index),
  advance,
};

// the board set up and waiting behind the lobby
function idle() {
  phase = 'lobby';
  kinds = [];
  state = createState();
  turn = 0;
  dice = [];
  moves = [];
  rolling = [];
  scene.reset(state);
  hud();
  $('turn').textContent = 'Chưa bắt đầu';
  delete $('turn').dataset.color;
}

await scene.ready;
const direct = manual || params.get('choi') === '1';
if (direct) newGame();
else idle();
createMenu(() => phase !== 'lobby');
if (!direct) openLobby(false);
room = createRoom(table);
requestAnimationFrame(frame);
window.game.ready = true;
