// Turn flow and HUD. URL: ?players=human,ai,ai,off &manual=1 (the clock only moves via window.game.advance).
import { COLORS, NAMES, setVariant, nextColor, createState, rerolls, legalMoves, applyMove, hasWon, chooseMove } from './rules.js';
import { createScene } from './scene.js';
import { createRoom } from './room.js';

const params = new URLSearchParams(location.search);
const manual = params.get('manual') === '1';
const $ = (id) => document.getElementById(id);
const variant = params.get('ban') === 'custom' ? 'custom' : 'goc';
setVariant(variant);
const scene = createScene($('view'), { manual, classic: variant === 'goc' });

const selects = COLORS.map((color) => $(`p-${color}`));
const preset = params.get('players')?.split(',');
if (preset) selects.forEach((s, i) => { if (['human', 'ai', 'off'].includes(preset[i])) s.value = preset[i]; });
if (params.get('muc') === 'hard') $('level').value = 'hard';

$('variant').value = variant;
document.querySelectorAll('[data-ban]').forEach((el) => { el.hidden = el.dataset.ban !== variant; });
document.title = `Cờ cá ngựa 3D - ${variant === 'goc' ? 'Nguyên bản' : 'bản Custom'}`;
$('variant').onchange = () => { // another board means another track, so start over
  const next = new URLSearchParams(location.search);
  next.set('ban', $('variant').value);
  next.set('players', selects.map((s) => s.value).join(','));
  next.set('muc', $('level').value);
  location.search = next;
};

let state, turn, dice, rolling, chosenDie, moves, phase, gameId = 0, forced = null;
let kinds = [];
let cubes = []; // which die on the table each value in `dice` came from
const kind = (color) => kinds[color];

// online: {host, color, send}. The host decides; a guest replays the host's rolls and moves.
let online = null;
let room = null;
let step = 0; // rolls and moves applied in this game, the same number on every device
const inbox = []; // messages waiting for the animation to reach their moment
const isGuest = () => online && !online.host;
const mine = (color) => (online ? color === online.color : kind(color) === 'human');
const isBot = (color) => kind(color) === 'ai' && !isGuest();
const botMove = () => chooseMove(state, turn, dice, $('level').value);
const name = (color) => NAMES[COLORS[color]];
const say = (message) => { $('message').textContent = message; };

const chips = [0, 1].map((i) => {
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
  $('roll').textContent = rolling.length < 2 ? '🎲 Lắc lại viên 6' : '🎲 Đổ xúc xắc';
  chips.forEach((chip, i) => {
    const value = dice[i];
    chip.hidden = value === undefined;
    if (value === undefined) return;
    if (chip.dataset.value !== String(value)) {
      chip.dataset.value = value;
      chip.style.backgroundImage = `url(./assets/die_${value}.png)`;
      chip.title = `Dùng viên ${value}`;
    }
    chip.classList.toggle('on', i === chosenDie);
    chip.disabled = phase !== 'pick' || !moves.some((m) => m.die === value);
  });
}

function showChoices() {
  const forDie = moves.filter((m) => m.die === dice[chosenDie]);
  scene.setRings(turn, forDie.map((m) => m.horse));
  scene.setMarker(null);
  hud();
}

async function startTurn(id, which = [0, 1]) {
  if (id !== gameId) return;
  rolling = which; // the cubes to throw
  phase = 'roll';
  dice = [];
  moves = [];
  scene.setRings(turn, []);
  hud();
  say(!mine(turn) ? (kind(turn) === 'ai' ? 'Máy đang đổ…' : `Chờ ${name(turn)} đổ.`) : which.length < 2 ? 'Bấm lắc lại (hoặc phím cách).' : 'Bấm "Đổ xúc xắc" (hoặc phím cách).');
  if (isBot(turn)) {
    await scene.wait(0.25);
    roll(id);
  } else if (online) queueMicrotask(pump);
}

async function roll(id = gameId, given = null) {
  if (id !== gameId || phase !== 'roll') return;
  phase = 'busy';
  const thrown = rolling;
  const values = given ?? thrown.map((_, i) => forced?.[i] ?? 1 + Math.floor(Math.random() * 6));
  forced = null;
  step++;
  if (online?.host) online.send({ t: 'roll', values });
  hud();
  await scene.rollDice(values, turn, thrown);
  if (id !== gameId) return;
  dice = [...values];
  cubes = [...thrown];
  rolling = rerolls(thrown, values);
  say(`Ra ${values.join(' và ')}${rolling.length ? ': viên ra 6 được lắc lại.' : '.'}`);
  nextChoice(id);
}

async function nextChoice(id) {
  if (id !== gameId) return;
  moves = dice.length ? legalMoves(state, turn, dice) : [];
  if (!moves.length) {
    phase = 'busy';
    scene.setRings(turn, []);
    if (dice.length) say(`${$('message').textContent} Không đi được.`);
    hud();
    await scene.wait(dice.length ? 1.1 : 0.4);
    if (id !== gameId) return;
    if (rolling.length) {
      startTurn(id, rolling);
      return;
    }
    do turn = nextColor(turn); while (kind(turn) === 'off');
    startTurn(id);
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
  scene.setRings(turn, []);
  scene.setMarker(null);
  hud();
  if (move.kick) say(`${name(turn)} đá ${name(move.kick.color)}!`);
  await scene.playMove(move);
  if (id !== gameId) return;
  applyMove(state, move);
  dice.splice(move.dieIndex, 1);
  scene.spendNumber(cubes.splice(move.dieIndex, 1)[0]);
  chosenDie = 0;
  if (hasWon(state, turn)) {
    phase = 'over';
    hud();
    say(`${name(turn)} thắng!`);
    room.over();
    return;
  }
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
  const ready = phase === 'roll' || phase === 'pick';
  // a guest's request may be anything: the host keeps it only if it is for this exact
  // moment, from the player whose turn it is, and asks for what the table is waiting for
  if (online.host && (next.n !== step || (ready && (next.color !== turn || next.t !== (phase === 'roll' ? 'roll' : 'move'))))) {
    inbox.shift();
    pump();
  } else if (next.t === 'roll' && phase === 'roll') {
    inbox.shift();
    roll(gameId, online.host ? null : next.values);
  } else if (next.t === 'move' && phase === 'pick') {
    inbox.shift();
    const move = moves.find((m) => m.horse === next.horse && m.die === next.die);
    if (move) perform(move);
  }
}

function newGame(seats) {
  $('setup').open = false;
  if (!seats && selects.every((s) => s.value === 'off')) selects[0].value = 'human';
  kinds = seats ?? selects.map((s) => s.value);
  inbox.length = 0;
  step = 0;
  state = createState();
  scene.reset(state);
  COLORS.forEach((_, i) => scene.setActive(i, kind(i) !== 'off'));
  turn = COLORS.findIndex((_, i) => kind(i) !== 'off');
  startTurn(++gameId);
}

// a click (not a camera drag) on a horse moves it
const moveOfHorse = (horse) => {
  if (phase !== 'pick' || !mine(turn) || !horse || horse.color !== turn) return null;
  const choices = moves.filter((m) => m.horse === horse.index);
  return choices.find((m) => m.die === dice[chosenDie]) ?? choices[0] ?? null;
};
let down = null;
$('view').addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
$('view').addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const move = moveOfHorse(scene.pickHorse(e.clientX, e.clientY));
  if (move) requestMove(move);
});
$('view').addEventListener('pointermove', (e) => {
  const move = moveOfHorse(scene.pickHorse(e.clientX, e.clientY));
  scene.setMarker(move);
  $('view').style.cursor = move ? 'pointer' : 'grab';
});
$('roll').onclick = requestRoll;
$('new').onclick = () => newGame();
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && e.target.tagName !== 'INPUT' && mine(turn)) { e.preventDefault(); requestRoll(); }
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
  enterLobby() { // stop whatever is being played on this device
    gameId++;
    phase = 'lobby';
    inbox.length = 0;
    scene.setRings(turn, []);
    scene.setMarker(null);
    hud();
    $('turn').textContent = 'Phòng online';
    say('Chờ bắt đầu ván.');
  },
  start(seats, link) {
    online = link;
    newGame(seats);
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
  },
  closed(message) {
    gameId++;
    phase = 'over';
    hud();
    say(message);
  },
};

// test hooks
window.game = {
  get state() { return state; },
  get info() { return { turn: COLORS[turn], phase, dice: [...dice], moves }; },
  force(a, b) { forced = [a, b]; },
  place(color, horse, p) { state.pos[color][horse] = p; scene.reset(state); },
  roll: () => { requestRoll(); },
  move: (horse, die) => { const m = moves.find((x) => x.horse === horse && (die === undefined || x.die === die)); if (m) requestMove(m); return !!m; },
  advance,
};

await scene.ready;
newGame();
room = createRoom(table);
requestAnimationFrame(frame);
window.game.ready = true;
