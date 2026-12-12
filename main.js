// Turn flow and HUD. URL: ?players=human,ai,ai,off &manual=1 (the clock only moves via window.game.advance).
import { COLORS, NAMES, setVariant, nextColor, createState, rerolls, legalMoves, applyMove, hasWon, chooseMove } from './rules.js';
import { createScene } from './scene.js';

const params = new URLSearchParams(location.search);
const manual = params.get('manual') === '1';
const $ = (id) => document.getElementById(id);
const variant = params.get('ban') === 'custom' ? 'custom' : 'goc';
setVariant(variant);
const scene = createScene($('view'), { manual, classic: variant === 'goc' });

const selects = COLORS.map((color) => $(`p-${color}`));
const preset = params.get('players')?.split(',');
if (preset) selects.forEach((s, i) => { if (['human', 'ai', 'off'].includes(preset[i])) s.value = preset[i]; });

$('variant').value = variant;
document.querySelectorAll('[data-ban]').forEach((el) => { el.hidden = el.dataset.ban !== variant; });
document.title = `Cờ cá ngựa 3D - ${variant === 'goc' ? 'Nguyên bản' : 'bản Custom'}`;
$('variant').onchange = () => { // another board means another track, so start over
  const next = new URLSearchParams(location.search);
  next.set('ban', $('variant').value);
  next.set('players', selects.map((s) => s.value).join(','));
  location.search = next;
};

let state, turn, dice, rolling, chosenDie, moves, phase, gameId = 0, forced = null;
let kinds = [];
const kind = (color) => kinds[color];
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
  $('roll').hidden = !(phase === 'roll' && kind(turn) === 'human');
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
  say(kind(turn) !== 'human' ? 'Máy đang đổ…' : which.length < 2 ? 'Bấm lắc lại (hoặc phím cách).' : 'Bấm "Đổ xúc xắc" (hoặc phím cách).');
  if (kind(turn) === 'ai') {
    await scene.wait(0.6);
    roll(id);
  }
}

async function roll(id = gameId) {
  if (id !== gameId || phase !== 'roll') return;
  phase = 'busy';
  const thrown = rolling;
  const values = thrown.map((_, i) => forced?.[i] ?? 1 + Math.floor(Math.random() * 6));
  forced = null;
  hud();
  await scene.rollDice(values, turn, thrown);
  if (id !== gameId) return;
  dice = [...values];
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
  if (kind(turn) === 'ai') {
    await scene.wait(0.45);
    perform(chooseMove(moves), id);
  }
}

async function perform(move, id = gameId) {
  if (id !== gameId || phase !== 'pick') return;
  phase = 'busy';
  scene.setRings(turn, []);
  scene.setMarker(null);
  hud();
  if (move.kick) say(`${name(turn)} đá ${name(move.kick.color)}!`);
  await scene.playMove(move);
  if (id !== gameId) return;
  applyMove(state, move);
  dice.splice(move.dieIndex, 1);
  chosenDie = 0;
  if (hasWon(state, turn)) {
    phase = 'over';
    hud();
    say(`${name(turn)} thắng!`);
    return;
  }
  nextChoice(id);
}

function newGame() {
  $('setup').open = false;
  if (selects.every((s) => s.value === 'off')) selects[0].value = 'human';
  kinds = selects.map((s) => s.value);
  state = createState();
  scene.reset(state);
  COLORS.forEach((_, i) => scene.setActive(i, kind(i) !== 'off'));
  turn = COLORS.findIndex((_, i) => kind(i) !== 'off');
  startTurn(++gameId);
}

// a click (not a camera drag) on a horse moves it
const moveOfHorse = (horse) => {
  if (phase !== 'pick' || kind(turn) !== 'human' || !horse || horse.color !== turn) return null;
  const mine = moves.filter((m) => m.horse === horse.index);
  return mine.find((m) => m.die === dice[chosenDie]) ?? mine[0] ?? null;
};
let down = null;
$('view').addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
$('view').addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const move = moveOfHorse(scene.pickHorse(e.clientX, e.clientY));
  if (move) perform(move);
});
$('view').addEventListener('pointermove', (e) => {
  const move = moveOfHorse(scene.pickHorse(e.clientX, e.clientY));
  scene.setMarker(move);
  $('view').style.cursor = move ? 'pointer' : 'grab';
});
$('roll').onclick = () => roll();
$('new').onclick = newGame;
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && kind(turn) === 'human') { e.preventDefault(); roll(); }
});

let previous = null;
function frame(now) {
  if (!manual && previous !== null) scene.step(Math.min(0.05, (now - previous) / 1000));
  previous = now;
  scene.render();
  requestAnimationFrame(frame);
}

// test hooks
window.game = {
  get state() { return state; },
  get info() { return { turn: COLORS[turn], phase, dice: [...dice], moves }; },
  force(a, b) { forced = [a, b]; },
  place(color, horse, p) { state.pos[color][horse] = p; scene.reset(state); },
  roll: () => { roll(); },
  move: (horse, die) => { const m = moves.find((x) => x.horse === horse && (die === undefined || x.die === die)); if (m) perform(m); return !!m; },
  async advance(seconds) {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
      scene.step(1 / 60);
      for (let i = 0; i < 8; i++) await null; // let finished animations chain into the next one
    }
    scene.render();
  },
};

await scene.ready;
newGame();
requestAnimationFrame(frame);
window.game.ready = true;
