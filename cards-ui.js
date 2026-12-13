// The cards on screen: the deck on the left, the card flying up, the cards still in force on the
// right, and the shatter when one is used up. Purely visual: the game never waits on an animation here.
import { CARDS } from './cards.js';
import { TINT } from './board.js';

const asset = (name) => new URL(`./assets/${name}`, import.meta.url).href;
const W = 237 * 3, H = 190 * 3; // face canvas, three times the card on the sheet
// much of the lettering on the sheet is broken: per sheet row, the y span of the header, title and text panels
const PANELS = [
  [[16, 30], [119, 135], [138, 167]], [[17, 31], [120, 136], [139, 167]], [[17, 31], [119, 136], [139, 168]],
  [[18, 32], [118, 136], [136, 166]], [[16, 30], [117, 135], [136, 166]], [[15, 29], [116, 133], [136, 164]],
];
// which sheet row card 1..60 was cut from (the same table as make_cards.py)
const ROW = [
  0, 0, 0, 0, 0, 2, 2, 1, 2, 1, 1, 0, 1, 2, 1, 0, 1, 1, 2, 1,
  0, 0, 1, 2, 1, 0, 2, 2, 2, 2, 3, 4, 3, 3, 4, 5, 4, 4, 5, 5,
  3, 4, 4, 3, 5, 5, 3, 4, 4, 5, 3, 3, 4, 5, 5, 5, 5, 3, 4, 3,
];

// the artist's lettering is kept wherever it reads correctly and says what the card does here
const TITLE_KEPT = new Set([4, 5, 8, 11, 15, 17, 20, 22, 23, 26, 31, 32, 33, 34, 36, 39, 40, 42, 43, 44, 47, 48, 50, 51, 52, 53, 54, 56]);
const TEXT_KEPT = new Set([11, 16, 31, 41]);
const SWAPPED = { 2: 10, 11: 1 }; // the sheet's lettering for card 11 sits on the picture cut as card 2

const image = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

export function createCardsUI() {
  let atlas = null;
  const faces = new Map();
  let loading = null;
  // only card mode pays for the picture; if it cannot be had, the lettering still goes on a plain card
  const load = () => (loading ??= image(asset('cards.jpg')).then((img) => { atlas = img; }, () => { loading = null; }));

  /** Card `id` as an image: the artist's card with its broken lettering written over. */
  function face(id) {
    if (faces.has(id)) return faces.get(id);
    const { good, name, text } = CARDS[id - 1];
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const i = SWAPPED[id] ?? id - 1;
    if (atlas) {
      const tw = atlas.width / 10, th = atlas.height / 6;
      g.drawImage(atlas, (i % 10) * tw, Math.floor(i / 10) * th, tw, th, 0, 0, W, H);
    } else {
      g.fillStyle = good ? '#3f6b3a' : '#5c2320';
      g.fillRect(0, 0, W, H);
      for (const y of [45, 366, 432]) { g.fillStyle = '#efe0bb'; g.fillRect(40, y, W - 80, y === 432 ? 110 : 56); }
    }
    const [header, title, body] = PANELS[ROW[i]];
    const row = ROW[i];

    // wipe a panel with the paper colour found just inside its left edge, then write on it
    const write = (value, [x0, x1], [y0, y1], size, weight, ink, paper) => {
      const x = x0 * 3, y = y0 * 3, w = (x1 - x0) * 3, h = (y1 - y0) * 3;
      if (!paper) {
        const strip = g.getImageData(x + 3, y, 1, h).data; // the brightest pixel: a letter may reach the edge
        let at = 0;
        for (let k = 4; k < strip.length; k += 4) if (strip[k] + strip[k + 1] > strip[at] + strip[at + 1]) at = k;
        const [r, green, b] = strip.slice(at, at + 3);
        paper = `rgb(${r},${green},${b})`;
      }
      g.fillStyle = paper;
      g.beginPath();
      g.roundRect(x, y, w, h, 8);
      g.fill();
      let lines;
      for (;; size--) { // the largest size at which the text fits
        g.font = `${weight} ${size}px "Segoe UI", sans-serif`;
        lines = [''];
        for (const word of value.split(' ')) {
          const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
          if (g.measureText(next).width <= w - 8 || !lines[lines.length - 1]) lines[lines.length - 1] = next;
          else lines.push(word);
        }
        if (size <= 12 || (lines.length * size * 1.14 <= h + 2 && lines.every((l) => g.measureText(l).width <= w - 4))) break;
      }
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      lines.forEach((l, n) => g.fillText(l, x + w / 2, y + h / 2 + (n - (lines.length - 1) / 2) * size * 1.14 + 1));
    };
    write(good ? 'THẺ THƯỞNG' : 'THẺ PHẠT', [63, 180], header, 34, 800, '#2b1a0e');
    if (!atlas || !TITLE_KEPT.has(id)) write(name, id === 59 ? [36, 201] : [43, 194], title, 34, 800, '#2b1a0e');
    if (!atlas || !TEXT_KEPT.has(id)) write(text, [27, 212], body, 30, 600, '#2b1a0e');
    if (row === 0) write('THẺ BÀI CỜ CÁ NGỰA', [66, 172], [170, 185], 22, 700, '#f6dfa4', good ? '#4a2c14' : '#3c1614');
    const url = canvas.toDataURL('image/jpeg', 0.9);
    if (atlas) faces.set(id, url);
    return url;
  }

  const root = document.createElement('div');
  root.id = 'cards';
  root.hidden = true;
  root.innerHTML = '<div id="deck"><i></i><i></i><i></i><b></b></div><div id="tray"></div>';
  document.body.append(root);
  const deck = root.querySelector('#deck'), tray = root.querySelector('#tray'), count = deck.querySelector('b');
  deck.querySelectorAll('i').forEach((i) => { i.style.backgroundImage = `url(${asset('card_back.png')})`; });

  let big = null;      // the card held up in the middle
  let entries = [];    // {el, alive()} cards still in force

  const element = (id, className) => {
    const el = document.createElement('div');
    el.className = `card ${className}`;
    el.style.backgroundImage = `url(${face(id)})`;
    el.title = `${CARDS[id - 1].name}: ${CARDS[id - 1].text}`;
    return el;
  };

  // from where it stands now to where `el` ends up after `change`
  const glide = (el, change, duration = 450) => {
    const from = el.getBoundingClientRect();
    change();
    const to = el.getBoundingClientRect();
    if (!from.width || !to.width) return;
    const dx = from.left + from.width / 2 - to.left - to.width / 2;
    const dy = from.top + from.height / 2 - to.top - to.height / 2;
    el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width})` }, { transform: 'none' }],
      { duration, easing: 'cubic-bezier(.2,.8,.3,1)' });
  };

  /** Break an element into flying pieces of its own picture. */
  function shatter(el) {
    const box = el.getBoundingClientRect();
    el.remove();
    if (!box.width || document.hidden) return; // a hidden tab never ends the animations
    const cols = 4, rows = 3;
    const points = [];
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const jitter = (edge) => (edge ? 0 : (Math.random() - 0.5) * 0.6);
        points.push([(c + jitter(c === 0 || c === cols)) * 100 / cols, (r + jitter(r === 0 || r === rows)) * 100 / rows]);
      }
    }
    const at = (c, r) => points[r * (cols + 1) + c];
    const flash = document.createElement('div');
    flash.className = 'flash';
    Object.assign(flash.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
    root.append(flash);
    flash.animate([{ opacity: 0.95, transform: 'scale(0.7)' }, { opacity: 0, transform: 'scale(1.5)' }], { duration: 420 }).onfinish = () => flash.remove();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const quad = [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)];
        for (const tri of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]) {
          const piece = document.createElement('div');
          piece.className = 'card piece';
          Object.assign(piece.style, {
            left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
            backgroundImage: el.style.backgroundImage,
            clipPath: `polygon(${tri.map(([x, y]) => `${x}% ${y}%`).join(',')})`,
          });
          root.append(piece);
          const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3 - 50, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3 - 50;
          const reach = 1.5 + Math.random() * 1.8;
          piece.animate([
            { transform: 'none', opacity: 1, filter: 'brightness(2)' },
            { transform: `translate(${cx * reach * box.width / 100}px, ${cy * reach * box.height / 100}px) rotate(${cx}deg)`, opacity: 1, filter: 'brightness(1)', offset: 0.45 },
            { transform: `translate(${cx * reach * box.width / 80}px, ${cy * reach * box.height / 80 + box.height * 0.9}px) rotate(${cx * 3}deg)`, opacity: 0 },
          ], { duration: 800 + Math.random() * 350, easing: 'ease-in' }).onfinish = () => piece.remove();
        }
      }
    }
  }

  return {
    load,
    face,
    shatter,
    setOn(on) {
      root.hidden = !on;
      if (on) load();
      document.body.classList.toggle('with-cards', on);
      big?.remove();
      big = null;
      entries = [];
      tray.replaceChildren();
    },
    setCount(n) { count.textContent = n; },
    /** A card leaves the deck and is held up in the middle of the screen. */
    reveal(id) {
      big?.remove();
      big = element(id, 'big');
      root.append(big);
      const from = deck.getBoundingClientRect(), to = big.getBoundingClientRect();
      const dx = from.left + from.width / 2 - to.left - to.width / 2, dy = from.top + from.height / 2 - to.top - to.height / 2;
      big.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(0.2) rotateY(180deg)`, opacity: 0.4 },
        { transform: 'translate(0, -20px) scale(1.08) rotateY(0deg)', opacity: 1, offset: 0.75 },
        { transform: 'none' },
      ], { duration: 650, easing: 'ease-out' });
    },
    /** Make room while the player picks a horse. */
    aside() { if (big) glide(big, () => big.classList.add('aside'), 350); },
    /** The held card goes to the right while `alive()` is true, otherwise it breaks now. */
    finish(alive, color) {
      const el = big;
      big = null;
      if (!el) return;
      if (!alive?.()) return void shatter(el);
      glide(el, () => {
        el.className = 'card held';
        el.style.borderColor = TINT[color];
        tray.prepend(el);
      }, 600);
      entries.push({ el, alive });
    },
    /** Shatter every card whose effect has run out. */
    sync() {
      entries = entries.filter(({ el, alive }) => {
        if (alive()) return true;
        shatter(el);
        return false;
      });
    },
  };
}
